import { describe, it, expect } from 'vitest';
import { generateSong, generateHook, HOOK_RHYTHMS, HOOK_STEPS } from '../../src/core/pattern.js';
import { getStyle, STEPS_PER_BAR, MELODY_ROOT_MIDI } from '../../src/core/styles.js';
import { MAJOR_SCALE, scaleDegree } from '../../src/core/music.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { getSkin } from '../../src/core/skins.js';
import { getVoice, pickVoice } from '../../src/core/voices.js';
import { presetForBpm, presetsForStyle } from '../../src/core/tempo.js';

const kpop = getStyle('kpop');
/** Bars outside the vocal break (bar 3), where the beat plays in full. */
const FULL_BARS = [0, 1, 3];
/** The hook's possible notes, as MIDI. */
const HOOK_NOTES = HOOK_STEPS.map((s) => MELODY_ROOT_MIDI + scaleDegree(MAJOR_SCALE, s));

/** Steps of a lane with a value, within one bar. */
function hitsInBar(lane, bar) {
  const out = [];
  for (let i = 0; i < STEPS_PER_BAR; i++) {
    const v = lane[bar * STEPS_PER_BAR + i];
    if (v != null && v !== 0) out.push(i);
  }
  return out;
}

/** One bar of a lane. */
const barOf = (lane, bar) => lane.slice(bar * STEPS_PER_BAR, (bar + 1) * STEPS_PER_BAR);

describe('K-pop style', () => {
  it('is a major-key genre at 112-128 BPM with a clap and the letter S', () => {
    expect(kpop.label).toBe('K-pop');
    expect(kpop.codeLetter).toBe('S');
    expect(kpop.scale).toBe(MAJOR_SCALE);
    expect(kpop.clapSnare).toBe(true);
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'kpop', sliceCount: 0, seed });
      expect(song.bpm).toBeGreaterThanOrEqual(112);
      expect(song.bpm).toBeLessThanOrEqual(128);
    }
  });

  it('plays four on the floor, a tresillo or a hip-hop kick, with the bass on the kicks', () => {
    const kicks = new Set();
    for (let seed = 0; seed < 80; seed++) {
      const song = generateSong({ style: 'kpop', sliceCount: 4, seed });
      for (const bar of FULL_BARS) {
        kicks.add(hitsInBar(song.lanes.kick, bar).join(','));
        expect(hitsInBar(song.lanes.bass, bar)).toEqual(hitsInBar(song.lanes.kick, bar));
      }
    }
    expect([...kicks].sort()).toEqual(
      kpop.kickPatterns.map((p) => hitsInBar(p, 0).join(',')).sort(),
    );
  });

  it('opens on the pop progressions, vi-IV-I-V among them', () => {
    expect(kpop.progressions).toContainEqual([5, 3, 0, 4]);
    expect(kpop.progressions).toContainEqual([3, 4, 2, 5]);
  });

  it('mostly plays hooks, with stabs and motifs too', () => {
    const counts = { hook: 0, stab: 0, motif: 0 };
    for (let seed = 0; seed < 300; seed++) {
      counts[generateSong({ style: 'kpop', sliceCount: 0, seed }).melodyPattern]++;
    }
    expect(counts.hook + counts.stab + counts.motif).toBe(300);
    expect(counts.hook).toBeGreaterThan(counts.stab + counts.motif);
    expect(counts.stab).toBeGreaterThan(0);
    expect(counts.motif).toBeGreaterThan(0);
  });

  it('draws the whistle and the 808 often, and never banjo or metal', () => {
    const rng = createRng(9);
    const melody = {};
    const bass = {};
    for (let i = 0; i < 600; i++) {
      const m = pickVoice('melody', 'kpop', rng);
      const b = pickVoice('bass', 'kpop', rng);
      melody[m] = (melody[m] ?? 0) + 1;
      bass[b] = (bass[b] ?? 0) + 1;
    }
    expect(melody.whistle).toBeGreaterThan(60);
    expect(bass['808']).toBeGreaterThan(120);
    for (const id of ['banjo', 'harmonica', 'metalguitar']) expect(melody[id]).toBeUndefined();
  });

  it('has its own tempo preset and lists none of the other genres', () => {
    expect(presetForBpm(124, 'kpop')?.label).toBe('K-pop');
    expect(presetForBpm(124, 'house')?.label).toBe('House');
    expect(presetsForStyle('kpop').map((p) => p.label)).toEqual([
      'Slowed',
      'K-pop',
      'Sped up',
      'Nightcore',
    ]);
  });

  it('is a Musinity genre on key 9, not a Phonkify one', () => {
    expect(getSkin('musinity').styles.indexOf('kpop')).toBe(8);
    expect(getSkin('phonkify').styles).not.toContain('kpop');
  });

  it('round-trips its beat codes', () => {
    const song = generateSong({ style: 'kpop', sliceCount: 0, seed: 4321 });
    const code = encodeBeatCode(song);
    expect(code.startsWith('S1-')).toBe(true);
    const again = generateSong({ ...settingsForCode(decodeBeatCode(code), 0), sliceCount: 0 });
    expect(again.lanes).toEqual(song.lanes);
    expect(again.voices).toEqual(song.voices);
  });
});

describe('generateHook', () => {
  it('plays one of the hook rhythms in every bar, on pentatonic notes', () => {
    for (let seed = 0; seed < 50; seed++) {
      const hook = generateHook(kpop, createRng(seed));
      expect(hook).toHaveLength(64);
      const rhythm = hitsInBar(hook, 0).join(',');
      expect(HOOK_RHYTHMS.map((r) => hitsInBar(r, 0).join(','))).toContain(rhythm);
      for (let bar = 0; bar < 4; bar++) {
        expect(hitsInBar(hook, bar).join(','), `${seed}/${bar}`).toBe(rhythm);
      }
      for (const n of hook.filter((x) => x != null)) expect(HOOK_NOTES).toContain(n);
    }
  });

  it('calls, repeats with a new ending, calls again and answers home', () => {
    let endingsDiffer = 0;
    for (let seed = 0; seed < 50; seed++) {
      const hook = generateHook(kpop, createRng(seed));
      const notes = (bar) => barOf(hook, bar).filter((x) => x != null);
      const [call, repeat, again, answer] = [0, 1, 2, 3].map(notes);
      expect(again).toEqual(call);
      // The repeat keeps the call's opening; the answer all but its last note.
      expect(repeat.slice(0, -2)).toEqual(call.slice(0, -2));
      expect(answer.slice(0, -1)).toEqual(call.slice(0, -1));
      expect(answer.at(-1)).toBe(MELODY_ROOT_MIDI);
      if (repeat.join() !== call.join()) endingsDiffer++;
    }
    expect(endingsDiffer).toBeGreaterThan(25);
  });

  it('moves in small steps, so it can be sung', () => {
    for (let seed = 0; seed < 50; seed++) {
      const call = barOf(generateHook(kpop, createRng(seed)), 0).filter((x) => x != null);
      for (let i = 1; i < call.length; i++) {
        const leap = Math.abs(HOOK_NOTES.indexOf(call[i]) - HOOK_NOTES.indexOf(call[i - 1]));
        expect(leap).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('the whistle voice', () => {
  it('is never drawn in the genres before K-pop', () => {
    const { weights } = getVoice('melody', 'whistle');
    for (const style of ['phonk', 'funk', 'polka', 'house', 'country', 'deathmetal', 'trance']) {
      expect(weights[style], style).toBe(0);
    }
    expect(weights.kpop).toBeGreaterThan(0);
  });
});
