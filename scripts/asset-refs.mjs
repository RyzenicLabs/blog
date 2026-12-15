// assetRefs(dist): every file under /assets/ (the taste-skill kit, copied into public/assets) that a built
// site loads, as paths relative to the site root ("assets/system.js").
//
// The seeds are the site's own files (every built file outside dist/assets: HTML, CSS, JS, XML). From
// each, every "/assets/..." URL is taken. Then each kit CSS or JS file reached is followed:
//   - CSS: url(...) and @import
//   - JS: static `import ... from '...'`, `import '...'`, `import('...')` and `new URL('...', base)` with a
//     literal path, resolved against the file's own folder (the kit's HERE and BASE are its own folder)
//   - the kit's id-based loads, which no literal names, come from the markup's data attributes:
//       data-fx="<id>"          effects/<id>/effect.js (fx.load)
//       data-moment="<id>"      moments/<id>/moment.js and moment.css (moments.js)
//       data-ui / data-ui-load  ui/<name>/fragment.js, meta.json, fragment.html, fragment.css, ui/base.css
// A URL into the site's own pages ("/articles/...") is not followed. Returns the set of referenced paths
// (missing files included, so a test can report them).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

const TEXT = /\.(html|css|js|mjs|xml|json|svg)$/i;

/** every file under dir, as paths relative to it with forward slashes */
function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, base, out);
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out;
}

const clean = (u) => u.split(/[?#]/)[0];

/** the /assets/ paths a site file names, and the kit loads its data attributes ask for */
function fromSiteFile(text) {
  const refs = new Set();
  for (const m of text.matchAll(/\/assets\/([A-Za-z0-9_\-./]+)/g)) refs.add('assets/' + clean(m[1]).replace(/[.,]+$/, ''));
  const ids = (attr) => [...text.matchAll(new RegExp(`${attr}="([a-z0-9-]+)"`, 'g'))].map((m) => m[1]);
  for (const id of ids('data-fx')) refs.add(`assets/effects/${id}/effect.js`);
  for (const id of ids('data-moment')) {
    refs.add(`assets/moments/${id}/moment.js`);
    refs.add(`assets/moments/${id}/moment.css`);
  }
  for (const name of [...ids('data-ui'), ...ids('data-ui-load')]) {
    for (const f of ['fragment.js', 'meta.json', 'fragment.html', 'fragment.css']) refs.add(`assets/ui/${name}/${f}`);
    refs.add('assets/ui/base.css');
  }
  return refs;
}

/** the files a kit CSS or JS file loads, resolved against its folder */
function fromKitFile(path, text) {
  const dir = posix.dirname(path);
  const specs = [];
  if (path.endsWith('.css')) {
    for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) specs.push(m[1]);
    for (const m of text.matchAll(/@import\s+['"]([^'"]+)['"]/g)) specs.push(m[1]);
  } else {
    // comments hold usage examples ("import fx from './assets/effects/fx.js'"), never loads
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
    for (const m of code.matchAll(/\bimport\s+(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]/g)) specs.push(m[1]);
    for (const m of code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(m[1]);
    // new URL('<path>', base) only where base is the file's own folder: import.meta.url, or a name the file
    // binds to new URL('./', import.meta.url) (the kit's HERE and BASE)
    const own = new Set(['import.meta.url']);
    for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*new URL\(\s*['"]\.\/['"]\s*,\s*import\.meta\.url\s*\)/g)) own.add(m[1]);
    for (const m of code.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*([\w.]+)\s*\)/g)) if (own.has(m[2])) specs.push(m[1]);
  }
  const out = new Set();
  for (const s of specs) {
    if (/^(data:|https?:|#|blob:)/.test(s) || s.includes('${')) continue;
    const p = s.startsWith('/') ? s.slice(1) : posix.normalize(posix.join(dir, clean(s)));
    if (p && p !== '.' && p !== './') out.add(clean(p));
  }
  return out;
}

/** @param {string} dist a built site folder @returns {Set<string>} */
export function assetRefs(dist) {
  const refs = new Set();
  for (const f of walk(dist)) {
    if (f.startsWith('assets/') || !TEXT.test(f)) continue;
    for (const r of fromSiteFile(readFileSync(join(dist, f), 'utf8'))) refs.add(r);
  }
  const queue = [...refs];
  while (queue.length) {
    const p = queue.shift();
    if (!/\.(css|js|mjs)$/.test(p)) continue;
    const file = join(dist, p);
    if (!existsSync(file)) continue;
    for (const r of fromKitFile(p, readFileSync(file, 'utf8'))) {
      if (!r.startsWith('assets/') || refs.has(r)) continue;
      refs.add(r);
      queue.push(r);
    }
  }
  // a folder reference (ui.js "icons/") names no file
  return new Set([...refs].filter((r) => !r.endsWith('/')));
}
