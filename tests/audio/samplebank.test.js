import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext, FakeBuffer } from '../helpers/fakeAudio.js';
import { SampleBank, playSampleNote, SAMPLE_RELEASE } from '../../src/audio/samplebank.js';

/** A fetch that serves `sizes[url]` bytes, or a 404. */
function fakeFetch(sizes) {
  return vi.fn(async (url) => {
    const size = sizes[url];
    return size == null
      ? { ok: false, status: 404 }
      : { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(size) };
  });
}

const ZONES = [
  { midi: 48, url: 'low.ogg' },
  { midi: 60, url: 'high.ogg' },
];

describe('SampleBank', () => {
  it('fetches and decodes each file once, from the base address', async () => {
    const fetch = fakeFetch({ 'samples/low.ogg': 800, 'samples/high.ogg': 400 });
    const bank = new SampleBank(new FakeAudioContext(), { fetch });
    const [a, b] = await Promise.all([bank.load('low.ogg'), bank.load('low.ogg')]);
    expect(a).toBe(b);
    expect(a.length).toBe(800);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('samples/low.ogg');
    await bank.loadZones(ZONES);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(bank.hasZones(ZONES)).toBe(true);
  });

  it('reports a missing file and lets it be retried', async () => {
    const sizes = {};
    const fetch = fakeFetch(sizes);
    const bank = new SampleBank(new FakeAudioContext(), { fetch, baseUrl: 'x/' });
    await expect(bank.load('gone.ogg')).rejects.toThrow('Could not load sample gone.ogg (404)');
    expect(bank.hasZones([{ midi: 1, url: 'gone.ogg' }])).toBe(false);
    sizes['x/gone.ogg'] = 10;
    await expect(bank.load('gone.ogg')).resolves.toBeInstanceOf(FakeBuffer);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('reports a file that will not decode', async () => {
    const bank = new SampleBank(new FakeAudioContext(), {
      fetch: fakeFetch({ 'samples/empty.ogg': 0 }),
    });
    await expect(bank.load('empty.ogg')).rejects.toThrow('Unable to decode');
  });

  it('uses the browser fetch by default', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = fakeFetch({ 'samples/a.ogg': 5 });
    try {
      const bank = new SampleBank(new FakeAudioContext());
      await expect(bank.load('a.ogg')).resolves.toBeInstanceOf(FakeBuffer);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('plays the nearest zone, or nothing (false) until loaded', async () => {
    const ctx = new FakeAudioContext(1000);
    const bank = new SampleBank(ctx, {
      fetch: fakeFetch({ 'samples/low.ogg': 2000, 'samples/high.ogg': 2000 }),
    });
    const dest = ctx.createGain();
    expect(bank.playNote(ctx, dest, 0, ZONES, { note: 62, duration: 0.5 })).toBe(false);
    expect(bank.hasZones([])).toBe(false);
    await bank.loadZones(ZONES);
    expect(bank.playNote(ctx, dest, 1, ZONES, { note: 62, duration: 0.5, vol: 0.7 })).toBe(true);
    const [src] = ctx.ofKind('bufferSource');
    expect(src.buffer).toBe(bank.buffers.get('high.ogg'));
    expect(src.playbackRate.value).toBeCloseTo(Math.pow(2, 2 / 12));
    expect(src.started).toEqual([1]);
    expect(bank.playNote(ctx, dest, 0, [], { note: 60, duration: 1 })).toBe(false);
  });
});

describe('playSampleNote', () => {
  it('holds for the note length, then fades out without a click', () => {
    const ctx = new FakeAudioContext(1000);
    const dest = ctx.createGain();
    const buffer = new FakeBuffer(1, 2000, 1000);
    const { src, amp } = playSampleNote(ctx, dest, 1, buffer, { duration: 0.5, vol: 0.8 });
    expect(src.playbackRate.value).toBe(1);
    expect(amp.gain.events).toEqual([
      ['set', 0.8, 1],
      ['set', 0.8, 1.5],
      ['exp', 0.0001, 1.5 + SAMPLE_RELEASE],
    ]);
    expect(src.stopped[0]).toBeCloseTo(1.5 + SAMPLE_RELEASE + 0.01);
    expect(amp.outputs).toEqual([dest]);
  });

  it('never holds past the end of the recording, nor for zero time', () => {
    const ctx = new FakeAudioContext(1000);
    const buffer = new FakeBuffer(1, 1000, 1000);
    const fast = playSampleNote(ctx, ctx.createGain(), 0, buffer, { rate: 2, duration: 5 });
    expect(fast.amp.gain.events[1]).toEqual(['set', 1, 0.5]);
    const tiny = playSampleNote(ctx, ctx.createGain(), 0, buffer, { duration: 0 });
    expect(tiny.amp.gain.events[1]).toEqual(['set', 1, 0.01]);
  });
});
