/**
 * The two Shiki themes for code blocks, made from the dealt palette (src/design/tokens.ts) so code
 * reads as part of the page: the block sits on `surface`, plain code is `ink`, comments `muted`, and
 * the few token hues are the blueprint blue and its neighbours, darkened (light) or lifted (dark)
 * until each reaches 4.5:1 on the block. None is violet (test/tokens.test.ts checks both rules).
 */
import { tokens } from './tokens';

export interface CodePalette {
  bg: string;
  fg: string;
  comment: string;
  keyword: string;
  string: string;
  number: string;
  fn: string;
  type: string;
}

export const codePalettes: { light: CodePalette; dark: CodePalette } = {
  light: {
    bg: tokens.light.surface,
    fg: tokens.light.ink,
    comment: '#55534b',
    keyword: '#1a4bb8',
    string: '#2a5a2b',
    number: '#8f3610',
    fn: '#1a5c66',
    type: '#7a4a00',
  },
  dark: {
    bg: tokens.dark.surface,
    fg: tokens.dark.ink,
    comment: '#a3a29d',
    keyword: '#93b4ff',
    string: '#a9cf8c',
    number: '#f0a878',
    fn: '#7fd0d4',
    type: '#e6c27a',
  },
};

function theme(name: string, type: 'light' | 'dark', p: CodePalette) {
  return {
    name,
    type,
    colors: { 'editor.background': p.bg, 'editor.foreground': p.fg },
    tokenColors: [
      { settings: { foreground: p.fg, background: p.bg } },
      { scope: ['comment', 'punctuation.definition.comment', 'string.comment'], settings: { foreground: p.comment, fontStyle: 'italic' } },
      {
        scope: ['keyword', 'storage', 'storage.type', 'storage.modifier', 'keyword.operator.new', 'keyword.control', 'variable.language'],
        settings: { foreground: p.keyword },
      },
      { scope: ['string', 'string.quoted', 'string.template', 'markup.inline.raw', 'string.regexp'], settings: { foreground: p.string } },
      { scope: ['constant.numeric', 'constant.language', 'constant.character', 'constant.other', 'support.constant'], settings: { foreground: p.number } },
      { scope: ['entity.name.function', 'support.function', 'meta.function-call entity.name.function'], settings: { foreground: p.fn } },
      {
        scope: ['entity.name.type', 'entity.name.class', 'support.type', 'support.class', 'entity.other.inherited-class', 'entity.name.tag'],
        settings: { foreground: p.type },
      },
      { scope: ['entity.other.attribute-name', 'variable.parameter', 'meta.property-name', 'support.type.property-name'], settings: { foreground: p.fn } },
      { scope: ['markup.heading', 'markup.bold'], settings: { fontStyle: 'bold' } },
      { scope: ['markup.italic'], settings: { fontStyle: 'italic' } },
      { scope: ['markup.deleted'], settings: { foreground: p.number } },
      { scope: ['markup.inserted'], settings: { foreground: p.string } },
    ],
  };
}

export const shikiThemes = {
  light: theme('ryzenic-stone-light', 'light', codePalettes.light),
  dark: theme('ryzenic-stone-dark', 'dark', codePalettes.dark),
};
