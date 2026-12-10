/**
 * The intro: the clip plays clean, one loud hit, the clip again, then the beat
 * creeps in muffled for half a loop and drops in full on a bar line.
 *
 * Timeline (seconds from the start of the intro):
 *
 *   0            clip, clean
 *   hit.time     one loud hit from the coming beat's own instruments
 *   secondPlay   clip again; it tape-stops ("warps") into the drop if it is
 *                still playing, or warps on its last syllable if it ends sooner
 *   creepStart   halfway through the second play: the beat starts, muffled and
 *                quiet, with a riser under it (no vocal chops yet)
 *   beatStart    `creepSteps` later, a bar line: the full beat drops
 *
 * Everything here is pure, so the plan is the same for the live transport and
 * the WAV export, and the hit is picked from the song's seed, so a beat code
 * reproduces it.
 */
import { sixteenthDuration } from './music.js';
import { createRng, pick } from './random.js';
import { BASS_ROOT_MIDI, MELODY_ROOT_MIDI } from './styles.js';

/** Defaults for {@link planIntro}. */
export const INTRO_DEFAULTS = Object.freeze({
  /** Sixteenths between the hit and the second play, so the hit can ring. */
  hitGapSteps: 4,
  /** How far through the second play the beat starts creeping in (0..1). */
  creepAt: 0.5,
  /** Length of the creep-in in sixteenths: half a four-bar loop, two bars. */
  creepSteps: 32,
  /** Low-pass cutoff (Hz) that muffles the beat while it creeps in. */
  creepCutoff: 450,
  /** Beat level while it creeps in, relative to the full drop. */
  creepLevel: 0.35,
  /** How far into the last slice a short clip warps (0..1). */
  warpFraction: 0.55,
  /** Tape-stop length in sixteenth notes. */
  tapeStopSteps: 3,
  /** Playback rate the tape slows to. */
  tapeStopRate: 0.3,
});

/** Salt for the hit's random stream, apart from the song's other picks. */
export const INTRO_SEED_SALT = 0x165667b1;

/** Level of the hit; melody notes normally play at 0.45, the 808 at 0.95. */
export const INTRO_HIT_VOL = Object.freeze({ melody: 1, layer: 1, bass: 1.2 });

/**
 * @typedef {{ lane: 'melody' | 'layer' | 'bass', voice: string, note: number, vol: number }} IntroHit
 */

/**
 * @typedef {{
 *   hit: IntroHit & { time: number, duration: number },
 *   secondPlay: number, creepStart: number, creepSteps: number,
 *   creepCutoff: number, creepLevel: number,
 *   warpTime: number, tapeStopDuration: number, tapeStopRate: number,
 *   riserStart: number, beatStart: number
 * }} IntroPlan
 */

/**
 * First note of a lane, or `fallback` when the lane is silent.
 * @param {(number | { note: number } | null)[] | undefined} lane
 * @param {number} fallback
 * @returns {number}
 */
function firstNote(lane, fallback) {
  const hit = lane?.find((v) => v != null);
  if (hit == null) return fallback;
  return typeof hit === 'number' ? hit : hit.note;
}

/**
 * Pick the intro's loud hit from the song's own voices: its melody, its layer
 * (when it has one) or its bass. Deterministic for a given seed and voices.
 * @param {import('./pattern.js').Song} song
 * @returns {IntroHit}
 */
export function pickIntroHit(song) {
  const { voices, lanes } = song;
  const options = [
    { lane: 'melody', voice: voices.melody, note: firstNote(lanes.melody, MELODY_ROOT_MIDI) },
    { lane: 'bass', voice: voices.bass, note: firstNote(lanes.bass, BASS_ROOT_MIDI) },
  ];
  if (voices.layer && voices.layer !== 'none') {
    options.push({
      lane: 'layer',
      voice: voices.layer,
      note: firstNote(lanes.layer, MELODY_ROOT_MIDI),
    });
  }
  const choice = pick(createRng((song.seed ^ INTRO_SEED_SALT) >>> 0), options);
  return { ...choice, vol: INTRO_HIT_VOL[choice.lane] };
}

/**
 * The song as it plays while creeping in: the beat without the vocal chops,
 * which would talk over the clip's second play.
 * @param {import('./pattern.js').Song} song
 * @returns {import('./pattern.js').Song}
 */
export function creepSong(song) {
  return { ...song, lanes: { ...song.lanes, chop: song.lanes.chop.map(() => null) } };
}

/**
 * Plan the intro for a clip and the song it leads into.
 * @param {{
 *   duration: number, slices: { start: number, end: number }[], sampleRate: number,
 *   song: import('./pattern.js').Song
 * }} clip
 * @param {Partial<typeof INTRO_DEFAULTS>} [options]
 * @returns {IntroPlan | null} null when there is nothing to play.
 */
export function planIntro({ duration, slices, sampleRate, song }, options = {}) {
  if (!song || song.original || !(duration > 0) || !slices.length || !(sampleRate > 0)) {
    return null;
  }
  const opts = { ...INTRO_DEFAULTS, ...options };
  const step = sixteenthDuration(song.bpm);
  const hitTime = duration;
  const secondPlay = hitTime + opts.hitGapSteps * step;
  const creepStart = secondPlay + duration * Math.min(1, Math.max(0, opts.creepAt));
  const beatStart = creepStart + opts.creepSteps * step;
  const tapeStopDuration = opts.tapeStopSteps * step;

  // A clip still playing at the drop tape-stops right into it; a shorter one
  // warps on its last syllable, like the old intro.
  const intoDrop = beatStart - tapeStopDuration;
  let warpTime = intoDrop;
  if (secondPlay + duration <= beatStart) {
    const last = slices[slices.length - 1];
    const fraction = Math.min(1, Math.max(0, opts.warpFraction));
    const offset = (last.start + (last.end - last.start) * fraction) / sampleRate;
    warpTime = Math.min(secondPlay + offset, intoDrop);
  }
  warpTime = Math.max(secondPlay, warpTime);

  return {
    hit: { ...pickIntroHit(song), time: hitTime, duration: opts.hitGapSteps * step },
    secondPlay,
    creepStart,
    creepSteps: opts.creepSteps,
    creepCutoff: opts.creepCutoff,
    creepLevel: opts.creepLevel,
    warpTime,
    tapeStopDuration,
    tapeStopRate: opts.tapeStopRate,
    riserStart: creepStart,
    beatStart,
  };
}
