import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { slugOf } from '../../../../covers/entry.ts';
import { getPublished } from '../../../../lib/articles.ts';

// PNG only. A diagram's .svg (tools/d2 writes one next to the PNG) stays in the repo for review and is never
// served: an SVG opened on the blog's origin could run script, and articles reference the PNG anyway.
const TYPES: Record<string, string> = { '.png': 'image/png' };

/** Every PNG in each published article's diagrams/ folder. */
export const getStaticPaths = (async () => {
  const entries = await getPublished();
  return entries.flatMap((entry) => {
    const dir = resolve(process.cwd(), dirname(entry.filePath ?? ''), 'diagrams');
    if (!entry.filePath || !existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((file) => extname(file).toLowerCase() in TYPES)
      .map((file) => ({ params: { slug: slugOf(entry), file }, props: { path: join(dir, file) } }));
  });
}) satisfies GetStaticPaths;

/** The diagram exactly as committed: its bytes are copied, never re-encoded. */
export const GET: APIRoute<{ path: string }> = ({ props }) =>
  new Response(new Uint8Array(readFileSync(props.path)), {
    headers: { 'Content-Type': TYPES[extname(props.path).toLowerCase()] },
  });
