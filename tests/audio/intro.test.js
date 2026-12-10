import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext, FakeOfflineContext, bufferFrom } from '../helpers/fakeAudio.js';
import {
  createGraph,
  duckAt,
  DEFAULT_MIX,
  CHOP_BOOST,
  CHOP_DUCK_RATIO,
} from '../../src/audio/graph.js';
import { playRiser } from '../../src/audio/instruments.js';
import { buildSliceBuffers } from '../../src/audio/sampler.js';
import { scheduleIntro } from '../../src/audio/intro.js';
import { Transport } from '../../src/audio/scheduler.js';
import { renderSong, RENDER_TAIL } from '../../src/audio/render.js';
import { planIntro } from '../../src/core/intro.js';
import { generateSong } from '../../src/core/pattern.js';

const SR = 1000;
const SLICES = [
  { start: 0, end: 400 },
  { start: 400, end: 1000 },
];

function resources(ctx, gain = 2) {
  const source = bufferFrom([new Float32Array(1000).fill(0.2)], SR);
  return { source, sliceBuffers: buildSliceBuffers(ctx, source, SLICES, gain), gain };
}

/** True when `node` can reach `target` through connections. */
function reaches(node, target, seen = new Set()) {
  if (node === target) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  return node.outputs.some((o) => reaches(o, target, seen));
}

describe('graph routing for clear vocals', () => {
  it('sends chops around the blowout clipper', () => {
    const g = createGraph(new FakeAudioContext());
    expect(reaches(g.chopBus, g.masterGain)).toBe(true);
    expect(reaches(g.chopBus, g.blowoutShaper)).toBe(false);
    expect(reaches(g.drumBus, g.blowoutShaper)).toBe(true);
    expect(reaches(g.limiter, g.safety)).toBe(true);
  });

  it('boosts the chop bus', () => {
    const g = createGraph(new FakeAudioContext(), { ...DEFAULT_MIX, chopLevel: 0.5 });
    expect(g.chopBus.gain.value).toBeCloseTo(0.5 * CHOP_BOOST);
  });

  it('ducks the chops less than the brass', () => {
    const g = createGraph(new FakeAudioContext());
    duckAt(g, 0, 1);
    const floor = (p) => p.events.find((e) => e[0] === 'linear')[1];
    expect(floor(g.duck.gain)).toBeCloseTo(0.1);
    expect(floor(g.chopDuck.gain)).toBeCloseTo(1 - CHOP_DUCK_RATIO * 0.9);
  });
});

describe('playRiser', () => {
  it('sweeps filtered noise up to the drop', () => {
    const ctx = new FakeAudioContext();
    playRiser(ctx, ctx.createGain(), bufferFrom([new Float32Array(10)]), 1, {
      duration: 2,
      vol: 0.3,
    });
    const [src] = ctx.ofKind('bufferSource');
    expect(src.loop).toBe(true);
    expect(src.started).toEqual([1]);
    expect(src.stopped[0]).toBeCloseTo(3.03);
    expect(ctx.ofKind('biquad')[0].frequency.events.at(-1)).toEqual(['exp', 6000, 3]);
  });

  it('enforces a minimum length', () => {
    const ctx = new FakeAudioContext();
    playRiser(ctx, ctx.createGain(), bufferFrom([new Float32Array(4)]), 0, { duration: 0 });
    expect(ctx.ofKind('bufferSource')[0].stopped[0]).toBeCloseTo(0.08);
  });
});

describe('scheduleIntro', () => {
  it('plays the clip clean, tape-stops it, then stutters the last slice', () => {
    const ctx = new FakeAudioContext(SR);
    const g = createGraph(ctx);
    const res = resources(ctx);
    const plan = planIntro({ slices: SLICES, sampleRate: SR, bpm: 120 });
    scheduleIntro(ctx, g, 2, plan, res);

    const sources = ctx.ofKind('bufferSource');
    const whole = sources.find((s) => s.buffer === res.source);
    expect(whole.started).toEqual([2]);
    const warpEnd = 2 + plan.warpTime + plan.tapeStopDuration;
    expect(whole.playbackRate.events.at(-1)).toEqual(['linear', plan.tapeStopRate, warpEnd]);
    expect(whole.stopped[0]).toBeCloseTo(warpEnd + 0.02);
    expect(reaches(whole, g.masterGain)).toBe(true);
    expect(reaches(whole, g.blowoutShaper)).toBe(false);

    const stutters = sources.filter((s) => s.buffer === res.sliceBuffers[1].forward);
    expect(stutters).toHaveLength(plan.stutters.length);
    expect(stutters[0].started[0]).toBeCloseTo(2 + plan.stutters[0].time);
    expect(stutters.at(-1).playbackRate.value).toBeCloseTo(0.5);
  });

  it('stop() silences what is already scheduled and is safe to call twice', () => {
    const ctx = new FakeAudioContext(SR);
    const g = createGraph(ctx);
    const plan = planIntro({ slices: SLICES, sampleRate: SR, bpm: 120 });
    const handle = scheduleIntro(ctx, g, 0, plan, resources(ctx));
    const introBus = ctx.ofKind('gain').find((n) => n.outputs.includes(g.chopBus));
    handle.stop();
    handle.stop();
    expect(introBus.gain.events.at(-1)).toEqual(['set', 0, 0]);
  });

  it('handles a single-stutter plan and a missing gain', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = planIntro({ slices: SLICES, sampleRate: SR, bpm: 120 }, { stutterSteps: 1 });
    const res = { ...resources(ctx), gain: undefined };
    expect(() => scheduleIntro(ctx, createGraph(ctx), 0, plan, res)).not.toThrow();
  });
});

