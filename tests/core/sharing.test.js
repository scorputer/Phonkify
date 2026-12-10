import { describe, it, expect } from 'vitest';
import {
  encodeBeatCode,
  decodeBeatCode,
  settingsForCode,
  BEAT_CODE_EXAMPLE,
  BEAT_CODE_VERSION,
} from '../../src/core/beatcode.js';
import {
  AUTO_REMIX_EVERY,
  DEFAULT_AUTO_REMIX,
  isRemixLoop,
  parseAutoRemix,
  serializeAutoRemix,
} from '../../src/core/autoremix.js';
import {
  INPUT_GAIN_RANGE,
  dbToGain,
  gainToDb,
  clipLevel,
  describeInputLevel,
} from '../../src/core/level.js';
import { generateSong } from '../../src/core/pattern.js';
import { VOICES, VOICE_LANES } from '../../src/core/voices.js';
import { createRng, randInt, pick } from '../../src/core/random.js';

describe('input level', () => {
  it('converts between dB and gain', () => {
    expect(dbToGain(0)).toBe(1);
    expect(dbToGain(20)).toBeCloseTo(10);
    expect(dbToGain(-6)).toBeCloseTo(0.501, 3);
    expect(gainToDb(1)).toBe(0);
    expect(gainToDb(0.5)).toBeCloseTo(-6.02, 2);
    expect(gainToDb(0)).toBe(-Infinity);
  });

  it('multiplies normalisation by the clamped input gain', () => {
    expect(clipLevel(2, 0)).toBe(2);
    expect(clipLevel(2, 6)).toBeCloseTo(2 * dbToGain(6));
    const [lo, hi] = INPUT_GAIN_RANGE;
    expect(clipLevel(1, 99)).toBeCloseTo(dbToGain(hi));
    expect(clipLevel(1, -99)).toBeCloseTo(dbToGain(lo));
  });

  it('describes the gain and resulting peak, flagging hot input', () => {
    expect(describeInputLevel(0, 0.5)).toEqual({ text: '0 dB · peak -6.0 dBFS', hot: false });
    expect(describeInputLevel(6, 1.5)).toEqual({ text: '+6 dB · peak +3.5 dBFS (hot)', hot: true });
    expect(describeInputLevel(-3, 0)).toEqual({ text: '-3 dB · silent', hot: false });
  });
});

describe('auto-remix setting', () => {
  it('remixes on every Nth completed loop only', () => {
    expect([1, 2, 3, 4].map((n) => isRemixLoop(n, 2))).toEqual([false, true, false, true]);
    expect([1, 2, 3].map((n) => isRemixLoop(n, 1))).toEqual([true, true, true]);
    expect(isRemixLoop(0, 1)).toBe(false);
    expect(isRemixLoop(4, 0)).toBe(false);
  });

  it('round-trips through storage', () => {
    for (const every of AUTO_REMIX_EVERY) {
      const s = { on: true, every };
      expect(parseAutoRemix(serializeAutoRemix(s))).toEqual(s);
    }
  });

  it('falls back to the default for missing, corrupt or invalid values', () => {
    expect(parseAutoRemix(null)).toEqual(DEFAULT_AUTO_REMIX);
    expect(parseAutoRemix('{not json')).toEqual(DEFAULT_AUTO_REMIX);
    expect(parseAutoRemix('42')).toEqual(DEFAULT_AUTO_REMIX);
    expect(parseAutoRemix('{"on":"yes","every":3}')).toEqual(DEFAULT_AUTO_REMIX);
    expect(parseAutoRemix('{"on":true,"every":4}')).toEqual({ on: true, every: 4 });
    expect(parseAutoRemix('{"every":4}')).toEqual({ on: true, every: 4 });
  });

  it('is on by default, every 2 loops, but a saved choice wins', () => {
    expect(DEFAULT_AUTO_REMIX).toEqual({ on: true, every: 2 });
    expect(parseAutoRemix('{"on":false,"every":2}')).toEqual({ on: false, every: 2 });
    expect(parseAutoRemix('{"on":false,"every":1}')).toEqual({ on: false, every: 1 });
  });

  it('serialises only the known fields', () => {
    expect(JSON.parse(serializeAutoRemix({ on: true, every: 1, junk: 1 }))).toEqual({
      on: true,
      every: 1,
    });
  });
});

