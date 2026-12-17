import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPublished, summarize } from '../lib/articles';

const SITE_NAME = 'RyzenicLabs Engineering';

const escapeXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * An article's rendered HTML made fit for a feed reader: the code copy buttons are taken out (no script
 * runs there), and every root path and in-page anchor becomes an absolute URL on the site, so images
 * and links work away from it. Inline style attributes (the code highlighter's colours) are dropped: feed
 * readers strip them anyway and the W3C validator warns about them. The cover goes first, as an absolute <img>.
 */
function feedHtml(html: string, site: string, articleUrl: string, cover: { src: string; alt: string }): string {
  const body = html
    .replace(/<button\b[^>]*>[\s\S]*?<\/button>/g, '')
    .replace(/\sstyle="[^"]*"/g, '')
    .replace(/\s(href|src)="\/(?!\/)/g, ` $1="${site}/`)
    .replace(/\shref="#/g, ` href="${articleUrl}#`);
  return `<p><img src="${cover.src}" alt="${escapeXml(cover.alt)}" width="1600" height="900"></p>\n${body}`;
}

export async function GET(context: APIContext) {
  const site = (context.site?.href ?? 'https://blog.ryzeniclabs.com/').replace(/\/$/, '');
  const published = await getPublished();
  const items = await Promise.all(
    published.map(async (entry) => {
      const a = await summarize(entry);
      const link = `${site}/articles/${a.slug}/`;
      return {
        title: a.title,
        link,
        pubDate: a.date,
        description: a.description,
        content: feedHtml(entry.rendered?.html ?? '', site, link, { src: `${site}/articles/${a.slug}/cover.png`, alt: a.coverAlt }),
        categories: [a.topic.label],
        // The author's name goes in dc:creator only: RSS 2.0's <author> must be an email address (the feed
        // validator rejects a bare name), and the blog publishes none.
        customData: `<dc:creator>${escapeXml(a.author.name)}</dc:creator>`,
      };
    }),
  );
  return rss({
    title: SITE_NAME,
    description: 'Long-form articles on how the systems under everyday engineering work, each with a diagram and its sources.',
    site,
    items,
    xmlns: { dc: 'http://purl.org/dc/elements/1.1/', atom: 'http://www.w3.org/2005/Atom' },
    customData: `<language>en-gb</language><atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml"/>`,
    trailingSlash: true,
  });
}
