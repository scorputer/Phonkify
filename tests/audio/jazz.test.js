import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext } from '../helpers/fakeAudio.js';
import { createGraph, DEFAULT_MIX } from '../../src/audio/graph.js';
import { scheduleStep } from '../../src/audio/scheduler.js';
import { SampleBank } from '../../src/audio/samplebank.js';
import { sixteenthDuration } from '../../src/core/music.js';
import { generateSong } from '../../src/core/pattern.js';
import { DRUM_KITS, drumKitUrls } from '../../src/core/drumkits.js';

/** Schedule one step at time 0 and return the context and graph. */
function run(song, step, samples) {
  const ctx = new FakeAudioContext();
  const g = createGraph(ctx);
  scheduleStep(ctx, g, song, step, 0, { sliceBuffers: [], samples }, DEFAULT_MIX);
  return { ctx, g };
}

/** A bank with the jazz kit loaded (fake fetch). */
async function jazzBank() {
  const fetch = vi.fn(async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new ArrayBuffer(4410),
  }));
  const bank = new SampleBank(new FakeAudioContext(), { fetch });
  await Promise.all(drumKitUrls('jazz').map((u) => bank.load(u)));
  return bank;
}

const song = generateSong({ style: 'jazz', sliceCount: 0, seed: 3 });

describe('Jazz in the scheduler', () => {
  it('plays the and of the beat late, on the swung eighth', async () => {
    const bank = await jazzBank();
    const start = (step) =>
      run(song, step, bank)
        .ctx.ofKind('bufferSource')
        .map((s) => s.started[0])[0];
    const late = (2 / 3) * song.swing * sixteenthDuration(song.bpm);
    // The ride plays on 6 (the and of 2) and on 4 (beat 2).
    expect(start(6)).toBeCloseTo(late, 9);
    expect(start(4)).toBe(0);
  });

  it('keeps time on the recorded ride once the kit loads', async () => {
    const bank = await jazzBank();
    const { ctx } = run(song, 0, bank);
    const ride = bank.buffers.get(DRUM_KITS.jazz.pieces.hat.hard);
    expect(ctx.ofKind('bufferSource').some((s) => s.buffer === ride)).toBe(true);
  });

  it('never ducks the mix on its kick', () => {
    const { g } = run(song, 0);
    expect(song.lanes.kick[0]).toBe(1);
    expect(g.duck.gain.events).toHaveLength(0);
    const house = generateSong({ style: 'house', sliceCount: 0, seed: 3 });
    expect(run(house, 0).g.duck.gain.events.length).toBeGreaterThan(0);
  });
});
