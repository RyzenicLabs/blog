// The theme toggle re-measures the kit's grounds after every change (backgrounds.js measures once at load).
import { parseHTML } from 'linkedom';
import { describe, expect, test, vi } from 'vitest';
import { isDark, remeasureGrounds, toggleTheme } from '../src/lib/theme';

const make = (theme?: string, prefers = false) => {
  const { document } = parseHTML('<html><body></body></html>');
  const root = document.documentElement as unknown as HTMLElement;
  if (theme) root.dataset.theme = theme;
  const store: Record<string, string> = {};
  const detect = vi.fn();
  return {
    env: { root, prefersDark: () => prefers, storage: { setItem: (k: string, v: string) => void (store[k] = v) }, tasteBackgrounds: { detect } },
    store,
    detect,
  };
};

describe('theme toggle', () => {
  test('a click flips the theme, stores it and re-measures the grounds', () => {
    const { env, store, detect } = make();
    expect(toggleTheme(env)).toBe('dark');
    expect(env.root.dataset.theme).toBe('dark');
    expect(store.theme).toBe('dark');
    expect(detect).toHaveBeenCalledTimes(1);
    expect(toggleTheme(env)).toBe('light');
    expect(detect).toHaveBeenCalledTimes(2);
  });

  test('the system scheme decides while nothing is stored', () => {
    expect(isDark(make(undefined, true).env)).toBe(true);
    expect(isDark(make('light', true).env)).toBe(false);
  });

  test('blocked storage and a page without backgrounds.js still toggle', () => {
    const { env } = make();
    const bare = { ...env, storage: { setItem: () => { throw new Error('blocked'); } }, tasteBackgrounds: undefined };
    expect(toggleTheme(bare)).toBe('dark');
    expect(() => remeasureGrounds(bare)).not.toThrow();
  });
});
