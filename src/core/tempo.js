/**
 * Tempo limits and the BPM presets offered in the header.
 */

export const BPM_MIN = 60;
export const BPM_MAX = 200;

/** The meme genres share their presets: their edits mix freely. */
const MEME_STYLES = Object.freeze(['phonk', 'funk', 'polka']);

/**
 * @typedef {{ bpm: number, label: string, styles?: readonly string[] }} BpmPreset
 * A preset with `styles` is offered only in those genres; without, in all.
 */

/**
 * Popular tempos, slowest first.
 * @type {ReadonlyArray<BpmPreset>}
 */
export const BPM_PRESETS = Object.freeze(
  [
    { bpm: 80, label: 'Slowed' },
    { bpm: 112, label: 'Country', styles: ['country'] },
    { bpm: 120, label: 'Memphis phonk', styles: MEME_STYLES },
    { bpm: 120, label: 'Classic house', styles: ['house'] },
    { bpm: 124, label: 'House', styles: ['house'] },
    { bpm: 124, label: 'K-pop', styles: ['kpop'] },
    { bpm: 130, label: 'Brazilian funk', styles: MEME_STYLES },
    { bpm: 132, label: 'Medium swing', styles: ['jazz'] },
    { bpm: 138, label: 'Trance', styles: ['trance'] },
    { bpm: 140, label: 'Drift phonk', styles: MEME_STYLES },
    { bpm: 150, label: 'Hard drift', styles: MEME_STYLES },
    { bpm: 160, label: 'Sped up' },
    { bpm: 165, label: 'Death metal', styles: ['deathmetal'] },
    { bpm: 175, label: 'Nightcore' },
  ].map((p) => Object.freeze({ ...p, ...(p.styles && { styles: Object.freeze([...p.styles]) }) })),
);

/**
 * The presets offered in a genre, slowest first.
 * @param {string} styleId
 * @returns {BpmPreset[]}
 */
export function presetsForStyle(styleId) {
  return BPM_PRESETS.filter((p) => !p.styles || p.styles.includes(styleId));
}

/**
 * The genre's preset with exactly this tempo, if any.
 * @param {number} bpm
 * @param {string} styleId
 * @returns {BpmPreset | null}
 */
export function presetForBpm(bpm, styleId) {
  return presetsForStyle(styleId).find((p) => p.bpm === bpm) ?? null;
}
