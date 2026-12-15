// Cover for src/content/articles/http-client-lifetimes-dotnet.
// Design philosophy: the handler as a power strip. One long-lived strip sits in the middle of the pale
// stage with a row of plugs in it, each cable running off to the same far-away host (a globe). The
// story is renewal, not churn: the strip stays, while one plug has been lifted out to be swapped for a
// fresh one (an empty socket, sparkles on the new plug). Shape language: our own flat
// strip, plugs and cables in token fills with thick ink outlines and hard offset shadows; the globe is
// a sticker. The badge is the real .NET mark, unmodified, on the paper disc; everything else stays in
// tokens. Focal object: the strip and its plugs, in the upper 60%.
//   node tools/cover/examples/http-client-lifetimes-dotnet.mjs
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

/** A plug whose body is centred on cx with its top at `top`; prongs hang below the body. */
function plug(cx, top, { fill = P.panel, rot = 0, prongs = 34 } = {}) {
  const w = 96;
  const h = 104;
  const x = -w / 2;
  return `<g transform="translate(${cx} ${top}) rotate(${rot})">
<path d="M-22 ${h - 4}v${prongs}M22 ${h - 4}v${prongs}" stroke="${P.ink}" stroke-width="14" stroke-linecap="round"/>
<rect x="${x + 9}" y="11" width="${w}" height="${h}" rx="18" fill="${P.ink}"/>
<rect x="${x}" y="0" width="${w}" height="${h}" rx="18" fill="${fill}" stroke="${P.ink}" stroke-width="8"/>
<path d="M${x + 18} 30H${-x - 18}M${x + 18} 52H${-x - 18}" stroke="${P.ink}" stroke-width="6" stroke-linecap="round" opacity="0.35"/>
<rect x="-18" y="-26" width="36" height="30" rx="6" fill="${P.ink}"/>
</g>`;
}

const strip = { x: 430, y: 470, w: 740, h: 120 };
const sockets = [540, 700, 860, 1020];
const plugTop = strip.y - 58;

const parts = [
  `<path d="${grid}" stroke="${P.line}" stroke-width="2" fill="none"/>`,

  // The stage.
  `<circle cx="800" cy="500" r="430" fill="${bluePale}"/>`,
  `<circle cx="800" cy="500" r="430" fill="none" stroke="${P.ink}" stroke-width="6" stroke-dasharray="3 22" stroke-linecap="round"/>`,

  // The strip's own cord, running out of the frame at the bottom left: it is there for the whole app's life.
  sketch('curve', [[[strip.x + 20, strip.y + 90], [330, 700], [420, 800], [250, 920]]], { stroke: P.ink, strokeWidth: 14, roughness: 0.6 }),

  // Cables from the plugs to the host, drawn first so the plugs sit on top of them.
  ...sockets.slice(0, 3).map((x, i) =>
    sketch('curve', [[[x, plugTop - 22], [x, 330], [800 + (i - 1) * 40, 290], [800 + (i - 1) * 30, 212]]], {
      stroke: P.ink,
      strokeWidth: 9,
      roughness: 0.4,
    }),
  ),

  // The strip: the handler with its pool of sockets.
  `<rect x="${strip.x + 12}" y="${strip.y + 14}" width="${strip.w}" height="${strip.h}" rx="34" fill="${P.ink}"/>`,
  `<rect x="${strip.x}" y="${strip.y}" width="${strip.w}" height="${strip.h}" rx="34" fill="${P.accent}" stroke="${P.ink}" stroke-width="8"/>`,
  ...sockets.map(
    (x) =>
      `<rect x="${x - 52}" y="${strip.y + 22}" width="104" height="76" rx="18" fill="${P.panel}" stroke="${P.ink}" stroke-width="6"/>` +
      `<path d="M${x - 22} ${strip.y + 46}v28M${x + 22} ${strip.y + 46}v28" stroke="${P.ink}" stroke-width="10" stroke-linecap="round"/>`,
  ),
  // Power light.
  `<circle cx="${strip.x + strip.w - 40}" cy="${strip.y + 60}" r="12" fill="${P.panel}" stroke="${P.ink}" stroke-width="5"/>`,

  // Three plugs in, the fourth socket is empty (the old plug was retired) and the fresh one is on its way in.
  plug(sockets[0], plugTop, { prongs: 0 }),
  plug(sockets[1], plugTop, { fill: blueSoft, prongs: 0 }),
  plug(sockets[2], plugTop, { prongs: 0 }),
  plug(1110, 190, { fill: P.accentInk, rot: 14, prongs: 30 }),
  sketch('curve', [[[1180, 360], [1150, 420], [1090, 440], [1060, 420]]], { stroke: P.accent, strokeWidth: 9, roughness: 0.5 }),
  `<path d="M1082 400l-24 20l26 14" fill="none" stroke="${P.accent}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,

  // The host every cable reaches: one globe, top centre.
  `<g transform="translate(725 58)" filter="url(#sticker)">${icon('fluent-emoji-flat:globe-with-meridians', 150)}</g>`,

  // The badge, top left: the .NET logo on the paper disc.
  `<g filter="url(#shadow)"><circle cx="232" cy="196" r="112" fill="${P.panel}" stroke="${P.ink}" stroke-width="8"/></g>`,
  `<circle cx="232" cy="196" r="94" fill="none" stroke="${P.accent}" stroke-width="8"/>`,
  `<g transform="translate(176 140)">${icon('logos:dotnet', 112)}</g>`,

  // Code chip, right: the setting that keeps the strip and swaps the plugs.
  `<g filter="url(#shadow)"><rect x="1186" y="610" width="300" height="92" rx="12" fill="${P.ink}"/></g>`,
  `<text x="1336" y="670" text-anchor="middle" font-family="IBM Plex Mono" font-size="38" fill="${P.panel}">lifetime 2m</text>`,

  // Sparkles: on the fresh plug, and a couple in the field.
  `<path d="M1270 170q8 34 42 42q-34 8 -42 42q-8 -34 -42 -42q34 -8 42 -42z" fill="${P.accent}"/>`,
  `<path d="M500 250q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.ink}"/>`,
  `<path d="M1440 420q6 24 30 30q-24 6 -30 30q-6 -24 -30 -30q24 -6 30 -30z" fill="${P.accent}"/>`,
  `<circle cx="1000" cy="150" r="12" fill="${blueSoft}"/>`,
];

const out = fileURLToPath(new URL('../../../src/content/articles/http-client-lifetimes-dotnet/cover.svg', import.meta.url));
writeFileSync(out, fr.wrap(parts.join('\n')) + '\n');
console.log(`wrote ${out}`);
