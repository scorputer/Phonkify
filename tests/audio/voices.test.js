import { describe, it, expect } from 'vitest';
import { FakeAudioContext } from '../helpers/fakeAudio.js';
import { VOICES } from '../../src/core/voices.js';
import {
  MELODY_PLAYERS,
  BASS_PLAYERS,
  PERC_PLAYERS,
  playMelody,
  playBass,
  playPerc,
  playAccordion,
  playSupersaw,
  playWhistle,
  SUPERSAW_DETUNE,
  playTrumpet,
  playMarimba,
  playSiren,
  playMusicBox,
  playTuba,
  playReese,
  playSawBass,
  playClave,
  playShaker,
  playOpenHat,
  playGuiro,
  playConga,
  playPanFlute,
  playPluck,
  playKalimba,
  playChoir,
  playSubBass,
  playWobble,
  playSlapBass,
  playTambourine,
  playTimbales,
  playSnap,
} from '../../src/audio/voices.js';
import { createNoiseBuffer } from '../../src/audio/graph.js';
import { MELODY_ROOT_MIDI } from '../../src/core/styles.js';
import { midiToFreq } from '../../src/core/music.js';

/** Every scheduled source in the fake context. */
const sources = (ctx) => [...ctx.ofKind('oscillator'), ...ctx.ofKind('bufferSource')];

/** True when a node's output chain reaches `dest`. */
const reaches = (node, dest, seen = new Set()) => {
  if (node === dest) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  return (node.outputs ?? []).some((o) => reaches(o, dest, seen));
};

/** Every numeric value written to any param in the context. */
const allParamValues = (ctx) =>
  ctx.nodes.flatMap((n) =>
    Object.values(n)
      .filter((p) => p && Array.isArray(p.events))
      .flatMap((p) => [p.value, ...p.events.flatMap((e) => e.slice(1))]),
  );

/**
 * Shared checks for a synth: it makes sound at `time`, stops every source,
 * routes everything audible to `dest` and writes no NaN into any param.
 */
function expectWellFormed(ctx, dest, time) {
  const srcs = sources(ctx);
  expect(srcs.length).toBeGreaterThan(0);
  for (const s of srcs) {
    expect(s.started[0]).toBeGreaterThanOrEqual(time);
    expect(s.stopped[0]).toBeGreaterThan(s.started[0]);
    expect(s.stopped[0] - s.started[0]).toBeLessThan(2);
  }
  const audible = srcs.filter((s) => s.kind === 'bufferSource' || s.frequency.value > 30);
  for (const s of audible) expect(reaches(s, dest)).toBe(true);
  expect(allParamValues(ctx).every((v) => Number.isFinite(v))).toBe(true);
}

describe('voice players', () => {
  it('has a player for every catalog voice and nothing extra', () => {
    const tables = { melody: MELODY_PLAYERS, bass: BASS_PLAYERS, perc: PERC_PLAYERS };
    for (const [lane, table] of Object.entries(tables)) {
      expect(Object.keys(table).sort()).toEqual(VOICES[lane].map((v) => v.id).sort());
    }
  });

  it('plays every melody voice cleanly', () => {
    for (const { id } of VOICES.melody) {
      const ctx = new FakeAudioContext();
      const dest = ctx.createGain();
      playMelody(ctx, dest, 1, id, { note: 67, duration: 0.2, warp: 0.5, vol: 0.45 });
      expectWellFormed(ctx, dest, 1);
    }
  });

  it('plays every bass voice cleanly, with and without glide', () => {
    for (const { id } of VOICES.bass) {
      for (const glideTo of [null, 31]) {
        const ctx = new FakeAudioContext();
        const dest = ctx.createGain();
        playBass(ctx, dest, 0.5, id, { note: 29, duration: 0.4, glideTo, vol: 0.8 });
        expectWellFormed(ctx, dest, 0.5);
      }
    }
  });

  it('plays every percussion voice except none', () => {
    for (const { id } of VOICES.perc) {
      const ctx = new FakeAudioContext(1000);
      const dest = ctx.createGain();
      const noise = createNoiseBuffer(ctx, 0.5);
      playPerc(ctx, dest, noise, 2, id, { vol: 0.4, step: 3 });
      if (id === 'none') expect(sources(ctx)).toHaveLength(0);
      else expectWellFormed(ctx, dest, 2);
    }
  });

  it('throws a RangeError for unknown voices', () => {
    const ctx = new FakeAudioContext();
    const d = ctx.createGain();
    expect(() => playMelody(ctx, d, 0, 'kazoo', { note: 60, duration: 0.1 })).toThrow(RangeError);
    expect(() => playBass(ctx, d, 0, 'banjo', { note: 29, duration: 0.1 })).toThrow(RangeError);
    expect(() => playPerc(ctx, d, null, 0, 'cymbal', {})).toThrow(RangeError);
  });
});

