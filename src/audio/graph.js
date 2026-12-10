/**
 * Web Audio mixing graph.
 *
 *   bass  -> hard clip ----------\
 *   drums -----------------------+-> preMaster -> low shelf -> blowout clip --\
 *   melody-> soft clip -> duck --/                                            +-> master gain -> limiter -> safety -> out
 *   chops -> soft clip -> chop duck -----------------------------------------/
 *
 * Chops join after the blowout clipper so the beat can be smashed while the
 * clip stays intelligible on top of it. Between the blowout clip and the
 * master gain, the beat passes a low-pass filter and a fade, which stay open
 * except while the intro's beat creeps in (see muffleBeat).
 *
 * Works with both AudioContext and OfflineAudioContext.
 */
import { makeHardClipCurve, makeSoftClipCurve, makeSafetyCurve } from '../core/distortion.js';

/**
 * @typedef {{
 *   masterVolume: number, blowout: number, bassDrive: number,
 *   chopLevel: number, beatLevel: number, warp: number, duck: number
 * }} Mix
 */

/** Default mix settings, all 0..1. */
export const DEFAULT_MIX = Object.freeze({
  masterVolume: 0.8,
  blowout: 0.45,
  bassDrive: 0.6,
  chopLevel: 0.9,
  beatLevel: 0.7,
  warp: 0.5,
  duck: 0.5,
  /** Strength of the random drift and distortion on vocal-break chops. */
  breakFx: 0.6,
  /** Channel levels (1 = unchanged, up to 1.5), on top of Beat and 808 drive. */
  melodyLevel: 1,
  bassLevel: 1,
  drumLevel: 1,
});

/** Chop bus gain at a chopLevel of 1. Above 1 so the clip can sit over the beat. */
export const CHOP_BOOST = 1.6;

/** Fraction of the kick ducking applied to the chops (the melody gets it all). */
export const CHOP_DUCK_RATIO = 0.4;

/**
 * Master clip drive for a blowout amount.
 * @param {number} blowout - 0..1
 * @returns {number}
 */
export function blowoutDrive(blowout) {
  return blowout * 12;
}

/**
 * Low-shelf boost in dB for a blowout amount.
 * @param {number} blowout - 0..1
 * @returns {number}
 */
export function blowoutBassBoost(blowout) {
  return blowout * 9;
}

/**
 * Bass clip drive for a bassDrive amount.
 * @param {number} bassDrive - 0..1
 * @returns {number}
 */
export function bassClipDrive(bassDrive) {
  return bassDrive * 40;
}

/**
 * Create a white-noise buffer used by snares and hats.
 * @param {BaseAudioContext} ctx
 * @param {number} [seconds=1]
 * @returns {AudioBuffer}
 */
