const WPM = 230;

/** Minutes to read a Markdown body at 230 words a minute, code fences left out; at least 1. */
export function readingTime(markdown: string): number {
  let fence: string | null = null;
  const prose: string[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const open = /^\s*(`{3,}|~{3,})/.exec(line);
    if (open) {
      if (fence === null) fence = open[1][0];
      else if (open[1][0] === fence) fence = null;
      continue;
    }
    if (fence === null) prose.push(line);
  }
  const text = prose
    .join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // keep link and image text, drop the URL
    .replace(/[#>*_`|-]+/g, ' ');
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return Math.max(1, Math.round(words / WPM));
}
