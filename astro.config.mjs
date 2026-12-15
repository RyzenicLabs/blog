import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeSlug from 'rehype-slug';
import { remarkDiagrams } from './src/lib/remark-diagrams.mjs';
import { rehypeCodeCopy } from './src/lib/rehype-code-copy.mjs';
import { rehypeSafeUrls } from './src/lib/rehype-safe-urls.mjs';
import { absoluteSiteUrls } from './src/lib/site-urls.mjs';
import { shikiThemes } from './src/design/shiki.ts';

const site = 'https://blog.ryzeniclabs.com';
// Diagram URLs: absolute in production (stable URLs for the RSS feed), root paths in a preview (src/lib/site-urls.mjs).
const absolute = absoluteSiteUrls();

export default defineConfig({
  site,
  // A build may take its own cache (the content data store lives here in a build), so two builds of
  // different content (the test suite's empty build, test/empty.test.ts) never share or overwrite one.
  cacheDir: process.env.ASTRO_CACHE_DIR || './node_modules/.astro',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap()],
  markdown: {
    shikiConfig: {
      themes: shikiThemes,
      defaultColor: 'light',
      wrap: false,
    },
    processor: unified({
      // Raw HTML in an article body never reaches the page or the RSS feed: remark-rehype drops every mdast
      // `html` node (block, inline and comments) instead of passing it to rehype-raw. The content validator
      // already fails the build on raw HTML (scripts/validate-content.mjs); this holds if that is bypassed.
      remarkRehype: { allowDangerousHtml: false },
      remarkPlugins: [[remarkDiagrams, { site, absolute }]],
      rehypePlugins: [
        rehypeSlug,
        [rehypeAutolinkHeadings, { behavior: 'wrap', properties: { className: ['heading-anchor'] } }],
        rehypeCodeCopy,
        // Last: strips a disallowed href/src (javascript:, data: ...) from the final HTML, page and RSS alike.
        rehypeSafeUrls,
      ],
    }),
  },
});
