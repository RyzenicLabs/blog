/**
 * The theme toggle's logic, kept out of the component so it can be tested without a browser.
 *
 * After any change of theme (a click, or the system's colour scheme changing while no choice is stored)
 * the kit's ground helper must measure the palette again: backgrounds.js sets <html data-mode> and the
 * grounds' strengths (--g-k and the rest) once at load, from the page's light or dark palette, and a stale
 * value would draw the grounds for the other theme (a contrast risk). It exposes
 * window.tasteBackgrounds.detect() for this; it is present only on landing pages (Home, About).
 */
export type Theme = 'light' | 'dark';

interface Env {
  root: HTMLElement;
  prefersDark: () => boolean;
  storage?: Pick<Storage, 'setItem'>;
  tasteBackgrounds?: { detect?: () => void };
}

export const isDark = ({ root, prefersDark }: Env): boolean =>
  root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && prefersDark());

/** Re-measure the kit's grounds for the theme now showing (a no-op where backgrounds.js is not loaded). */
export function remeasureGrounds(env: Env): void {
  try {
    env.tasteBackgrounds?.detect?.();
  } catch {
    /* a failed measure leaves the grounds as they were; the page still works */
  }
}

/** The click: flip the theme, store the choice inside try/catch, re-measure the grounds. Returns the new theme. */
export function toggleTheme(env: Env): Theme {
  const next: Theme = isDark(env) ? 'light' : 'dark';
  env.root.dataset.theme = next;
  try {
    env.storage?.setItem('theme', next);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
  remeasureGrounds(env);
  return next;
}
