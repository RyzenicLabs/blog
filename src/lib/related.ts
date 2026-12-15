import { showDrafts } from './drafts';

interface Relatable {
  id: string;
  data: { topic: string; date: Date; draft?: boolean };
}

/** Up to `n` other articles of the current one's topic, newest first, drafts left out (kept in a SHOW_DRAFTS=1 preview). */
export function relatedArticles<T extends Relatable>(all: readonly T[], current: T, n = 2): T[] {
  const preview = showDrafts();
  return all
    .filter((e) => e.id !== current.id && (preview || e.data.draft !== true) && e.data.topic === current.data.topic)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime())
    .slice(0, n);
}
