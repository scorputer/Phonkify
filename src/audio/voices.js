/**
 * Synthesised voices for the melody, bass and percussion lanes, plus the
 * dispatchers the scheduler calls. Every voice id in core/voices.js must have
 * a player here (enforced by tests).
 */
import { midiToFreq, semitonesToRatio } from '../core/music.js';
import { MELODY_ROOT_MIDI } from '../core/styles.js';
import { play808, playCowbell, playStab } from './instruments.js';
import { getVoice } from '../core/voices.js';
import { foldIntoRange, getSampledInstrument } from '../core/sampled.js';

/** Envelope floor for exponential ramps. */
const FLOOR = 0.0001;

/**
 * Connect a set of oscillators through a filter and amp, start and stop them.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {number} length - Seconds until stop.
 * @param {{ oscs: OscillatorNode[], filter?: AudioNode, amp: GainNode }} chain
 */
function wire(ctx, dest, time, length, { oscs, filter, amp }) {
  for (const osc of oscs) {
    osc.connect(filter ?? amp);
    osc.start(time);
    osc.stop(time + length + 0.02);
  }
  if (filter) filter.connect(amp);
  amp.connect(dest);
}

/**
 * Create an oscillator.
 * @param {BaseAudioContext} ctx
 * @param {OscillatorType} type
 * @param {number} freq
 * @param {number} [detune=0] - Cents.
 * @returns {OscillatorNode}
 */
function osc(ctx, type, freq, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  return o;
}

/**
 * Add an LFO to an AudioParam.
 * @param {BaseAudioContext} ctx
 * @param {AudioParam} param
 * @param {number} time
 * @param {number} length
 * @param {{ rate: number, depth: number, delay?: number }} p
 */
function lfo(ctx, param, time, length, { rate, depth, delay = 0 }) {
  const l = osc(ctx, 'sine', rate);
  const d = ctx.createGain();
  d.gain.setValueAtTime(0, time);
  d.gain.linearRampToValueAtTime(depth, time + delay + 0.01);
  l.connect(d);
  d.connect(param);
  l.start(time);
  l.stop(time + length + 0.02);
}

// ---------------------------------------------------------------------------
// Melody voices
// ---------------------------------------------------------------------------

/**
 * Accordion: detuned "musette" reeds (square + saw) with bellows tremolo.
 * `warp` widens the detune for a seasick, off-key feel.
 */
export function playAccordion(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.5 }) {
  const f = midiToFreq(note);
  const length = Math.max(0.12, duration);
  const spread = 6 + warp * 18;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1400;
  filter.Q.value = 0.6;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.025);
  amp.gain.setValueAtTime(vol, time + length * 0.8);
  amp.gain.linearRampToValueAtTime(0, time + length);
  lfo(ctx, amp.gain, time, length, { rate: 5.5, depth: vol * 0.25 });
  const oscs = [
    osc(ctx, 'square', f, -spread),
    osc(ctx, 'sawtooth', f, spread),
    osc(ctx, 'square', f * 2, 0),
  ];
  wire(ctx, dest, time, length, { oscs, filter, amp });
}

/**
 * Mariachi trumpet: bright saw with a lip scoop, opening filter and delayed vibrato.
 */
export function playTrumpet(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.5 }) {
  const f = midiToFreq(note);
  const length = Math.max(0.1, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 2;
  filter.frequency.setValueAtTime(700, time);
  filter.frequency.exponentialRampToValueAtTime(4200, time + 0.06);
  filter.frequency.exponentialRampToValueAtTime(2200, time + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.02);
  amp.gain.exponentialRampToValueAtTime(vol * 0.7, time + length * 0.6);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const main = osc(ctx, 'sawtooth', f);
  const body = osc(ctx, 'sawtooth', f, 7);
  for (const o of [main, body]) {
    o.frequency.setValueAtTime(f * semitonesToRatio(-1.5 - warp * 2), time);
    o.frequency.exponentialRampToValueAtTime(f, time + 0.05);
    lfo(ctx, o.frequency, time, length, {
      rate: 6.5,
      depth: f * 0.012 * (0.5 + warp),
      delay: 0.08,
    });
  }
  wire(ctx, dest, time, length, { oscs: [main, body], filter, amp });
}

/**
 * Marimba: sine fundamental plus the bar's 4th partial and a mallet click; fast decay.
 */
export function playMarimba(ctx, dest, time, { note, vol = 0.6 }) {
  const f = midiToFreq(note);
  const length = 0.45;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const partialAmp = ctx.createGain();
  partialAmp.gain.setValueAtTime(vol * 0.35, time);
  partialAmp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.08);
  const fundamental = osc(ctx, 'sine', f);
  const partial = osc(ctx, 'sine', f * 4);
  fundamental.connect(amp);
  partial.connect(partialAmp);
  partialAmp.connect(dest);
  amp.connect(dest);
  for (const o of [fundamental, partial]) {
    o.start(time);
    o.stop(time + length + 0.02);
  }
}

