#!/usr/bin/env node
// The cover kit's CLI (run from the repo root):
//   npm run cover -- render <cover.svg>       writes cover.preview.png (1600) and cover.preview.card.png
//                                             (360, the card width) beside the file, prints the
//                                             checkCover results, exits 1 on any problem
//   npm run cover -- icon <name> [size]       prints the SVG group for logos:<id> or fluent-emoji-flat:<id>
//   npm run cover -- icons <set> [query]      lists icon ids in a set (logos | fluent-emoji-flat)
// Requires Node >= 22.18 (it imports the site's TypeScript raster module directly).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { findIcons, icon } from './assets.mjs';
import { checkCover } from './check.mjs';

const [cmd, ...args] = process.argv.slice(2);
const usage = 'usage: npm run cover -- render <cover.svg> | icon <name> [size] | icons <set> [query]';

async function main() {
  switch (cmd) {
    case 'render': {
      const file = args[0];
      if (!file) throw new Error(usage);
      const svg = readFileSync(file, 'utf8');
      const { toPng } = await import('../../src/covers/raster.ts');
      const { sanitizeSvg } = await import('../../src/covers/sanitize.ts');
      const clean = sanitizeSvg(svg);
      const out = join(dirname(file), 'cover.preview.png');
      const card = join(dirname(file), 'cover.preview.card.png');
      writeFileSync(out, toPng(clean, 1600));
      writeFileSync(card, toPng(clean, 360));
      console.log(`wrote ${out} and ${card}`);
      const problems = checkCover(svg);
      if (problems.length) {
        console.error(problems.map((p) => `cover problem: ${p}`).join('\n'));
        return 1;
      }
      console.log(`checkCover: clean (${Math.round(Buffer.byteLength(svg) / 1024)} KB)`);
      return 0;
    }
    case 'icon': {
      if (!args[0]) throw new Error(usage);
      console.log(icon(args[0], Number(args[1] ?? 128)));
      return 0;
    }
    case 'icons': {
      if (!args[0]) throw new Error(usage);
      console.log(findIcons(args[0], args[1] ?? '').join('\n'));
      return 0;
    }
    default:
      console.error(usage);
      return 2;
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
