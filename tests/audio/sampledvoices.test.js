import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext } from '../helpers/fakeAudio.js';
import { createGraph, DEFAULT_MIX } from '../../src/audio/graph.js';
import {
  scheduleStep,
  voicedNotes,
  CHORD_NOTE_VOL,
  MELODY_VOL,
} from '../../src/audio/scheduler.js';
import { driveCurve, playBass, playMelody } from '../../src/audio/voices.js';
import { KICK_CLICK_SECONDS } from '../../src/audio/instruments.js';
import { SampleBank } from '../../src/audio/samplebank.js';
import { generateSong } from '../../src/core/pattern.js';
import { MELODY_ROOT_MIDI, STYLE_IDS, getStyle } from '../../src/core/styles.js';
import { DORIAN, transposeInScale } from '../../src/core/music.js';
import { VOICES } from '../../src/core/voices.js';
import {
  SAMPLED_INSTRUMENTS,
  foldIntoRange,
  getSampledInstrument,
} from '../../src/core/sampled.js';
import { uncoveredNotes, nearestZone } from '../../src/core/samplemap.js';

/** True when `node` can reach `target` through connections. */
function reachesNode(node, target, seen = new Set()) {
  if (node === target) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  return node.outputs.some((o) => reachesNode(o, target, seen));
}

/** A bank with every zone of the given instruments loaded (fake fetch). */
async function loadedBank(...ids) {
  const fetch = vi.fn(async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new ArrayBuffer(44100),
  }));
  const bank = new SampleBank(new FakeAudioContext(), { fetch });
  for (const id of ids) await bank.loadZones(getSampledInstrument(id).zones);
  return bank;
}

