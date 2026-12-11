/**
 * Step scheduling and the real-time transport.
 */
import { sixteenthDuration, swingOffset, transposeInScale } from '../core/music.js';
import { stepsUntilNextBass } from '../core/pattern.js';
import { BASS_ROOT_MIDI, MELODY_ROOT_MIDI, getStyle } from '../core/styles.js';
import { getVoice } from '../core/voices.js';
import { foldChordIntoRange, getSampledInstrument } from '../core/sampled.js';
import { duckAt, muffleBeat, openBeat, DEFAULT_MIX } from './graph.js';
import { creepSong } from '../core/intro.js';
import { playKick, playSnare, playHat, play808 } from './instruments.js';
import { playMelody, playBass, playPerc } from './voices.js';
import { playDrumHit } from './drumkit.js';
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

/** Longest an 808 boom (Polka) rings, in steps: it clears before the pah on beat 2. */
export const MAX_BOOM_STEPS = 3;

/** 808 boom level; it shares the bass clipper with the tuba. */
export const BOOM_VOL = 1;

/**
 * Note of the 808 boom at `step`: the bass note there, else the last one
 * before it, else the bass root.
 * @param {(import('../core/pattern.js').BassEvent | null)[]} bass
 * @param {number} step
 * @param {number} fallback
 * @returns {number}
 */
export function boomNote(bass, step, fallback) {
  for (let i = step; i >= 0; i--) if (bass[i]) return bass[i].note;
  return fallback;
}

/** Level of each note of a chord voice, so a triad is about as loud as one note. */
export const CHORD_NOTE_VOL = 0.6;

/**
 * The notes a melody voice plays for one melody note: the note alone, or a
 * chord: down the style's scale for voices with `chordSteps`, or fixed
 * intervals for `chordSemitones` (a power chord).
 * @param {string} voiceId
 * @param {number} note
 * @param {string} styleId
 * @returns {number[]}
 */
