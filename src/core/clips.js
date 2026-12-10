/**
 * The source-clip list behind the "Clip" dropdown: the demo clip, then the
 * files and recordings used in this visit, newest first. Nothing is saved
 * between visits; the list only lives in memory.
 *
 * Pure: entries carry an opaque `data` payload (the decoded audio) that this
 * module never looks at.
 */

/** How many loaded files and recordings the list keeps (the demo is extra). */
export const MAX_SESSION_CLIPS = 5;

/** Id of the built-in demo clip, always first in the list. */
export const DEMO_CLIP_ID = 'demo';

/** @typedef {'demo' | 'file' | 'recording'} ClipKind */

/**
 * @template T
 * @typedef {{ id: string, name: string, kind: ClipKind, data: T }} Clip
 */

/**
 * The list with just the demo clip.
 * @template T
 * @param {T} data
 * @returns {Clip<T>[]}
 */
export function createClipList(data) {
  return [{ id: DEMO_CLIP_ID, name: 'Demo clip', kind: 'demo', data }];
}

/**
 * Add a clip after the demo, newest first, dropping the oldest beyond
 * MAX_SESSION_CLIPS. Returns a new list.
 * @template T
 * @param {Clip<T>[]} list
 * @param {Clip<T>} clip
 * @param {number} [max=MAX_SESSION_CLIPS]
 * @returns {Clip<T>[]}
 */
export function addClip(list, clip, max = MAX_SESSION_CLIPS) {
  if (clip.kind === 'demo') throw new RangeError('The demo clip is always in the list.');
  const demo = list.filter((c) => c.kind === 'demo');
  const others = list.filter((c) => c.kind !== 'demo' && c.id !== clip.id);
  return [...demo, clip, ...others].slice(0, demo.length + Math.max(0, max));
}

/**
 * Find a clip by id.
 * @template T
 * @param {Clip<T>[]} list
 * @param {string} id
 * @returns {Clip<T> | null}
 */
export function findClip(list, id) {
  return list.find((c) => c.id === id) ?? null;
}

/**
 * Name for the next mic recording: "Recording 1", "Recording 2", …
 * @param {number} count - Recordings made so far this visit.
 * @returns {string}
 */
export function recordingName(count) {
  return `Recording ${count + 1}`;
}

/**
 * Label for a clip in the dropdown, e.g. "🎤 Recording 2 (3.4 s)".
 * @param {{ name: string, kind: ClipKind }} clip
 * @param {number} [seconds] - Clip length, shown when known.
 * @returns {string}
 */
export function clipLabel(clip, seconds) {
  const icon = { demo: '★', file: '📄', recording: '🎤' }[clip.kind] ?? '';
  const length = Number.isFinite(seconds) ? ` (${seconds.toFixed(1)} s)` : '';
  return `${icon} ${clip.name}${length}`.trim();
}

/**
 * File name for saving a recording, safe for any file system.
 * @param {string} name - e.g. "Recording 2".
 * @returns {string} e.g. "phonkify-recording-2.wav".
 */
export function recordingFileName(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `phonkify-${slug || 'recording'}.wav`;
}
