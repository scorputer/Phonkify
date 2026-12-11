import { describe, it, expect } from 'vitest';
import {
  VOICE_LANES,
  VOICES,
  DEFAULT_VOICES,
  getVoice,
  pickVoice,
  pickVoices,
  LAYER_INTERVALS,
  getLayerInterval,
  pickLayerInterval,
} from '../../src/core/voices.js';
import { createRng } from '../../src/core/random.js';
import { STEPS_PER_BAR, STYLE_IDS } from '../../src/core/styles.js';

/** Every genre with a beat (all but Original). */
const BEAT_STYLES = STYLE_IDS.filter((s) => s !== 'original');

describe('voice catalog', () => {
  it('covers the voice lanes, appending new lanes so old seeds keep their picks', () => {
    expect(VOICE_LANES).toEqual(['melody', 'bass', 'perc', 'layer']);
    expect(Object.keys(VOICES).sort()).toEqual([...VOICE_LANES].sort());
  });

  it('has unique ids, labels, and a drawable weight in some genre', () => {
    for (const lane of VOICE_LANES) {
      const ids = VOICES[lane].map((v) => v.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const v of VOICES[lane]) {
        expect(v.label.length).toBeGreaterThan(0);
        expect(Math.max(...Object.values(v.weights)), v.id).toBeGreaterThan(0);
      }
    }
  });

  it('never draws the recorded voices in the older genres (old seeds keep their sound)', () => {
    const recorded = [...VOICES.melody, ...VOICES.bass].filter((v) => v.sampled);
    expect(recorded.map((v) => v.id)).toEqual([
      'piano',
      'fmkeys',
      'twang',
      'banjo',
      'harmonica',
      'metalguitar',
      'sax',
      'vibes',
      'upright',
      'metalbass',
    ]);
    for (const v of recorded) {
      for (const style of ['phonk', 'funk', 'polka']) expect(v.weights[style], v.id).toBe(0);
    }
    // Each is drawn in the genre it was added for, and the country ones not in House.
    for (const id of ['piano', 'fmkeys'])
      expect(getVoice('melody', id).weights.house).toBeGreaterThan(0);
    const metal = ['metalguitar', 'metalbass'];
    const jazz = ['sax', 'vibes'];
    for (const v of recorded.filter(
      (r) => !['piano', 'fmkeys', ...metal, ...jazz].includes(r.id),
    )) {
      expect(v.weights.house, v.id).toBe(0);
      expect(v.weights.country, v.id).toBeGreaterThan(0);
    }
    for (const v of recorded.filter((r) => metal.includes(r.id))) {
      for (const style of ['house', 'country']) expect(v.weights[style], v.id).toBe(0);
      expect(v.weights.deathmetal, v.id).toBeGreaterThan(0);
    }
  });

  it('never draws the sax or vibraphone in the genres before Jazz', () => {
    for (const id of ['sax', 'vibes']) {
      const { weights } = getVoice('melody', id);
      for (const style of BEAT_STYLES.filter((s) => s !== 'jazz')) {
        expect(weights[style], `${id}/${style}`).toBe(0);
      }
      expect(weights.jazz, id).toBeGreaterThan(0);
    }
  });

  it('never draws the supersaw in the genres before Trance', () => {
    const saw = getVoice('melody', 'supersaw');
    for (const style of ['phonk', 'funk', 'polka', 'house', 'country', 'deathmetal']) {
      expect(saw.weights[style], style).toBe(0);
    }
    expect(saw.weights.trance).toBeGreaterThan(0);
  });

  it('gives every percussion voice a one-bar velocity pattern', () => {
    for (const v of VOICES.perc) {
      expect(v.pattern).toHaveLength(STEPS_PER_BAR);
      expect(v.pattern.every((x) => x >= 0 && x <= 1)).toBe(true);
      expect(v.pattern.some((x) => x > 0)).toBe(v.id !== 'none');
    }
  });

  it('defaults to the classic cowbell + 808 sound with no extra percussion', () => {
    expect(DEFAULT_VOICES).toEqual({ melody: 'cowbell', bass: '808', perc: 'none', layer: 'none' });
    for (const lane of VOICE_LANES)
      expect(() => getVoice(lane, DEFAULT_VOICES[lane])).not.toThrow();
  });
});

describe('layer catalog', () => {
  it('offers every melody voice plus none', () => {
    expect(VOICES.layer.map((v) => v.id)).toEqual(['none', ...VOICES.melody.map((v) => v.id)]);
    expect(VOICES.layer.find((v) => v.id === 'none').pattern).toBeUndefined();
  });

  it('has more choices than before on every lane', () => {
    expect(VOICES.melody.length).toBeGreaterThanOrEqual(11);
    expect(VOICES.bass.length).toBeGreaterThanOrEqual(7);
    expect(VOICES.perc.length).toBeGreaterThanOrEqual(9);
  });
});

