import { describe, it, expect } from 'vitest';
import { generateSong, generateArp, ARP_ORDERS, toggleDrumStep } from '../../src/core/pattern.js';
import {
  getStyle,
  STEPS_PER_BAR,
  BASS_ROOT_MIDI,
  MELODY_ROOT_MIDI,
} from '../../src/core/styles.js';
import { MINOR_SCALE, scaleDegree } from '../../src/core/music.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { getSkin } from '../../src/core/skins.js';
import { pickVoice } from '../../src/core/voices.js';
import { presetForBpm, presetsForStyle } from '../../src/core/tempo.js';

const trance = getStyle('trance');
/** Bars outside the vocal break (bar 3), where the beat plays in full. */
const FULL_BARS = [0, 1, 3];
/** Chord tones of an arpeggio, in scale steps above the chord root. */
const CHORD_TONES = [0, 2, 4, 7];

/** Steps of a lane with a value, within one bar. */
function hitsInBar(lane, bar) {
  const out = [];
  for (let i = 0; i < STEPS_PER_BAR; i++) {
    const v = lane[bar * STEPS_PER_BAR + i];
    if (v != null && v !== 0) out.push(i);
  }
  return out;
}

describe('Trance style', () => {
  it('is a minor-key genre at 134-142 BPM with a clap and the letter T', () => {
    expect(trance.label).toBe('Trance');
    expect(trance.codeLetter).toBe('T');
    expect(trance.scale).toBe(MINOR_SCALE);
    expect(trance.swing).toBe(0);
    expect(trance.clapSnare).toBe(true);
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'trance', sliceCount: 0, seed });
      expect(song.bpm).toBeGreaterThanOrEqual(134);
      expect(song.bpm).toBeLessThanOrEqual(142);
    }
  });

  it('plays four on the floor with a rolling bass that never lands on the kick', () => {
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'trance', sliceCount: 4, seed });
      for (const bar of FULL_BARS) {
        expect(hitsInBar(song.lanes.kick, bar)).toEqual([0, 4, 8, 12]);
        expect(hitsInBar(song.lanes.bass, bar)).toEqual([1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15]);
        for (const s of hitsInBar(song.lanes.snare, bar)) expect([4, 12, 15]).toContain(s);
      }
      // The bass does not slide: a rolling bass is staccato.
      expect(song.lanes.bass.filter(Boolean).every((b) => !b.glide)).toBe(true);
    }
  });

  it('keeps the bass on each bar chord root', () => {
    for (let seed = 0; seed < 30; seed++) {
      const song = generateSong({ style: 'trance', sliceCount: 0, seed });
      for (let bar = 0; bar < 4; bar++) {
        const notes = new Set(
          song.lanes.bass
            .slice(bar * 16, bar * 16 + 16)
            .filter(Boolean)
            .map((b) => b.note),
        );
        expect(notes.size, `${seed}/${bar}`).toBe(1);
      }
    }
  });

  it('mostly plays arpeggios, and sometimes a motif', () => {
    const counts = { arp: 0, motif: 0 };
    for (let seed = 0; seed < 200; seed++) {
      counts[generateSong({ style: 'trance', sliceCount: 0, seed }).melodyPattern]++;
    }
    expect(counts.arp + counts.motif).toBe(200);
    expect(counts.arp).toBeGreaterThan(counts.motif * 1.5);
    expect(counts.motif).toBeGreaterThan(0);
  });

  it('mostly draws the supersaw', () => {
    const rng = createRng(5);
    let saws = 0;
    for (let i = 0; i < 400; i++) if (pickVoice('melody', 'trance', rng) === 'supersaw') saws++;
    expect(saws).toBeGreaterThan(400 * 0.3);
  });

  it('has its own tempo preset and lists none of the other genres', () => {
    expect(presetForBpm(138, 'trance')?.label).toBe('Trance');
    const labels = presetsForStyle('trance').map((p) => p.label);
    expect(labels).toEqual(['Slowed', 'Trance', 'Sped up', 'Nightcore']);
    expect(presetsForStyle('phonk').map((p) => p.label)).not.toContain('Trance');
  });

  it('is a Musinity genre on key 8, not a Phonkify one', () => {
    expect(getSkin('musinity').styles.indexOf('trance')).toBe(7);
    expect(getSkin('phonkify').styles).not.toContain('trance');
  });

  it('round-trips its beat codes', () => {
    const song = generateSong({ style: 'trance', sliceCount: 0, seed: 1234 });
    const code = encodeBeatCode(song);
    expect(code.startsWith('T1-')).toBe(true);
    const again = generateSong({ ...settingsForCode(decodeBeatCode(code), 0), sliceCount: 0 });
    expect(again.lanes).toEqual(song.lanes);
    expect(again.voices).toEqual(song.voices);
  });

  it('keeps the bass apart from the kick when a kick is toggled', () => {
    const song = generateSong({ style: 'trance', sliceCount: 0, seed: 7 });
    const toggled = toggleDrumStep(song, 'kick', 2);
    expect(toggled.lanes.kick[2]).toBe(1);
    expect(toggled.lanes.bass).toEqual(song.lanes.bass);
  });
});

describe('generateArp', () => {
  const progression = [0, 5, 2, 6];

  it('plays a chord tone on every sixteenth', () => {
    const arp = generateArp(trance, progression, createRng(3));
    expect(arp).toHaveLength(64);
    expect(arp.every((n) => n != null)).toBe(true);
    for (let bar = 0; bar < 4; bar++) {
      const tones = CHORD_TONES.map(
        (t) => MELODY_ROOT_MIDI + scaleDegree(MINOR_SCALE, progression[bar] + t),
      );
      for (const n of arp.slice(bar * 16, bar * 16 + 16)) expect(tones).toContain(n);
    }
  });

  it('repeats one of ARP_ORDERS in every bar', () => {
    const seen = new Set();
    for (let seed = 0; seed < 60; seed++) {
      const arp = generateArp(trance, [0, 0, 0, 0], createRng(seed));
      const tones = CHORD_TONES.map((t) => MELODY_ROOT_MIDI + scaleDegree(MINOR_SCALE, t));
      const order = arp.slice(0, 16).map((n) => tones.indexOf(n));
      expect(ARP_ORDERS.map((o) => o.join())).toContain(order.join());
      expect(arp.slice(16, 32)).toEqual(arp.slice(0, 16));
      seen.add(order.join());
    }
    expect(seen.size).toBe(ARP_ORDERS.length);
  });

  it('follows the same chords as the bass', () => {
    for (let seed = 0; seed < 30; seed++) {
      const song = generateSong({ style: 'trance', sliceCount: 0, seed });
      if (song.melodyPattern !== 'arp') continue;
      for (let bar = 0; bar < 4; bar++) {
        const bassNote = song.lanes.bass.find((b, i) => b && Math.floor(i / 16) === bar).note;
        // Bass and arpeggio share the bar's chord: the bass root's pitch class
        // is one of the arpeggio's pitch classes.
        const classes = new Set(
          song.lanes.melody.slice(bar * 16, bar * 16 + 16).map((n) => n % 12),
        );
        expect(classes.has(bassNote % 12), `${seed}/${bar}`).toBe(true);
        expect(bassNote).toBeLessThan(BASS_ROOT_MIDI + 24);
      }
    }
  });
});
