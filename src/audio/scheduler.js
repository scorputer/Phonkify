/**
 * Step scheduling and the real-time transport.
 */
import { sixteenthDuration, swingOffset } from '../core/music.js';
import { stepsUntilNextBass } from '../core/pattern.js';
import { duckAt, DEFAULT_MIX } from './graph.js';
import { playKick, playSnare, playHat } from './instruments.js';
import { playMelody, playBass, playPerc } from './voices.js';
import { playChop, playWhole } from './sampler.js';
import { scheduleIntro } from './intro.js';

/** Longest a chop may ring, in steps. */
export const MAX_CHOP_STEPS = 4;

/**
 * Steps from `step` to the next chop event, capped at MAX_CHOP_STEPS.
 * @param {(object | null)[]} chops
 * @param {number} step
 * @returns {number}
 */
export function chopSpanSteps(chops, step) {
  for (let i = 1; i <= MAX_CHOP_STEPS; i++) {
    if (chops[(step + i) % chops.length]) return i;
  }
  return MAX_CHOP_STEPS;
}

/** Melody note level. */
export const MELODY_VOL = 0.45;

/** The layer sits under the melody so the two blend rather than compete. */
export const LAYER_VOL = 0.3;

/** Longest a melody note may sustain, in steps. */
export const MAX_MELODY_STEPS = 2;

/**
 * Steps from `step` to the next melody note, capped at MAX_MELODY_STEPS, so
 * sustained voices (accordion, trumpet) play legato without overlapping.
 * @param {(number | null)[]} melody
 * @param {number} step
 * @returns {number}
 */
export function melodySpanSteps(melody, step) {
  for (let i = 1; i <= MAX_MELODY_STEPS; i++) {
    if (melody[(step + i) % melody.length] != null) return i;
  }
  return MAX_MELODY_STEPS;
}

/**
 * Schedule everything that happens on one step of a song.
 * @param {BaseAudioContext} ctx
 * @param {ReturnType<import('./graph.js').createGraph>} g
 * @param {import('../core/pattern.js').Song} song
 * @param {number} step
 * @param {number} time - Start time of the step before swing.
 * @param {{ sliceBuffers: { forward: AudioBuffer, reverse: AudioBuffer }[] }} res
 * @param {import('./graph.js').Mix} mix
 */
export function scheduleStep(ctx, g, song, step, time, res, mix) {
  const stepDur = sixteenthDuration(song.bpm);
  const t = time + swingOffset(step, stepDur, song.swing);
  const { lanes, voices } = song;
  const isFunk = song.style === 'funk';

  if (lanes.kick[step]) {
    playKick(ctx, g.drumBus, t, 0.9);
    duckAt(g, t, mix.duck);
  }
  const bass = lanes.bass[step];
  if (bass) {
    const span = stepsUntilNextBass(lanes.bass, step, lanes.kick);
    const next = lanes.bass[step + span];
    playBass(ctx, g.bassBus, t, voices.bass, {
      note: bass.note,
      duration: span * stepDur,
      glideTo: bass.glide && next ? next.note : null,
      vol: 0.95,
    });
  }
  if (lanes.snare[step]) playSnare(ctx, g.drumBus, g.noiseBuffer, t, { vol: 0.8, clap: isFunk });
  if (lanes.hat[step]) playHat(ctx, g.drumBus, g.noiseBuffer, t, step % 4 === 0 ? 0.5 : 0.32);
  if (lanes.perc[step]) {
    playPerc(ctx, g.drumBus, g.noiseBuffer, t, voices.perc, {
      vol: 0.45 * lanes.perc[step],
      step,
    });
  }
  if (lanes.melody[step] != null) {
    playMelody(ctx, g.melodyBus, t, voices.melody, {
      note: lanes.melody[step],
      duration: melodySpanSteps(lanes.melody, step) * stepDur * 0.95,
      warp: mix.warp,
      vol: MELODY_VOL,
    });
  }
  const layerVoice = voices.layer ?? 'none';
  if (layerVoice !== 'none' && lanes.layer?.[step] != null) {
    playMelody(ctx, g.melodyBus, t, layerVoice, {
      note: lanes.layer[step],
      duration: melodySpanSteps(lanes.layer, step) * stepDur * 0.95,
      warp: mix.warp,
      vol: LAYER_VOL,
    });
  }
  const chop = lanes.chop[step];
  if (chop) {
    const span = chopSpanSteps(lanes.chop, step) * stepDur;
    playChop(ctx, g.chopBus, t, res.sliceBuffers, chop, span, mix.breakFx ?? DEFAULT_MIX.breakFx);
  }
}

