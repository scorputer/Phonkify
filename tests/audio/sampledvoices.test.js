import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext } from '../helpers/fakeAudio.js';
import { createGraph, DEFAULT_MIX } from '../../src/audio/graph.js';
import {
  scheduleStep,
  voicedNotes,
  CHORD_NOTE_VOL,
  MELODY_VOL,
} from '../../src/audio/scheduler.js';
import { playBass, playMelody } from '../../src/audio/voices.js';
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

  it('play every chord voice note in range, so chords are never folded', () => {
    for (const style of STYLE_IDS.filter((s) => s !== 'original')) {
      for (let seed = 0; seed < 150; seed++) {
        const song = generateSong({
          style,
          sliceCount: 0,
          seed,
          lockedVoices: { melody: 'piano' },
        });
        for (const voice of VOICES.melody.filter((v) => v.sampled && v.chordSteps)) {
          const [low, high] = getSampledInstrument(voice.sampled).range;
          const notes = song.lanes.melody
            .filter((n) => n != null)
            .flatMap((n) => voicedNotes(voice.id, n, style));
          for (const n of notes) {
            expect(n, `${style}/${seed}/${voice.id}`).toBeGreaterThanOrEqual(low);
            expect(n, `${style}/${seed}/${voice.id}`).toBeLessThanOrEqual(high);
          }
        }
      }
    }
  });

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
