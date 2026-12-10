/**
 * Plays slices of the loaded recording: pitched, reversed and stuttered.
 */
import { semitonesToRatio } from '../core/music.js';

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
 * @param {{ slice: number, pitch: number, reverse: boolean, stutter: number, gain: number }} event
 * @param {number} span - Seconds until the next chop (gate length).
 * @returns {number} Number of sources started (0 if the slice is missing).
 */
export function playChop(ctx, dest, time, sliceBuffers, event, span) {
  const bufs = sliceBuffers[event.slice];
  if (!bufs) return 0;
  const buffer = event.reverse ? bufs.reverse : bufs.forward;
  const rate = semitonesToRatio(event.pitch);
  const { times, gate } = stutterTimes(time, span, event.stutter);
  const natural = buffer.duration / rate;
  const length = Math.min(gate, natural);

  for (const t of times) {
    const src = ctx.createBufferSource();
    const amp = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    amp.gain.setValueAtTime(event.gain, t);
    amp.gain.setValueAtTime(event.gain, t + Math.max(0, length - 0.01));
    amp.gain.linearRampToValueAtTime(0, t + length);
    src.connect(amp);
    amp.connect(dest);
    src.start(t);
    src.stop(t + length + 0.01);
  }
  return times.length;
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
