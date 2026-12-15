import { tokens } from '../design/tokens.ts';
import type { Motif } from '../motifs.ts';
import type { TopicId } from '../topics.ts';
import { fnv1a, mulberry32 } from './prng.ts';

/** The motif a topic's fallback cover uses when the article names none. */
export const TOPIC_MOTIF: Record<TopicId, Motif> = {
  networking: 'flow',
  security: 'layers',
  databases: 'grid',
  'distributed-systems': 'network',
  'api-design': 'handshake',
  frontend: 'layers',
  mobile: 'grid',
  testing: 'tree',
  devops: 'queue',
  'operating-systems': 'queue',
  'software-design': 'tree',
  'ai-engineering': 'network',
  'developer-tooling': 'flow',
};

const W = 1600;
const H = 900;
const P = tokens.light;

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Mix two token colours (t = 0 gives a, 1 gives b), so tints stay inside the token hues. */
const mix = (a: string, b: string, t: number) => {
  const A = rgb(a);
  const B = rgb(b);
  return `#${A.map((v, i) => hex(v + (B[i] - v) * t)).join('')}`;
};

const C = {
  ground: P.bg,
  grid: P.line,
  ink: P.ink,
  paper: P.panel,
  stone: P.surface,
  blue: P.accent,
  blueSoft: mix(P.accent, P.panel, 0.55),
  bluePale: mix(P.accent, P.panel, 0.8),
  muted: P.muted,
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** A finite number, short. */
const f = (v: number) => {
  if (!Number.isFinite(v)) throw new Error('fallback cover: non-finite coordinate');
  return String(Math.round(v * 10) / 10);
};

type Rng = () => number;
interface Kit {
  rnd: Rng;
  between(a: number, b: number): number;
  int(a: number, b: number): number;
  pick<T>(xs: readonly T[]): T;
}
const kit = (rnd: Rng): Kit => ({
  rnd,
  between: (a, b) => a + (b - a) * rnd(),
  int: (a, b) => Math.floor(a + (b - a + 1) * rnd()),
  pick: (xs) => xs[Math.floor(rnd() * xs.length)],
});

// --- shapes: ink outline, an offset ink shadow, sharp-ish corners (the deal's "sharp" radius, scaled) ---
const SHADOW = 12;
const STROKE = 8;

function block(x: number, y: number, w: number, h: number, fill: string, rx = 14): string {
  return (
    `<rect x="${f(x + SHADOW)}" y="${f(y + SHADOW)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${C.ink}"/>` +
    `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}" stroke="${C.ink}" stroke-width="${STROKE}"/>`
  );
}

function disc(cx: number, cy: number, r: number, fill: string): string {
  return (
    `<circle cx="${f(cx + SHADOW * 0.8)}" cy="${f(cy + SHADOW * 0.8)}" r="${f(r)}" fill="${C.ink}"/>` +
    `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" stroke="${C.ink}" stroke-width="${STROKE}"/>`
  );
}

/** Lines inside a block, like text or rows on a card. */
function rows(x: number, y: number, w: number, n: number, color: string, gap = 26): string {
  let d = '';
  for (let i = 0; i < n; i++) d += `M${f(x)} ${f(y + i * gap)}h${f(i === n - 1 ? w * 0.6 : w)}`;
  return `<path d="${d}" stroke="${color}" stroke-width="10" stroke-linecap="round" fill="none"/>`;
}

function arrowHead(x: number, y: number, angle: number, color = C.ink, size = 22): string {
  const a = angle;
  const p = (da: number, len: number) => `${f(x + Math.cos(a + da) * len)} ${f(y + Math.sin(a + da) * len)}`;
  return `<path d="M${p(Math.PI - 0.5, size)}L${f(x)} ${f(y)}L${p(Math.PI + 0.5, size)}" fill="none" stroke="${color}" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** A cubic connector from (x1,y1) to (x2,y2), leaving and arriving horizontally, with an arrow. */
function connector(x1: number, y1: number, x2: number, y2: number, color = C.ink, dashed = false): string {
  const mx = (x1 + x2) / 2;
  const dash = dashed ? ` stroke-dasharray="2 18"` : '';
  return (
    `<path d="M${f(x1)} ${f(y1)}C${f(mx)} ${f(y1)} ${f(mx)} ${f(y2)} ${f(x2)} ${f(y2)}" fill="none" stroke="${color}" stroke-width="${STROKE}" stroke-linecap="round"${dash}/>` +
    arrowHead(x2, y2, 0, color)
  );
}

function sparkle(cx: number, cy: number, r: number, fill: string): string {
  const k = r * 0.28;
  return `<path d="M${f(cx)} ${f(cy - r)}Q${f(cx + k)} ${f(cy - k)} ${f(cx + r)} ${f(cy)}Q${f(cx + k)} ${f(cy + k)} ${f(cx)} ${f(cy + r)}Q${f(cx - k)} ${f(cy + k)} ${f(cx - r)} ${f(cy)}Q${f(cx - k)} ${f(cy - k)} ${f(cx)} ${f(cy - r)}Z" fill="${fill}"/>`;
}

/** The blueprint grid on the ground. */
function groundGrid(): string {
  let d = '';
  for (let x = 48; x < W; x += 64) d += `M${x} 0V${H}`;
  for (let y = 36; y < H; y += 64) d += `M0 ${y}H${W}`;
  return `<path d="${d}" stroke="${C.grid}" stroke-width="2" fill="none"/>`;
}

/** A few sparkles and dots in free corners, seeded. */
function confetti(k: Kit, spots: Array<[number, number]>): string {
  return spots
    .map(([x, y], i) =>
      i % 2 === 0
        ? sparkle(x + k.between(-20, 20), y + k.between(-20, 20), k.between(22, 34), k.pick([C.blue, C.ink]))
        : `<circle cx="${f(x + k.between(-20, 20))}" cy="${f(y + k.between(-20, 20))}" r="${f(k.between(9, 13))}" fill="${k.pick([C.blue, C.blueSoft])}"/>`,
    )
    .join('');
}

// --- motifs: each draws inside the safe zone (96..1504 × 72..828) ---

function flow(k: Kit): string {
  const n = k.int(3, 4);
  const w = n === 3 ? 300 : 240;
  const gap = (1408 - n * w) / (n - 1);
  const hot = k.int(0, n - 1);
  let out = '';
  const ys: number[] = [];
  for (let i = 0; i < n; i++) ys.push(k.between(250, 430));
  for (let i = 0; i < n - 1; i++) {
    const x1 = 96 + i * (w + gap) + w + 10;
    const x2 = 96 + (i + 1) * (w + gap) - 22;
    out += connector(x1, ys[i] + 110, x2, ys[i + 1] + 110, C.ink);
    const t = k.between(0.35, 0.65);
    out += disc(x1 + (x2 - x1) * t, ys[i] + 110 + (ys[i + 1] - ys[i]) * (t * t * (3 - 2 * t)), 18, C.blue);
  }
  for (let i = 0; i < n; i++) {
    const x = 96 + i * (w + gap);
    const fill = i === hot ? C.blue : C.paper;
    out += block(x, ys[i], w, 220, fill);
    out += rows(x + 40, ys[i] + 70, w - 80, 3, i === hot ? C.bluePale : C.blueSoft, 40);
  }
  return out + confetti(k, [[200, 150], [1420, 760], [760, 780]]);
}

function layers(k: Kit): string {
  const n = k.int(3, 5);
  const cx = k.between(760, 840);
  const w = 760;
  const depth = 200;
  const step = n === 5 ? 92 : n === 4 ? 112 : 136;
  const top = 450 - ((n - 1) * step) / 2 - depth / 2 + 120;
  const hot = k.int(0, n - 1);
  const slab = (y: number, fill: string, side: string) => {
    const l = cx - w / 2;
    const r = cx + w / 2;
    const face = `M${f(l)} ${f(y)}L${f(cx)} ${f(y - depth / 2)}L${f(r)} ${f(y)}L${f(cx)} ${f(y + depth / 2)}Z`;
    const edge = 36;
    const side1 = `M${f(l)} ${f(y)}L${f(cx)} ${f(y + depth / 2)}L${f(cx)} ${f(y + depth / 2 + edge)}L${f(l)} ${f(y + edge)}Z`;
    const side2 = `M${f(r)} ${f(y)}L${f(cx)} ${f(y + depth / 2)}L${f(cx)} ${f(y + depth / 2 + edge)}L${f(r)} ${f(y + edge)}Z`;
    return (
      `<path d="${side1}" fill="${side}" stroke="${C.ink}" stroke-width="${STROKE}" stroke-linejoin="round"/>` +
      `<path d="${side2}" fill="${C.ink}" stroke="${C.ink}" stroke-width="${STROKE}" stroke-linejoin="round"/>` +
      `<path d="${face}" fill="${fill}" stroke="${C.ink}" stroke-width="${STROKE}" stroke-linejoin="round"/>`
    );
  };
  let out = '';
  for (let i = n - 1; i >= 0; i--) {
    const y = top + i * step;
    const fill = i === hot ? C.blue : i % 2 ? C.paper : C.bluePale;
    out += slab(y, fill, i === hot ? C.blueSoft : C.stone);
  }
  // a little lift arrow beside the stack
  const ax = cx + w / 2 + 90;
  out += `<path d="M${f(ax)} ${f(top + (n - 1) * step + 40)}V${f(top - 20)}" stroke="${C.ink}" stroke-width="${STROKE}" stroke-linecap="round" stroke-dasharray="2 18" fill="none"/>`;
  out += arrowHead(ax, top - 26, -Math.PI / 2);
  return out + confetti(k, [[220, 170], [1380, 180], [240, 740]]);
}

function network(k: Kit): string {
  const pts: Array<[number, number]> = [];
  const cols = 5;
  const rowsN = 3;
  for (let r = 0; r < rowsN; r++)
    for (let c = 0; c < cols; c++) {
      if (k.rnd() < 0.18) continue;
      pts.push([250 + c * 275 + k.between(-70, 70), 200 + r * 250 + k.between(-50, 50)]);
    }
  const hub = Math.floor(pts.length / 2);
  let edges = '';
  const seen = new Set<string>();
  pts.forEach((p, i) => {
    const near = pts
      .map((q, j) => ({ j, d: Math.hypot(q[0] - p[0], q[1] - p[1]) }))
      .filter((e) => e.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    for (const { j } of near) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges += `M${f(p[0])} ${f(p[1])}L${f(pts[j][0])} ${f(pts[j][1])}`;
    }
  });
  let spokes = '';
  pts.forEach((p, i) => {
    if (i !== hub && k.rnd() < 0.3) spokes += `M${f(pts[hub][0])} ${f(pts[hub][1])}L${f(p[0])} ${f(p[1])}`;
  });
  let out = `<path d="${edges}" stroke="${C.ink}" stroke-width="${STROKE}" stroke-linecap="round" fill="none"/>`;
  if (spokes) out += `<path d="${spokes}" stroke="${C.blue}" stroke-width="${STROKE}" stroke-linecap="round" stroke-dasharray="2 16" fill="none"/>`;
  pts.forEach((p, i) => {
    if (i === hub) {
      out += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="104" fill="none" stroke="${C.blueSoft}" stroke-width="${STROKE}" stroke-dasharray="4 16" stroke-linecap="round"/>`;
      out += disc(p[0], p[1], 66, C.blue);
      out += disc(p[0], p[1], 22, C.paper);
    } else out += disc(p[0], p[1], k.pick([30, 36, 42]), k.pick([C.paper, C.paper, C.bluePale, C.blueSoft]));
  });
  return out;
}

