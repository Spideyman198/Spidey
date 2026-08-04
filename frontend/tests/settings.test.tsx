import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Role, User } from '../src/api/types';
import { ThemeProvider } from '../src/features/theme/ThemeContext';

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  listUsers: vi.fn(),
  changePassword: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
}));

vi.mock('../src/api/client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public readonly status: number,
      message: string,
    ) {
      super(message);
    }
  },
  api: mocks,
}));

const { Settings } = await import('../src/features/settings/Settings');

function user(role: Role): User {
  return {
    id: 'u-1',
    email: 'dev@example.com',
    role,
    is_active: true,
    created_at: '2026-07-20T00:00:00Z',
  };
}

// The change-password labels are not yet associated with their inputs, so
// getByLabelText cannot reach them; select by type and position instead.
function passwordFields(
  container: HTMLElement,
): [HTMLInputElement, HTMLInputElement, HTMLInputElement] {
  const fields = container.querySelectorAll<HTMLInputElement>('input[type="password"]');
  expect(fields).toHaveLength(3);
  return [fields[0]!, fields[1]!, fields[2]!];
}

function renderSettings() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <Settings />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.me.mockResolvedValue(user('developer'));
    mocks.listUsers.mockResolvedValue([user('admin')]);
  });

  it('shows the signed-in account and its role', async () => {
    renderSettings();
    expect(await screen.findByText('dev@example.com')).toBeInTheDocument();
    expect(screen.getByText('Role: developer')).toBeInTheDocument();
  });

  it('marks the active theme preference in the segmented control', async () => {
    localStorage.setItem('spidey.theme', 'dark');
    renderSettings();

    const dark = await screen.findByRole('button', { name: 'Dark' });
    expect(dark).toHaveClass('on');
    expect(screen.getByRole('button', { name: 'Light' })).not.toHaveClass('on');

    await userEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(screen.getByRole('button', { name: 'Light' })).toHaveClass('on');
  });

  it('hides user administration from a non-admin', async () => {
    renderSettings();
    await screen.findByText('dev@example.com');
    expect(screen.queryByRole('heading', { name: 'Users' })).not.toBeInTheDocument();
    expect(mocks.listUsers).not.toHaveBeenCalled();
  });

  it('offers user administration to an admin', async () => {
    mocks.me.mockResolvedValue(user('admin'));
    renderSettings();
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
  });

  it('warns on a password confirmation mismatch and blocks the submit', async () => {
    const { container } = renderSettings();
    await screen.findByText('dev@example.com');

    const [current, next, confirm] = passwordFields(container);
    await userEvent.type(current, 'old-password');
    await userEvent.type(next, 'new-password');
    await userEvent.type(confirm, 'new-passwerd');

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update password' })).toBeDisabled();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it('changes the password once the confirmation agrees, and clears the fields', async () => {
    mocks.changePassword.mockResolvedValue(undefined);
    const { container } = renderSettings();
    await screen.findByText('dev@example.com');

    const [current, next, confirm] = passwordFields(container);
    await userEvent.type(current, 'old-password');
    await userEvent.type(next, 'new-password');
    await userEvent.type(confirm, 'new-password');

    await userEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() =>
      expect(mocks.changePassword).toHaveBeenCalledWith('old-password', 'new-password'),
    );
    expect(await screen.findByText(/Other sessions were signed out/)).toBeInTheDocument();
    expect(current).toHaveValue('');
  });
});
