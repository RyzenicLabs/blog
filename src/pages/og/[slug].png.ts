import type { APIRoute, GetStaticPaths } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { coverSvgFor, slugOf } from '../../covers/entry.ts';
import { ogSvg } from '../../covers/og.ts';
import { toPng } from '../../covers/raster.ts';
import { TOPICS } from '../../topics.ts';
import { getPublished } from '../../lib/articles.ts';

export const getStaticPaths = (async () =>
  (await getPublished()).map((entry) => ({ params: { slug: slugOf(entry) }, props: { entry } }))) satisfies GetStaticPaths;

/** The 1200×630 share card: the cover, a scrim, the topic and the title. */
export const GET: APIRoute<{ entry: CollectionEntry<'articles'> }> = ({ props }) => {
  const { title, topic } = props.entry.data;
  const svg = ogSvg({ title, topicLabel: TOPICS[topic], coverSvg: coverSvgFor(props.entry) });
  return new Response(new Uint8Array(toPng(svg, 1200)), { headers: { 'Content-Type': 'image/png' } });
};