/**
 * Siren lead: square wave swooping up an octave into the note, with wide vibrato
 * (the "automotivo" funk alarm sound).
 */
export function playSiren(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.4 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.15, duration * 1.4);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 3500;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.02);
  amp.gain.setValueAtTime(vol, time + length * 0.75);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const o = osc(ctx, 'square', f / 2);
  o.frequency.setValueAtTime(f / 2, time);
  o.frequency.exponentialRampToValueAtTime(f, time + Math.min(0.12, length * 0.5));
  lfo(ctx, o.frequency, time, length, { rate: 7, depth: f * 0.03 * (0.5 + warp) });
  wire(ctx, dest, time, length, { oscs: [o], filter, amp });
}

/**
 * Music box: bell-like sine with an inharmonic partial, an octave up, ringing out.
 */
export function playMusicBox(ctx, dest, time, { note, vol = 0.45 }) {
  const f = midiToFreq(note + 12);
  const length = 0.9;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const shimmer = ctx.createGain();
  shimmer.gain.setValueAtTime(vol * 0.3, time);
  shimmer.gain.exponentialRampToValueAtTime(FLOOR, time + length * 0.4);
  const tone = osc(ctx, 'sine', f);
  const partial = osc(ctx, 'sine', f * 2.76);
  tone.connect(amp);
  partial.connect(shimmer);
  amp.connect(dest);
  shimmer.connect(dest);
  for (const o of [tone, partial]) {
    o.start(time);
    o.stop(time + length + 0.02);
  }
}

/**
 * Pan flute: breathy sine an octave up with a soft attack and delayed vibrato.
 */
export function playPanFlute(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.45 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.15, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 3000;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.05);
  amp.gain.setValueAtTime(vol * 0.85, time + length * 0.7);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const tone = osc(ctx, 'sine', f);
  const air = osc(ctx, 'triangle', f, 6);
  for (const o of [tone, air]) {
    lfo(ctx, o.frequency, time, length, {
      rate: 5,
      depth: f * 0.006 * (0.5 + warp),
      delay: 0.1,
    });
  }
  wire(ctx, dest, time, length, { oscs: [tone, air], filter, amp });
}

/**
 * Synth pluck: detuned saw and square through a snapping resonant low-pass.
 */
export function playPluck(ctx, dest, time, { note, vol = 0.5 }) {
  const f = midiToFreq(note);
  const length = 0.3;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 4;
  filter.frequency.setValueAtTime(5000, time);
  filter.frequency.exponentialRampToValueAtTime(300, time + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const oscs = [osc(ctx, 'sawtooth', f, -8), osc(ctx, 'square', f, 8)];
  wire(ctx, dest, time, length, { oscs, filter, amp });
}

/**
 * Kalimba: sine tine with a short, bright inharmonic partial.
 */
export function playKalimba(ctx, dest, time, { note, vol = 0.55 }) {
  const f = midiToFreq(note + 12);
  const length = 0.7;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.004);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const ping = ctx.createGain();
  ping.gain.setValueAtTime(vol * 0.4, time);
  ping.gain.exponentialRampToValueAtTime(FLOOR, time + 0.05);
  const tine = osc(ctx, 'sine', f);
  const partial = osc(ctx, 'sine', f * 5.4);
  tine.connect(amp);
  partial.connect(ping);
  amp.connect(dest);
  ping.connect(dest);
  for (const o of [tine, partial]) {
    o.start(time);
    o.stop(time + length + 0.02);
  }
}

/**
 * Choir "ahh": detuned saws through two vowel formants, with a slow swell.
 * `warp` widens the detune for a haunted, chorused sound.
 */