describe('layer intervals', () => {
  it('each has a fixed shift or a scale step, and a positive weight', () => {
    const ids = LAYER_INTERVALS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of LAYER_INTERVALS) {
      expect((i.semitones != null) !== (i.steps != null)).toBe(true);
      expect(i.weight).toBeGreaterThan(0);
    }
  });

  it('looks intervals up and rejects unknown ids', () => {
    expect(getLayerInterval('octave').semitones).toBe(12);
    expect(() => getLayerInterval('ninth')).toThrow(RangeError);
  });

  it('picks every interval, deterministically, favouring octaves and thirds', () => {
    const rng = createRng(4);
    const counts = {};
    for (let i = 0; i < 3000; i++) {
      const id = pickLayerInterval(rng);
      counts[id] = (counts[id] ?? 0) + 1;
    }
    expect(Object.keys(counts).sort()).toEqual(LAYER_INTERVALS.map((i) => i.id).sort());
    expect(counts.octave).toBeGreaterThan(counts.unison);
    expect(counts.third).toBeGreaterThan(counts.octdown);
    expect(pickLayerInterval(createRng(8))).toBe(pickLayerInterval(createRng(8)));
  });

  it('handles the extremes of the rng', () => {
    expect(pickLayerInterval(() => 0)).toBe(LAYER_INTERVALS[0].id);
    expect(pickLayerInterval(() => 0.9999999999)).toBe(LAYER_INTERVALS.at(-1).id);
  });
});

describe('getVoice', () => {
  it('finds a voice by lane and id', () => {
    expect(getVoice('melody', 'trumpet').label).toBe('Mariachi trumpet');
  });

  it('throws on an unknown lane or id', () => {
    expect(() => getVoice('vocals', 'cowbell')).toThrow(RangeError);
    expect(() => getVoice('bass', 'cowbell')).toThrow(RangeError);
  });
});

describe('pickVoice', () => {
  const tally = (lane, style, n = 2000) => {
    const rng = createRng(5);
    const counts = {};
    for (let i = 0; i < n; i++) {
      const id = pickVoice(lane, style, rng);
      counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  };

  it('is deterministic for a seed', () => {
    const a = createRng(9);
    const b = createRng(9);
    for (let i = 0; i < 20; i++)
      expect(pickVoice('melody', 'phonk', a)).toBe(pickVoice('melody', 'phonk', b));
  });

  it('reaches every voice a genre weights (crossover sounds stay in play)', () => {
    for (const style of BEAT_STYLES) {
      for (const lane of VOICE_LANES) {
        expect(Object.keys(tally(lane, style)).sort()).toEqual(
          VOICES[lane]
            .filter((v) => v.weights[style] > 0)
            .map((v) => v.id)
            .sort(),
        );
      }
    }
  });

  it('never returns a weight-0 voice, even when the draw rounds up to 1', () => {
    // The last melody voices have weight 0 in phonk; an r of the full total falls through the loop.
    const id = pickVoice('melody', 'phonk', () => 1);
    expect(getVoice('melody', id).weights.phonk).toBeGreaterThan(0);
  });

  it('follows the style weights', () => {
    const phonk = tally('melody', 'phonk');
    const funk = tally('melody', 'funk');
    expect(phonk.cowbell).toBeGreaterThan(funk.cowbell);
    expect(funk.brass).toBeGreaterThan(phonk.brass);
    // Roughly proportional: cowbell weight 3 out of the phonk total.
    const total = VOICES.melody.reduce((s, v) => s + v.weights.phonk, 0);
    expect(phonk.cowbell / 2000).toBeCloseTo(3 / total, 1);
  });

  it('weighs all voices equally for an unknown style', () => {
    const counts = tally('bass', 'opera', 4000);
    for (const n of Object.values(counts)) expect(n / 4000).toBeCloseTo(1 / VOICES.bass.length, 1);
  });

  it('returns the last drawable voice when the rng returns its maximum', () => {
    const drawable = VOICES.bass.filter((v) => v.weights.phonk > 0);
    expect(pickVoice('bass', 'phonk', () => 0.9999999999)).toBe(drawable.at(-1).id);
    expect(pickVoice('bass', 'phonk', () => 0)).toBe(VOICES.bass[0].id);
  });

  it('throws on an unknown lane', () => {
    expect(() => pickVoice('vocals', 'phonk', createRng(1))).toThrow(RangeError);
  });
});

describe('pickVoices', () => {
  it('picks a voice for every lane', () => {
    const v = pickVoices('funk', createRng(3));
    for (const lane of VOICE_LANES) {
      expect(VOICES[lane].map((x) => x.id)).toContain(v[lane]);
    }
  });

  it('keeps locks without changing the other lanes', () => {
    for (let seed = 0; seed < 25; seed++) {
      const free = pickVoices('phonk', createRng(seed));
      const locked = pickVoices('phonk', createRng(seed), { melody: 'siren' });
      expect(locked).toEqual({ ...free, melody: 'siren' });
    }
  });

  it('ignores null locks and rejects unknown ones', () => {
    const free = pickVoices('phonk', createRng(1));
    expect(pickVoices('phonk', createRng(1), { bass: null })).toEqual(free);
    expect(() => pickVoices('phonk', createRng(1), { perc: 'cymbal' })).toThrow(RangeError);
  });
});
