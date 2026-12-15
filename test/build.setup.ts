import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';

export default function setup() {
  // Remove stale output so old files can't satisfy assertions.
  rmSync('dist', { recursive: true, force: true });
  // Fixture content keeps the build independent of real articles.
  execSync('npx astro build', {
    stdio: 'inherit',
    // SHOW_DRAFTS and SITE_URLS cleared: this is the production build, with absolute diagram URLs.
    env: { ...process.env, ASTRO_TEST: '1', TEST_CONTENT_DIR: 'test/fixtures/content', SHOW_DRAFTS: '', SITE_URLS: '' },
  });
}