export function voicedNotes(voiceId, note, styleId) {
  const voice = getVoice('melody', voiceId);
  let notes;
  if (voice.chordSemitones) {
    notes = voice.chordSemitones.map((s) => note + s);
  } else if (voice.chordSteps) {
    const { scale } = getStyle(styleId);
    notes = voice.chordSteps.map((s) => transposeInScale(note, MELODY_ROOT_MIDI, scale, s));
  } else {
    return [note];
  }
  // A recorded chord moves into its instrument's range as a whole.
  return voice.sampled
    ? foldChordIntoRange(notes, getSampledInstrument(voice.sampled).range)
    : notes;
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
  const style = getStyle(song.style);
  const t = time + swingOffset(step, stepDur, song.swing, Boolean(style.swingEighths));
  const { lanes, voices } = song;
  // A recorded kit, when the style has one and it is loaded; else synth drums.
  const kit = style.drumKit;
  const recorded = (drum, vol) => playDrumHit(ctx, g.drumBus, t, res.samples, kit, drum, step, vol);

  if (lanes.kick[step]) {
    if (!recorded('kick', 0.9)) {
      playKick(ctx, g.drumBus, t, 0.9, song.clickKick ? g.noiseBuffer : null);
    }
    // A double kick ducks only on the beat, or the mix would pump at sixteenths.
    // Jazz's feathered kick does not pump the mix at all.
    if (style.duck !== false && (!song.clickKick || step % 4 === 0)) duckAt(g, t, mix.duck);
    // Polka: a blown-out 808 boom under the tuba on beat 1 of each bar.
    if (song.boomOnOne && step % 16 === 0) {
      const span = Math.min(MAX_BOOM_STEPS, stepsUntilNextBass(lanes.kick, step));
      play808(ctx, g.bassBus, t, {
        note: boomNote(lanes.bass, step, BASS_ROOT_MIDI),
        duration: span * stepDur,
        vol: BOOM_VOL,
      });
    }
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
      samples: res.samples,
    });
  }
  if (lanes.snare[step] && !recorded('snare', 0.8))
    playSnare(ctx, g.drumBus, g.noiseBuffer, t, {
      vol: 0.8,
      clap: Boolean(song.clapSnare),
    });
  if (lanes.hat[step]) {
    const vol = step % 4 === 0 ? 0.5 : 0.32;
    if (!recorded('hat', vol)) playHat(ctx, g.drumBus, g.noiseBuffer, t, vol);
  }
  if (lanes.perc[step]) {
    playPerc(ctx, g.drumBus, g.noiseBuffer, t, voices.perc, {
      vol: 0.45 * lanes.perc[step],
      step,
    });
  }
  if (lanes.melody[step] != null) {
    const notes = voicedNotes(voices.melody, lanes.melody[step], song.style);
    for (const note of notes) {
      playMelody(ctx, g.melodyBus, t, voices.melody, {
        note,
        duration: melodySpanSteps(lanes.melody, step) * stepDur * 0.95,
        warp: mix.warp,
        vol: MELODY_VOL * (notes.length > 1 ? CHORD_NOTE_VOL : 1),
        samples: res.samples,
      });
    }
  }
  const layerVoice = voices.layer ?? 'none';
  if (layerVoice !== 'none' && lanes.layer?.[step] != null) {
    playMelody(ctx, g.melodyBus, t, layerVoice, {
      note: lanes.layer[step],
      duration: melodySpanSteps(lanes.layer, step) * stepDur * 0.95,
      warp: mix.warp,
      vol: LAYER_VOL,
      samples: res.samples,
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
 * Real-time look-ahead transport. Loops Phonk/Funk songs, optionally after the
 * intro (see core/intro.js); plays Original once.
 *
 * The intro only ever plays from start(): loop wraps, auto-remixes and manual
 * remixes never replay it. Its creep-in steps do not count as loops, so
 * `onLoop` counts from the drop.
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
    /** Creep-in steps still to schedule before the drop. */
    this.creepLeft = 0;
    /** When the beat drops (audio clock), while an intro is running. */
    this.dropTime = 0;
  }

  /** True from Play until the full beat drops, while an intro is running. */
  get inIntro() {
    return this.playing && this.intro != null && this.ctx.currentTime < this.dropTime;
  }

  /** Start playback from step 0. */
  start() {
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.loops = 0;
    this.creepLeft = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    const song = this.opts.getSong();
    if (song.original) {
      this.startOriginal();
      return;
    }
    const plan = this.opts.getIntro?.() ?? null;
    const res = this.opts.getResources();
    if (plan && res.source) {
      const g = this.opts.getGraph();
      this.intro = scheduleIntro(this.ctx, g, this.nextTime, plan, res);
      this.dropTime = this.nextTime + plan.beatStart;
      this.opts.onIntro?.(plan.beatStart * 1000);
      this.nextTime += plan.creepStart;
      this.creepLeft = plan.creepSteps;
      if (this.creepLeft > 0) muffleBeat(g, this.nextTime, plan);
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
   *
   * During the intro's creep-in, steps play muffled and without chops; when it
   * ends the beat opens up and starts again from step 0: the drop.
   */
  tick() {
    if (!this.playing) return;
    let song = this.opts.getSong();
    const g = this.opts.getGraph();
    const res = this.opts.getResources();
    const mix = this.opts.getMix();
    while (this.nextTime < this.ctx.currentTime + this.opts.lookahead) {
      const step = this.step;
      const creeping = this.creepLeft > 0;
      scheduleStep(this.ctx, g, creeping ? creepSong(song) : song, step, this.nextTime, res, mix);
      if (this.opts.onStep) {
        const delay = Math.max(0, (this.nextTime - this.ctx.currentTime) * 1000);
        this.timers.setTimeout(() => this.playing && this.opts.onStep(step), delay);
      }
      this.nextTime += sixteenthDuration(song.bpm);
      if (creeping) {
        this.creepLeft--;
        this.step = (this.step + 1) % song.steps;
        if (this.creepLeft === 0) {
          // The drop: on a bar line of the creep-in, from the top of the song.
          this.step = 0;
          this.dropTime = this.nextTime;
          openBeat(g, this.nextTime);
        }
        continue;
      }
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
      // Stopped mid creep-in: leave the beat open for next time.
      openBeat(this.opts.getGraph(), this.ctx.currentTime);
    }
    this.creepLeft = 0;
    if (wasPlaying && this.opts.onStop) this.opts.onStop();
  }
}