describe('melody voices', () => {
  it('maps the cowbell to semitones from the melody root', () => {
    const ctx = new FakeAudioContext();
    playMelody(ctx, ctx.createGain(), 0, 'cowbell', { note: MELODY_ROOT_MIDI, vol: 0.5 });
    const high = new FakeAudioContext();
    playMelody(high, high.createGain(), 0, 'cowbell', { note: MELODY_ROOT_MIDI + 12, vol: 0.5 });
    const f0 = ctx.ofKind('oscillator')[0].frequency.value;
    const f12 = high.ofKind('oscillator')[0].frequency.value;
    expect(f12 / f0).toBeCloseTo(2);
  });

  it('accordion detunes its reeds wider with more warp', () => {
    const spread = (warp) => {
      const ctx = new FakeAudioContext();
      playAccordion(ctx, ctx.createGain(), 0, { note: 65, duration: 0.2, warp });
      const detunes = ctx.ofKind('oscillator').map((o) => o.detune.value);
      return Math.max(...detunes) - Math.min(...detunes);
    };
    expect(spread(1)).toBeGreaterThan(spread(0));
  });

  it('trumpet scoops up into the note', () => {
    const ctx = new FakeAudioContext();
    playTrumpet(ctx, ctx.createGain(), 0, { note: 69, duration: 0.3 });
    const main = ctx.ofKind('oscillator').find((o) => o.type === 'sawtooth');
    const [first, ramp] = main.frequency.events;
    expect(first[1]).toBeLessThan(midiToFreq(69));
    expect(ramp[1]).toBeCloseTo(midiToFreq(69));
  });

  it('marimba and music box ring for a fixed time regardless of duration', () => {
    for (const play of [playMarimba, playMusicBox]) {
      const short = new FakeAudioContext();
      play(short, short.createGain(), 0, { note: 65, duration: 0.01 });
      const long = new FakeAudioContext();
      play(long, long.createGain(), 0, { note: 65, duration: 5 });
      expect(short.ofKind('oscillator')[0].stopped).toEqual(long.ofKind('oscillator')[0].stopped);
    }
  });

  it('siren swoops up an octave', () => {
    const ctx = new FakeAudioContext();
    playSiren(ctx, ctx.createGain(), 0, { note: 60, duration: 0.2 });
    const lead = ctx.ofKind('oscillator').find((o) => o.type === 'square');
    const [start, end] = lead.frequency.events.map((e) => e[1]);
    expect(end / start).toBeCloseTo(2);
  });
});

describe('new melody voices', () => {
  it('pan flute and choir sustain for the note; pluck and kalimba ring a fixed time', () => {
    const stopOf = (play, duration) => {
      const ctx = new FakeAudioContext();
      play(ctx, ctx.createGain(), 0, { note: 65, duration });
      return Math.max(...ctx.ofKind('oscillator').map((o) => o.stopped[0]));
    };
    expect(stopOf(playPanFlute, 1)).toBeGreaterThan(stopOf(playPanFlute, 0.2));
    expect(stopOf(playChoir, 1)).toBeGreaterThan(stopOf(playChoir, 0.2));
    expect(stopOf(playPluck, 1)).toBe(stopOf(playPluck, 0.2));
    expect(stopOf(playKalimba, 1)).toBe(stopOf(playKalimba, 0.2));
  });

  it('choir sings through two vowel formants', () => {
    const ctx = new FakeAudioContext();
    playChoir(ctx, ctx.createGain(), 0, { note: 60, duration: 0.3, warp: 1 });
    const formants = ctx.ofKind('biquad').filter((b) => b.type === 'bandpass');
    expect(formants.map((f) => f.frequency.value)).toEqual([750, 1150]);
  });
});

