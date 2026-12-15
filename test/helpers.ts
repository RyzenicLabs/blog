import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';

export function loadPage(route: string): Document {
  const clean = route.replace(/^\/+|\/+$/g, '');
  const file = join('dist', clean, 'index.html');
  return parseHTML(readFileSync(file, 'utf8')).document as unknown as Document;
}
