/**
 * Sampled instruments, the pure part: which recorded note plays a requested
 * note and how fast, and checking the sample licence manifest.
 *
 * An instrument is a set of "zones": recordings at known MIDI notes. A note
 * between zones plays the nearest recording, sped up or slowed down.
 */

/** @typedef {{ midi: number, url: string }} SampleZone */

/** Licences a shipped sample may have. CC0 needs no credit and has no conditions. */
export const ALLOWED_SAMPLE_LICENSES = Object.freeze(['CC0-1.0']);

/** Furthest a recording is stretched, in semitones, before it sounds wrong. */
export const MAX_STRETCH_SEMITONES = 7;

/**
 * The zone nearest to `midi` and the playback rate that reaches it.
 * Ties go to the lower recording (slowing down sounds better than speeding up).
 * @param {readonly SampleZone[]} zones
 * @param {number} midi
 * @returns {{ zone: SampleZone, rate: number, semitones: number } | null}
 */
export function nearestZone(zones, midi) {
  let best = null;
  for (const zone of zones) {
    const distance = Math.abs(midi - zone.midi);
    const bestDistance = best ? Math.abs(midi - best.midi) : Infinity;
    if (distance < bestDistance || (distance === bestDistance && zone.midi < best.midi)) {
      best = zone;
    }
  }
  if (!best) return null;
  const semitones = midi - best.midi;
  return { zone: best, rate: Math.pow(2, semitones / 12), semitones };
}

/**
 * Notes a zone set cannot reach without stretching a recording further than
 * MAX_STRETCH_SEMITONES, over a range. Used by the tests to check coverage.
 * @param {readonly SampleZone[]} zones
 * @param {number} low - Lowest MIDI note needed.
 * @param {number} high - Highest MIDI note needed.
 * @returns {number[]}
 */
export function uncoveredNotes(zones, low, high) {
  const out = [];
  for (let midi = low; midi <= high; midi++) {
    const hit = nearestZone(zones, midi);
    if (!hit || Math.abs(hit.semitones) > MAX_STRETCH_SEMITONES) out.push(midi);
  }
  return out;
}

/**
 * Problems with the sample manifest (samples/manifest.json); empty when valid.
 * @param {unknown} manifest
 * @returns {string[]}
 */
export function manifestProblems(manifest) {
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.packs)) {
    return ['manifest must have a "packs" array'];
  }
  const problems = [];
  const ids = new Set();
  const files = new Set();
  manifest.packs.forEach((pack, i) => {
    const where = `pack ${pack?.id ?? i}`;
    for (const key of ['id', 'name', 'author', 'license', 'source']) {
      if (typeof pack?.[key] !== 'string' || !pack[key]) problems.push(`${where}: missing ${key}`);
    }
    if (ids.has(pack?.id)) problems.push(`${where}: duplicate id`);
    ids.add(pack?.id);
    if (pack?.license && !ALLOWED_SAMPLE_LICENSES.includes(pack.license)) {
      problems.push(`${where}: licence ${pack.license} is not allowed`);
    }
    if (typeof pack?.source === 'string' && !/^https:\/\//.test(pack.source)) {
      problems.push(`${where}: source must be an https:// address`);
    }
    if (!Array.isArray(pack?.files) || pack.files.length === 0) {
      problems.push(`${where}: no files`);
      return;
    }
    for (const file of pack.files) {
      if (typeof file !== 'string' || !/^[a-z0-9/_.-]+$/.test(file) || file.includes('..')) {
        problems.push(`${where}: bad file name ${JSON.stringify(file)}`);
      } else if (files.has(file)) {
        problems.push(`${where}: ${file} is listed twice`);
      }
      files.add(file);
    }
  });
  return problems;
}

/**
 * Every file the manifest lists, relative to samples/.
 * @param {{ packs: { files: string[] }[] }} manifest
 * @returns {string[]}
 */
export function manifestFiles(manifest) {
  return manifest.packs.flatMap((p) => p.files);
}
