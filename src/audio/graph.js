/**
 * Web Audio mixing graph.
 *
 *   bass  -> hard clip ---------------------------\
 *   drums -------------------------------------------> preMaster -> low shelf -> blowout clip
 *   chops -> duck -------------------------------/                     -> master gain -> limiter -> analyser -> out
 *   stabs -> soft clip -> duck ------------------/
 *
 * Works with both AudioContext and OfflineAudioContext.
 */
import { makeHardClipCurve, makeSoftClipCurve } from '../core/distortion.js';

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
  chopLevel: 0.85,
  beatLevel: 0.8,
  warp: 0.5,
  duck: 0.5,
});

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
    stabBus: ctx.createGain(),
    stabShaper: ctx.createWaveShaper(),
    duck: ctx.createGain(),
    preMaster: ctx.createGain(),
    lowShelf: ctx.createBiquadFilter(),
    blowoutShaper: ctx.createWaveShaper(),
    masterGain: ctx.createGain(),
    limiter: ctx.createDynamicsCompressor(),
    analyser: ctx.createAnalyser(),
    noiseBuffer: createNoiseBuffer(ctx),
  };

  g.bassShaper.oversample = '4x';
  g.blowoutShaper.oversample = '4x';
  g.stabShaper.curve = makeSoftClipCurve(3);
  g.lowShelf.type = 'lowshelf';
  g.lowShelf.frequency.value = 90;
  g.limiter.threshold.value = -1;
  g.limiter.knee.value = 0;
  g.limiter.ratio.value = 20;
  g.limiter.attack.value = 0.001;
  g.limiter.release.value = 0.08;
  g.analyser.fftSize = 2048;

  g.bassBus.connect(g.bassShaper);
  g.bassShaper.connect(g.bassGain);
  g.bassGain.connect(g.preMaster);
  g.drumBus.connect(g.preMaster);
  g.chopBus.connect(g.duck);
  g.stabBus.connect(g.stabShaper);
  g.stabShaper.connect(g.duck);
  g.duck.connect(g.preMaster);
  g.preMaster.connect(g.lowShelf);
  g.lowShelf.connect(g.blowoutShaper);
  g.blowoutShaper.connect(g.masterGain);
  g.masterGain.connect(g.limiter);
  g.limiter.connect(g.analyser);
  g.analyser.connect(ctx.destination);

  applyMix(ctx, g, mix, true);
  return g;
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
  set(g.bassGain.gain, 0.9 - mix.bassDrive * 0.35);
  set(g.drumBus.gain, mix.beatLevel);
  set(g.chopBus.gain, mix.chopLevel);
  set(g.stabBus.gain, mix.beatLevel * 0.7);
  set(g.preMaster.gain, 0.7);
  set(g.masterGain.gain, mix.masterVolume);
}

/**
 * Pump the chop/stab bus down on a kick (sidechain-style ducking).
 * @param {ReturnType<typeof createGraph>} g
 * @param {number} time
 * @param {number} depth - 0..1
 * @param {number} [release=0.18] - Seconds.
 */
export function duckAt(g, time, depth, release = 0.18) {
  if (depth <= 0.01) return;
  const floor = Math.max(0.05, 1 - depth * 0.9);
  const p = g.duck.gain;
  p.cancelScheduledValues(time);
  p.setValueAtTime(1, time);
  p.linearRampToValueAtTime(floor, time + 0.01);
  p.linearRampToValueAtTime(1, time + 0.01 + release);
}
