import { z } from 'astro/zod';
import { MOTIFS } from './motifs';
import { TOPICS } from './topics';

const topicIds = Object.keys(TOPICS) as [keyof typeof TOPICS, ...(keyof typeof TOPICS)[]];

const isoDate = z.preprocess(
  (v) => (typeof v === 'string' || v instanceof Date ? v : undefined),
  z.coerce.date(),
);

/** `authorRef` is `reference('authors')` in Astro; tests pass a plain string schema. */
export const articleSchema = <T extends z.ZodType>(authorRef: T) =>
  z.object({
    title: z.string().min(1).max(90),
    description: z.string().min(50).max(200),
    date: isoDate,
    updated: isoDate.optional(),
    author: authorRef,
    topic: z.enum(topicIds),
    tags: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(6).default([]),
    coverAlt: z.string().min(1).max(160),
    coverMotif: z.enum(MOTIFS).optional(),
    aiDrafted: z.boolean().default(true),
    draft: z.boolean().default(false),
  });

export const authorSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  bio: z.string().max(200),
  avatar: z.string().optional(),
  links: z
    .object({ github: z.url().optional(), linkedin: z.url().optional() })
    .optional(),
});
