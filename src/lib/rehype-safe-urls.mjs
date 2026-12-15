// rehypeSafeUrls: render-time guard behind the content validator (defence in depth, as remarkRehype's
// allowDangerousHtml:false is for raw HTML). In the article HTML, an `<a href>` or `<img src>` that fails
// the allow-list in src/lib/url-policy.mjs loses that attribute; a link keeps its text. The same HTML is
// what the RSS feed's content:encoded carries, so the feed is covered too.
import { isSafeLinkUrl, isSafeRenderedImageUrl } from './url-policy.mjs';

/** @param {import('hast').Root | import('hast').Element} node */
function walk(node) {
  if (node.type === 'element' && node.properties) {
    const p = node.properties;
    if (node.tagName === 'a' && 'href' in p && !isSafeLinkUrl(String(p.href))) delete p.href;
    if (node.tagName === 'img' && 'src' in p && !isSafeRenderedImageUrl(String(p.src))) delete p.src;
  }
  for (const c of node.children ?? []) walk(c);
}

export function rehypeSafeUrls() {
  /** @param {import('hast').Root} tree */
  return (tree) => walk(tree);
}

export default rehypeSafeUrls;
