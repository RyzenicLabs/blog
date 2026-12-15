import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import type { CollectionEntry } from 'astro:content';
import { fallbackCoverSvg } from './fallback.ts';
import { outlineText } from './outline.ts';
import { sanitizeSvg } from './sanitize.ts';

type Article = CollectionEntry<'articles'>;

/** The article's slug: its folder name, never anything from the frontmatter. */
export function slugOf(entry: Article): string {
  if (!entry.filePath) throw new Error(`article ${entry.id} has no file path`);
  return basename(dirname(entry.filePath));
}

/** The article's own cover.svg, sanitized and with its text outlined (an <img> SVG cannot load web fonts), or the seeded fallback when it has none. */
export function coverSvgFor(entry: Article): string {
  const file = resolve(process.cwd(), dirname(entry.filePath ?? ''), 'cover.svg');
  if (entry.filePath && existsSync(file)) return outlineText(sanitizeSvg(readFileSync(file, 'utf8')));
  const { title, topic, coverMotif } = entry.data;
  return outlineText(fallbackCoverSvg({ slug: slugOf(entry), title, topic, motif: coverMotif }));
}
