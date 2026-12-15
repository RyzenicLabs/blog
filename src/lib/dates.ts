/** "13 December 2026": the day as written in the frontmatter (dates are UTC midnights). */
export const formatDate = (d: Date): string =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);

/** "2026-12-13", for <time datetime>. */
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
