import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { slugOf } from '../covers/entry';
import { TOPICS, type TopicId } from '../topics';
import { showDrafts } from './drafts';
import { readingTime } from './reading-time';

export type Article = CollectionEntry<'articles'>;

/**
 * The articles the site builds, newest first (ties by title, so the order is stable). Drafts never build,
 * except in a local preview with SHOW_DRAFTS=1, where every page shows the "Draft preview" ribbon (Base).
 */
export async function getPublished(): Promise<Article[]> {
  const preview = showDrafts();
  const all = await getCollection('articles', ({ data }) => preview || data.draft !== true);
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.data.title.localeCompare(b.data.title));
}

/** What a card, the lead and a list row show of an article. */
export interface ArticleSummary {
  slug: string;
  title: string;
  description: string;
  date: Date;
  minutes: number;
  coverAlt: string;
  topic: { id: TopicId; label: string };
  author: { id: string; name: string };
}

const authorNames = new Map<string, string>();
async function authorName(id: string): Promise<string> {
  if (!authorNames.has(id)) {
    const author = await getEntry('authors', id);
    if (!author) throw new Error(`unknown author ${id}`);
    authorNames.set(id, author.data.name);
  }
  return authorNames.get(id)!;
}

export async function summarize(entry: Article): Promise<ArticleSummary> {
  const { data } = entry;
  return {
    slug: slugOf(entry),
    title: data.title,
    description: data.description,
    date: data.date,
    minutes: readingTime(entry.body ?? ''),
    coverAlt: data.coverAlt,
    topic: { id: data.topic, label: TOPICS[data.topic] },
    author: { id: data.author.id, name: await authorName(data.author.id) },
  };
}

export const summaries = (entries: Article[]): Promise<ArticleSummary[]> => Promise.all(entries.map(summarize));

export interface TopicSummary {
  id: TopicId;
  label: string;
  count: number;
  /** the topic's newest article */
  latest: Article;
}

/** The topics that have articles, the most written first, then by name. */
export function topicsOf(articles: Article[]): TopicSummary[] {
  const by = new Map<TopicId, Article[]>();
  for (const a of articles) by.set(a.data.topic, [...(by.get(a.data.topic) ?? []), a]);
  return [...by]
    .map(([id, list]) => ({ id, label: TOPICS[id], count: list.length, latest: list[0] }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** "1 article", "5 articles". */
export const countArticles = (n: number): string => `${n} ${n === 1 ? 'article' : 'articles'}`;

/** The article's first `n` section headings (its `## ` lines, Sources left out), as plain text. */
export function bodyHeadings(markdown: string, n = 3): string[] {
  return [...markdown.matchAll(/^##\s+(.+?)\s*$/gm)]
    .map((m) => m[1].replace(/[`*_]/g, '').trim())
    .filter((h) => h && !/^sources$/i.test(h))
    .slice(0, n);
}

/** The diagrams an article's body shows and the sources it lists under its final "## Sources". */
export function bodyFacts(markdown: string): { diagrams: number; sources: number } {
  const diagrams = new Set([...markdown.matchAll(/!\[[^\]]*\]\(\.\/diagrams\/([^)\s]+)\)/g)].map((m) => m[1])).size;
  const tail = markdown.split(/^##\s+Sources\s*$/m)[1] ?? '';
  const sources = tail.split(/\r?\n/).filter((l) => /^\s*(?:[-*+]|\d+\.)\s+\S/.test(l)).length;
  return { diagrams, sources };
}
