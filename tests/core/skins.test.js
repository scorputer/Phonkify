import { describe, it, expect } from 'vitest';
import {
  SKINS,
  DEFAULT_SKIN_ID,
  getSkin,
  skinFromSearch,
  skinForStyle,
  skinUrl,
  themeVariables,
  skinProblems,
} from '../../src/core/skins.js';
import { STYLES, ORIGINAL_STYLE } from '../../src/core/styles.js';
import { STYLE_LETTERS } from '../../src/core/beatcode.js';

describe('skins', () => {
  it('are all valid', () => {
    for (const skin of Object.values(SKINS)) expect(skinProblems(skin), skin.id).toEqual([]);
  });

  it('make Musinity the parent app offering every genre', () => {
    expect(DEFAULT_SKIN_ID).toBe('musinity');
    expect([...SKINS.musinity.styles].sort()).toEqual(Object.keys(STYLES).sort());
  });

  it('keep Phonkify exactly as it was in v7.6', () => {
    const p = SKINS.phonkify;
    expect(p.name).toBe('PHONKIFY');
    expect(p.styles).toEqual([ORIGINAL_STYLE, 'phonk', 'funk', 'polka']);
    expect(p.defaultStyle).toBe('phonk');
    expect(p.theme).toEqual({ accent: '#a855f7', accent2: '#ec4899', accentText: '#fbcfe8' });
  });

  it('look different from each other', () => {
    expect(SKINS.musinity.theme.accent).not.toBe(SKINS.phonkify.theme.accent);
    expect(SKINS.musinity.name).not.toBe(SKINS.phonkify.name);
  });

  it('getSkin throws on unknown ids', () => {
    expect(getSkin('phonkify')).toBe(SKINS.phonkify);
    expect(() => getSkin('nope')).toThrow(RangeError);
  });
});

describe('skinFromSearch', () => {
  it('reads ?skin=, any case, defaulting to Musinity', () => {
    expect(skinFromSearch('?skin=phonkify').id).toBe('phonkify');
    expect(skinFromSearch('?code=P1-x&skin=PHONKIFY').id).toBe('phonkify');
    expect(skinFromSearch('').id).toBe('musinity');
    expect(skinFromSearch('?skin=').id).toBe('musinity');
    expect(skinFromSearch('?skin=evil<script>').id).toBe('musinity');
    expect(skinFromSearch('?skin=toString').id).toBe('musinity');
  });
});

describe('skinForStyle', () => {
  const narrow = { ...SKINS.phonkify, id: 'narrow', styles: [ORIGINAL_STYLE, 'phonk'] };

  it('stays in the current skin when it offers the style', () => {
    expect(skinForStyle('phonk', narrow)).toBe(narrow);
  });

  it('finds a skin that offers it, or null', () => {
    expect(skinForStyle('polka', narrow)).toBe(SKINS.musinity);
    expect(skinForStyle('opera', narrow)).toBeNull();
  });
});

describe('skinUrl and theme', () => {
  it('builds a relative address, encoding the code', () => {
    expect(skinUrl(SKINS.phonkify)).toBe('?skin=phonkify');
    expect(skinUrl(SKINS.musinity, 'K1-0000000b-133-21432')).toBe(
      '?skin=musinity&code=K1-0000000b-133-21432',
    );
    expect(skinUrl(SKINS.musinity, 'a b&c')).toBe('?skin=musinity&code=a+b%26c');
  });

  it('exposes the theme as CSS variables', () => {
    expect(themeVariables(SKINS.phonkify)).toEqual({
      '--accent': '#a855f7',
      '--accent-2': '#ec4899',
      '--accent-text': '#fbcfe8',
    });
  });
});

describe('skinProblems', () => {
  const good = SKINS.phonkify;

  it('reports each kind of mistake', () => {
    expect(skinProblems({ ...good, name: '' })).toContain('missing name');
    expect(skinProblems({ ...good, styles: [] })).toContain('no styles');
    expect(skinProblems({ ...good, styles: ['phonk', 'opera'] })).toContain(
      'unknown style "opera"',
    );
    expect(skinProblems({ ...good, styles: ['phonk', 'phonk'] })).toContain('duplicate styles');
    expect(skinProblems({ ...good, defaultStyle: 'funk', styles: ['phonk'] })).toContain(
      'default style not offered',
    );
    expect(skinProblems({ ...good, styles: Array(11).fill('phonk') })).toContain(
      'more styles than number keys',
    );
    expect(skinProblems({ ...good, theme: { ...good.theme, accent: 'red' } })).toContain(
      'bad theme accent',
    );
    expect(skinProblems({ ...good, theme: undefined })).toContain('bad theme accent2');
  });
});

describe('beat-code letters', () => {
  it('come from the styles: one per beat style, all different, none for Original', () => {
    const beatStyles = Object.keys(STYLES).filter((id) => id !== ORIGINAL_STYLE);
    expect(Object.keys(STYLE_LETTERS).sort()).toEqual(beatStyles.sort());
    const letters = Object.values(STYLE_LETTERS);
    expect(new Set(letters).size).toBe(letters.length);
    for (const l of letters) expect(l).toMatch(/^[A-Z]$/);
    expect(STYLE_LETTERS).toMatchObject({ phonk: 'P', funk: 'F', polka: 'K' });
  });
});
