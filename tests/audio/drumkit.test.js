import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext } from '../helpers/fakeAudio.js';
import { createGraph, DEFAULT_MIX } from '../../src/audio/graph.js';
import { scheduleStep } from '../../src/audio/scheduler.js';
import { playDrumHit } from '../../src/audio/drumkit.js';
import { SampleBank } from '../../src/audio/samplebank.js';
import { DRUM_KITS, drumKitUrls } from '../../src/core/drumkits.js';
import { generateSong } from '../../src/core/pattern.js';

/** A bank with every file of the given kits loaded (fake fetch). */
async function loadedBank(...kits) {
  const fetch = vi.fn(async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new ArrayBuffer(4410),
  }));
  const bank = new SampleBank(new FakeAudioContext(), { fetch });
  for (const kit of kits) await Promise.all(drumKitUrls(kit).map((u) => bank.load(u)));
  return bank;
}

/** Buffer sources playing a recording from `bank` (not the synth noise). */
function recordedSources(ctx, bank) {
  const buffers = new Set(bank.buffers.values());
  return ctx.ofKind('bufferSource').filter((s) => buffers.has(s.buffer));
}

describe('playDrumHit', () => {
  it('plays the loaded recording at the drum level times the kit gain', async () => {
    const bank = await loadedBank('country');
    const ctx = new FakeAudioContext();
    expect(playDrumHit(ctx, ctx.createGain(), 1, bank, 'country', 'hat', 0, 0.5)).toBe(true);
    const [src] = ctx.ofKind('bufferSource');
    const { hard, gain } = DRUM_KITS.country.pieces.hat;
    expect(src.buffer).toBe(bank.buffers.get(hard));
    expect(src.started).toEqual([1]);
    const [amp] = ctx.ofKind('gain').filter((g) => src.outputs.includes(g));
    expect(amp.gain.events[0]).toEqual(['set', 0.5 * gain, 1]);
  });

  it('plays nothing without a bank, before loading, without a kit or for a synth drum', async () => {
    const empty = new SampleBank(new FakeAudioContext(), { fetch: vi.fn() });
    const bank = await loadedBank('metal');
    const cases = [
      [undefined, 'country', 'kick'],
      [empty, 'country', 'kick'],
      [bank, undefined, 'snare'],
      [bank, 'metal', 'kick'],
    ];
    for (const [b, kit, drum] of cases) {
      const ctx = new FakeAudioContext();
      expect(playDrumHit(ctx, ctx.createGain(), 0, b, kit, drum, 0, 0.8)).toBe(false);
      expect(ctx.nodes).toHaveLength(1);
    }
  });
});

describe('scheduleStep with a recorded kit', () => {
  /** Run every step of a song's first bar; returns the context. */
  function runBar(song, samples) {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    for (let step = 0; step < 16; step++) {
      scheduleStep(ctx, g, song, step, step * 0.1, { sliceBuffers: [], samples }, DEFAULT_MIX);
    }
    ctx.graph = g;
    return ctx;
  }
  const quiet = { layer: 'none', perc: 'none', melody: 'pluck', bass: 'sub' };
  const songOf = (style) =>
    generateSong({ style, sliceCount: 0, seed: 3, lockedVoices: { ...quiet } });
  const hits = (song) =>
    ['kick', 'snare', 'hat'].reduce(
      (n, lane) => n + song.lanes[lane].slice(0, 16).filter(Boolean).length,
      0,
    );

  it('plays every Country drum from the recordings once they load', async () => {
    const song = songOf('country');
    const bank = await loadedBank('country');
    const ctx = runBar(song, bank);
    expect(recordedSources(ctx, bank)).toHaveLength(hits(song));
    // No synth noise bursts for snare or hat.
    const noise = ctx.ofKind('bufferSource').filter((s) => s.buffer === ctx.graph.noiseBuffer);
    expect(noise).toHaveLength(0);
  });

  it('keeps the synth drums until the kit loads', () => {
    const song = songOf('country');
    const empty = new SampleBank(new FakeAudioContext(), { fetch: vi.fn() });
    const ctx = runBar(song, empty);
    expect(ctx.ofKind('bufferSource').length).toBeGreaterThan(0);
    expect(ctx.ofKind('bufferSource').every((s) => s.buffer === ctx.graph.noiseBuffer)).toBe(true);
  });

  it('records the Death metal snare and hat but keeps its click kick', async () => {
    const song = songOf('deathmetal');
    const bank = await loadedBank('metal');
    const ctx = runBar(song, bank);
    const drums = ['snare', 'hat'];
    const expected = drums.reduce(
      (n, lane) => n + song.lanes[lane].slice(0, 16).filter(Boolean).length,
      0,
    );
    expect(recordedSources(ctx, bank)).toHaveLength(expected);
    // Each kick still gets its synth click, a noise burst.
    const kicks = song.lanes.kick.slice(0, 16).filter(Boolean).length;
    const noise = ctx.ofKind('bufferSource').filter((s) => s.buffer === ctx.graph.noiseBuffer);
    expect(noise).toHaveLength(kicks);
  });

  it('leaves the other genres on synth drums even with kits loaded', async () => {
    const bank = await loadedBank('country', 'metal');
    for (const style of ['phonk', 'funk', 'polka', 'house']) {
      const ctx = runBar(songOf(style), bank);
      expect(recordedSources(ctx, bank), style).toHaveLength(0);
    }
  });
});
