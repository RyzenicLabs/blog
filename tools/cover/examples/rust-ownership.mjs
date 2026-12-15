// The demo cover, made with the kit: `node tools/cover/examples/rust-ownership.mjs` writes
// rust-ownership.svg beside this file; `npm run cover -- render tools/cover/examples/rust-ownership.svg`
// previews and checks it. The scene: one crab hands a boxed value to another (a move), the Rust
// logo is the badge, and a dashed ghost marks the place the value left.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { icon } from '../assets.mjs';
import { frame, mix, sketch } from '../frame.mjs';

const fr = frame();
const P = fr.palette;
const blueSoft = mix(P.accent, P.panel, 0.55);
const bluePale = mix(P.accent, P.panel, 0.8);
const at = (x, y, s, scaleX = 1) =>
  `transform="translate(${x} ${y})${scaleX === -1 ? ` translate(${s} 0) scale(-1 1)` : ''}"`;

// Blueprint grid, the same as the fallback covers, so both kinds read as one family.
let grid = '';
for (let x = 48; x < 1600; x += 64) grid += `M${x} 0V900`;
for (let y = 36; y < 900; y += 64) grid += `M0 ${y}H1600`;

const parts = [
  `<path d="${grid}" stroke="${P.line}" stroke-width="2" fill="none"/>`,

  // A big soft blue stage behind the scene, and the floor the crabs stand on.
  `<circle cx="800" cy="560" r="470" fill="${bluePale}"/>`,
  `<circle cx="800" cy="560" r="470" fill="none" stroke="${P.ink}" stroke-width="6" stroke-dasharray="3 22" stroke-linecap="round"/>`,
  `<ellipse cx="420" cy="676" rx="190" ry="26" fill="${P.ink}" opacity="0.16"/>`,
  `<ellipse cx="1180" cy="676" rx="190" ry="26" fill="${P.ink}" opacity="0.16"/>`,

  // The move: a hand-drawn arc from the first crab to the second, with an arrow.
  sketch('curve', [[[510, 330], [640, 240], [800, 210], [960, 250], [1100, 400]]], { stroke: P.ink, strokeWidth: 9, roughness: 0.9 }),
  `<path d="M1060 392L1106 408L1104 358" fill="none" stroke="${P.ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,

  // The ghost: where the value used to be, a dashed outline.
  `<rect x="352" y="262" width="140" height="140" rx="18" fill="${P.panel}" stroke="${P.accent}" stroke-width="7" stroke-dasharray="4 18" stroke-linecap="round" transform="rotate(-6 422 332)"/>`,

  // The two crabs (the second faces the first), and the boxed value mid-air at the top of the arc.
  `<g ${at(255, 365, 330)} filter="url(#sticker)">${icon('fluent-emoji-flat:crab', 330)}</g>`,
  `<g ${at(1015, 365, 330, -1)} filter="url(#sticker)">${icon('fluent-emoji-flat:crab', 330)}</g>`,
  `<g transform="translate(800 214) rotate(-10)"><g transform="translate(-100 -100)" filter="url(#sticker)">${icon('fluent-emoji-flat:package', 200)}</g></g>`,
  // Motion ticks behind the box.
  `<path d="M650 176l-40 -10M636 222l-44 0" stroke="${P.ink}" stroke-width="9" stroke-linecap="round"/>`,

  // Name tags under the crabs: a gave its value away (dashed), b owns it now (blue).
  `<rect x="360" y="722" width="120" height="76" rx="12" fill="${P.panel}" stroke="${P.muted}" stroke-width="6" stroke-dasharray="4 14" stroke-linecap="round"/>`,
  `<text x="420" y="774" text-anchor="middle" font-family="IBM Plex Mono" font-size="40" fill="${P.muted}">a</text>`,
  `<path d="M396 760h48" stroke="${P.muted}" stroke-width="5" stroke-linecap="round"/>`,
  `<g filter="url(#shadow)"><rect x="1120" y="722" width="120" height="76" rx="12" fill="${P.accent}" stroke="${P.ink}" stroke-width="6"/></g>`,
  `<text x="1180" y="774" text-anchor="middle" font-family="IBM Plex Mono" font-size="40" fill="${P.accentInk}">b</text>`,

  // The Rust badge, top left: the logo on a paper disc with an ink ring and a blue rim.
  `<g filter="url(#shadow)"><circle cx="232" cy="196" r="112" fill="${P.panel}" stroke="${P.ink}" stroke-width="8"/></g>`,
  `<circle cx="232" cy="196" r="94" fill="none" stroke="${P.accent}" stroke-width="8"/>`,
  `<g transform="translate(160 124)">${icon('logos:rust', 144)}</g>`,

  // A code chip, top right: what the move looks like in source; the arc is labelled move.
  `<g filter="url(#shadow)"><rect x="1172" y="120" width="310" height="92" rx="12" fill="${P.ink}"/></g>`,
  `<text x="1200" y="180" font-family="IBM Plex Mono" font-size="38" fill="${P.panel}">let b = a;</text>`,
  `<rect x="723" y="336" width="154" height="64" rx="12" fill="${blueSoft}" stroke="${P.ink}" stroke-width="6"/>`,
  `<text x="800" y="380" text-anchor="middle" font-family="IBM Plex Mono" font-size="32" fill="${P.ink}">move</text>`,

  // Sparkles.
  `<path d="M1010 120q8 34 42 42q-34 8 -42 42q-8 -34 -42 -42q34 -8 42 -42z" fill="${P.accent}"/>`,
  `<path d="M1480 520q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.ink}"/>`,
  `<path d="M140 560q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.accent}"/>`,
  `<circle cx="560" cy="120" r="12" fill="${blueSoft}"/>`,
];

const out = fileURLToPath(new URL('./rust-ownership.svg', import.meta.url));
writeFileSync(out, fr.wrap(parts.join('\n')) + '\n');
console.log(`wrote ${out}`);
