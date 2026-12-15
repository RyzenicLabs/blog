// Cover for src/content/articles/tls-sni-explained.
// Design philosophy: a first meeting at the door. Two cartoony machines, a client and a server, step
// in from either side of the pale stage and shake hands; before anything else is said, the client
// holds up a name tag with the site it wants (that is SNI: the name goes first, in the hello). The
// server has a row of rooms behind it (many sites, one address), and one room is lit to show which
// certificate it picks. Shape language: our own flat machines with simple faces, token fills, thick
// ink outlines and hard offset shadows; the handshake and the key badge are stickers. The name tag is
// the code chip of this cover. Focal object: the handshake and the tag, in the upper 60% of the frame.
//   node tools/cover/examples/tls-sni-explained.mjs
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

/** A machine: a tower with a face on a screen and drive slots under it. (x, y) is the top left. */
function machine(x, y, w, h, { fill, screen = P.panel, look = 1 } = {}) {
  const sx = x + 24;
  const sy = y + 26;
  const sw = w - 48;
  const sh = h * 0.36;
  const ex = sx + sw / 2 + look * 10;
  const ey = sy + sh * 0.45;
  const slots = [0, 1, 2]
    .map((i) => {
      const yy = sy + sh + 34 + i * 40;
      return `<rect x="${sx}" y="${yy}" width="${sw}" height="22" rx="11" fill="${P.panel}" stroke="${P.ink}" stroke-width="5"/>` +
        `<circle cx="${sx + sw - 20}" cy="${yy + 11}" r="5" fill="${i === 0 ? P.accent : P.ink}"/>`;
    })
    .join('');
  return [
    `<rect x="${x + 12}" y="${y + 14}" width="${w}" height="${h}" rx="26" fill="${P.ink}"/>`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="26" fill="${fill}" stroke="${P.ink}" stroke-width="8"/>`,
    `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="16" fill="${screen}" stroke="${P.ink}" stroke-width="6"/>`,
    `<circle cx="${ex - 26}" cy="${ey}" r="9" fill="${P.ink}"/><circle cx="${ex + 26}" cy="${ey}" r="9" fill="${P.ink}"/>`,
    `<path d="M${ex - 22} ${ey + 24}q22 18 44 0" fill="none" stroke="${P.ink}" stroke-width="7" stroke-linecap="round"/>`,
    slots,
  ].join('');
}

const parts = [
  `<path d="${grid}" stroke="${P.line}" stroke-width="2" fill="none"/>`,

  // The stage.
  `<circle cx="800" cy="500" r="430" fill="${bluePale}"/>`,
  `<circle cx="800" cy="500" r="430" fill="none" stroke="${P.ink}" stroke-width="6" stroke-dasharray="3 22" stroke-linecap="round"/>`,

  // Behind the server: its row of rooms (many sites on one address), one lit.
  ...[0, 1, 2].map((i) => {
    const x = 1300 + i * 68;
    const lit = i === 1;
    return `<rect x="${x + 8}" y="${508}" width="54" height="180" rx="12" fill="${P.ink}"/>` +
      `<rect x="${x}" y="${498}" width="54" height="180" rx="12" fill="${lit ? P.accent : P.surface}" stroke="${P.ink}" stroke-width="6"/>` +
      `<rect x="${x + 12}" y="${518}" width="30" height="40" rx="6" fill="${lit ? P.panel : bluePale}" stroke="${P.ink}" stroke-width="4"/>`;
  }),

  // The two machines: the client on the left, the server on the right.
  machine(380, 300, 210, 380, { fill: blueSoft, look: 1 }),
  machine(1040, 220, 230, 460, { fill: P.accent, look: -1 }),

  // Arms reaching to the middle, and the handshake where they meet.
  sketch('curve', [[[590, 440], [640, 430], [670, 370], [712, 340]]], { stroke: P.ink, strokeWidth: 14, roughness: 0.5 }),
  sketch('curve', [[[1040, 400], [980, 400], [940, 360], [888, 340]]], { stroke: P.ink, strokeWidth: 14, roughness: 0.5 }),
  `<g transform="translate(700 236)" filter="url(#sticker)">${icon('fluent-emoji-flat:handshake', 200)}</g>`,

  // The name tag the client holds up: a hanging tag with the site's name on it.
  sketch('line', [640, 432, 660, 498], { stroke: P.ink, strokeWidth: 6, roughness: 0.4 }),
  `<g filter="url(#shadow)"><path d="M560 500H1000a14 14 0 0 1 14 14V590a14 14 0 0 1 -14 14H560L520 552Z" fill="${P.panel}" stroke="${P.ink}" stroke-width="8" stroke-linejoin="round"/></g>`,
  `<circle cx="556" cy="552" r="10" fill="${bluePale}" stroke="${P.ink}" stroke-width="5"/>`,
  `<text x="790" y="566" text-anchor="middle" font-family="IBM Plex Mono" font-size="40" fill="${P.ink}">shop.example.com</text>`,

  // The badge, top left: a key on the paper disc (TLS).
  `<g filter="url(#shadow)"><circle cx="232" cy="196" r="112" fill="${P.panel}" stroke="${P.ink}" stroke-width="8"/></g>`,
  `<circle cx="232" cy="196" r="94" fill="none" stroke="${P.accent}" stroke-width="8"/>`,
  `<g transform="translate(172 136)">${icon('fluent-emoji-flat:key', 120)}</g>`,

  // Little hello marks over the handshake.
  `<path d="M760 190l-14 -32M800 180v-36M840 190l14 -32" stroke="${P.ink}" stroke-width="9" stroke-linecap="round"/>`,

  // Sparkles.
  `<path d="M1420 150q8 34 42 42q-34 8 -42 42q-8 -34 -42 -42q34 -8 42 -42z" fill="${P.accent}"/>`,
  `<path d="M200 560q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.ink}"/>`,
  `<path d="M560 150q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.accent}"/>`,
  `<circle cx="1000" cy="160" r="12" fill="${blueSoft}"/>`,
];

const out = fileURLToPath(new URL('../../../src/content/articles/tls-sni-explained/cover.svg', import.meta.url));
writeFileSync(out, fr.wrap(parts.join('\n')) + '\n');
console.log(`wrote ${out}`);
