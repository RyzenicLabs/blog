// The quality bar (spec §8): Lighthouse mobile on Home and one article.
//
// Builds the site with SHOW_DRAFTS=1 into dist-preview/ (its own content cache, so production dist/ and the
// test builds stay clean), serves it with `astro preview`, and runs `npx lighthouse@12` (mobile, the
// default form factor and throttling) on each page with headless Chrome, three loads a page (--runs N),
// judging the load with the median Performance score. Its JSON report goes to .lighthouse/<page>.json
// (gitignored). Exits 1 when any page has Performance < 95, Accessibility < 100,
// Best Practices < 95 or SEO < 100.
//
//   node scripts/lighthouse.mjs            build, serve, audit
//   node scripts/lighthouse.mjs --no-build audit the dist-preview/ already built
//   node scripts/lighthouse.mjs --runs 5   five loads a page instead of three
//   node scripts/lighthouse.mjs --url https://blog.ryzeniclabs.com
//                                          audit a site already running there (live, or a server you
//                                          started): no build and no local server
//   node scripts/lighthouse.mjs --pages /,/about/
//                                          audit these paths (comma-separated) instead of Home and the
//                                          sample article; combines with --url, e.g. a live launch with
//                                          the samples still drafts audits `--pages /` only
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const OUT = 'dist-preview';
const CACHE = 'node_modules/.astro-preview';
const REPORTS = '.lighthouse';
const PROFILE = resolve('.taste-skill/chrome-lighthouse');
const PORT = 4329;
/** The value after `--flag`, or undefined; exits 2 when the flag is given without one. */
function option(flag) {
  const i = process.argv.indexOf(flag);
  if (i < 0) return undefined;
  const value = process.argv[i + 1];
  if (!value || value.startsWith('--')) {
    console.error(`${flag} needs a value`);
    process.exit(2);
  }
  return value;
}
const RUNS = Math.max(1, Number(option('--runs')) || 3);
const urlArg = option('--url');
let remote;
if (urlArg) {
  try {
    remote = new URL(urlArg);
  } catch {
    console.error(`--url is not a URL: ${urlArg}`);
    process.exit(2);
  }
  // the base is passed on a command line (through a shell on Windows): a plain http(s) origin and path only
  if (!/^https?:$/.test(remote.protocol) || remote.search || remote.hash || remote.username || remote.password) {
    console.error(`--url must be a plain http(s) URL with no query, fragment or credentials: ${urlArg}`);
    process.exit(2);
  }
}
const pagesArg = option('--pages');
// a report name from a path: "/" is home, "/articles/x/" is articles-x
const nameOf = (path) => path.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'home';
const PAGES = pagesArg
  ? pagesArg.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
      const path = p.startsWith('/') ? p : `/${p}`;
      return { name: nameOf(path), path };
    })
  : [
      { name: 'home', path: '/' },
      { name: 'article', path: '/articles/peek-lock-message-processing/' },
    ];
if (!PAGES.length) {
  console.error('--pages has no paths');
  process.exit(2);
}
// each path also goes on a command line: site paths only
for (const { path } of PAGES) {
  if (!/^\/[A-Za-z0-9._~\/-]*$/.test(path)) {
    console.error(`--pages: not a plain site path: ${path}`);
    process.exit(2);
  }
}
const BAR = { performance: 95, accessibility: 100, 'best-practices': 95, seo: 100 };
const isWin = process.platform === 'win32';
const npx = isWin ? 'npx.cmd' : 'npx';
// SHOW_DRAFTS=1 also makes diagram URLs root paths (src/lib/site-urls.mjs), so the local host serves them.
const env = { ...process.env, SHOW_DRAFTS: '1', SITE_URLS: 'root', ASTRO_CACHE_DIR: CACHE };

if (!remote && !process.argv.includes('--no-build')) {
  rmSync(OUT, { recursive: true, force: true });
  execFileSync(npx, ['astro', 'build', '--outDir', OUT], { stdio: 'inherit', env, shell: isWin });
}

/** Serve dist-preview/ with `astro preview` on 127.0.0.1 and wait for it; returns its base URL. */
async function serveLocal() {
  const server = spawn(npx, ['astro', 'preview', '--outDir', OUT, '--port', String(PORT), '--host', '127.0.0.1'], {
    env,
    shell: isWin,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const stop = () => {
    if (server.exitCode !== null) return;
    if (isWin) {
      try { execFileSync('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' }); } catch {}
    } else server.kill();
  };
  process.on('exit', stop);

  await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('astro preview did not start in 60 s')), 60_000);
    server.stdout.on('data', (b) => {
      process.stdout.write(b);
      if (String(b).includes(String(PORT))) { clearTimeout(timer); ok(); }
    });
    server.on('exit', (code) => fail(new Error(`astro preview exited with ${code}`)));
  });
  return { base: `http://127.0.0.1:${PORT}`, stop };
}

const { base, stop } = remote
  ? { base: (remote.origin + remote.pathname).replace(/\/+$/, ''), stop: () => {} }
  : await serveLocal();
console.log(`auditing ${base}: ${PAGES.map((p) => p.path).join(', ')}`);

mkdirSync(REPORTS, { recursive: true });
let failed = false;
for (const page of PAGES) {
  // Lighthouse on one load is noisy (CPU-throttled simulation on a shared machine): RUNS loads, and the
  // report with the median Performance score is the one judged and kept as .lighthouse/<page>.json
  const reports = [];
  for (let i = 1; i <= RUNS; i++) {
    const file = `${REPORTS}/${page.name}-${i}.json`;
    rmSync(PROFILE, { recursive: true, force: true });
    execFileSync(
      npx,
      [
        '--yes', 'lighthouse@12', base + page.path,
        '--output=json', `--output-path=${file}`, '--quiet',
        '--only-categories=performance,accessibility,best-practices,seo',
        `--chrome-flags="--headless=new --no-first-run --user-data-dir=${PROFILE}"`,
      ],
      { stdio: 'inherit', shell: isWin },
    );
    reports.push(JSON.parse(readFileSync(file, 'utf8')));
    rmSync(file);
  }
  const perf = (r) => r.categories.performance?.score ?? 0;
  reports.sort((a, b) => perf(a) - perf(b));
  const report = reports[Math.floor(reports.length / 2)];
  writeFileSync(`${REPORTS}/${page.name}.json`, JSON.stringify(report));
  const line = [];
  let pageFailed = false;
  for (const [id, min] of Object.entries(BAR)) {
    const score = Math.round((report.categories[id]?.score ?? 0) * 100);
    const ok = score >= min;
    if (!ok) pageFailed = failed = true;
    line.push(`${id} ${score}${ok ? '' : ` (needs ${min})`}`);
  }
  console.log(`${pageFailed ? 'FAIL' : 'PASS'} ${page.path}: ${line.join(', ')} (median of ${RUNS}; performance per run: ${reports.map((r) => Math.round(perf(r) * 100)).join(', ')})`);
  for (const audit of Object.values(report.audits)) {
    if (audit.score !== null && audit.score < 1 && audit.scoreDisplayMode !== 'informative' && audit.scoreDisplayMode !== 'manual' && audit.scoreDisplayMode !== 'notApplicable') {
      console.log(`  - ${audit.id}: ${audit.title}${audit.displayValue ? ` (${audit.displayValue})` : ''}`);
    }
  }
}
rmSync(PROFILE, { recursive: true, force: true });
stop();
console.log(failed ? 'LIGHTHOUSE: FAIL' : 'LIGHTHOUSE: PASS');
process.exit(failed ? 1 : 0);
