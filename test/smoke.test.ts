import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadPage } from './helpers';

test('build emits CNAME and robots', () => {
  expect(readFileSync('dist/CNAME', 'utf8').trim()).toBe('blog.ryzeniclabs.com');
  expect(readFileSync('dist/robots.txt', 'utf8')).toContain(
    'Sitemap: https://blog.ryzeniclabs.com/sitemap-index.xml',
  );
});

test('home has lang and canonical', () => {
  const d = loadPage('');
  expect(d.documentElement.getAttribute('lang')).toBe('en');
  expect(d.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(
    'https://blog.ryzeniclabs.com/',
  );
});
