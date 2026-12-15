import { afterAll, describe, expect, test } from 'vitest';
import { imageSize } from 'image-size';
import { tokens } from '../src/design/tokens.ts';
import { closeD2, renderD2 } from '../tools/d2/render.mjs';
import { d2Theme } from '../tools/d2/theme.mjs';

afterAll(() => closeD2());

const tokenColours = new Set(
  [...Object.values(tokens.light), ...Object.values(tokens.dark)].map((c) => c.toLowerCase()),
);

/** Every colour literal in an SVG: hex codes, rgb()/hsl() and named colours in paint attributes or CSS. */
function coloursIn(svg: string): string[] {
  const out = new Set<string>();
  // Hex colours, but not inside base64 font data or ids.
  // Luminance masks (white keeps, black cuts) are never painted, so they are not colours.
  const body = svg.replace(/url\(data:[^)]*\)/g, '').replace(/<mask\b[\s\S]*?<\/mask>/g, '');
  for (const m of body.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) out.add(m[0].toLowerCase());
  for (const m of body.matchAll(/\b(?:rgba?|hsla?)\([^)]*\)/g)) out.add(m[0]);
  for (const m of body.matchAll(/(?:fill|stroke|stop-color|flood-color|color)\s*[:=]\s*"?\s*([a-zA-Z]+)/g)) {
    const v = m[1].toLowerCase();
    if (!['none', 'transparent', 'currentcolor', 'inherit', 'url'].includes(v)) out.add(v);
  }
  return [...out];
}

const rich = `
client -> broker: send
broker -> worker: lock
group: Group {
  a -> b: inner
  inner: { c }
}
q: Queue { shape: queue }
db: Store { shape: cylinder }
note: |md
  **Bold** text and \`code\`
|
seq: Sequence {
  shape: sequence-diagram
  x -> y: hi
  g: Group {
    shape: edge-group
    y -> x: ok
  }
  x.note: Note {shape: page}
}
tbl: { shape: sql-table; id: int {constraint: primary-key} }
cls: { shape: class; f: int }
client -> db: { style.stroke-dash: 4 }
`;

describe('renderD2', () => {
  test('renders the SVG and a 2x PNG', async () => {
    const { svg, png } = await renderD2('client -> broker: send\nbroker -> worker: lock');
    expect(svg).toContain('client');
    const vb = svg.match(/viewBox="([^"]+)"/)![1].split(/\s+/).map(Number);
    expect(imageSize(png).width).toBe(vb[2] * 2);
  });

  test('every colour in the SVG is a tokens value', async () => {
    for (const sketch of [false, true]) {
      const { svg } = await renderD2(rich, { sketch });
      const leaks = coloursIn(svg).filter((c) => !tokenColours.has(c));
      expect(leaks, `sketch=${sketch}`).toEqual([]);
    }
  });

  test('the SVG embeds the dealt body face, not the D2 default', async () => {
    const { D2 } = await import('@terrastruct/d2');
    const plain = new D2();
    const face = (s: string) => s.match(/font-bold;src:url\(data:[^;]+;base64,([^)]+)\)/)?.[1];
    try {
      const stock = face(await plain.renderSVG('a -> b'));
      const dealt = face((await renderD2('a -> b')).svg);
      expect(stock).toBeTruthy();
      expect(dealt).toBeTruthy();
      expect(dealt).not.toBe(stock);
    } finally {
      await plain.dispose();
    }
  });

  test('invalid D2 rejects with the D2 message and line number', async () => {
    await expect(renderD2('a -> b\nc -> ')).rejects.toThrow(/line 2.*connection missing destination|2:\d+: connection missing destination/);
  });
});

describe('d2Theme', () => {
  test('maps every D2 colour code to a token value', () => {
    const { themeOverrides, darkThemeOverrides } = d2Theme(tokens);
    const keys = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'aa2', 'aa4', 'aa5', 'ab4', 'ab5'];
    for (const o of [themeOverrides, darkThemeOverrides]) {
      expect(Object.keys(o).sort()).toEqual([...keys].sort());
      for (const v of Object.values(o)) expect(tokenColours.has(String(v).toLowerCase())).toBe(true);
    }
  });

  test('the background is the diagram panel in both themes', () => {
    const { themeOverrides, darkThemeOverrides } = d2Theme(tokens);
    expect(themeOverrides.n7).toBe(tokens.light.panel);
    expect(darkThemeOverrides.n7).toBe(tokens.dark.panel);
  });
});
