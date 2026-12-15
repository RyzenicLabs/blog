import type { APIRoute, GetStaticPaths } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { coverSvgFor, slugOf } from '../../../covers/entry.ts';
import { getPublished } from '../../../lib/articles.ts';

export const getStaticPaths = (async () =>
  (await getPublished()).map((entry) => ({ params: { slug: slugOf(entry) }, props: { entry } }))) satisfies GetStaticPaths;

/** The article's cover as served: its sanitized cover.svg, or the seeded fallback. */
export const GET: APIRoute<{ entry: CollectionEntry<'articles'> }> = ({ props }) =>
  new Response(coverSvgFor(props.entry), { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
