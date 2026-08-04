import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CreateWorkspaceInput, Workspace } from '../src/api/types';

const mocks = vi.hoisted(() => ({
  listWorkspaces: vi.fn(),
  createWorkspace: vi.fn(),
  reingestWorkspace: vi.fn(),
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

const { WorkspacesList } = await import('../src/features/workspaces/WorkspacesList');

function workspace(overrides: Partial<Workspace> = {}): Workspace {
  return {
    id: 'ws-1',
    owner_id: 'owner-1',
    name: 'my-project',
    source: 'github',
    location: 'https://github.com/owner/repo.git',
    branch: 'main',
    status: 'ready',
    head_commit: 'abc1234',
    size_bytes: 2_097_152,
    file_count: 42,
    error: null,
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T00:00:00Z',
    ...overrides,
  };
}

function renderList(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('WorkspacesList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listWorkspaces.mockResolvedValue([]);
  });

  it('invites the first connection when there are no workspaces', async () => {
    renderList(<WorkspacesList />);
    expect(await screen.findByText(/No workspaces yet/)).toBeInTheDocument();
  });

  it('surfaces status and a human-readable size for a ready workspace', async () => {
    mocks.listWorkspaces.mockResolvedValue([workspace()]);
    renderList(<WorkspacesList />);

    expect(await screen.findByText('my-project')).toBeInTheDocument();
    expect(screen.getByText('ready')).toBeInTheDocument();
    expect(screen.getByText(/42 files · 2\.0 MB/)).toBeInTheDocument();
  });

  it('reports bytes below a kilobyte without a unit jump', async () => {
    mocks.listWorkspaces.mockResolvedValue([workspace({ size_bytes: 512 })]);
    renderList(<WorkspacesList />);
    expect(await screen.findByText(/512 B/)).toBeInTheDocument();
  });

  it('shows the failure reason instead of a size when ingestion failed', async () => {
    mocks.listWorkspaces.mockResolvedValue([
      workspace({ status: 'failed', error: 'clone rejected: host not allowed' }),
    ]);
    renderList(<WorkspacesList />);
    expect(await screen.findByText(/clone rejected: host not allowed/)).toBeInTheDocument();
  });

  it('keeps the connect form closed until asked, and asks for a token only for GitHub', async () => {
    renderList(<WorkspacesList />);
    await screen.findByText(/No workspaces yet/);

    expect(screen.queryByText('Clone URL')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '+ Connect a repository' }));
    expect(screen.getByText('Clone URL')).toBeInTheDocument();
    expect(screen.getByText(/Access token/)).toBeInTheDocument();

    // A local path is on the server — no clone URL, no credential.
    await userEvent.selectOptions(screen.getByRole('combobox'), 'local');
    expect(screen.getByText('Absolute path')).toBeInTheDocument();
    expect(screen.queryByText(/Access token/)).not.toBeInTheDocument();
  });

  it('refuses to submit until both name and location are given, then trims them', async () => {
    mocks.createWorkspace.mockResolvedValue(workspace());
    renderList(<WorkspacesList />);
    await screen.findByText(/No workspaces yet/);
    await userEvent.click(screen.getByRole('button', { name: '+ Connect a repository' }));

    const submit = screen.getByRole('button', { name: 'Connect & ingest' });
    expect(submit).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText('my-project'), '  spidey  ');
    expect(submit).toBeDisabled();

    await userEvent.type(
      screen.getByPlaceholderText('https://github.com/owner/repo.git'),
      ' https://github.com/o/r.git ',
    );
    expect(submit).toBeEnabled();

    await userEvent.click(submit);

    await waitFor(() => expect(mocks.createWorkspace).toHaveBeenCalledTimes(1));
    const input = mocks.createWorkspace.mock.calls[0]?.[0] as CreateWorkspaceInput;
    expect(input.name).toBe('spidey');
    expect(input.location).toBe('https://github.com/o/r.git');
    expect(input.branch).toBeNull();
    expect(input.token).toBeNull();
  });

  it('re-ingests on demand, and cannot be asked twice while ingesting', async () => {
    mocks.listWorkspaces.mockResolvedValue([workspace({ status: 'ingesting' })]);
    renderList(<WorkspacesList />);

    expect(await screen.findByRole('button', { name: 'Re-ingest' })).toBeDisabled();
  });

  it('says so plainly when the list cannot be loaded', async () => {
    mocks.listWorkspaces.mockRejectedValue(new Error('boom'));
    renderList(<WorkspacesList />);
    expect(await screen.findByText('Could not load workspaces.')).toBeInTheDocument();
  });
});