export function playChoir(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.45 }) {
  const f = midiToFreq(note);
  const length = Math.max(0.2, duration * 1.3);
  const spread = 8 + warp * 14;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.08);
  amp.gain.setValueAtTime(vol, time + length * 0.7);
  amp.gain.linearRampToValueAtTime(0, time + length);
  amp.connect(dest);
  const voices = [osc(ctx, 'sawtooth', f, -spread), osc(ctx, 'sawtooth', f, spread)];
  for (const [freq, q] of [
    [750, 6],
    [1150, 7],
  ]) {
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = freq;
    formant.Q.value = q;
    for (const v of voices) v.connect(formant);
    formant.connect(amp);
  }
  for (const v of voices) {
    v.start(time);
    v.stop(time + length + 0.02);
  }
}

/** @type {Record<string, (ctx: BaseAudioContext, dest: AudioNode, time: number, p: object) => void>} */
/** Detune of the supersaw's seven saws, in cents: a wide, shimmering stack. */
export const SUPERSAW_DETUNE = Object.freeze([-30, -19, -9, 0, 9, 19, 30]);

/** Seconds the supersaw takes to fade after its note. */
const SUPERSAW_RELEASE = 0.12;

/**
 * Supersaw: seven detuned saws through a bright low-pass, held for the note
 * with a short release (the trance lead). `warp` widens the detune.
 */
export function playSupersaw(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.5 }) {
  const f = midiToFreq(note);
  const hold = Math.max(0.08, duration);
  const length = hold + SUPERSAW_RELEASE;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.frequency.value = 6000;
  const amp = ctx.createGain();
  // Seven saws add up: scale so the stack is about as loud as one voice.
  const level = (vol * 0.9) / Math.sqrt(SUPERSAW_DETUNE.length);
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(level, time + 0.005);
  amp.gain.setValueAtTime(level, time + hold);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const spread = 0.5 + warp;
  const oscs = SUPERSAW_DETUNE.map((c) => osc(ctx, 'sawtooth', f, c * spread));
  wire(ctx, dest, time, length, { oscs, filter, amp });
}

/**
 * Whistle: a pure tone an octave up with a breathy second partial, sliding
 * up a little into the note, and a vibrato that comes in as it is held.
 */
export function playWhistle(ctx, dest, time, { note, duration, warp = 0.5, vol = 0.45 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.1, duration) + 0.06;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.03);
  amp.gain.setValueAtTime(vol, time + length - 0.06);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const tone = osc(ctx, 'sine', f);
  // Scoop up a quarter-tone into the pitch, the way a whistler does.
  tone.frequency.setValueAtTime(f * 0.97, time);
  tone.frequency.exponentialRampToValueAtTime(f, time + 0.05);
  const breath = osc(ctx, 'sine', f * 2);
  const breathGain = ctx.createGain();
  breathGain.gain.value = 0.06;
  breath.connect(breathGain);
  breathGain.connect(amp);
  breath.start(time);
  breath.stop(time + length + 0.02);
  lfo(ctx, tone.frequency, time, length, {
    rate: 5.5,
    depth: f * 0.006 * (0.5 + warp),
    delay: 0.12,
  });
  wire(ctx, dest, time, length, { oscs: [tone], amp });
}

export const MELODY_PLAYERS = Object.freeze({
  cowbell: (ctx, dest, time, { note, vol }) =>
    playCowbell(ctx, dest, time, { semitones: note - MELODY_ROOT_MIDI, vol: vol * 1.2 }),
  brass: (ctx, dest, time, p) => playStab(ctx, dest, time, p),
  accordion: playAccordion,
  trumpet: playTrumpet,
  marimba: playMarimba,
  siren: playSiren,
  musicbox: playMusicBox,
  panflute: playPanFlute,
  pluck: playPluck,
  kalimba: playKalimba,
  choir: playChoir,
  // Recorded voices: the synth stands in until the recording has loaded.
  piano: playPluck,
  fmkeys: playPluck,
  twang: playPluck,
  banjo: playPluck,
  harmonica: playPanFlute,
  metalguitar: playStab,
  supersaw: playSupersaw,
  whistle: playWhistle,
  sax: playTrumpet,
  vibes: playMarimba,
});

// ---------------------------------------------------------------------------
// Bass voices
// ---------------------------------------------------------------------------

/**
 * Tuba: short, brassy low note with a lip scoop — the polka "oom".
 */
