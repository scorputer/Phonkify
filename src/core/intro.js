/**
 * The "Original → warp → drop" intro.
 *
 * The clip plays untouched until part-way through its last syllable. There
 * the tape slows down (the "warp"), the last syllable stutters downward in
 * pitch over a noise riser, and the beat drops on the next bar line.
 * All times are seconds relative to the start of the intro.
 */
import { sixteenthDuration } from './music.js';

/** Defaults for {@link planIntro}. */
export const INTRO_DEFAULTS = Object.freeze({
  /** How far into the last slice the warp begins (0..1). */
  warpFraction: 0.55,
  /** Tape-stop length in sixteenth notes. */
  tapeStopSteps: 3,
  /** Number of sixteenth-note stutters between the tape stop and the drop. */
  stutterSteps: 8,
  /** Pitch (semitones) of each stutter, cycled if stutterSteps is longer. */
  stutterPitches: Object.freeze([0, 0, -1, -2, -3, -5, -7, -12]),
  /** Playback rate the tape slows to. */
  tapeStopRate: 0.3,
});

/**
 * @typedef {{
 *   warpTime: number, tapeStopDuration: number, tapeStopRate: number,
 *   lastSlice: number, stutters: { time: number, pitch: number }[],
 *   riserStart: number, beatStart: number
 * }} IntroPlan
 */

/**
 * Plan the intro for a clip.
 * @param {{ slices: { start: number, end: number }[], sampleRate: number, bpm: number }} clip
 * @param {Partial<typeof INTRO_DEFAULTS>} [options]
 * @returns {IntroPlan | null} null when there is nothing to play.
 */
export function planIntro({ slices, sampleRate, bpm }, options = {}) {
  if (!slices.length || !(sampleRate > 0)) return null;
  const opts = { ...INTRO_DEFAULTS, ...options };
  const step = sixteenthDuration(bpm);
  const lastSlice = slices.length - 1;
  const last = slices[lastSlice];
  const fraction = Math.min(1, Math.max(0, opts.warpFraction));
  const warpTime = (last.start + (last.end - last.start) * fraction) / sampleRate;
  const tapeStopDuration = opts.tapeStopSteps * step;
  const stutterStart = warpTime + tapeStopDuration;
  const stutters = Array.from({ length: opts.stutterSteps }, (_, i) => ({
    time: stutterStart + i * step,
    pitch: opts.stutterPitches[i % opts.stutterPitches.length],
  }));
  return {
    warpTime,
    tapeStopDuration,
    tapeStopRate: opts.tapeStopRate,
    lastSlice,
    stutters,
    riserStart: warpTime,
    beatStart: stutterStart + opts.stutterSteps * step,
  };
}