function handshake(k: Kit): string {
  const lx = 170;
  const rx = 1130;
  const w = 300;
  const top = k.between(150, 200);
  const h = 560;
  let out = block(lx, top, w, h, C.paper) + block(rx, top, w, h, C.paper);
  out += `<rect x="${lx}" y="${f(top)}" width="${w}" height="90" rx="14" fill="${C.blue}" stroke="${C.ink}" stroke-width="${STROKE}"/>`;
  out += `<rect x="${rx}" y="${f(top)}" width="${w}" height="90" rx="14" fill="${C.ink}" stroke="${C.ink}" stroke-width="${STROKE}"/>`;
  out += rows(lx + 50, top + 160, w - 100, 2, C.blueSoft, 40) + rows(rx + 50, top + 160, w - 100, 2, C.stone, 40);
  const n = k.int(3, 4);
  const x1 = lx + w + 40;
  const x2 = rx - 40;
  for (let i = 0; i < n; i++) {
    const y1 = top + 170 + i * 110;
    const y2 = y1 + 70;
    const ltr = i % 2 === 0;
    const [ax, bx] = ltr ? [x1, x2] : [x2, x1];
    const color = i === n - 1 ? C.blue : C.ink;
    out += `<path d="M${f(ax)} ${f(y1)}L${f(bx)} ${f(y2)}" stroke="${color}" stroke-width="${STROKE + 1}" stroke-linecap="round" fill="none"/>`;
    out += arrowHead(bx, y2, Math.atan2(y2 - y1, bx - ax), color, 26);
    out += `<circle cx="${f(ax)}" cy="${f(y1)}" r="9" fill="${color}"/>`;
  }
  return out + confetti(k, [[800, 130], [800, 790]]);
}

