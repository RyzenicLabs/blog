// remarkDiagrams: the article's ./diagrams/<file> images become served diagrams.
//
// - The src is rewritten to `${absolute ? site : ''}/articles/<slug>/diagrams/<file>` (the slug is the
//   article's folder name). The file itself is copied verbatim by src/pages/articles/[slug]/diagrams/[file].ts.
// - width and height are set from the file: a PNG is a 2× render, so its pixel size is halved. With both
//   known the page never shifts when the diagram loads.
// - loading="lazy" and decoding="async".
// - Each diagram is wrapped in <figure class="diagram">. A paragraph holding a diagram is split around
//   it, so the figure is never inside a <p>.
// - A reference to a file that does not exist, or a path that is not a plain file name in diagrams/,
//   throws `diagram not found: ./diagrams/<file>`; any type but .png (an .svg too) throws `unsupported diagram`.
// Other images are left as they are.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { imageSize } from 'image-size';

// Any image under ./diagrams/ is a diagram. Its name must be a plain file name (no further path, no
// "." or ".."), and it must be a .png: the only type the diagrams endpoint serves (an SVG on the blog's
// origin could run script, so diagram SVGs are never served).
const DIAGRAM = /^\.\/diagrams\//;
const NAME = /^\.\/diagrams\/([^/\\?#]+)$/;
const SERVED = /\.png$/i;

/** @param {{ site: string; absolute: boolean }} opts */
export function remarkDiagrams(opts) {
  const site = opts.site.replace(/\/+$/, '');
  /** @param {import('mdast').Root} tree @param {import('vfile').VFile} file */
  return (tree, file) => {
    if (!file.path) return;
    const folder = dirname(file.path);
    const slug = basename(folder);
    const prefix = `${opts.absolute ? site : ''}/articles/${slug}/diagrams/`;

    /** @param {import('mdast').Image} node */
    const figure = (node) => {
      if (!DIAGRAM.test(node.url)) return null;
      const m = NAME.exec(node.url);
      const name = m ? decodeURI(m[1]) : '';
      if (!m || name === '.' || name === '..' || /[/\\]/.test(name)) throw new Error(`diagram not found: ${node.url} (a diagram is a file directly in ./diagrams/)`);
      if (!SERVED.test(name)) throw new Error(`unsupported diagram: ${node.url} (only .png is served)`);
      const path = join(folder, 'diagrams', name);
      if (!existsSync(path)) throw new Error(`diagram not found: ${node.url}`);
      const size = imageSize(readFileSync(path));
      const scale = 2;
      node.url = prefix + m[1];
      node.data = {
        ...node.data,
        hProperties: {
          ...(node.data?.hProperties ?? {}),
          width: Math.round(size.width / scale),
          height: Math.round(size.height / scale),
          loading: 'lazy',
          decoding: 'async',
        },
      };
      return { type: 'paragraph', data: { hName: 'figure', hProperties: { className: ['diagram'] } }, children: [node] };
    };

    /** @param {import('mdast').Parent} parent */
    const walk = (parent) => {
      const out = [];
      for (const child of parent.children) {
        if (child.type === 'paragraph' && child.children.some((c) => c.type === 'image' && DIAGRAM.test(c.url))) {
          let run = [];
          const flush = () => {
            if (run.some((c) => c.type !== 'text' || c.value.trim() !== '')) out.push({ type: 'paragraph', children: run });
            run = [];
          };
          for (const c of child.children) {
            const fig = c.type === 'image' ? figure(c) : null;
            if (fig) {
              flush();
              out.push(fig);
            } else run.push(c);
          }
          flush();
          continue;
        }
        if ('children' in child && child.type !== 'paragraph') walk(child);
        out.push(child);
      }
      parent.children = out;
    };
    walk(tree);
  };
}

export default remarkDiagrams;