describe('Transport with intro', () => {
  const song = generateSong({ style: 'phonk', sliceCount: 2, seed: 4, bpm: 120 });

  function make(ctx, { plan, source = true }) {
    const res = resources(ctx);
    const timers = {
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
      setTimeout: vi.fn(() => 2),
      clearTimeout: vi.fn(),
    };
    const onIntro = vi.fn();
    const t = new Transport(ctx, {
      getSong: () => song,
      getGraph: () => createGraph(ctx),
      getResources: () => (source ? res : { ...res, source: null }),
      getMix: () => DEFAULT_MIX,
      getIntro: () => plan,
      onIntro,
      timers,
    });
    return { t, onIntro };
  }

  it('delays the first beat until the drop', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = planIntro({ slices: SLICES, sampleRate: SR, bpm: 120 });
    const { t, onIntro } = make(ctx, { plan });
    t.start();
    expect(onIntro).toHaveBeenCalledWith(plan.beatStart * 1000);
    // Nothing scheduled yet: the drop is beyond the look-ahead window.
    expect(t.step).toBe(0);
    expect(t.nextTime).toBeCloseTo(0.06 + plan.beatStart);
    t.stop();
    expect(t.intro).toBeNull();
  });

  it('skips the intro when there is no plan or no source', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = planIntro({ slices: SLICES, sampleRate: SR, bpm: 120 });
    for (const opts of [{ plan: null }, { plan, source: false }]) {
      const { t, onIntro } = make(ctx, opts);
      t.start();
      expect(onIntro).not.toHaveBeenCalled();
      expect(t.step).toBeGreaterThan(0);
      t.stop();
    }
  });
});

describe('render with intro', () => {
  const plan = planIntro({ slices: SLICES, sampleRate: SR, bpm: 120 });

  it('adds the intro length and starts the beat at the drop', async () => {
    const song = generateSong({ style: 'funk', sliceCount: 2, seed: 4, bpm: 120 });
    const res = resources(new FakeAudioContext(SR));
    const buf = await renderSong(song, res, DEFAULT_MIX, {
      sampleRate: SR,
      loops: 1,
      intro: plan,
      OfflineCtx: FakeOfflineContext,
    });
    expect(buf.length).toBe(Math.ceil((plan.beatStart + 8 + RENDER_TAIL) * SR));
    const firstOsc = Math.min(
      ...FakeOfflineContext.last.ofKind('oscillator').map((o) => o.started[0]),
    );
    expect(firstOsc).toBeGreaterThanOrEqual(plan.beatStart - 1e-9);
  });

  it('ignores the intro for Original and when there is no source', async () => {
    const res = resources(new FakeAudioContext(SR));
    const original = generateSong({ style: 'original', sliceCount: 2, seed: 1 });
    const a = await renderSong(original, res, DEFAULT_MIX, {
      sampleRate: SR,
      intro: plan,
      OfflineCtx: FakeOfflineContext,
    });
    expect(a.length).toBe(Math.ceil((1 + RENDER_TAIL) * SR));
    const phonk = generateSong({ style: 'phonk', sliceCount: 0, seed: 1, bpm: 120 });
    const b = await renderSong(phonk, { source: null, sliceBuffers: [] }, DEFAULT_MIX, {
      sampleRate: SR,
      loops: 1,
      intro: plan,
      OfflineCtx: FakeOfflineContext,
    });
    expect(b.length).toBe(Math.ceil((8 + RENDER_TAIL) * SR));
  });
});