function queue(k: Kit): string {
  const n = k.int(4, 6);
  const gap = 32;
  const x0 = 130;
  const beltEnd = 1060;
  const size = Math.min(180, (beltEnd - x0 - (n - 1) * gap) / n);
  const y = k.between(300, 360);
  const beltY = y + size + 30;
  const beltW = beltEnd - x0 + 60;
  let out = `<rect x="${x0 - 30}" y="${f(beltY)}" width="${f(beltW)}" height="54" rx="27" fill="${C.ink}"/>`;
  for (let i = 0; i < Math.floor(beltW / 70); i++) out += `<circle cx="${f(x0 + i * 70)}" cy="${f(beltY + 27)}" r="12" fill="${C.muted}"/>`;
  const hot = n - 1;
  for (let i = 0; i < n; i++) {
    const lift = k.between(-6, 6);
    out += block(x0 + i * (size + gap), y + lift, size, size, i === hot ? C.blue : k.pick([C.paper, C.bluePale]), 12);
    out += `<path d="M${f(x0 + i * (size + gap) + 40)} ${f(y + lift + 40)}h${size - 80}" stroke="${i === hot ? C.paper : C.blueSoft}" stroke-width="10" stroke-linecap="round"/>`;
  }
  const endX = x0 + n * (size + gap) - gap;
  const wx = 1340;
  out += connector(endX + 24, y + size / 2, wx - 150, y + size / 2, C.ink);
  out += disc(wx, y + size / 2, 120, C.paper);
  // a gear-ish worker: teeth around a hub
  let teeth = '';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + k.between(0, 0.3);
    teeth += `M${f(wx + Math.cos(a) * 48)} ${f(y + size / 2 + Math.sin(a) * 48)}L${f(wx + Math.cos(a) * 78)} ${f(y + size / 2 + Math.sin(a) * 78)}`;
  }
  out += `<path d="${teeth}" stroke="${C.blue}" stroke-width="22" stroke-linecap="round"/>`;
  out += `<circle cx="${f(wx)}" cy="${f(y + size / 2)}" r="52" fill="${C.blue}" stroke="${C.ink}" stroke-width="${STROKE}"/><circle cx="${f(wx)}" cy="${f(y + size / 2)}" r="18" fill="${C.paper}" stroke="${C.ink}" stroke-width="${STROKE}"/>`;
  return out + confetti(k, [[230, 180], [1380, 760], [700, 170]]);
}

