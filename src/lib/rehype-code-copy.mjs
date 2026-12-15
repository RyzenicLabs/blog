// rehypeCodeCopy: wraps every highlighted <pre> in <div class="code"> under a bar with its language and
// a copy button. The button ships `hidden`; the inline script in src/components/CodeCopy.astro shows it
// only where the clipboard works, so without JS there is no button. The <pre> keeps its own
// horizontal scroll and is focusable, so a keyboard can scroll it.

/** @param {import('hast').Element} pre @returns {import('hast').Element} */
function wrap(pre) {
  const lang = String(pre.properties?.dataLanguage ?? '');
  const bar = [];
  if (lang && lang !== 'plaintext' && lang !== 'text') {
    bar.push({ type: 'element', tagName: 'span', properties: { className: ['code__lang'] }, children: [{ type: 'text', value: lang }] });
  }
  bar.push({
    type: 'element',
    tagName: 'button',
    properties: { type: 'button', className: ['code__copy'], ariaLabel: 'Copy code', hidden: true, dataCopy: '' },
    children: [{ type: 'text', value: 'Copy' }],
  });
  return {
    type: 'element',
    tagName: 'div',
    properties: { className: ['code'] },
    children: [{ type: 'element', tagName: 'div', properties: { className: ['code__bar'] }, children: bar }, pre],
  };
}

export function rehypeCodeCopy() {
  /** @param {import('hast').Root} tree */
  return (tree) => {
    /** @param {import('hast').Root | import('hast').Element} parent */
    const walk = (parent) => {
      parent.children = parent.children.map((child) => {
        if (child.type !== 'element') return child;
        if (child.tagName === 'pre') return wrap(child);
        walk(child);
        return child;
      });
    };
    walk(tree);
  };
}

export default rehypeCodeCopy;