export function createNoiseBuffer(ctx, seconds = 1) {
  const length = Math.round(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * Build the mixing graph.
 * @param {BaseAudioContext} ctx
 * @param {Mix} mix
 */
export function createGraph(ctx, mix = DEFAULT_MIX) {
  const g = {
    bassBus: ctx.createGain(),
    bassShaper: ctx.createWaveShaper(),
    bassGain: ctx.createGain(),
    drumBus: ctx.createGain(),
    chopBus: ctx.createGain(),
    chopShaper: ctx.createWaveShaper(),
    chopDuck: ctx.createGain(),
    melodyBus: ctx.createGain(),
    melodyShaper: ctx.createWaveShaper(),
    duck: ctx.createGain(),
    preMaster: ctx.createGain(),
    lowShelf: ctx.createBiquadFilter(),
    blowoutShaper: ctx.createWaveShaper(),
    beatFilter: ctx.createBiquadFilter(),
    beatFade: ctx.createGain(),
    masterGain: ctx.createGain(),
    limiter: ctx.createDynamicsCompressor(),
    safety: ctx.createWaveShaper(),
    analyser: ctx.createAnalyser(),
    noiseBuffer: createNoiseBuffer(ctx),
  };

  g.bassShaper.oversample = '4x';
  g.blowoutShaper.oversample = '4x';
  g.melodyShaper.curve = makeSoftClipCurve(3);
  g.chopShaper.curve = makeSoftClipCurve(1);
  g.lowShelf.type = 'lowshelf';
  g.lowShelf.frequency.value = 90;
  // Open (transparent) except while the intro's beat creeps in; see muffleBeat.
  g.beatFilter.type = 'lowpass';
  g.beatFilter.frequency.value = BEAT_OPEN_CUTOFF;
  // -2 dB leaves room for the compressor's overshoot on fast transients.
  g.limiter.threshold.value = -2;
  g.limiter.knee.value = 0;
  g.limiter.ratio.value = 20;
  g.limiter.attack.value = 0.001;
  g.limiter.release.value = 0.08;
  g.analyser.fftSize = 2048;
  g.safety.curve = makeSafetyCurve();

  g.bassBus.connect(g.bassShaper);
  g.bassShaper.connect(g.bassGain);
  g.bassGain.connect(g.preMaster);
  g.drumBus.connect(g.preMaster);
  g.chopBus.connect(g.chopShaper);
  g.chopShaper.connect(g.chopDuck);
  g.chopDuck.connect(g.masterGain);
  g.melodyBus.connect(g.melodyShaper);
  g.melodyShaper.connect(g.duck);
  g.duck.connect(g.preMaster);
  g.preMaster.connect(g.lowShelf);
  g.lowShelf.connect(g.blowoutShaper);
  g.blowoutShaper.connect(g.beatFilter);
  g.beatFilter.connect(g.beatFade);
  g.beatFade.connect(g.masterGain);
  g.masterGain.connect(g.limiter);
  g.limiter.connect(g.safety);
  g.safety.connect(g.analyser);
  g.analyser.connect(ctx.destination);

  applyMix(ctx, g, mix, true);
  return g;
}

/**
 * A channel level, defaulting to 1 for mixes saved before levels existed.
 * @param {number | undefined} value
 * @returns {number}
 */
function level(value) {
  return value ?? 1;
}

/**
 * Apply mix settings to an existing graph.
 * @param {BaseAudioContext} ctx
 * @param {ReturnType<typeof createGraph>} g
 * @param {Mix} mix
 * @param {boolean} [immediate=false] - Set values instantly instead of smoothing.
 */
export function applyMix(ctx, g, mix, immediate = false) {
  const set = (param, value) => {
    if (immediate) param.value = value;
    else param.setTargetAtTime(value, ctx.currentTime, 0.02);
  };
  g.bassShaper.curve = makeHardClipCurve(bassClipDrive(mix.bassDrive));
  g.blowoutShaper.curve = makeHardClipCurve(blowoutDrive(mix.blowout));
  set(g.lowShelf.gain, blowoutBassBoost(mix.blowout));
  // Clipping raises loudness; pull the bass back a little as drive increases.
  // Bass level is applied after the clipper, so it changes loudness, not drive.
  set(g.bassGain.gain, (0.9 - mix.bassDrive * 0.35) * level(mix.bassLevel));
  set(g.drumBus.gain, mix.beatLevel * level(mix.drumLevel));
  set(g.chopBus.gain, mix.chopLevel * CHOP_BOOST);
  set(g.melodyBus.gain, mix.beatLevel * 0.7 * level(mix.melodyLevel));
  set(g.preMaster.gain, 0.7);
  set(g.masterGain.gain, mix.masterVolume);
}

/** Cutoff (Hz) of the beat filter when it is open: above hearing, so transparent. */
export const BEAT_OPEN_CUTOFF = 20000;

/**
 * Muffle the beat (drums, bass and melody; not the chops or the clip) from
 * `time`: low-passed and quieter, for the intro's creep-in.
 * @param {ReturnType<typeof createGraph>} g
 * @param {number} time
 * @param {{ creepCutoff: number, creepLevel: number }} settings
 */
export function muffleBeat(g, time, { creepCutoff, creepLevel }) {
  g.beatFilter.frequency.cancelScheduledValues(time);
  g.beatFilter.frequency.setValueAtTime(creepCutoff, time);
  g.beatFade.gain.cancelScheduledValues(time);
  g.beatFade.gain.setValueAtTime(creepLevel, time);
}

/**
 * Open the beat back up at `time`: the drop.
 * @param {ReturnType<typeof createGraph>} g
 * @param {number} time
 */
export function openBeat(g, time) {
  g.beatFilter.frequency.cancelScheduledValues(time);
  g.beatFilter.frequency.setValueAtTime(BEAT_OPEN_CUTOFF, time);
  g.beatFade.gain.cancelScheduledValues(time);
  g.beatFade.gain.setValueAtTime(1, time);
}

/**
 * Pump the melody (fully) and the chops (partly) down on a kick, sidechain style.
 * @param {ReturnType<typeof createGraph>} g
 * @param {number} time
 * @param {number} depth - 0..1
 * @param {number} [release=0.18] - Seconds.
 */
export function duckAt(g, time, depth, release = 0.18) {
  if (depth <= 0.01) return;
  for (const [param, amount] of [
    [g.duck.gain, depth],
    [g.chopDuck.gain, depth * CHOP_DUCK_RATIO],
  ]) {
    const floor = Math.max(0.05, 1 - amount * 0.9);
    param.cancelScheduledValues(time);
    param.setValueAtTime(1, time);
    param.linearRampToValueAtTime(floor, time + 0.01);
    param.linearRampToValueAtTime(1, time + 0.01 + release);
  }
}
