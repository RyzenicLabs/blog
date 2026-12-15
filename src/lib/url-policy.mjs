// The one URL allow-list for article Markdown. Article bodies are written by an AI pipeline and are
// untrusted, so a link, definition or image URL is judged here twice: by the content validator
// (scripts/validate-content.mjs, fails the build) and by the render-time guard (src/lib/rehype-safe-urls.mjs,
// strips the attribute). Both import this file so they can never disagree.
//
// Allow-list, not block-list: a URL is accepted only when it is relative (a path, `?query`, `#fragment`,
// root-relative `/path`) or its scheme is one of the listed ones. Everything else (`javascript:`,
// `vbscript:`, `data:`, `file:`, protocol-relative `//host`, any unknown scheme) is refused.

const LINK_SCHEMES = new Set(['http', 'https', 'mailto']);
// Rendered images may be absolute http(s) because remark-diagrams makes diagram URLs absolute in production.
const IMAGE_SCHEMES = new Set(['http', 'https']);

/**
 * What a browser would see: tab, LF and CR are dropped anywhere in a URL, and leading/trailing C0
 * controls and spaces are trimmed (WHATWG URL parsing). Case is folded for the scheme comparison only.
 * @param {string} url
 */
export function normalizeUrl(url) {
  return String(url ?? '')
    .replace(/[\t\n\r]/g, '')
    .replace(/^[\u0000- ]+|[\u0000- ]+$/g, '');
}

/**
 * @param {string} url
 * @returns {{ kind: 'relative' } | { kind: 'scheme'; scheme: string } | { kind: 'invalid'; reason: string }}
 */
export function classifyUrl(url) {
  const u = normalizeUrl(url);
  // Any control character left inside (NUL, ESC, DEL ...) has no honest use in a URL.
  if (/[\u0000-\u001f\u007f]/.test(u)) return { kind: 'invalid', reason: 'contains a control character' };
  // `//host` and `\\host` (browsers read a backslash as a slash) are protocol-relative: an off-site URL.
  if (/^[/\\]{2}/.test(u)) return { kind: 'invalid', reason: 'protocol-relative URL' };
  const head = u.split(/[/\\?#]/, 1)[0];
  if (!head.includes(':')) return { kind: 'relative' };
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(u);
  if (!m) return { kind: 'invalid', reason: 'malformed scheme' };
  return { kind: 'scheme', scheme: m[1].toLowerCase() };
}

/** @returns {string | null} why a link URL is refused, or null when it is allowed */
export function linkUrlProblem(url) {
  const c = classifyUrl(url);
  if (c.kind === 'invalid') return c.reason;
  if (c.kind === 'scheme' && !LINK_SCHEMES.has(c.scheme)) return `scheme "${c.scheme}:" is not allowed (use http, https, mailto or a relative URL)`;
  return null;
}

/** Images in an article body: relative paths only (the content contract serves ./diagrams/*.png). */
export function imageUrlProblem(url) {
  const c = classifyUrl(url);
  if (c.kind === 'invalid') return c.reason;
  if (c.kind === 'scheme') return `an image must be a relative path (found "${c.scheme}:")`;
  return null;
}

export const isSafeLinkUrl = (url) => linkUrlProblem(url) === null;

/** Rendered `<img src>`: relative, or absolute http(s) (absolute diagram URLs in production). */
export function isSafeRenderedImageUrl(url) {
  const c = classifyUrl(url);
  return c.kind === 'relative' || (c.kind === 'scheme' && IMAGE_SCHEMES.has(c.scheme));
}