function tree(k: Kit): string {
  const rootX = k.between(720, 880);
  const rootY = 170;
  const kids = k.int(2, 3);
  const kidY = 420;
  const leafY = 670;
  const span = kids === 2 ? 760 : 1060;
  const nodeW = 200;
  const nodeH = 110;
  let lines = '';
  let shapes = '';
  const kidXs = Array.from({ length: kids }, (_, i) => 800 - span / 2 + (span * i) / (kids - 1));
  const hotKid = k.int(0, kids - 1);
  kidXs.forEach((kx, i) => {
    lines += `M${f(rootX)} ${f(rootY + nodeH)}V${f((rootY + nodeH + kidY) / 2)}H${f(kx)}V${f(kidY)}`;
    const leaves = k.int(1, kids === 3 ? 2 : 3);
    const lspan = leaves === 1 ? 0 : leaves === 2 ? 240 : 420;
    for (let j = 0; j < leaves; j++) {
      const lx = leaves === 1 ? kx : kx - lspan / 2 + (lspan * j) / (leaves - 1);
      lines += `M${f(kx)} ${f(kidY + nodeH)}V${f((kidY + nodeH + leafY) / 2)}H${f(lx)}V${f(leafY)}`;
      shapes += disc(lx, leafY + 44, 44, i === hotKid ? C.blue : k.pick([C.paper, C.bluePale]));
    }
    shapes += block(kx - nodeW / 2, kidY, nodeW, nodeH, i === hotKid ? C.bluePale : C.paper);
    shapes += rows(kx - nodeW / 2 + 40, kidY + 56, nodeW - 80, 1, i === hotKid ? C.blue : C.blueSoft);
  });
  shapes += block(rootX - nodeW / 2 - 30, rootY, nodeW + 60, nodeH, C.blue);
  shapes += rows(rootX - nodeW / 2 + 20, rootY + 56, nodeW - 40, 1, C.bluePale);
  return `<path d="${lines}" stroke="${C.ink}" stroke-width="${STROKE}" stroke-linejoin="round" fill="none"/>` + shapes + confetti(k, [[230, 190], [1370, 190]]);
}

