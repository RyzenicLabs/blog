import type { APIRoute, GetStaticPaths } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { coverSvgFor, slugOf } from '../../../covers/entry.ts';
import { toPng } from '../../../covers/raster.ts';
import { getPublished } from '../../../lib/articles.ts';

export const getStaticPaths = (async () =>
  (await getPublished()).map((entry) => ({ params: { slug: slugOf(entry) }, props: { entry } }))) satisfies GetStaticPaths;

/** The cover rasterized at 1600×900. */
export const GET: APIRoute<{ entry: CollectionEntry<'articles'> }> = ({ props }) =>
  new Response(new Uint8Array(toPng(coverSvgFor(props.entry), 1600)), { headers: { 'Content-Type': 'image/png' } });
