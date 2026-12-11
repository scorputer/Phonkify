/**
 * Skins: one engine, several apps. A skin is plain data that decides how the
 * app looks (name, colours) and which genres it offers. Musinity is the
 * parent app with every genre; Phonkify is the phonk-loop skin.
 *
 * A skin is chosen by the page address: `?skin=phonkify` (the /phonkify/
 * folder redirects there). Anything else gets the default, Musinity.
 */
import { STYLES, ORIGINAL_STYLE } from './styles.js';

/**
 * @typedef {{
 *   id: string, name: string, title: string, tagline: string,
 *   styles: readonly string[], defaultStyle: string,
 *   theme: Readonly<{ accent: string, accent2: string, accentText: string }>
 * }} Skin
 */

/** @type {Readonly<Record<string, Skin>>} */
export const SKINS = Object.freeze({
  musinity: Object.freeze({
    id: 'musinity',
    name: 'MUSINITY',
    title: 'Musinity',
    tagline: 'Chop any recording into a track in the genre of your choice.',
    styles: Object.freeze([
      ORIGINAL_STYLE,
      'phonk',
      'funk',
      'polka',
      'house',
      'country',
      'deathmetal',
      'trance',
      'kpop',
      'jazz',
    ]),
    defaultStyle: 'phonk',
    theme: Object.freeze({ accent: '#06b6d4', accent2: '#f59e0b', accentText: '#fde68a' }),
  }),
  phonkify: Object.freeze({
    id: 'phonkify',
    name: 'PHONKIFY',
    title: 'Phonkify',
    tagline: 'Chop any recording into Original / Phonk / Funk / Polka meme remixes.',
    styles: Object.freeze([ORIGINAL_STYLE, 'phonk', 'funk', 'polka']),
    defaultStyle: 'phonk',
    theme: Object.freeze({ accent: '#a855f7', accent2: '#ec4899', accentText: '#fbcfe8' }),
  }),
});

/** The skin used when the address names none (or an unknown one). */
export const DEFAULT_SKIN_ID = 'musinity';

/**
 * Look up a skin, throwing on unknown ids.
 * @param {string} id
 * @returns {Skin}
 */
export function getSkin(id) {
  const skin = SKINS[id];
  if (!skin) throw new RangeError(`Unknown skin "${id}"`);
  return skin;
}

/**
 * The skin a page address asks for.
 * @param {string} search - `location.search`, e.g. "?skin=phonkify".
 * @returns {Skin}
 */
export function skinFromSearch(search) {
  const id = new URLSearchParams(search).get('skin')?.toLowerCase();
  return SKINS[id] ?? SKINS[DEFAULT_SKIN_ID];
}

/**
 * The skin to play a style in: `current` if it offers the style, otherwise
 * the first skin that does (Musinity offers every genre).
 * @param {string} styleId
 * @param {Skin} current
 * @returns {Skin | null} null when no skin offers the style.
 */
export function skinForStyle(styleId, current) {
  if (current.styles.includes(styleId)) return current;
  return Object.values(SKINS).find((s) => s.styles.includes(styleId)) ?? null;
}

/**
 * Relative address that opens a skin, optionally loading a beat code.
 * @param {Skin} skin
 * @param {string} [code]
 * @returns {string} e.g. "?skin=musinity&code=K1-…".
 */
export function skinUrl(skin, code) {
  const params = new URLSearchParams({ skin: skin.id });
  if (code) params.set('code', code);
  return `?${params}`;
}

/**
 * CSS custom properties for a skin's theme.
 * @param {Skin} skin
 * @returns {Record<string, string>}
 */
export function themeVariables(skin) {
  return {
    '--accent': skin.theme.accent,
    '--accent-2': skin.theme.accent2,
    '--accent-text': skin.theme.accentText,
  };
}

/**
 * Problems with a skin's configuration, for the tests; empty when valid.
 * @param {Skin} skin
 * @returns {string[]}
 */
export function skinProblems(skin) {
  const problems = [];
  for (const key of ['id', 'name', 'title', 'tagline']) {
    if (typeof skin[key] !== 'string' || !skin[key]) problems.push(`missing ${key}`);
  }
  if (!Array.isArray(skin.styles) || skin.styles.length === 0) {
    problems.push('no styles');
  } else {
    for (const id of skin.styles) if (!STYLES[id]) problems.push(`unknown style "${id}"`);
    if (new Set(skin.styles).size !== skin.styles.length) problems.push('duplicate styles');
    if (!skin.styles.includes(skin.defaultStyle)) problems.push('default style not offered');
    // Keys 1-9 and 0 pick the genres.
    if (skin.styles.length > 10) problems.push('more styles than number keys');
  }
  for (const key of ['accent', 'accent2', 'accentText']) {
    if (!/^#[0-9a-f]{6}$/i.test(skin.theme?.[key] ?? '')) problems.push(`bad theme ${key}`);
  }
  return problems;
}

/**
 * The genre a number key picks: 1-9 for the first nine, 0 for the tenth.
 * @param {Skin} skin
 * @param {string} key - KeyboardEvent.key.
 * @returns {string | null} Style id, or null when the key picks none.
 */
export function styleForKey(skin, key) {
  if (!/^[0-9]$/.test(key)) return null;
  const index = key === '0' ? 9 : Number(key) - 1;
  return skin.styles[index] ?? null;
}

/**
 * The genre shortcut keys, as HTML: "1-7", or "1-9, 0" with ten genres.
 * @param {number} count - Number of genres.
 * @returns {string}
 */
export function styleKeysHtml(count) {
  if (count <= 1) return '<kbd>1</kbd>';
  if (count <= 9) return `<kbd>1</kbd>–<kbd>${count}</kbd>`;
  return '<kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd>';
}