export function playTuba(ctx, dest, time, { note, duration, vol = 0.9 }) {
  const f = midiToFreq(note + 12);
  const length = Math.min(0.32, Math.max(0.1, duration * 0.6));
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.5;
  filter.frequency.setValueAtTime(300, time);
  filter.frequency.exponentialRampToValueAtTime(900, time + 0.04);
  filter.frequency.exponentialRampToValueAtTime(400, time + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.015);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const oscs = [osc(ctx, 'sawtooth', f), osc(ctx, 'square', f, -5)];
  for (const o of oscs) {
    o.frequency.setValueAtTime(f * semitonesToRatio(-2), time);
    o.frequency.exponentialRampToValueAtTime(f, time + 0.04);
  }
  wire(ctx, dest, time, length, { oscs, filter, amp });
}

/**
 * Reese: two detuned saws through a low-pass, sustained and growling.
 */
export function playReese(ctx, dest, time, { note, duration, glideTo = null, vol = 0.8 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.12, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 3;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.01);
  amp.gain.setValueAtTime(vol, time + length * 0.85);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const oscs = [osc(ctx, 'sawtooth', f, -18), osc(ctx, 'sawtooth', f, 18)];
  if (glideTo != null) {
    for (const o of oscs) {
      o.frequency.setValueAtTime(f, time + length * 0.55);
      o.frequency.exponentialRampToValueAtTime(midiToFreq(glideTo + 12), time + length * 0.95);
    }
  }
  wire(ctx, dest, time, length, { oscs, filter, amp });
}

/**
 * Distorted saw: plucky saw bass with a snapping filter envelope.
 */
export function playSawBass(ctx, dest, time, { note, duration, vol = 0.8 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.1, Math.min(duration, 0.5));
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 6;
  filter.frequency.setValueAtTime(2400, time);
  filter.frequency.exponentialRampToValueAtTime(180, time + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  wire(ctx, dest, time, length, { oscs: [osc(ctx, 'sawtooth', f)], filter, amp });
}

/**
 * Sub sine: clean, round sine an octave above the 808 so it carries on small
 * speakers, with optional glide.
 */
export function playSubBass(ctx, dest, time, { note, duration, glideTo = null, vol = 0.9 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.12, duration);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.008);
  amp.gain.setValueAtTime(vol, time + length * 0.85);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const o = osc(ctx, 'sine', f);
  if (glideTo != null) {
    o.frequency.setValueAtTime(f, time + length * 0.55);
    o.frequency.exponentialRampToValueAtTime(midiToFreq(glideTo + 12), time + length * 0.95);
  }
  wire(ctx, dest, time, length, { oscs: [o], amp });
}

/**
 * Wobble: saw through a resonant low-pass swept by an LFO.
 */
export function playWobble(ctx, dest, time, { note, duration, vol = 0.8 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.12, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 450;
  filter.Q.value = 8;
  lfo(ctx, filter.frequency, time, length, { rate: 6, depth: 350 });
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.01);
  amp.gain.setValueAtTime(vol, time + length * 0.85);
  amp.gain.linearRampToValueAtTime(0, time + length);
  wire(ctx, dest, time, length, { oscs: [osc(ctx, 'sawtooth', f)], filter, amp });
}

/**
 * Slap bass: funky pluck with a bright attack that settles into a short hold.
 */
export function playSlapBass(ctx, dest, time, { note, duration, vol = 0.85 }) {
  const f = midiToFreq(note + 12);
  const length = Math.max(0.1, Math.min(duration, 0.4));
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 3;
  filter.frequency.setValueAtTime(3000, time);
  filter.frequency.exponentialRampToValueAtTime(500, time + 0.12);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(vol * 0.4, time + 0.1);
  amp.gain.linearRampToValueAtTime(0, time + length);
  const oscs = [osc(ctx, 'square', f), osc(ctx, 'sawtooth', f * 2, 4)];
  wire(ctx, dest, time, length, { oscs, filter, amp });
}

/** @type {Record<string, (ctx: BaseAudioContext, dest: AudioNode, time: number, p: object) => void>} */
export const BASS_PLAYERS = Object.freeze({
  808: play808,
  tuba: playTuba,
  reese: playReese,
  saw: playSawBass,
  sub: playSubBass,
  wobble: playWobble,
  slap: playSlapBass,
  // Recorded: the slap bass stands in until the recording has loaded.
  upright: playSlapBass,
  metalbass: playSawBass,
});