function grid(k: Kit): string {
  const cols = k.int(7, 9);
  const rowsN = 5;
  const cell = 120;
  const gap = 16;
  const gw = cols * cell + (cols - 1) * gap;
  const gh = rowsN * cell + (rowsN - 1) * gap;
  const x0 = (W - gw) / 2;
  const y0 = (H - gh) / 2 + 10;
  let out = block(x0 - 36, y0 - 36, gw + 72, gh + 72, C.paper, 18);
  const hotR = k.int(1, rowsN - 2);
  for (let r = 0; r < rowsN; r++)
    for (let c = 0; c < cols; c++) {
      const v = k.rnd();
      const fill = r === hotR ? (c < k.int(3, cols) ? C.blue : C.blueSoft) : v < 0.25 ? C.bluePale : v < 0.35 ? C.blueSoft : C.ground;
      out += `<rect x="${f(x0 + c * (cell + gap))}" y="${f(y0 + r * (cell + gap))}" width="${cell}" height="${cell}" rx="10" fill="${fill}"/>`;
    }
  // a cursor frame on one cell of the hot row
  const hc = k.int(0, cols - 1);
  out += `<rect x="${f(x0 + hc * (cell + gap) - 12)}" y="${f(y0 + hotR * (cell + gap) - 12)}" width="${cell + 24}" height="${cell + 24}" rx="16" fill="none" stroke="${C.ink}" stroke-width="${STROKE + 2}"/>`;
  return out;
}

const DRAW: Record<Motif, (k: Kit) => string> = { flow, layers, network, handshake, queue, tree, grid };

/**
 * The seeded fallback cover for an article with no cover.svg: the stone ground, the blueprint
 * grid and one motif in the token palette. Seeded by mulberry32(fnv1a(slug)), so it is the same
 * picture on every build. The title goes in <title> only; the page and the OG card set it in type.
 */
export function fallbackCoverSvg(input: { slug: string; title: string; topic: TopicId; motif?: Motif }): string {
  const motif = input.motif ?? TOPIC_MOTIF[input.topic];
  const k = kit(mulberry32(fnv1a(input.slug)));
  const body = DRAW[motif](k);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-motif="${motif}"><title>${esc(input.title)}</title><rect width="${W}" height="${H}" fill="${C.ground}"/>${groundGrid()}${body}</svg>`;
}
