import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ThemeProvider,
  applyTheme,
  storedPref,
  useTheme,
  type ThemePref,
} from '../src/features/theme/ThemeContext';

const KEY = 'spidey.theme';

function Probe() {
  const { pref, theme, setPref, toggle } = useTheme();
  return (
    <div>
      <span data-testid="pref">{pref}</span>
      <span data-testid="theme">{theme}</span>
      <button onClick={() => setPref('dark')}>choose dark</button>
      <button onClick={toggle}>toggle</button>
    </div>
  );
}

describe('stored preference', () => {
  beforeEach(() => localStorage.clear());

  it('follows the system when nothing is stored', () => {
    expect(storedPref()).toBe('system');
  });

  it('ignores a junk stored value rather than trusting it', () => {
    localStorage.setItem(KEY, 'neon');
    expect(storedPref()).toBe('system');
  });

  it.each<ThemePref>(['light', 'dark', 'system'])('round-trips the %s preference', (pref) => {
    localStorage.setItem(KEY, pref);
    expect(storedPref()).toBe(pref);
  });
});

describe('applyTheme', () => {
  it('resolves an explicit preference onto <html> for the pre-paint call', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('resolves "system" through matchMedia', () => {
    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBe('light'); // stub reports light
  });
});

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('persists a chosen preference and reflects it on <html>', async () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'choose dark' }));

    expect(screen.getByTestId('pref')).toHaveTextContent('dark');
    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(localStorage.getItem(KEY)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('toggles from the effective theme, not the preference', async () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    // Starts on "system", which the stub resolves to light.
    expect(screen.getByTestId('pref')).toHaveTextContent('system');
    expect(screen.getByTestId('theme')).toHaveTextContent('light');

    await userEvent.click(screen.getByRole('button', { name: 'toggle' }));

    expect(screen.getByTestId('pref')).toHaveTextContent('dark');
  });

  it('refuses to be used outside its provider', () => {
    // React logs the throw; silence it so the failure output stays readable.
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow(/ThemeProvider/);
    error.mockRestore();
  });
});
