// icon(name, size): an inline SVG group for one logo or emoji, read offline from the npm icon JSON.
// Only two sets are allowed, so no other licence can slip into a cover:
//   logos:<id>             SVG Logos (CC0)            @iconify-json/logos
//   fluent-emoji-flat:<id> Fluent Emoji Flat (MIT)    @iconify-json/fluent-emoji-flat
// The group is marked data-asset, so checkCover lets it keep its own colours.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { getIconData, iconToSVG } from '@iconify/utils';

const require = createRequire(import.meta.url);
const SETS = {
  logos: '@iconify-json/logos/icons.json',
  'fluent-emoji-flat': '@iconify-json/fluent-emoji-flat/icons.json',
};
const loaded = new Map();

function set(prefix) {
  if (!loaded.has(prefix)) loaded.set(prefix, JSON.parse(readFileSync(require.resolve(SETS[prefix]), 'utf8')));
  return loaded.get(prefix);
}

let uses = 0;
/** Prefix every id in the body (and its references) so the same icon can appear twice. */
function uniqueIds(body) {
  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  if (!ids.length) return body;
  const prefix = `ck${++uses}-`;
  for (const id of ids) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    body = body.replace(new RegExp(`([#;"])(${esc})([")]|\\.[a-z])`, 'g'), `$1${prefix}$2$3`);
  }
  return body;
}

/**
 * @param {string} name `logos:<id>` or `fluent-emoji-flat:<id>`
 * @param {number} size the box the icon fits in, in cover units (aspect ratio kept)
 * @returns {string} `<g data-asset="name"><svg width height viewBox>…</svg></g>`
 */
export function icon(name, size) {
  const [prefix, id, ...rest] = String(name).split(':');
  if (!SETS[prefix] || !id || rest.length) throw new Error(`unknown icon: ${name} (use logos:<id> or fluent-emoji-flat:<id>)`);
  const data = getIconData(set(prefix), id);
  if (!data) throw new Error(`unknown icon: ${name}`);
  const { attributes, body: raw } = iconToSVG(data);
  // SVG 2 href: a few icons use xlink:href, whose prefix the cover never declares.
  const body = raw.replace(/\sxlink:href=/g, ' href=');
  const [, , w, h] = attributes.viewBox.split(' ').map(Number);
  const scale = size / Math.max(w, h);
  const width = +(w * scale).toFixed(2);
  const height = +(h * scale).toFixed(2);
  return `<g data-asset="${name}"><svg width="${width}" height="${height}" viewBox="${attributes.viewBox}">${uniqueIds(body)}</svg></g>`;
}

/** Icon names in a set that contain `query`, for the CLI. */
export function findIcons(prefix, query = '') {
  if (!SETS[prefix]) throw new Error(`unknown icon set: ${prefix}`);
  const s = set(prefix);
  return [...Object.keys(s.icons), ...Object.keys(s.aliases ?? {})].filter((k) => k.includes(query)).sort();
}
