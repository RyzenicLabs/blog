// Whether a build writes absolute site URLs (https://blog.ryzeniclabs.com/...) for diagrams, or root paths.
//
// Absolute is the default, so production pages and the RSS feed's full content link to the stable site
// URL. A local preview needs root paths, or a local host shows broken diagrams: SITE_URLS=root asks for
// them, and a SHOW_DRAFTS=1 preview (never deployed, src/lib/drafts.ts) gets them by default.
// SITE_URLS=absolute forces absolute URLs. Any other value throws.

/** @param {Record<string, string | undefined>} env @returns {boolean} */
export function absoluteSiteUrls(env = process.env) {
  const mode = env.SITE_URLS || (env.SHOW_DRAFTS === '1' ? 'root' : 'absolute');
  if (mode !== 'root' && mode !== 'absolute') throw new Error(`SITE_URLS must be "root" or "absolute", not "${mode}"`);
  return mode === 'absolute';
}