describe('beat codes', () => {
  it('encodes a song as style, version, seed, tempo and instruments', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 4, seed: 0x0839031b });
    expect(encodeBeatCode(song)).toBe('P1-0839031b-147-74432');
  });

  it('keeps already-shared codes meaning the same thing (catalogues are append-only)', () => {
    expect(decodeBeatCode('P1-0839031b-140-30271')).toEqual({
      style: 'phonk',
      seed: 0x0839031b,
      bpm: 140,
      voices: { melody: 'trumpet', bass: '808', perc: 'shaker', layer: 'musicbox' },
      layerInterval: 'octave',
    });
    expect(decodeBeatCode('F1-00003039-175-a68a4')).toEqual({
      style: 'funk',
      seed: 12345,
      bpm: 175,
      voices: { melody: 'choir', bass: 'slap', perc: 'snap', layer: 'kalimba' },
      layerInterval: 'fifth',
    });
    expect(decodeBeatCode(BEAT_CODE_EXAMPLE).style).toBe('phonk');
    expect(BEAT_CODE_VERSION).toBe(1);
  });

  it('decodes regardless of case and surrounding spaces', () => {
    expect(decodeBeatCode('  f1-00003039-175-A68A4 \n')).toEqual(
      decodeBeatCode('F1-00003039-175-a68a4'),
    );
  });

  it('round-trips random songs with locks and tempo changes', () => {
    const rng = createRng(77);
    for (let i = 0; i < 60; i++) {
      const lockedVoices = {};
      for (const lane of VOICE_LANES) {
        if (rng() < 0.5) lockedVoices[lane] = pick(rng, VOICES[lane]).id;
      }
      const song = generateSong({
        style: pick(rng, ['phonk', 'funk']),
        sliceCount: 4,
        seed: randInt(rng, 0, 0xffffffff),
        bpm: rng() < 0.5 ? randInt(rng, 60, 200) : undefined,
        lockedVoices,
        layerInterval: rng() < 0.3 ? 'fifth' : null,
      });
      const code = decodeBeatCode(encodeBeatCode(song));
      expect(code).toEqual({
        style: song.style,
        seed: song.seed,
        bpm: song.bpm,
        voices: song.voices,
        layerInterval: song.layerInterval,
      });
    }
  });

  it('rejects things that are not valid codes, with a readable message', () => {
    const bad = {
      hello: /not a beat code/,
      'X1-0839031b-140-30271': /Unknown style/,
      'P2-0839031b-140-30271': /version 2/,
      'P1-0839031b-300-30271': /outside 60/,
      'P1-0839031b-140-3027': /wrong length/,
      'P1-0839031b-140-z0271': /Unknown melody/,
      'P1-0839031b-140-30z71': /Unknown perc/,
      'P1-0839031b-140-3027z': /layer interval/,
    };
    for (const [text, message] of Object.entries(bad)) {
      expect(() => decodeBeatCode(text)).toThrow(message);
    }
  });

  it('cannot encode Original, which has no beat', () => {
    const song = generateSong({ style: 'original', sliceCount: 2, seed: 1 });
    expect(() => encodeBeatCode(song)).toThrow(RangeError);
  });

  it('rejects songs with unknown voices', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 2, seed: 1 });
    expect(() => encodeBeatCode({ ...song, voices: { ...song.voices, bass: 'banjo' } })).toThrow(
      /Unknown bass/,
    );
  });
});

describe('settingsForCode', () => {
  /** Generate the song the app would build from the settings. */
  const build = (settings, sliceCount) =>
    generateSong({
      style: settings.style,
      sliceCount,
      seed: settings.seed,
      bpm: settings.bpmOverride ?? undefined,
      lockedVoices: settings.lockedVoices,
      layerInterval: settings.layerInterval,
    });

  it('locks nothing for a seed played as generated', () => {
    const song = generateSong({ style: 'funk', sliceCount: 3, seed: 99 });
    const settings = settingsForCode(decodeBeatCode(encodeBeatCode(song)), 3);
    expect(settings).toEqual({
      style: 'funk',
      seed: 99,
      bpmOverride: null,
      lockedVoices: {},
      layerInterval: null,
    });
  });

  it('reproduces the exact song, locking only what differs from the seed', () => {
    const rng = createRng(5);
    for (let i = 0; i < 40; i++) {
      const lockedVoices = {};
      for (const lane of VOICE_LANES) {
        if (rng() < 0.4) lockedVoices[lane] = pick(rng, VOICES[lane]).id;
      }
      const sender = generateSong({
        style: pick(rng, ['phonk', 'funk']),
        sliceCount: 5,
        seed: randInt(rng, 0, 0xffffffff),
        bpm: rng() < 0.5 ? pick(rng, [80, 130, 175]) : undefined,
        lockedVoices,
        layerInterval: rng() < 0.4 ? pick(rng, ['unison', 'third', 'octdown']) : null,
      });
      const code = encodeBeatCode(sender);
      const settings = settingsForCode(decodeBeatCode(code), 5);
      const receiver = build(settings, 5);
      expect(encodeBeatCode(receiver)).toBe(code);
      expect(receiver.lanes).toEqual(sender.lanes);
      for (const lane of Object.keys(settings.lockedVoices)) {
        // A lock is only needed where the code differs from the seed's own pick,
        // or for the layer when its interval had to be locked.
        const natural = generateSong({ style: sender.style, sliceCount: 5, seed: sender.seed });
        const needed =
          natural.voices[lane] !== sender.voices[lane] ||
          (lane === 'layer' && settings.layerInterval != null);
        expect(needed).toBe(true);
      }
    }
  });

  it('gives the same beat, instruments and tempo with a different clip', () => {
    const sender = generateSong({ style: 'phonk', sliceCount: 6, seed: 4242, bpm: 150 });
    const settings = settingsForCode(decodeBeatCode(encodeBeatCode(sender)), 2);
    const receiver = build(settings, 2);
    for (const lane of ['kick', 'snare', 'hat', 'perc', 'bass', 'melody', 'layer']) {
      expect(receiver.lanes[lane]).toEqual(sender.lanes[lane]);
    }
    expect(receiver.voices).toEqual(sender.voices);
    expect(receiver.bpm).toBe(150);
  });
});
