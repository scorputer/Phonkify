/**
 * Plays slices of the loaded recording: pitched, reversed and stuttered.
 */
import { semitonesToRatio } from '../core/music.js';
import { breakDistortionCurve } from '../core/distortion.js';

/**
 * Output gain cut per distortion type at full amount, applied after the
 * shaper, so distorted hits are about as loud as clean ones (tuned on
 * rendered breaks; clipping squares the wave up, so it needs the most).
 */
export const DISTORTION_GAIN_TRIM = Object.freeze({ clip: 0.6, fuzz: 0.5, crush: 0 });

/**
 * Return a reversed copy of a sample array.
 * @param {Float32Array} samples
 * @returns {Float32Array}
 */
export function reverseSamples(samples) {
  const out = new Float32Array(samples.length);
  for (let i = 0, j = samples.length - 1; i < samples.length; i++, j--) out[i] = samples[j];
  return out;
}

/**
 * Copy each slice into its own forward and reversed AudioBuffer, with a short
 * fade at both ends so slices do not click.
 * @param {BaseAudioContext} ctx
 * @param {AudioBuffer} source
 * @param {{ start: number, end: number }[]} slices
 * @param {number} [gain=1] - Level applied to every slice (see core/level.js).
 * @returns {{ forward: AudioBuffer, reverse: AudioBuffer }[]}
 */
export function buildSliceBuffers(ctx, source, slices, gain = 1) {
  const fade = Math.round(source.sampleRate * 0.004);
  return slices.map(({ start, end }) => {
    const length = Math.max(1, end - start);
    const forward = ctx.createBuffer(source.numberOfChannels, length, source.sampleRate);
    const reverse = ctx.createBuffer(source.numberOfChannels, length, source.sampleRate);
    for (let ch = 0; ch < source.numberOfChannels; ch++) {
      const data = source.getChannelData(ch).slice(start, start + length);
      const f = Math.min(fade, Math.floor(length / 2));
      if (gain !== 1) for (let i = 0; i < length; i++) data[i] *= gain;
      for (let i = 0; i < f; i++) {
        const g = i / f;
        data[i] *= g;
        data[length - 1 - i] *= g;
      }
      forward.getChannelData(ch).set(data);
      reverse.getChannelData(ch).set(reverseSamples(data));
    }
    return { forward, reverse };
  });
}

/**
 * Hit times and gate length for a stuttered chop. `stutter` hits are spread
 * across `span` seconds; a stutter of 1 plays once for the whole span.
 * @param {number} time
 * @param {number} span - Seconds available to the chop.
 * @param {number} stutter
 * @returns {{ times: number[], gate: number }}
 */
export function stutterTimes(time, span, stutter) {
  const n = Math.max(1, Math.floor(stutter));
  const spacing = span / n;
  const times = Array.from({ length: n }, (_, i) => time + i * spacing);
  return { times, gate: n === 1 ? span : spacing * 0.9 };
}

/**
 * Schedule a chop event.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {{ forward: AudioBuffer, reverse: AudioBuffer }[]} sliceBuffers
 * @param {import('../core/pattern.js').ChopEvent} event
 * @param {number} span - Seconds until the next chop (gate length).
 * @param {number} [fx=1] - Break FX amount (0..1) scaling the event's drift and distortion.
 * @returns {number} Number of sources started (0 if the slice is missing).
 */
export function playChop(ctx, dest, time, sliceBuffers, event, span, fx = 1) {
  const bufs = sliceBuffers[event.slice];
  if (!bufs) return 0;
  const buffer = event.reverse ? bufs.reverse : bufs.forward;
  const rate = semitonesToRatio(event.pitch);
  const drift = (event.drift ?? 0) * fx;
  const endRate = rate * semitonesToRatio(drift);
  const { times, gate } = stutterTimes(time, span, event.stutter);
  const natural = buffer.duration / Math.max(rate, endRate);
  const length = Math.min(gate, natural);

  const out = distortionStage(ctx, dest, event, fx);
  for (const t of times) {
    const src = ctx.createBufferSource();
    const amp = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    if (drift !== 0) {
      // Tape-like drift: the pitch slides across the hit.
      src.playbackRate.setValueAtTime(rate, t);
      src.playbackRate.linearRampToValueAtTime(endRate, t + length);
    }
    amp.gain.setValueAtTime(event.gain, t);
    amp.gain.setValueAtTime(event.gain, t + Math.max(0, length - 0.01));
    amp.gain.linearRampToValueAtTime(0, t + length);
    src.connect(amp);
    amp.connect(out);
    src.start(t);
    src.stop(t + length + 0.01);
  }
  return times.length;
}

/**
 * Insert the event's distortion, if any, between the chop and `dest`: a
 * waveshaper followed by a make-up gain cut.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {import('../core/pattern.js').ChopEvent} event
 * @param {number} fx
 * @returns {AudioNode} Node the chop should connect to.
 */
function distortionStage(ctx, dest, event, fx) {
  const amount = event.distortion ? event.distortion.amount * fx : 0;
  if (amount <= 0) return dest;
  const { type } = event.distortion;
  const shaper = ctx.createWaveShaper();
  shaper.curve = breakDistortionCurve(type, amount);
  shaper.oversample = '2x';
  const makeup = ctx.createGain();
  makeup.gain.value = 1 - DISTORTION_GAIN_TRIM[type] * amount;
  shaper.connect(makeup);
  makeup.connect(dest);
  return shaper;
}

/**
 * Play the whole, unprocessed recording ("Original" mode and the intro).
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {AudioBuffer} source
 * @param {number} [gain=1]
 * @returns {{ src: AudioBufferSourceNode, amp: GainNode }}
 */
export function playWhole(ctx, dest, time, source, gain = 1) {
  const src = ctx.createBufferSource();
  const amp = ctx.createGain();
  src.buffer = source;
  amp.gain.value = gain;
  src.connect(amp);
  amp.connect(dest);
  src.start(time);
  return { src, amp };
}
