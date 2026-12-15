// Cover for src/content/articles/peek-lock-message-processing.
// Design philosophy: a calm blueprint assembly line with one moment of suspense. Envelopes ride a
// conveyor in a row; one has been lifted out of line and sits under a padlock while a stopwatch
// counts its lease down, and a dashed arc shows the way back to its empty slot (redelivery).
// Shape language: our own flat envelopes, belt and rollers in token fills with thick ink outlines and
// hard offset shadows; the stopwatch and the Azure badge are stickers, the padlock is ours. Focal object: the
// lifted, locked envelope at the centre of the pale stage, in the upper 60% of the frame.
//   node tools/cover/examples/peek-lock-message-processing.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { icon } from '../assets.mjs';
import { frame, mix, sketch } from '../frame.mjs';

const fr = frame();
const P = fr.palette;
const blueSoft = mix(P.accent, P.panel, 0.55);
const bluePale = mix(P.accent, P.panel, 0.8);

let grid = '';
for (let x = 48; x < 1600; x += 64) grid += `M${x} 0V900`;
for (let y = 36; y < 900; y += 64) grid += `M0 ${y}H1600`;

/** An envelope centred on (cx, cy), w wide; `fill` for the body, a flap and an ink outline. */
function envelope(cx, cy, w, { fill = P.panel, flap = mix(P.line, P.panel, 0.3), rot = 0, shadow = true } = {}) {
  const h = Math.round(w * 0.66);
  const x = -w / 2;
  const y = -h / 2;
  const sw = Math.max(5, Math.round(w / 26));
  const body = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.06}" fill="${fill}" stroke="${P.ink}" stroke-width="${sw}"/>`;
  const fl = `<path d="M${x + sw} ${y + sw}L0 ${y + h * 0.58}L${-x - sw} ${y + sw}Z" fill="${flap}" stroke="${P.ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  const shade = shadow ? `<rect x="${x + 10}" y="${y + 12}" width="${w}" height="${h}" rx="${w * 0.06}" fill="${P.ink}"/>` : '';
  return `<g transform="translate(${cx} ${cy}) rotate(${rot})">${shade}${body}${fl}</g>`;
}

/** Our own padlock (the emoji padlock has a violet keyhole): blueprint body, ink shackle, paper keyhole. */
function padlock(cx, cy, w) {
  const h = w * 0.78;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const r = w * 0.3;
  return [
    `<path d="M${cx - r} ${y + 6}V${y - r * 0.55}a${r} ${r} 0 0 1 ${2 * r} 0V${y + 6}" fill="none" stroke="${P.ink}" stroke-width="${w * 0.14}" stroke-linecap="round"/>`,
    `<rect x="${x + 10}" y="${y + 12}" width="${w}" height="${h}" rx="${w * 0.12}" fill="${P.ink}"/>`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.12}" fill="${P.accent}" stroke="${P.ink}" stroke-width="8"/>`,
    `<circle cx="${cx}" cy="${cy - h * 0.08}" r="${w * 0.1}" fill="${P.panel}"/>`,
    `<path d="M${cx} ${cy - h * 0.05}V${cy + h * 0.24}" stroke="${P.panel}" stroke-width="${w * 0.09}" stroke-linecap="round"/>`,
  ].join('');
}

const beltY = 650;
const parts = [
  `<path d="${grid}" stroke="${P.line}" stroke-width="2" fill="none"/>`,

  // The stage.
  `<circle cx="800" cy="500" r="430" fill="${bluePale}"/>`,
  `<circle cx="800" cy="500" r="430" fill="none" stroke="${P.ink}" stroke-width="6" stroke-dasharray="3 22" stroke-linecap="round"/>`,

  // The conveyor: a belt with rollers, running across the stage.
  `<rect x="150" y="${beltY + 12}" width="1300" height="78" rx="39" fill="${P.ink}"/>`,
  `<rect x="140" y="${beltY}" width="1300" height="78" rx="39" fill="${P.surface}" stroke="${P.ink}" stroke-width="8"/>`,
  ...[200, 400, 600, 800, 1000, 1200, 1380].map(
    (x) => `<circle cx="${x}" cy="${beltY + 39}" r="22" fill="${P.panel}" stroke="${P.ink}" stroke-width="6"/><circle cx="${x}" cy="${beltY + 39}" r="5" fill="${P.ink}"/>`,
  ),

  // Envelopes in line on the belt, with the empty slot of the lifted one (dashed ghost).
  envelope(290, beltY - 62, 170),
  envelope(530, beltY - 62, 170, { fill: blueSoft }),
  `<rect x="715" y="${beltY - 118}" width="170" height="112" rx="10" fill="none" stroke="${P.accent}" stroke-width="7" stroke-dasharray="4 18" stroke-linecap="round"/>`,
  envelope(1070, beltY - 62, 170),
  envelope(1310, beltY - 62, 170, { fill: blueSoft }),

  // Redelivery: a hand-drawn arc from the lifted envelope back down to its slot.
  sketch('curve', [[[640, 300], [560, 380], [600, 470], [720, 520]]], { stroke: P.ink, strokeWidth: 9, roughness: 0.9 }),
  `<path d="M686 536L726 522L700 488" fill="none" stroke="${P.ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,

  // The focal envelope, lifted and tilted, with the padlock on it and the stopwatch above.
  envelope(800, 300, 300, { fill: P.accentInk, rot: -6 }),
  padlock(925, 395, 150),
  `<g transform="translate(948 96)" filter="url(#sticker)">${icon('fluent-emoji-flat:stopwatch', 170)}</g>`,
  // Tick marks around the stopwatch: the lease is running.
  `<path d="M1150 120l30 -18M1162 176h36M1150 232l30 18" stroke="${P.ink}" stroke-width="9" stroke-linecap="round"/>`,

  // The badge, top left: Azure on a paper disc (the article's running example is Azure Service Bus).
  `<g filter="url(#shadow)"><circle cx="232" cy="196" r="112" fill="${P.panel}" stroke="${P.ink}" stroke-width="8"/></g>`,
  `<circle cx="232" cy="196" r="94" fill="none" stroke="${P.accent}" stroke-width="8"/>`,
  `<g transform="translate(164 143)">${icon('logos:azure-icon', 136)}</g>`,

  // Code chip, top right: the lease in one line.
  `<g filter="url(#shadow)"><rect x="1206" y="300" width="276" height="92" rx="12" fill="${P.ink}"/></g>`,
  `<text x="1234" y="360" font-family="IBM Plex Mono" font-size="38" fill="${P.panel}">lock 60s</text>`,

  // Sparkles.
  `<path d="M480 110q8 34 42 42q-34 8 -42 42q-8 -34 -42 -42q34 -8 42 -42z" fill="${P.accent}"/>`,
  `<path d="M1480 520q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.ink}"/>`,
  `<path d="M140 470q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.accent}"/>`,
  `<circle cx="1110" cy="460" r="12" fill="${blueSoft}"/>`,
];

const out = fileURLToPath(new URL('../../../src/content/articles/peek-lock-message-processing/cover.svg', import.meta.url));
writeFileSync(out, fr.wrap(parts.join('\n')) + '\n');
console.log(`wrote ${out}`);
