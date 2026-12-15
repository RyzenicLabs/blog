import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { imageUrlProblem, linkUrlProblem } from '../src/lib/url-policy.mjs';

const MAX_PNG_BYTES = 2 * 1024 * 1024;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// The cover check is provided by tools/cover/check.mjs (added with the cover kit).
// Until that module exists the cover rule is skipped.
let checkCover = null;
const coverCheck = fileURLToPath(new URL('../tools/cover/check.mjs', import.meta.url));
if (existsSync(coverCheck)) {
  ({ checkCover } = await import(pathToFileURL(coverCheck).href));
}

function stripFrontmatter(text) {
  const m = text.replace(/^\uFEFF/, '').match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return m ? text.replace(/^\uFEFF/, '').slice(m[0].length) : text;
}

function outsideFences(body) {
  let fenced = false;
  return body.split(/\r?\n/).map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      return '';
    }
    return fenced ? '' : line;
  });
}

function hasSources(lines) {
  let idx = -1;
  lines.forEach((l, i) => {
    if (/^## Sources\s*$/.test(l)) idx = i;
  });
  if (idx < 0) return false;
  const rest = lines.slice(idx + 1);
  if (rest.some((l) => /^#{1,2}\s/.test(l))) return false;
  return /\[[^\]]+\]\([^)\s]+\)/.test(rest.join('\n'));
}

// The body is parsed as the site parses it (remark-parse with GFM, as @astrojs/markdown-remark does), so
// "raw HTML" means exactly the mdast `html` nodes: HTML blocks, inline tags and comments. Code fences and
// inline code are `code`/`inlineCode` nodes and are never reported; autolinks (<https://...>) are links.
const markdown = unified().use(remarkParse).use(remarkGfm);

/** @returns {{ line: number; html: string }[]} every raw HTML node in the Markdown body */
export function rawHtmlIn(body) {
  const found = [];
  const walk = (node) => {
    if (node.type === 'html') found.push({ line: node.position?.start.line ?? 0, html: node.value });
    for (const c of node.children ?? []) walk(c);
  };
  walk(markdown.parse(body));
  return found;
}

/**
 * Every link, definition and image URL in the body that the allow-list in src/lib/url-policy.mjs refuses.
 * Code fences and inline code are not link nodes, so they are never reported. A definition used by an
 * image reference (`![x][r]`) is judged as an image URL, any other as a link URL.
 * @returns {{ line: number; kind: string; url: string; problem: string }[]}
 */
export function unsafeUrlsIn(body) {
  const tree = markdown.parse(body);
  const imageRefs = new Set();
  const nodes = [];
  const walk = (node) => {
    if (node.type === 'imageReference') imageRefs.add(String(node.identifier).toLowerCase());
    if (['link', 'definition', 'image'].includes(node.type)) nodes.push(node);
    for (const c of node.children ?? []) walk(c);
  };
  walk(tree);
  const found = [];
  for (const n of nodes) {
    const asImage = n.type === 'image' || (n.type === 'definition' && imageRefs.has(String(n.identifier).toLowerCase()));
    const problem = (asImage ? imageUrlProblem : linkUrlProblem)(n.url);
    if (problem) found.push({ line: n.position?.start.line ?? 0, kind: asImage ? 'image' : n.type, url: n.url, problem });
  }
  return found;
}

/** @param {string} dir content root containing `articles/<slug>/index.md` */
export function validateContent(dir = 'src/content') {
  const errors = [];
  // An author's JSON `id` must be its file name: articles reference the file name (the collection entry
  // id), and the pages match on that id, so a different `id` field would only confuse a reader of the data.
  const authorsDir = join(dir, 'authors');
  if (existsSync(authorsDir)) {
    for (const f of readdirSync(authorsDir).filter((n) => n.endsWith('.json'))) {
      const file = f.slice(0, -'.json'.length);
      let id;
      try {
        ({ id } = JSON.parse(readFileSync(join(authorsDir, f), 'utf8')));
      } catch (e) {
        errors.push(`authors/${f}: not valid JSON (${e.message})`);
        continue;
      }
      if (id !== file) errors.push(`authors/${f}: "id" must equal the file name "${file}" (found ${JSON.stringify(id)})`);
    }
  }
  const articlesDir = join(dir, 'articles');
  if (!existsSync(articlesDir)) return { errors };
  for (const slug of readdirSync(articlesDir)) {
    const folder = join(articlesDir, slug);
    if (!statSync(folder).isDirectory()) continue;
    const err = (m) => errors.push(`${slug}: ${m}`);
    if (!SLUG.test(slug)) err('slug must be kebab-case (^[a-z0-9]+(-[a-z0-9]+)*$)');
    const index = join(folder, 'index.md');
    if (!existsSync(index)) {
      err('missing index.md');
      continue;
    }
    const body = stripFrontmatter(readFileSync(index, 'utf8'));
    const lines = outsideFences(body);
    // the line numbers count from the first body line, after the frontmatter
    for (const { line, html } of rawHtmlIn(body)) {
      const snippet = html.replace(/\s+/g, ' ').trim().slice(0, 60);
      err(`raw HTML is not allowed in the body (body line ${line}: ${snippet}); write Markdown, or put it in a code fence`);
    }

    for (const { line, kind, url, problem } of unsafeUrlsIn(body)) {
      const shown = JSON.stringify(url.length > 60 ? `${url.slice(0, 60)}...` : url);
      err(`unsafe ${kind} URL (body line ${line}: ${shown}): ${problem}`);
    }

    if (lines.some((l) => /^# /.test(l))) err('body must not contain an h1 ("# ")');

    const refs = [...lines.join('\n').matchAll(/\.\/diagrams\/[^)\s"']+/g)].map((m) => m[0]);
    if (!refs.some((r) => r.toLowerCase().endsWith('.png')))
      err('must reference at least one ./diagrams/*.png');
    for (const r of new Set(refs)) {
      if (!r.toLowerCase().endsWith('.png')) err(`unsupported diagram: ${r} (only ./diagrams/*.png is served)`);
      else if (!existsSync(join(folder, r))) err(`diagram not found: ${r}`);
    }

    const diagrams = join(folder, 'diagrams');
    if (existsSync(diagrams)) {
      for (const f of readdirSync(diagrams)) {
        if (f.toLowerCase().endsWith('.png') && statSync(join(diagrams, f)).size > MAX_PNG_BYTES)
          err(`diagram too large (max 2 MB): ./diagrams/${f}`);
      }
    }

    if (!hasSources(lines)) err('must end with a "## Sources" section containing at least 1 link');

    const cover = join(folder, 'cover.svg');
    if (checkCover && existsSync(cover)) {
      // checkCover(svg: string): string[] (provided by Task 4)
      for (const e of checkCover(readFileSync(cover, 'utf8'))) err(`cover.svg: ${e}`);
    }
  }
  return { errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors } = validateContent(process.argv[2] ?? 'src/content');
  if (errors.length) {
    console.error(errors.map((e) => `content error: ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('content ok');
}
