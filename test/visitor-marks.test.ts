// The kit's maker checks draw a red dashed outline around [bracketed] text. They must never run for a visitor,
// and never on code, where brackets are ordinary (items[0], ARRAY[phone]).
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the placeholder marks run on a local address only and skip code', () => {
  const js = readFileSync('dist/assets/system.js', 'utf8');
  const guards = js.slice(js.indexOf('function guards()'));
  expect(guards.indexOf('location.hostname')).toBeGreaterThan(0);
  expect(guards.indexOf('location.hostname')).toBeLessThan(guards.indexOf('setAttribute'));
  expect(guards).toContain("closest('script, style, template, noscript, pre, code')");
});
