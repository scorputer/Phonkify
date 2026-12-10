import { describe, it, expect } from 'vitest';
import { FakeAudioContext } from '../helpers/fakeAudio.js';
import { createGraph, DEFAULT_MIX } from '../../src/audio/graph.js';
import { scheduleStep, boomNote, MAX_BOOM_STEPS } from '../../src/audio/scheduler.js';
import { generateSong } from '../../src/core/pattern.js';
import { BASS_ROOT_MIDI } from '../../src/core/styles.js';

const NO_CLIP = { sliceBuffers: [] };

/** True when `node` can reach `target` through connections. */
function reaches(node, target, seen = new Set()) {
  if (node === target) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  return node.outputs.some((o) => reaches(o, target, seen));
}

/** Oscillators a step starts that feed the bass bus. */
function bassOscillators(song, step) {
  const ctx = new FakeAudioContext();
  const g = createGraph(ctx);
  scheduleStep(ctx, g, song, step, 0, NO_CLIP, DEFAULT_MIX);
  return ctx.ofKind('oscillator').filter((o) => reaches(o, g.bassBus));
}

describe('Polka 808 boom', () => {
  const song = generateSong({ style: 'polka', sliceCount: 0, seed: 77 });
  const withoutBoom = { ...song, boomOnOne: false };

  it('adds an 808 under the tuba on beat 1 only', () => {
    const extra = bassOscillators(song, 0).length - bassOscillators(withoutBoom, 0).length;
    expect(extra).toBeGreaterThan(0);
    // Beat 3 has the kick and tuba, but no boom.
    expect(bassOscillators(song, 8).length).toBe(bassOscillators(withoutBoom, 8).length);
  });

  it('rings at most half a bar', () => {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    const lone = {
      ...song,
      lanes: { ...song.lanes, kick: song.lanes.kick.map((v, i) => (i === 0 ? 1 : 0)) },
    };
    scheduleStep(ctx, g, lone, 0, 0, NO_CLIP, DEFAULT_MIX);
    const stepDur = 60 / song.bpm / 4;
    const stops = ctx
      .ofKind('oscillator')
      .filter((o) => reaches(o, g.bassBus))
      .map((o) => o.stopped[0]);
    expect(Math.max(...stops)).toBeLessThan((MAX_BOOM_STEPS + 2) * stepDur);
  });
});

describe('boomNote', () => {
  it('uses the bass note at the step, else the last one, else the root', () => {
    const bass = [null, { note: 31, glide: false }, null, { note: 36, glide: false }];
    expect(boomNote(bass, 3, BASS_ROOT_MIDI)).toBe(36);
    expect(boomNote(bass, 2, BASS_ROOT_MIDI)).toBe(31);
    expect(boomNote(bass, 0, BASS_ROOT_MIDI)).toBe(BASS_ROOT_MIDI);
  });
});
