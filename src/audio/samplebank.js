/**
 * Sampled instruments, the audio part: loading recordings on demand and
 * playing them as notes. Nothing is fetched until a genre asks for it, and
 * each file is fetched and decoded once.
 */
import { nearestZone } from '../core/samplemap.js';

/** Envelope floor for exponential ramps (they cannot reach 0). */
const FLOOR = 0.0001;

/** Seconds a sampled note takes to fade out after its length. */
export const SAMPLE_RELEASE = 0.08;

export class SampleBank {
  /**
   * @param {BaseAudioContext} ctx - Decodes the files; the buffers work in any context.
   * @param {{ fetch?: typeof fetch, baseUrl?: string }} [opts]
   */
  constructor(ctx, opts = {}) {
    this.ctx = ctx;
    this.fetch = opts.fetch ?? ((url) => globalThis.fetch(url));
    this.baseUrl = opts.baseUrl ?? 'samples/';
    /** @type {Map<string, Promise<AudioBuffer>>} */
    this.pending = new Map();
    /** @type {Map<string, AudioBuffer>} */
    this.buffers = new Map();
  }

  /**
   * Load one file, once. Rejects (and forgets the failure, so it can be
   * retried) when the file cannot be fetched or decoded.
   * @param {string} url - Relative to baseUrl.
   * @returns {Promise<AudioBuffer>}
   */
  load(url) {
    if (!this.pending.has(url)) {
      const job = (async () => {
        const res = await this.fetch(this.baseUrl + url);
        if (!res.ok) throw new Error(`Could not load sample ${url} (${res.status})`);
        const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(url, buffer);
        return buffer;
      })();
      job.catch(() => this.pending.delete(url));
      this.pending.set(url, job);
    }
    return this.pending.get(url);
  }

  /**
   * Load every zone of an instrument.
   * @param {readonly import('../core/samplemap.js').SampleZone[]} zones
   * @returns {Promise<void>}
   */
  async loadZones(zones) {
    await Promise.all(zones.map((z) => this.load(z.url)));
  }

  /**
   * True when every zone of an instrument is ready to play.
   * @param {readonly import('../core/samplemap.js').SampleZone[]} zones
   */
  hasZones(zones) {
    return zones.length > 0 && zones.every((z) => this.buffers.has(z.url));
  }

  /**
   * Play a note from an instrument's zones. Returns false (playing nothing)
   * when the recording is not loaded yet, so callers can fall back to a synth.
   * @param {BaseAudioContext} ctx
   * @param {AudioNode} dest
   * @param {number} time
   * @param {readonly import('../core/samplemap.js').SampleZone[]} zones
   * @param {{ note: number, duration: number, vol?: number }} params
   * @returns {boolean}
   */
  playNote(ctx, dest, time, zones, { note, duration, vol = 1 }) {
    const hit = nearestZone(zones, note);
    const buffer = hit && this.buffers.get(hit.zone.url);
    if (!buffer) return false;
    playSampleNote(ctx, dest, time, buffer, { rate: hit.rate, duration, vol });
    return true;
  }
}

/**
 * Play a recording as a note: at `rate`, for `duration` seconds, then a
 * short fade so it never clicks.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {AudioBuffer} buffer
 * @param {{ rate?: number, duration: number, vol?: number }} params
 * @returns {{ src: AudioBufferSourceNode, amp: GainNode }}
 */
export function playSampleNote(ctx, dest, time, buffer, { rate = 1, duration, vol = 1 }) {
  const src = ctx.createBufferSource();
  const amp = ctx.createGain();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const hold = Math.max(0.01, Math.min(duration, buffer.duration / rate));
  amp.gain.setValueAtTime(vol, time);
  amp.gain.setValueAtTime(vol, time + hold);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + hold + SAMPLE_RELEASE);
  src.connect(amp);
  amp.connect(dest);
  src.start(time);
  src.stop(time + hold + SAMPLE_RELEASE + 0.01);
  return { src, amp };
}