/**
 * Total seconds a song takes to play once (excluding effect tails).
 * @param {import('../core/pattern.js').Song} song
 * @param {AudioBuffer | null} source - Needed for Original mode.
 * @returns {number}
 */
export function songDuration(song, source) {
  if (song.original) return source ? source.duration : 0;
  return song.steps * sixteenthDuration(song.bpm);
}

/**
 * Real-time look-ahead transport. Loops Phonk/Funk songs (optionally after the
 * Original → warp intro); plays Original once.
 */
export class Transport {
  /**
   * @param {AudioContext} ctx
   * @param {{
   *   getSong: () => import('../core/pattern.js').Song,
   *   getGraph: () => ReturnType<import('./graph.js').createGraph>,
   *   getResources: () => { source: AudioBuffer | null, sliceBuffers: any[], gain?: number },
   *   getMix: () => import('./graph.js').Mix,
   *   getIntro?: () => import('../core/intro.js').IntroPlan | null,
   *   onIntro?: (beatStartsInMs: number) => void,
   *   onStep?: (step: number) => void,
   *   onLoop?: (loopsDone: number) => void,
   *   onStop?: () => void,
   *   lookahead?: number, intervalMs?: number,
   *   timers?: { setInterval: Function, clearInterval: Function, setTimeout: Function, clearTimeout: Function }
   * }} opts
   */
  constructor(ctx, opts) {
    this.ctx = ctx;
    this.opts = { lookahead: 0.12, intervalMs: 25, ...opts };
    this.timers = opts.timers ?? globalThis;
    this.playing = false;
    this.step = 0;
    this.nextTime = 0;
    this.interval = null;
    this.endTimer = null;
    this.wholeSource = null;
    this.intro = null;
    this.loops = 0;
  }

  /** Start playback from step 0. */
  start() {
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.loops = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    const song = this.opts.getSong();
    if (song.original) {
      this.startOriginal();
      return;
    }
    const plan = this.opts.getIntro?.() ?? null;
    const res = this.opts.getResources();
    if (plan && res.source) {
      this.intro = scheduleIntro(this.ctx, this.opts.getGraph(), this.nextTime, plan, res);
      this.opts.onIntro?.(plan.beatStart * 1000);
      this.nextTime += plan.beatStart;
    }
    this.interval = this.timers.setInterval(() => this.tick(), this.opts.intervalMs);
    this.tick();
  }

  /** @private */
  startOriginal() {
    const { source, gain = 1 } = this.opts.getResources();
    if (!source) {
      this.stop();
      return;
    }
    const g = this.opts.getGraph();
    this.wholeSource = playWhole(this.ctx, g.masterGain, this.nextTime, source, gain).src;
    this.endTimer = this.timers.setTimeout(() => this.stop(), (source.duration + 0.1) * 1000);
  }

  /**
   * Schedule any steps that fall inside the look-ahead window. When the song
   * wraps, `onLoop` runs before the next loop is scheduled, so it can swap in
   * a new song (auto-remix) that starts exactly on the loop boundary.
   */
  tick() {
    if (!this.playing) return;
    let song = this.opts.getSong();
    const g = this.opts.getGraph();
    const res = this.opts.getResources();
    const mix = this.opts.getMix();
    while (this.nextTime < this.ctx.currentTime + this.opts.lookahead) {
      const step = this.step;
      scheduleStep(this.ctx, g, song, step, this.nextTime, res, mix);
      if (this.opts.onStep) {
        const delay = Math.max(0, (this.nextTime - this.ctx.currentTime) * 1000);
        this.timers.setTimeout(() => this.playing && this.opts.onStep(step), delay);
      }
      this.nextTime += sixteenthDuration(song.bpm);
      this.step = (this.step + 1) % song.steps;
      if (this.step === 0) {
        this.loops++;
        this.opts.onLoop?.(this.loops);
        song = this.opts.getSong();
      }
    }
  }

  /** Stop playback. Safe to call more than once. */
  stop() {
    const wasPlaying = this.playing;
    this.playing = false;
    if (this.interval != null) this.timers.clearInterval(this.interval);
    this.interval = null;
    if (this.endTimer != null) this.timers.clearTimeout(this.endTimer);
    this.endTimer = null;
    if (this.wholeSource) {
      try {
        this.wholeSource.stop();
      } catch {
        // Already stopped.
      }
      this.wholeSource = null;
    }
    if (this.intro) {
      this.intro.stop();
      this.intro = null;
    }
    if (wasPlaying && this.opts.onStop) this.opts.onStop();
  }
}
