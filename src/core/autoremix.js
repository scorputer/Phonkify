/**
 * Auto-remix: while playing, remix at the end of every N loops, keeping the
 * style, tempo, locked instruments and mix. The setting is remembered.
 */

/** Choices for how often to remix, in loops. */
export const AUTO_REMIX_EVERY = Object.freeze([1, 2, 4]);

/** @typedef {{ on: boolean, every: number }} AutoRemixSetting */

/** @type {Readonly<AutoRemixSetting>} */
export const DEFAULT_AUTO_REMIX = Object.freeze({ on: true, every: 2 });

/** localStorage key for the saved setting. */
export const AUTO_REMIX_STORAGE_KEY = 'phonkify.autoRemix';

/**
 * Whether to remix after `loopsDone` completed loops.
 * @param {number} loopsDone - 1 after the first full loop.
 * @param {number} every
 * @returns {boolean}
 */
export function isRemixLoop(loopsDone, every) {
  return loopsDone > 0 && every > 0 && loopsDone % every === 0;
}

/**
 * Read a saved setting, falling back to the default for anything missing or invalid.
 * @param {string | null} json
 * @returns {AutoRemixSetting}
 */
export function parseAutoRemix(json) {
  const saved = safeParse(json);
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_AUTO_REMIX };
  return {
    on: typeof saved.on === 'boolean' ? saved.on : DEFAULT_AUTO_REMIX.on,
    every: AUTO_REMIX_EVERY.includes(saved.every) ? saved.every : DEFAULT_AUTO_REMIX.every,
  };
}

/**
 * JSON.parse that returns null instead of throwing.
 * @param {string | null} json
 * @returns {unknown}
 */
function safeParse(json) {
  try {
    return JSON.parse(json ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Serialise a setting for storage.
 * @param {AutoRemixSetting} setting
 * @returns {string}
 */
export function serializeAutoRemix(setting) {
  return JSON.stringify(parseAutoRemix(JSON.stringify(setting)));
}