// ---------------------------------------------------------------------------
// Percussion voices
// ---------------------------------------------------------------------------

/** Clave / woodblock: short, high, hollow click. */
export function playClave(ctx, dest, time, { vol = 0.5 }) {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.06);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2500;
  filter.Q.value = 8;
  wire(ctx, dest, time, 0.07, { oscs: [osc(ctx, 'sine', 2500)], filter, amp });
}

/**
 * Noise hit helper for shaker, open hat and güiro.
 * @returns {{ src: AudioBufferSourceNode, amp: GainNode }}
 */
function noiseHit(ctx, dest, noise, time, { type, freq, q = 1, length }) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const amp = ctx.createGain();
  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(time);
  src.stop(time + length + 0.02);
  return { src, amp };
}

/** Shaker: very short high-passed noise. */
export function playShaker(ctx, dest, noise, time, { vol = 0.3 }) {
  const { amp } = noiseHit(ctx, dest, noise, time, { type: 'highpass', freq: 5500, length: 0.05 });
  amp.gain.setValueAtTime(FLOOR, time);
  amp.gain.linearRampToValueAtTime(vol, time + 0.01);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.05);
}

/** Open hat: longer, sizzling high-passed noise. */
export function playOpenHat(ctx, dest, noise, time, { vol = 0.35 }) {
  const { amp } = noiseHit(ctx, dest, noise, time, { type: 'highpass', freq: 7500, length: 0.28 });
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.28);
}

/** Güiro: band-passed noise chopped by a fast ratchet. */
export function playGuiro(ctx, dest, noise, time, { vol = 0.35 }) {
  const length = 0.12;
  const { amp } = noiseHit(ctx, dest, noise, time, {
    type: 'bandpass',
    freq: 3200,
    q: 2,
    length,
  });
  const teeth = 6;
  for (let i = 0; i < teeth; i++) {
    const t = time + (i * length) / teeth;
    amp.gain.setValueAtTime(vol, t);
    amp.gain.linearRampToValueAtTime(vol * 0.15, t + length / teeth);
  }
  amp.gain.linearRampToValueAtTime(0, time + length + 0.01);
}

/** Conga: pitched membrane; alternates high and low drum by step. */
export function playConga(ctx, dest, time, { vol = 0.6, step = 0 }) {
  const high = step % 4 === 3 || step % 4 === 2;
  const f = high ? 330 : 220;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.22);
  const o = osc(ctx, 'sine', f);
  o.frequency.setValueAtTime(f * 1.5, time);
  o.frequency.exponentialRampToValueAtTime(f, time + 0.02);
  wire(ctx, dest, time, 0.23, { oscs: [o], amp });
}

/** Tambourine: bright band-passed noise with a three-jingle shimmer. */
export function playTambourine(ctx, dest, noise, time, { vol = 0.3 }) {
  const length = 0.15;
  const { amp } = noiseHit(ctx, dest, noise, time, {
    type: 'bandpass',
    freq: 9000,
    q: 1.5,
    length,
  });
  for (let i = 0; i < 3; i++) {
    const t = time + i * 0.018;
    amp.gain.setValueAtTime(vol * (1 - i * 0.25), t);
    amp.gain.linearRampToValueAtTime(vol * 0.2, t + 0.016);
  }
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
}

/** Timbales: ringing high drum that drops in pitch; alternates two drums by step. */
export function playTimbales(ctx, dest, time, { vol = 0.5, step = 0 }) {
  const f = step % 2 === 0 ? 520 : 700;
  const length = 0.3;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + length);
  const o = osc(ctx, 'triangle', f);
  o.frequency.setValueAtTime(f * 1.3, time);
  o.frequency.exponentialRampToValueAtTime(f, time + 0.015);
  wire(ctx, dest, time, length, { oscs: [o], amp });
}

/** Finger snap: a short band-passed noise crack. */
export function playSnap(ctx, dest, noise, time, { vol = 0.45 }) {
  const { amp } = noiseHit(ctx, dest, noise, time, {
    type: 'bandpass',
    freq: 2200,
    q: 3,
    length: 0.05,
  });
  amp.gain.setValueAtTime(vol, time);
  amp.gain.exponentialRampToValueAtTime(FLOOR, time + 0.05);
}

