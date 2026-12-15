/**
 * The dealt D2 theme: every D2 colour code mapped to a value from `tokens` (src/design/tokens.ts).
 *
 * Keys are the ones `@terrastruct/d2` 0.3 accepts in `themeOverrides` / `darkThemeOverrides`
 * (its index.d.ts `ThemeOverrides`; the README does not list them): n1–n7, b1–b6, aa2, aa4, aa5,
 * ab4, ab5. There is no aa3. In D2's palette (d2themes.go) N1 is the darkest neutral and N7 the
 * lightest (the diagram background); B1–B6 are the base colours, darkest to lightest (B1/B2 strokes
 * and connections, B4–B6 container and shape fills); AA* and AB* are the alternative fills
 * (sequence-diagram notes and groups, class and table headers).
 *
 * Diagrams sit on the light panel in both site themes (spec §5, DESIGN-DEAL "--p-panel"), so the
 * dark overrides use the same light-ground roles: a dark-coloured diagram on the light panel would
 * be wrong. They are built from `tokens.dark.panel` (equal to the light panel) and the light set's
 * inks, so if the dark panel ever changes, this is the one place to revisit.
 */

/**
 * The D2 colour roles for one palette.
 * @param {Record<string, string>} p token palette the roles come from
 * @param {string} panel the background colour the diagram sits on (N7)
 */
function roles(p, panel) {
  return {
    // Neutrals, darkest to lightest. N1 is primary text, N2 secondary text, N7 the background.
    n1: p.ink,
    n2: p.muted,
    n3: p.muted,
    n4: p.line,
    n5: p.surface,
    n6: p.bg,
    n7: panel,
    // Base colours: blueprint strokes, stone container fills, white shape fills.
    b1: p.accent,
    b2: p.accent,
    b3: p.line,
    b4: p.bg,
    b5: panel,
    b6: p.accentInk,
    // Alternatives.
    aa2: p.accent,
    aa4: p.bg,
    aa5: panel,
    ab4: p.surface,
    ab5: p.bg,
  };
}

/**
 * @param {typeof import('../../src/design/tokens.ts').tokens} t
 * @returns {{ themeOverrides: Record<string, string>, darkThemeOverrides: Record<string, string> }}
 */
export function d2Theme(t) {
  return {
    themeOverrides: roles(t.light, t.light.panel),
    darkThemeOverrides: roles(t.light, t.dark.panel),
  };
}
