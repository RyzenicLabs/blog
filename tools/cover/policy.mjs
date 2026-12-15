// The cover allow-list, shared by checkCover (tools/cover/check.mjs, the build gate) and sanitizeSvg
// (src/covers/sanitize.ts, run on every served cover), so the two can never disagree.
//
// Names are matched after resolving XML namespaces ourselves (the parser keeps prefixes in the
// name and does not resolve them): an element survives only when it is unprefixed, in the SVG
// namespace, and on ELEMENTS. An attribute survives only when its trimmed name is on ATTRS, is
// data-* / aria-* / role, or is xlink:href (prefix bound to xlink) or xml:space. Any name that
// starts with "on" is refused. href values must be "#…" or "data:image/…". Values with a
// javascript: scheme, an external url(), CSS backslash escapes, @import or expression() are refused.

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const XLINK_NS = 'http://www.w3.org/1999/xlink';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

export const ELEMENTS = new Set(
  `svg g defs title desc symbol use image path rect circle ellipse line polyline polygon text tspan textPath
  linearGradient radialGradient stop pattern clipPath mask filter marker style
  feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap
  feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode
  feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence`.split(/\s+/),
);

export const ATTRS = new Set(
  `id class style transform transform-origin viewBox preserveAspectRatio version width height x y x1 y1 x2 y2
  cx cy r rx ry fx fy fr d points pathLength dx dy rotate textLength lengthAdjust startOffset method spacing side path
  text-anchor dominant-baseline alignment-baseline baseline-shift font-family font-size font-weight font-style
  font-variant font-stretch letter-spacing word-spacing text-decoration writing-mode direction unicode-bidi white-space
  fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit
  stroke-dasharray stroke-dashoffset opacity color clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits
  filter filterUnits primitiveUnits color-interpolation color-interpolation-filters flood-color flood-opacity
  lighting-color stop-color stop-opacity offset gradientUnits gradientTransform spreadMethod patternUnits
  patternContentUnits patternTransform href in in2 result operator k1 k2 k3 k4 radius stdDeviation edgeMode values
  type mode tableValues slope intercept amplitude exponent scale xChannelSelector yChannelSelector baseFrequency
  numOctaves seed stitchTiles kernelMatrix order divisor bias targetX targetY preserveAlpha surfaceScale
  diffuseConstant specularConstant specularExponent azimuth elevation z pointsAtX pointsAtY pointsAtZ
  limitingConeAngle markerWidth markerHeight markerUnits refX refY orient marker-start marker-mid marker-end
  visibility display overflow shape-rendering text-rendering image-rendering mix-blend-mode isolation paint-order
  vector-effect media role`.split(/\s+/),
);

const SAFE_HREF = /^(#[^\s"'<>]*|data:image\/(png|jpeg|gif|webp|svg\+xml)[;,])/i;
const EXTERNAL_URL = /url\(\s*(['"]?)\s*(?!#|data:image\/)[^'")]*\1\s*\)/i;

/** Why a CSS or attribute value is unsafe, or null. Backslash escapes are refused, not decoded. */
export function unsafeValue(value) {
  if (/\\/.test(value)) return 'CSS/backslash escape';
  if (/javascript\s*:/i.test(value)) return 'javascript: scheme';
  if (EXTERNAL_URL.test(value)) return 'external url()';
  if (/@import/i.test(value)) return '@import';
  if (/expression\s*\(/i.test(value)) return 'expression()';
  return null;
}

/**
 * Walk the document from `root` and report everything the allow-list refuses. Calls
 * `onElement(el, message)` for an element that must go (its subtree is not visited) and
 * `onAttr(el, name, message)` for an attribute that must go.
 */
export function audit(root, { onElement, onAttr }) {
  const visit = (el, scope) => {
    const ns = new Map(scope);
    for (const a of [...el.attributes]) {
      const n = a.name.trim();
      if (n === 'xmlns') ns.set('', a.value.trim());
      else if (n.startsWith('xmlns:')) ns.set(n.slice(6), a.value.trim());
    }
    const raw = el.tagName ?? el.localName;
    const [prefix, local] = raw.includes(':') ? raw.split(/:(.*)/s) : ['', raw];
    const elNs = ns.get(prefix);
    if (prefix || elNs !== SVG_NS || !ELEMENTS.has(local)) {
      onElement(el, `element <${raw}> is not allowed (only unprefixed SVG elements on the allow-list)`);
      return;
    }
    if (local === 'style') {
      const why = unsafeValue(el.textContent ?? '');
      if (why) {
        onElement(el, `<style> contains ${why}`);
        return;
      }
    }
    for (const a of [...el.attributes]) {
      const n = a.name.trim();
      const [p, l] = n.includes(':') ? n.split(/:(.*)/s) : ['', n];
      const bad = (msg) => onAttr(el, a.name, `${msg} on <${raw}>`);
      if (/^on/i.test(l)) { bad(`event handler attribute ${n.toLowerCase()}=`); continue; }
      if (n === 'xmlns') { if (a.value.trim() !== SVG_NS) bad(`xmlns="${a.value.slice(0, 60)}" is not the SVG namespace`); continue; }
      if (p === 'xmlns') { if (a.value.trim() !== XLINK_NS && a.value.trim() !== SVG_NS) bad(`namespace declaration ${n} is not allowed`); continue; }
      const isHref = (p === '' && l === 'href') || (p !== '' && l.toLowerCase() === 'href' && ns.get(p) === XLINK_NS);
      if (isHref) {
        if (!SAFE_HREF.test(a.value.trim())) bad(`${n} must start with # or data:image/ (found "${a.value.slice(0, 60)}")`);
        continue;
      }
      const allowed =
        (p === '' && (ATTRS.has(l) || /^(data|aria)-[a-z0-9-]+$/.test(l))) || (p === 'xml' && l === 'space' && (ns.get('xml') ?? XML_NS) === XML_NS);
      if (!allowed) { bad(`attribute ${n} is not allowed`); continue; }
      const why = unsafeValue(a.value);
      if (why) bad(`${n} contains ${why}`);
    }
    for (const child of [...el.children]) visit(child, ns);
  };
  // A cover without a root xmlns is still judged as SVG (sanitizeSvg adds the declaration).
  visit(root, new Map([['', SVG_NS], ['xml', XML_NS]]));
}