/** @type {Record<string, (ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, time: number, p: object) => void>} */
export const PERC_PLAYERS = Object.freeze({
  none: () => {},
  clave: (ctx, dest, _noise, time, p) => playClave(ctx, dest, time, p),
  shaker: playShaker,
  conga: (ctx, dest, _noise, time, p) => playConga(ctx, dest, time, p),
  openhat: playOpenHat,
  guiro: playGuiro,
  tambourine: playTambourine,
  timbales: (ctx, dest, _noise, time, p) => playTimbales(ctx, dest, time, p),
  snap: playSnap,
});

// ---------------------------------------------------------------------------
// Dispatchers
// ---------------------------------------------------------------------------

/**
 * Look up a player, throwing on unknown ids so typos fail loudly.
 * @template T
 * @param {Record<string, T>} table
 * @param {string} id
 * @param {string} lane
 * @returns {T}
 */
function player(table, id, lane) {
  const fn = table[id];
  if (!fn) throw new RangeError(`No ${lane} player for voice "${id}"`);
  return fn;
}

/** Low-pass of the speaker-cabinet filter after distortion. */
export const CAB_CUTOFF_HZ = 4500;

/** Distortion chains, one per destination and instrument, built on first use. */
const driveChains = new WeakMap();

/**
 * A soft-clipping curve: tanh with the given drive, normalised to +-1.
 * @param {number} drive
 * @param {number} [size]
 * @returns {Float32Array}
 */
export function driveCurve(drive, size = 1024) {
  const curve = new Float32Array(size);
  const norm = Math.tanh(drive);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / norm;
  }
  return curve;
}

/**
 * The input of a shared distortion chain into `dest`: a high-pass to keep
 * the low end tight, the clipper, then a speaker-like low-pass. Notes of one
 * instrument share a chain, so a power chord distorts as one sound.
 * @returns {AudioNode}
 */
export function driveInput(ctx, dest, instId, drive) {
  let byInst = driveChains.get(dest);
  if (!byInst) driveChains.set(dest, (byInst = new Map()));
  let input = byInst.get(instId);
  if (!input) {
    const tight = ctx.createBiquadFilter();
    tight.type = 'highpass';
    tight.frequency.value = 70;
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve(drive);
    shaper.oversample = '4x';
    const cab = ctx.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.value = CAB_CUTOFF_HZ;
    const level = ctx.createGain();
    // Clipping makes everything loud; bring it back near one clean note.
    level.gain.value = 0.35;
    tight.connect(shaper);
    shaper.connect(cab);
    cab.connect(level);
    level.connect(dest);
    input = tight;
    byInst.set(instId, input);
  }
  return input;
}

/**
 * Play a voice's recording, if it has one and `params.samples` (a SampleBank)
 * has it loaded. Notes outside the instrument's range move by octaves into it.
 * @returns {boolean} Whether the recording played.
 */
function playRecorded(ctx, dest, time, lane, voiceId, params) {
  const { sampled } = getVoice(lane, voiceId);
  if (!sampled || !params.samples) return false;
  const inst = getSampledInstrument(sampled);
  if (!params.samples.hasZones(inst.zones)) return false;
  const out = inst.drive ? driveInput(ctx, dest, sampled, inst.drive) : dest;
  return params.samples.playNote(ctx, out, time, inst.zones, {
    note: foldIntoRange(params.note, inst.range),
    duration: params.duration ?? 0.5,
    vol: (params.vol ?? 0.5) * inst.gain,
  });
}

/**
 * Play a melody note with the given voice. A recorded voice plays its
 * recording when `params.samples` (a SampleBank) has it loaded, and its
 * stand-in synth otherwise.
 */
export function playMelody(ctx, dest, time, voiceId, params) {
  const synth = player(MELODY_PLAYERS, voiceId, 'melody');
  if (!playRecorded(ctx, dest, time, 'melody', voiceId, params)) synth(ctx, dest, time, params);
}

/** Play a bass note with the given voice. */
export function playBass(ctx, dest, time, voiceId, params) {
  const synth = player(BASS_PLAYERS, voiceId, 'bass');
  // A plucked recording cannot slide, so it plays the note and lets go.
  if (!playRecorded(ctx, dest, time, 'bass', voiceId, params)) synth(ctx, dest, time, params);
}

/** Play a percussion hit with the given voice. */
export function playPerc(ctx, dest, noise, time, voiceId, params) {
  player(PERC_PLAYERS, voiceId, 'perc')(ctx, dest, noise, time, params);
}