describe('supersaw', () => {
  const play = (params) => {
    const ctx = new FakeAudioContext();
    playSupersaw(ctx, ctx.createGain(), 0, { note: 69, duration: 0.2, ...params });
    return ctx;
  };

  it('stacks seven saws, detuned symmetrically around the note', () => {
    const oscs = play({ warp: 0.5 }).ofKind('oscillator');
    expect(oscs).toHaveLength(7);
    expect(oscs.every((o) => o.type === 'sawtooth' && o.frequency.value === 440)).toBe(true);
    const cents = oscs.map((o) => o.detune.value);
    expect(cents).toEqual(SUPERSAW_DETUNE.map((c) => c * 1));
    expect(cents.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
  });

  it('widens the detune with warp', () => {
    const spread = (warp) =>
      Math.max(
        ...play({ warp })
          .ofKind('oscillator')
          .map((o) => Math.abs(o.detune.value)),
      );
    expect(spread(1)).toBeGreaterThan(spread(0));
  });

  it('holds for the note, then releases', () => {
    const stopOf = (duration) =>
      Math.max(
        ...play({ duration })
          .ofKind('oscillator')
          .map((o) => o.stopped[0]),
      );
    expect(stopOf(1)).toBeGreaterThan(stopOf(0.2));
    expect(stopOf(0.2)).toBeLessThan(0.4);
  });

  it('keeps the stack about as loud as one voice', () => {
    const [amp] = play({ vol: 0.5 })
      .ofKind('gain')
      .filter((g) => g.gain.events.length);
    const peak = Math.max(...amp.gain.events.map((e) => e[1]));
    expect(peak).toBeCloseTo((0.5 * 0.9) / Math.sqrt(7), 6);
  });

  it('is the player for the supersaw voice', () => {
    expect(MELODY_PLAYERS.supersaw).toBe(playSupersaw);
  });
});

describe('whistle', () => {
  const play = (params) => {
    const ctx = new FakeAudioContext();
    playWhistle(ctx, ctx.createGain(), 0, { note: 69, duration: 0.3, ...params });
    return ctx;
  };

  it('whistles an octave up, scooping into the pitch', () => {
    const [tone] = play({}).ofKind('oscillator');
    expect(tone.type).toBe('sine');
    expect(tone.frequency.value).toBe(880);
    const [scoop, land] = tone.frequency.events;
    expect(scoop[1]).toBeLessThan(880);
    expect(land).toEqual(['exp', 880, 0.05]);
  });

  it('brings its vibrato in after the attack, deeper with warp', () => {
    const depth = (warp) => {
      const lfoGain = play({ warp })
        .ofKind('gain')
        .find((g) => g.gain.events.length === 2 && g.gain.events[0][1] === 0);
      // It fades in from 0 after the delay.
      expect(lfoGain.gain.events[1][2]).toBeGreaterThan(0.12);
      return lfoGain.gain.events[1][1];
    };
    expect(depth(1)).toBeGreaterThan(depth(0));
  });

  it('holds for the note', () => {
    const stopOf = (duration) =>
      Math.max(
        ...play({ duration })
          .ofKind('oscillator')
          .map((o) => o.stopped[0]),
      );
    expect(stopOf(1)).toBeGreaterThan(stopOf(0.2));
  });

  it('is the player for the whistle voice', () => {
    expect(MELODY_PLAYERS.whistle).toBe(playWhistle);
  });
});

describe('bass voices', () => {
  it('sub sine glides only when asked', () => {
    const ctx = new FakeAudioContext();
    playSubBass(ctx, ctx.createGain(), 0, { note: 29, duration: 0.5 });
    expect(ctx.ofKind('oscillator')[0].frequency.events).toHaveLength(0);
    const glide = new FakeAudioContext();
    playSubBass(glide, glide.createGain(), 0, { note: 29, duration: 0.5, glideTo: 32 });
    expect(glide.ofKind('oscillator')[0].frequency.events.at(-1)[1]).toBeCloseTo(midiToFreq(44));
  });

  it('wobble sweeps its filter with an LFO', () => {
    const ctx = new FakeAudioContext();
    playWobble(ctx, ctx.createGain(), 0, { note: 29, duration: 0.5 });
    const filter = ctx.ofKind('biquad')[0];
    const lfoDepth = ctx.ofKind('gain').find((g) => g.outputs.includes(filter.frequency));
    expect(lfoDepth).toBeDefined();
  });

  it('slap bass caps its length', () => {
    const ctx = new FakeAudioContext();
    playSlapBass(ctx, ctx.createGain(), 0, { note: 29, duration: 3 });
    expect(ctx.ofKind('oscillator')[0].stopped[0]).toBeCloseTo(0.42);
  });

  it('tuba keeps notes short, like an oom-pah', () => {
    const ctx = new FakeAudioContext();
    playTuba(ctx, ctx.createGain(), 0, { note: 29, duration: 2 });
    for (const o of ctx.ofKind('oscillator')) expect(o.stopped[0]).toBeLessThanOrEqual(0.35);
  });

  it('reese glides only when asked', () => {
    const plain = new FakeAudioContext();
    playReese(plain, plain.createGain(), 0, { note: 29, duration: 0.5 });
    expect(plain.ofKind('oscillator')[0].frequency.events).toHaveLength(0);
    const glide = new FakeAudioContext();
    playReese(glide, glide.createGain(), 0, { note: 29, duration: 0.5, glideTo: 31 });
    expect(glide.ofKind('oscillator')[0].frequency.events.at(-1)[1]).toBeCloseTo(midiToFreq(43));
  });

  it('saw bass caps its length', () => {
    const ctx = new FakeAudioContext();
    playSawBass(ctx, ctx.createGain(), 0, { note: 29, duration: 3 });
    expect(ctx.ofKind('oscillator')[0].stopped[0]).toBeCloseTo(0.52);
  });
});

describe('percussion voices', () => {
  const noiseCtx = () => {
    const ctx = new FakeAudioContext(1000);
    return { ctx, noise: createNoiseBuffer(ctx, 0.5) };
  };

  it('clave is a short tone', () => {
    const ctx = new FakeAudioContext();
    playClave(ctx, ctx.createGain(), 0, { vol: 0.5 });
    expect(ctx.ofKind('oscillator')[0].stopped[0]).toBeLessThan(0.1);
  });

  it('noise voices use the shared noise buffer with different lengths', () => {
    const lengths = [playShaker, playOpenHat, playGuiro].map((play) => {
      const { ctx, noise } = noiseCtx();
      play(ctx, ctx.createGain(), noise, 0, { vol: 0.3 });
      const src = ctx.ofKind('bufferSource')[0];
      expect(src.buffer).toBe(noise);
      return src.stopped[0];
    });
    const [shaker, openHat, guiro] = lengths;
    expect(shaker).toBeLessThan(guiro);
    expect(guiro).toBeLessThan(openHat);
  });

  it('güiro ratchets with several gain teeth', () => {
    const { ctx, noise } = noiseCtx();
    playGuiro(ctx, ctx.createGain(), noise, 0, { vol: 0.3 });
    const amp = ctx.ofKind('gain').find((g) => g.gain.events.length > 10);
    expect(amp).toBeDefined();
  });

  it('tambourine jingles and snap cracks, both from the noise buffer', () => {
    for (const play of [playTambourine, playSnap]) {
      const { ctx, noise } = noiseCtx();
      play(ctx, ctx.createGain(), noise, 0, { vol: 0.3 });
      expect(ctx.ofKind('bufferSource')[0].buffer).toBe(noise);
    }
    const { ctx, noise } = noiseCtx();
    playTambourine(ctx, ctx.createGain(), noise, 0, { vol: 0.3 });
    expect(ctx.ofKind('gain').at(-1).gain.events.length).toBeGreaterThanOrEqual(7);
  });

  it('timbales alternate two drums by step', () => {
    const pitch = (step) => {
      const ctx = new FakeAudioContext();
      playTimbales(ctx, ctx.createGain(), 0, { vol: 0.5, step });
      return ctx.ofKind('oscillator')[0].frequency.value;
    };
    expect(pitch(0)).toBe(520);
    expect(pitch(1)).toBe(700);
  });

  it('conga alternates high and low drums by step', () => {
    const pitch = (step) => {
      const ctx = new FakeAudioContext();
      playConga(ctx, ctx.createGain(), 0, { vol: 0.5, step });
      return ctx.ofKind('oscillator')[0].frequency.value;
    };
    expect(pitch(0)).toBe(220);
    expect(pitch(3)).toBe(330);
    expect(pitch(3)).toBeGreaterThan(pitch(4));
  });
});