describe('sampled instruments', () => {
  it('cover their whole range within the stretch limit', () => {
    for (const [id, inst] of Object.entries(SAMPLED_INSTRUMENTS)) {
      expect(uncoveredNotes(inst.zones, ...inst.range), id).toEqual([]);
    }
  });

  it('are each used by a voice that exists', () => {
    const used = [...VOICES.melody, ...VOICES.bass].filter((v) => v.sampled).map((v) => v.sampled);
    expect(new Set(used)).toEqual(new Set(Object.keys(SAMPLED_INSTRUMENTS)));
    expect(() => getSampledInstrument('kazoo')).toThrow(RangeError);
  });

  it('keep every recorded chord in range, moved by whole octaves as one', () => {
    // Collect problems and assert once: one expect per note made this
    // loop slow enough to time out on CI as genres were added. It still
    // generates 150 songs per genre, so it gets a larger time budget.
    const chordVoices = VOICES.melody.filter(
      (v) => v.sampled && (v.chordSteps || v.chordSemitones),
    );
    const problems = [];
    for (const style of STYLE_IDS.filter((s) => s !== 'original')) {
      for (let seed = 0; seed < 150; seed++) {
        const song = generateSong({
          style,
          sliceCount: 0,
          seed,
          lockedVoices: { melody: 'piano' },
        });
        const notes = song.lanes.melody.filter((x) => x != null);
        for (const voice of chordVoices) {
          const [low, high] = getSampledInstrument(voice.sampled).range;
          const shape = voice.chordSemitones?.map((c) => c - voice.chordSemitones[0]);
          for (const n of notes) {
            const chord = voicedNotes(voice.id, n, style);
            const where = `${style}/${seed}/${voice.id}/${n}`;
            if (Math.min(...chord) < low) problems.push(`${where}: below ${low}`);
            if (Math.max(...chord) > high) problems.push(`${where}: above ${high}`);
            // Moved as a whole: the chord's shape is the voice's own.
            if (
              shape &&
              (chord.length !== shape.length || chord.some((c, i) => c - chord[0] !== shape[i]))
            ) {
              problems.push(`${where}: shape ${chord}`);
            }
            if (Math.abs(chord[0] - n) % 12 !== 0) problems.push(`${where}: not by octaves`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  }, 15000);

  it('fold layer notes by octaves into range (octave layers reach 49-98)', () => {
    for (const inst of Object.values(SAMPLED_INSTRUMENTS)) {
      for (let note = 36; note <= 108; note++) {
        const folded = foldIntoRange(note, inst.range);
        expect(Math.abs(folded - note) % 12).toBe(0);
        expect(folded).toBeGreaterThanOrEqual(inst.range[0]);
        expect(folded).toBeLessThanOrEqual(inst.range[1]);
        if (note >= inst.range[0] && note <= inst.range[1]) expect(folded).toBe(note);
      }
    }
  });
});

describe('voicedNotes', () => {
  it('plays single-note voices as written', () => {
    expect(voicedNotes('pluck', 72, 'house')).toEqual([72]);
  });

  it('stacks a triad down the style scale for chord voices', () => {
    const top = MELODY_ROOT_MIDI + 7;
    expect(voicedNotes('piano', top, 'house')).toEqual([
      top,
      transposeInScale(top, MELODY_ROOT_MIDI, DORIAN, -2),
      transposeInScale(top, MELODY_ROOT_MIDI, DORIAN, -4),
    ]);
    // The same voice in another genre uses that genre's scale.
    const phonk = getStyle('phonk').scale;
    expect(voicedNotes('piano', top, 'phonk')[1]).toBe(
      transposeInScale(top, MELODY_ROOT_MIDI, phonk, -2),
    );
  });
});

describe('playMelody with a recorded voice', () => {
  it('plays the recording at the zone rate, scaled by the instrument gain', async () => {
    const bank = await loadedBank('upright-piano');
    const ctx = new FakeAudioContext();
    const dest = ctx.createGain();
    playMelody(ctx, dest, 0, 'piano', { note: 62, duration: 0.3, vol: 0.5, samples: bank });
    const [src] = ctx.ofKind('bufferSource');
    expect(src).toBeDefined();
    const inst = getSampledInstrument('upright-piano');
    expect(src.playbackRate.value).toBeCloseTo(nearestZone(inst.zones, 62).rate, 6);
    expect(ctx.ofKind('oscillator')).toHaveLength(0);
  });

  it('folds a note above the range down an octave instead of over-stretching', async () => {
    const bank = await loadedBank('fm-piano');
    const ctx = new FakeAudioContext();
    playMelody(ctx, ctx.createGain(), 0, 'fmkeys', { note: 98, duration: 0.3, samples: bank });
    const [src] = ctx.ofKind('bufferSource');
    const { zones } = getSampledInstrument('fm-piano');
    expect(src.playbackRate.value).toBeCloseTo(nearestZone(zones, 86).rate, 6);
    expect(src.playbackRate.value).toBeLessThanOrEqual(2 ** (7 / 12) + 1e-9);
  });

  it('falls back to its synth before the recording loads, or without a bank', async () => {
    const empty = new SampleBank(new FakeAudioContext(), { fetch: vi.fn() });
    for (const samples of [empty, undefined]) {
      const ctx = new FakeAudioContext();
      playMelody(ctx, ctx.createGain(), 0, 'fmkeys', { note: 64, duration: 0.3, samples });
      expect(ctx.ofKind('bufferSource')).toHaveLength(0);
      expect(ctx.ofKind('oscillator').length).toBeGreaterThan(0);
    }
  });

  it('ignores the bank for synth voices', async () => {
    const bank = await loadedBank('upright-piano');
    const ctx = new FakeAudioContext();
    playMelody(ctx, ctx.createGain(), 0, 'pluck', { note: 64, duration: 0.3, samples: bank });
    expect(ctx.ofKind('bufferSource')).toHaveLength(0);
  });
});

describe('scheduleStep with a chord voice', () => {
  it('plays three quieter recorded notes per stab', async () => {
    const bank = await loadedBank('upright-piano');
    const song = generateSong({
      style: 'house',
      sliceCount: 0,
      seed: 5,
      lockedVoices: { melody: 'piano', layer: 'none', perc: 'none' },
    });
    const step = song.lanes.melody.findIndex((n) => n != null);
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    scheduleStep(ctx, g, song, step, 0, { sliceBuffers: [], samples: bank }, DEFAULT_MIX);
    const sources = ctx.ofKind('bufferSource').filter((s) => s.buffer?.length === 44100);
    expect(sources).toHaveLength(3);
    expect(CHORD_NOTE_VOL * 3 * MELODY_VOL).toBeLessThan(MELODY_VOL * 2);
  });
});

describe('playBass with a recorded voice', () => {
  it('plays the upright bass recording, without the slide', async () => {
    const bank = await loadedBank('double-bass');
    const ctx = new FakeAudioContext();
    playBass(ctx, ctx.createGain(), 0, 'upright', {
      note: 29,
      duration: 0.4,
      glideTo: 36,
      vol: 0.9,
      samples: bank,
    });
    const [src] = ctx.ofKind('bufferSource');
    const { zones } = getSampledInstrument('double-bass');
    expect(src.playbackRate.value).toBeCloseTo(nearestZone(zones, 29).rate, 6);
    expect(ctx.ofKind('oscillator')).toHaveLength(0);
  });

  it('falls back to the slap bass synth until loaded', () => {
    const ctx = new FakeAudioContext();
    playBass(ctx, ctx.createGain(), 0, 'upright', { note: 29, duration: 0.4 });
    expect(ctx.ofKind('bufferSource')).toHaveLength(0);
    expect(ctx.ofKind('oscillator').length).toBeGreaterThan(0);
  });

  it('gets the bank from scheduleStep', async () => {
    const bank = await loadedBank('double-bass');
    const song = generateSong({
      style: 'country',
      sliceCount: 0,
      seed: 8,
      lockedVoices: { melody: 'pluck', bass: 'upright', layer: 'none', perc: 'none' },
    });
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    scheduleStep(ctx, g, song, 0, 0, { sliceBuffers: [], samples: bank }, DEFAULT_MIX);
    expect(ctx.ofKind('bufferSource').some((s) => s.buffer?.length === 44100)).toBe(true);
  });
});

describe('distorted recorded voices', () => {
  it('route the metal guitar through one shared high-pass, clipper and cabinet chain', async () => {
    const bank = await loadedBank('black-guitar');
    const ctx = new FakeAudioContext();
    const dest = ctx.createGain();
    for (const note of voicedNotes('metalguitar', 41, 'deathmetal')) {
      playMelody(ctx, dest, 0, 'metalguitar', { note, duration: 0.1, samples: bank });
    }
    const shapers = ctx.ofKind('waveshaper');
    expect(shapers).toHaveLength(1);
    expect(shapers[0].curve).toBeInstanceOf(Float32Array);
    expect(shapers[0].oversample).toBe('4x');
    const filters = ctx.ofKind('biquad').map((f) => f.type);
    expect(filters).toEqual(expect.arrayContaining(['highpass', 'lowpass']));
    expect(ctx.ofKind('bufferSource').filter((s) => s.buffer?.length === 44100)).toHaveLength(2);
    expect(reachesNode(shapers[0], dest)).toBe(true);
  });

  it('does not build the chain until the recording has loaded', () => {
    const ctx = new FakeAudioContext();
    const empty = new SampleBank(new FakeAudioContext(), { fetch: vi.fn() });
    playMelody(ctx, ctx.createGain(), 0, 'metalguitar', {
      note: 41,
      duration: 0.1,
      samples: empty,
    });
    expect(ctx.ofKind('waveshaper')).toHaveLength(0);
  });

  it('leaves clean instruments clean', async () => {
    const bank = await loadedBank('upright-piano');
    const ctx = new FakeAudioContext();
    playMelody(ctx, ctx.createGain(), 0, 'piano', { note: 64, duration: 0.1, samples: bank });
    expect(ctx.ofKind('waveshaper')).toHaveLength(0);
  });

  it('clips with an odd, bounded curve that is steeper for more drive', () => {
    const soft = driveCurve(2, 101);
    const hard = driveCurve(60, 101);
    expect(soft[0]).toBeCloseTo(-1, 6);
    expect(soft[100]).toBeCloseTo(1, 6);
    expect(soft[50]).toBeCloseTo(0, 6);
    expect(hard[55]).toBeGreaterThan(soft[55]);
    for (const v of hard) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });
});

describe('the Death metal kick', () => {
  const song = generateSong({
    style: 'deathmetal',
    sliceCount: 0,
    seed: 1,
    lockedVoices: { layer: 'none', perc: 'none' },
  });
  const run = (s, step) => {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    scheduleStep(ctx, g, s, step, 0, { sliceBuffers: [] }, DEFAULT_MIX);
    ctx.graph = g;
    return ctx;
  };
  const kickStep = (s, offBeat) =>
    s.lanes.kick.findIndex((v, i) => v && (offBeat ? i % 4 !== 0 : i % 4 === 0) && i < 48);

  it('adds a short high-passed click to each kick', () => {
    const step = kickStep(song, false);
    const withClick = run(song, step)
      .ofKind('biquad')
      .filter((f) => f.type === 'highpass');
    const without = run({ ...song, clickKick: false }, step)
      .ofKind('biquad')
      .filter((f) => f.type === 'highpass');
    expect(withClick.length).toBe(without.length + 1);
    expect(KICK_CLICK_SECONDS).toBeLessThan(0.02);
  });

  it('ducks the mix only on the beat, not on every sixteenth', () => {
    const off = kickStep(song, true);
    if (off < 0) return;
    const ducked = (s) => run(s, off).graph.duck.gain.events.length > 0;
    expect(ducked(song)).toBe(false);
    expect(ducked({ ...song, clickKick: false })).toBe(true);
    expect(run(song, kickStep(song, false)).graph.duck.gain.events.length).toBeGreaterThan(0);
  });
});
