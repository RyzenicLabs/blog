/**
 * The dealt design tokens (docs/DESIGN-DEAL.md), mirroring src/styles/system.css exactly:
 * `light` is the dealt :root block plus the blog's --p-line and --p-panel, `dark` the
 * data-theme="dark" block. test/tokens.test.ts enforces the match. Covers (Task 4) and the
 * D2 theme (Task 6) read colours only from here.
 */
export interface Palette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  line: string;
  panel: string;
}

export interface Fonts {
  heading: string;
  body: string;
  mono: string;
  /** Repo-relative path of the heading face's woff2 (weight 500, latin). */
  headingFile: string;
  /** Repo-relative path of the body face's woff2 (weight 400, latin). */
  bodyFile: string;
}

export const tokens: { light: Palette; dark: Palette; fonts: Fonts } = {
  light: {
    bg: '#dfdedb',
    surface: '#d3d2ce',
    ink: '#26251e',
    muted: '#5a5850',
    accent: '#2456d6',
    accentInk: '#ffffff',
    line: '#cbcac6',
    panel: '#efefed',
  },
  dark: {
    bg: '#26251e',
    surface: '#313029',
    ink: '#dfdedb',
    muted: '#9e9d99',
    accent: '#dfdedb',
    accentInk: '#26251e',
    line: '#3a3933',
    panel: '#efefed',
  },
  fonts: {
    heading: 'Red Hat Display',
    body: 'Red Hat Text',
    mono: 'IBM Plex Mono',
    headingFile: 'public/fonts/red-hat-display-latin-500-normal.woff2',
    bodyFile: 'public/fonts/red-hat-text-latin-400-normal.woff2',
  },
};
