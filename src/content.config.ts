import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { existsSync } from 'node:fs';
import { articleSchema, authorSchema } from './schema';

const testDir = process.env.TEST_CONTENT_DIR;
const articlesBase = testDir ? `${testDir}/articles` : 'src/content/articles';
const testAuthors = testDir ? `${testDir}/authors` : undefined;
const authorsBase = testAuthors && existsSync(testAuthors) ? testAuthors : 'src/content/authors';

const articles = defineCollection({
  loader: glob({ pattern: '*/index.md', base: articlesBase }),
  schema: articleSchema(reference('authors')),
});

const authors = defineCollection({
  loader: glob({ pattern: '*.json', base: authorsBase }),
  schema: authorSchema,
});

export const collections = { articles, authors };
