// Prunes public/assets (the taste-skill kit, copied whole in Task 3) to the files the built site uses, so
// the public repo and the Pages deploy ship no unused kit file. Never edits a kept file.
//
//   node scripts/prune-kit.mjs <dist> [<dist> ...] [--dry-run]
//
// Keeps: every /assets/ file a given build loads (scripts/asset-refs.mjs), the kit CSS the site's own
// source imports (src: '../../public/assets/...'), and the kit's licence (public/assets/LICENSE). Pass every
// build that differs (production, the SHOW_DRAFTS=1 preview, the test fixture builds). test/assets.test.ts
// then fails if a page ever names a kit file that is gone: copy it back from <skill>/assets.
import { readdirSync, readFileSync, rmdirSync, rmSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { assetRefs } from './asset-refs.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const dists = args.filter((a) => !a.startsWith('--'));
if (!dists.length) throw new Error('usage: node scripts/prune-kit.mjs <dist> [<dist> ...] [--dry-run]');

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const rel = (p) => relative('public', p).split(sep).join('/');

const keep = new Set(['assets/LICENSE']);
for (const d of dists) for (const r of assetRefs(d)) keep.add(r);
for (const f of walk('src')) {
  if (!/\.(astro|ts|mjs|css)$/.test(f)) continue;
  for (const m of readFileSync(f, 'utf8').matchAll(/['"](?:\.\.\/)+public\/(assets\/[^'"]+)['"]/g)) keep.add(m[1]);
}

let removed = 0, bytes = 0;
for (const f of walk('public/assets')) {
  if (keep.has(rel(f))) continue;
  removed++;
  bytes += statSync(f).size;
  if (!dry) rmSync(f);
}
// empty folders left behind
const prune = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) prune(p);
  }
  if (!readdirSync(dir).length) rmdirSync(dir);
};
if (!dry) prune('public/assets');
console.log(`${dry ? 'would remove' : 'removed'} ${removed} files (${(bytes / 1048576).toFixed(1)} MiB); kept ${[...keep].length}:`);
for (const k of [...keep].sort()) console.log('  ' + k);
