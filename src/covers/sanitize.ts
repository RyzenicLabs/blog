import { DOMParser } from 'linkedom';
import { audit, SVG_NS } from '../../tools/cover/policy.mjs';

const VIEWBOX = '0 0 1600 900';

/**
 * Applies the cover allow-list (tools/cover/policy.mjs, the same one checkCover enforces): every
 * element that is not an unprefixed SVG element on the list is removed with its subtree, every
 * attribute not on the list (on*, foreign or prefixed names, unsafe href, external url(), CSS
 * escapes, javascript:) is removed, comments and the prolog/DOCTYPE are dropped, and the
 * 1600×900 viewBox is forced. Colour, text-size and file-size rules are not rewritten here;
 * scripts/validate-content.mjs fails the build on those before this ever runs.
 */
export function sanitizeSvg(svg: string): string {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement as unknown as Element | null;
  if (!root || root.tagName !== 'svg') throw new Error('cover.svg: root element is not an unprefixed <svg>');

  const drop: Element[] = [];
  const strip: Array<[Element, string]> = [];
  audit(root, { onElement: (el: Element) => drop.push(el), onAttr: (el: Element, name: string) => strip.push([el, name]) });
  if (drop.includes(root)) throw new Error('cover.svg: root <svg> is not in the SVG namespace');
  for (const [el, name] of strip) el.removeAttribute(name);
  for (const el of drop) el.remove();
  const comments: Node[] = [];
  const walk = (n: Node) => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 8 || c.nodeType === 7) comments.push(c);
      else if (c.nodeType === 1) walk(c);
    }
  };
  walk(root);
  for (const c of comments) c.parentNode?.removeChild(c);

  root.setAttribute('xmlns', SVG_NS);
  root.setAttribute('viewBox', VIEWBOX);
  root.setAttribute('width', '1600');
  root.setAttribute('height', '900');
  return root.toString();
}
