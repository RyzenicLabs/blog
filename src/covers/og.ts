import { DOMParser } from 'linkedom';
import { tokens } from '../design/tokens.ts';
import { drawable, FAMILY, wrapText } from './raster.ts';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
/** Title box: left/right margin, size, line height, tracking (em, the display tracking), bottom margin. */
export const OG_TEXT = { x: 64, size: 56, lineHeight: 1.12, tracking: -0.025, maxLines: 3, bottom: 64 } as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The cover's content as a nested <svg> that fills 1200×630 (scaled to cover, centred, cropped). */
function nestedCover(coverSvg: string): string {
  const root = new DOMParser().parseFromString(coverSvg, 'image/svg+xml').documentElement as unknown as Element | null;
  if (!root || root.localName?.toLowerCase() !== 'svg') throw new Error('ogSvg: coverSvg is not an SVG');
  const data = [...root.attributes]
    .filter((a) => a.name.startsWith('data-') || a.name.startsWith('xmlns:'))
    .map((a) => ` ${a.name}="${esc(a.value)}"`)
    .join('');
  const inner = [...root.childNodes].map((n) => String(n)).join('');
  return `<svg x="0" y="0" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"${data}>${inner}</svg>`;
}

/**
 * The 1200×630 OG card: the cover scaled to fill, an ink scrim along the bottom third, the topic
 * label and the title in the dealt heading face, wrapped to at most 3 lines with an ellipsis.
 */
export function ogSvg(input: { title: string; topicLabel: string; coverSvg: string }): string {
  const { x, size, lineHeight, tracking, maxLines, bottom } = OG_TEXT;
  const ink = tokens.light.ink;
  const light = tokens.dark.ink;
  const muted = tokens.dark.muted;
  const lines = wrapText(drawable(input.title), { size, maxWidth: OG_WIDTH - 2 * x, maxLines, tracking });
  const lh = size * lineHeight;
  const last = OG_HEIGHT - bottom;
  const first = last - (lines.length - 1) * lh;
  const labelY = first - size - 14;
  // The scrim is solid from just above the label down, and fades out over the 120px above that.
  const solidY = Math.round(Math.min((OG_HEIGHT * 2) / 3, labelY - 40));
  const scrimY = solidY - 120;
  const tspans = lines.map((l, i) => `<tspan x="${x}" y="${(first + i * lh).toFixed(1)}">${esc(l)}</tspan>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" width="${OG_WIDTH}" height="${OG_HEIGHT}">
<defs><linearGradient id="og-scrim" gradientUnits="userSpaceOnUse" x1="0" y1="${scrimY}" x2="0" y2="${solidY}">
<stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}" stop-opacity="0.9"/>
</linearGradient></defs>
<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${tokens.light.bg}"/>
${nestedCover(input.coverSvg)}
<g data-og="scrim"><rect x="0" y="${scrimY}" width="${OG_WIDTH}" height="${solidY - scrimY}" fill="url(#og-scrim)"/><rect x="0" y="${solidY}" width="${OG_WIDTH}" height="${OG_HEIGHT - solidY}" fill="${ink}" fill-opacity="0.9"/></g>
<text data-og="label" x="${x}" y="${labelY.toFixed(1)}" font-family="${FAMILY.body}" font-weight="500" font-size="24" letter-spacing="2" fill="${muted}">${esc(drawable(input.topicLabel.toUpperCase(), 'body'))}</text>
<text data-og="site" x="${OG_WIDTH - x}" y="${labelY.toFixed(1)}" text-anchor="end" font-family="${FAMILY.body}" font-size="24" fill="${muted}">blog.ryzeniclabs.com</text>
<text data-og="title" font-family="${FAMILY.heading}" font-weight="500" font-size="${size}" letter-spacing="${tracking * size}" fill="${light}">${tspans}</text>
</svg>`;
}
