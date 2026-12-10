import { describe, it, expect } from 'vitest';
import {
  VOICE_LANES,
  VOICES,
  DEFAULT_VOICES,
  getVoice,
  pickVoice,
  pickVoices,
} from '../../src/core/voices.js';
import { createRng } from '../../src/core/random.js';
import { STEPS_PER_BAR } from '../../src/core/styles.js';

describe('voice catalog', () => {
  it('covers the three voice lanes', () => {
    expect(VOICE_LANES).toEqual(['melody', 'bass', 'perc']);
    expect(Object.keys(VOICES).sort()).toEqual([...VOICE_LANES].sort());
  });

  it('has unique ids, labels and positive weights for both styles', () => {
    for (const lane of VOICE_LANES) {
      const ids = VOICES[lane].map((v) => v.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const v of VOICES[lane]) {
        expect(v.label.length).toBeGreaterThan(0);
        expect(v.weights.phonk).toBeGreaterThan(0);
        expect(v.weights.funk).toBeGreaterThan(0);
      }
    }
  });

  it('gives every percussion voice a one-bar velocity pattern', () => {
    for (const v of VOICES.perc) {
      expect(v.pattern).toHaveLength(STEPS_PER_BAR);
      expect(v.pattern.every((x) => x >= 0 && x <= 1)).toBe(true);
      expect(v.pattern.some((x) => x > 0)).toBe(v.id !== 'none');
    }
  });

  it('defaults to the classic cowbell + 808 sound with no extra percussion', () => {
    expect(DEFAULT_VOICES).toEqual({ melody: 'cowbell', bass: '808', perc: 'none' });
    for (const lane of VOICE_LANES)
      expect(() => getVoice(lane, DEFAULT_VOICES[lane])).not.toThrow();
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

  it('reaches every voice in both styles (crossover sounds stay in play)', () => {
    for (const style of ['phonk', 'funk']) {
      for (const lane of VOICE_LANES) {
        expect(Object.keys(tally(lane, style)).sort()).toEqual(
          VOICES[lane].map((v) => v.id).sort(),
        );
      }
    }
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
    const counts = tally('bass', 'jazz', 4000);
    for (const n of Object.values(counts)) expect(n / 4000).toBeCloseTo(1 / VOICES.bass.length, 1);
  });

  it('returns the last voice when the rng returns its maximum', () => {
    expect(pickVoice('bass', 'phonk', () => 0.9999999999)).toBe(VOICES.bass.at(-1).id);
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
