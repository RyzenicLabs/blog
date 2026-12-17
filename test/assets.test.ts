// The kit in public/assets is pruned to what the site loads (Task 8, scripts/prune-kit.mjs). This fails if a
// built page, stylesheet or script names an /assets/ file that is not there, so pruning can never break a page.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { assetRefs } from '../scripts/asset-refs.mjs';

describe('kit assets', () => {
  const refs: Set<string> = assetRefs('dist');

  test('the crawl reaches the kit modules the pages load', () => {
    for (const f of ['assets/system.js', 'assets/motion/motion.js', 'assets/effects/fx.js', 'assets/ui/ui.js', 'assets/moments/moments.js']) {
      expect(refs, f).toContain(f);
    }
    // id-based loads: the dealt effect and the dealt moment (Home's statement; About has none since the
    // process steps were removed)
    expect(refs).toContain('assets/effects/painterly-landscape/effect.js');
    expect(refs).toContain('assets/moments/liquid-type/moment.js');
  });

  test('every /assets/ file a built page, stylesheet or script names exists in the build', () => {
    const missing = [...refs].filter((r) => !existsSync(join('dist', r)));
    expect(missing).toEqual([]);
  });

  test('the kit ships its licence', () => {
    expect(existsSync('dist/assets/LICENSE')).toBe(true);
  });
});
