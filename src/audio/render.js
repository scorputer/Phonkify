/**
 * Offline rendering of a song to a WAV file.
 */
import { encodeWav } from '../core/wav.js';
import { createGraph, muffleBeat, openBeat } from './graph.js';
import { creepSong } from '../core/intro.js';
import { scheduleStep, songDuration } from './scheduler.js';
import { playWhole } from './sampler.js';
import { scheduleIntro } from './intro.js';

/** Seconds of reverb/decay tail appended to renders. */
export const RENDER_TAIL = 1.0;

/**
 * Render a song offline.
 * @param {import('../core/pattern.js').Song} song
 * @param {{ source: AudioBuffer | null, sliceBuffers: any[], gain?: number }} res
 * @param {import('./graph.js').Mix} mix
 * @param {{
 *   sampleRate?: number, loops?: number, OfflineCtx?: typeof OfflineAudioContext,
 *   intro?: import('../core/intro.js').IntroPlan | null
 * }} [opts]
 * @returns {Promise<AudioBuffer>}
 */
export async function renderSong(song, res, mix, opts = {}) {
  const sampleRate = opts.sampleRate ?? 44100;
  const loops = song.original ? 1 : (opts.loops ?? 2);
  const OfflineCtx = opts.OfflineCtx ?? globalThis.OfflineAudioContext;
  const intro = !song.original && res.source ? (opts.intro ?? null) : null;
  const offset = intro ? intro.beatStart : 0;
  const duration = offset + songDuration(song, res.source) * loops + RENDER_TAIL;
  const ctx = new OfflineCtx(2, Math.ceil(duration * sampleRate), sampleRate);
  const g = createGraph(ctx, mix);

  if (song.original) {
    if (res.source) playWhole(ctx, g.masterGain, 0, res.source, res.gain ?? 1);
  } else {
    const stepDur = 60 / song.bpm / 4;
    if (intro) {
      scheduleIntro(ctx, g, 0, intro, res);
      // The muffled creep-in, then the drop on its bar line.
      const creep = creepSong(song);
      muffleBeat(g, intro.creepStart, intro);
      for (let i = 0; i < intro.creepSteps; i++) {
        scheduleStep(ctx, g, creep, i % song.steps, intro.creepStart + i * stepDur, res, mix);
      }
      openBeat(g, offset);
    }
    for (let i = 0; i < song.steps * loops; i++) {
      scheduleStep(ctx, g, song, i % song.steps, offset + i * stepDur, res, mix);
    }
  }
  return ctx.startRendering();
}

/**
 * Render a song and encode it as a WAV Blob.
 * @param {import('../core/pattern.js').Song} song
 * @param {{ source: AudioBuffer | null, sliceBuffers: any[] }} res
 * @param {import('./graph.js').Mix} mix
 * @param {Parameters<typeof renderSong>[3]} [opts]
 * @returns {Promise<Blob>}
 */
export async function renderSongToWav(song, res, mix, opts = {}) {
  const buffer = await renderSong(song, res, mix, opts);
  const channels = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) channels.push(buffer.getChannelData(ch));
  return new Blob([encodeWav(channels, buffer.sampleRate)], { type: 'audio/wav' });
}
