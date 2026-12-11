/**
 * Synthesised instruments. Each function schedules one note at `time` and
 * connects it to `dest`; nodes clean themselves up when they stop.
 */
import { midiToFreq, semitonesToRatio } from '../core/music.js';

/** Envelope floor for exponential ramps (they cannot reach 0). */
const FLOOR = 0.0001;

/**
 * 808 bass with optional glide to a target note.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {{ note: number, duration: number, glideTo?: number | null, vol?: number }} p
 */
export function play808(ctx, dest, time, { note, duration, glideTo = null, vol = 1 }) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const freq = midiToFreq(note);
  const length = Math.max(0.12, duration);

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 2.2, time);
  osc.frequency.exponentialRampToValueAtTime(freq, time + 0.04);
  if (glideTo != null) {
    osc.frequency.setValueAtTime(freq, time + length * 0.55);
    osc.frequency.exponentialRampToValueAtTime(midiToFreq(glideTo), time + length * 0.95);
  }

  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.004);
  amp.gain.setValueAtTime(vol, time + length * 0.7);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);

  osc.connect(amp);
  amp.connect(dest);
  osc.start(time);
  osc.stop(time + length + 0.02);
}

/**
 * Short punchy kick "click" layered on top of the 808.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {number} [vol=1]
 */
export function playKick(ctx, dest, time, vol = 1, click = null) {
  if (click) playKickClick(ctx, dest, time, vol, click);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, time);
  osc.frequency.exponentialRampToValueAtTime(50, time + 0.05);
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.09);
  osc.connect(amp);
  amp.connect(dest);
  osc.start(time);
  osc.stop(time + 0.1);
}

/** Length of the beater click of a metal kick, in seconds. */
export const KICK_CLICK_SECONDS = 0.012;

/**
 * The beater click that keeps a fast double kick audible: a very short burst
 * of high-passed noise.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {number} vol
 * @param {AudioBuffer} noise
 */
export function playKickClick(ctx, dest, time, vol, noise) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noise;
  filter.type = 'highpass';
  filter.frequency.value = 3000;
  amp.gain.setValueAtTime(vol * 0.6, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + KICK_CLICK_SECONDS);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(time);
  src.stop(time + KICK_CLICK_SECONDS + 0.005);
}

/**
 * Snare / clap: band-passed noise plus a tonal body.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {AudioBuffer} noise
 * @param {number} time
 * @param {{ vol?: number, clap?: boolean }} [p]
 */
export function playSnare(ctx, dest, noise, time, { vol = 1, clap = false } = {}) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = clap ? 1400 : 2200;
  filter.Q.value = clap ? 1.4 : 0.8;

  amp.gain.setValueAtTime(FLOOR, time);
  if (clap) {
    // Three quick re-triggers give the "clap" smear.
    for (let i = 0; i < 3; i++) {
      const t = time + i * 0.011;
      amp.gain.setValueAtTime(vol, t);
      amp.gain.exponentialRampToValueAtTime(vol * 0.2, t + 0.009);
    }
    amp.gain.setValueAtTime(vol * 0.8, time + 0.034);
    amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.2);
  } else {
    amp.gain.linearRampToValueAtTime(vol, time + 0.002);
    amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.18);
  }
  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(time);
  src.stop(time + 0.25);

  if (!clap) {
    const body = ctx.createOscillator();
    const bodyAmp = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(220, time);
    body.frequency.exponentialRampToValueAtTime(160, time + 0.06);
    bodyAmp.gain.setValueAtTime(vol * 0.6, time);
    bodyAmp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.08);
    body.connect(bodyAmp);
    bodyAmp.connect(dest);
    body.start(time);
    body.stop(time + 0.1);
  }
}

/**
 * Closed hi-hat.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {AudioBuffer} noise
 * @param {number} time
 * @param {number} [vol=0.5]
 */
export function playHat(ctx, dest, noise, time, vol = 0.5) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noise;
  filter.type = 'highpass';
  filter.frequency.value = 7000;
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.045);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(time);
  src.stop(time + 0.06);
}

/**
 * Classic two-square "808 cowbell", tuned by semitones for phonk melodies.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {{ semitones: number, vol?: number }} p
 */
export function playCowbell(ctx, dest, time, { semitones, vol = 0.6 }) {
  const ratio = semitonesToRatio(semitones);
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  filter.type = 'bandpass';
  filter.frequency.value = 1100 * ratio;
  filter.Q.value = 1.2;
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(vol * 0.25, time + 0.03);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.28);
  for (const base of [540, 800]) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = base * ratio;
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + 0.3);
  }
  filter.connect(amp);
  amp.connect(dest);
}

/**
 * "Warp brass" stab: detuned saws with a pitch scoop and wobbly vibrato that
 * gives the off-key accordion / mariachi-horn sound. `warp` (0..1) scales
 * the scoop and vibrato depth.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {{ note: number, duration: number, warp?: number, vol?: number }} p
 */
export function playStab(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.5 }) {
  const freq = midiToFreq(note);
  const length = Math.max(0.08, duration);
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();

  filter.type = 'bandpass';
  filter.frequency.value = 1500;
  filter.Q.value = 0.9;

  lfo.type = 'sine';
  lfo.frequency.value = 6 + warp * 3;
  lfoDepth.gain.value = freq * 0.03 * warp;
  lfo.connect(lfoDepth);

  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.012);
  amp.gain.setValueAtTime(vol * 0.85, time + length * 0.6);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);

  const scoop = semitonesToRatio(-3 * warp);
  for (const [type, detune] of [
    ['sawtooth', -12],
    ['sawtooth', 12],
    ['square', 0],
  ]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq * scoop, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.06);
    lfoDepth.connect(osc.frequency);
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + length + 0.02);
  }
  filter.connect(amp);
  amp.connect(dest);
  lfo.start(time);
  lfo.stop(time + length + 0.02);
}

/**
 * Noise riser: high-passed noise that swells and opens up into the drop.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {AudioBuffer} noise
 * @param {number} time
 * @param {{ duration: number, vol?: number }} p
 */
export function playRiser(ctx, dest, noise, time, { duration, vol = 0.25 }) {
  const length = Math.max(0.05, duration);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noise;
  src.loop = true;
  filter.type = 'highpass';
  filter.Q.value = 4;
  filter.frequency.setValueAtTime(300, time);
  filter.frequency.exponentialRampToValueAtTime(6000, time + length);
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.exponentialRampToValueAtTime(vol, time + length);
  amp.gain.linearRampToValueAtTime(0, time + length + 0.02);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(time);
  src.stop(time + length + 0.03);
}
