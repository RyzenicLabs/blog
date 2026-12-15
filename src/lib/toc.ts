export interface TocItem {
  depth: 2 | 3;
  slug: string;
  text: string;
}

/** The table of contents from Astro's `headings`: the h2s and h3s, in document order. */
export function extractToc(headings: readonly { depth: number; slug: string; text: string }[]): TocItem[] {
  return headings
    .filter((h): h is TocItem => h.depth === 2 || h.depth === 3)
    .map(({ depth, slug, text }) => ({ depth, slug, text }));
}
