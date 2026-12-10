import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext, FakeOfflineContext, bufferFrom } from '../helpers/fakeAudio.js';
import {
  createGraph,
  duckAt,
  muffleBeat,
  openBeat,
  BEAT_OPEN_CUTOFF,
  DEFAULT_MIX,
  CHOP_BOOST,
  CHOP_DUCK_RATIO,
} from '../../src/audio/graph.js';
import { playRiser } from '../../src/audio/instruments.js';
import { buildSliceBuffers } from '../../src/audio/sampler.js';
import { scheduleIntro } from '../../src/audio/intro.js';
import { Transport } from '../../src/audio/scheduler.js';
import { renderSong, RENDER_TAIL } from '../../src/audio/render.js';
import { planIntro, INTRO_DEFAULTS } from '../../src/core/intro.js';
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

describe('beat muffle for the creep-in', () => {
  it('puts a transparent low-pass and fade between the blowout and the master', () => {
    const g = createGraph(new FakeAudioContext());
    expect(g.beatFilter.type).toBe('lowpass');
    expect(g.beatFilter.frequency.value).toBe(BEAT_OPEN_CUTOFF);
    expect(g.blowoutShaper.outputs).toEqual([g.beatFilter]);
    expect(g.beatFade.outputs).toEqual([g.masterGain]);
    expect(reaches(g.drumBus, g.beatFilter)).toBe(true);
    expect(reaches(g.melodyBus, g.beatFilter)).toBe(true);
    expect(reaches(g.bassBus, g.beatFilter)).toBe(true);
    expect(reaches(g.chopBus, g.beatFilter)).toBe(false);
  });

  it('muffles and reopens at the given times', () => {
    const g = createGraph(new FakeAudioContext());
    muffleBeat(g, 2, { creepCutoff: 400, creepLevel: 0.3 });
    expect(g.beatFilter.frequency.events.slice(-2)).toEqual([
      ['cancel', 2],
      ['set', 400, 2],
    ]);
    expect(g.beatFade.gain.events.at(-1)).toEqual(['set', 0.3, 2]);
    openBeat(g, 6);
    expect(g.beatFilter.frequency.events.at(-1)).toEqual(['set', BEAT_OPEN_CUTOFF, 6]);
    expect(g.beatFade.gain.events.at(-1)).toEqual(['set', 1, 6]);
  });
});

const SONG = generateSong({ style: 'phonk', sliceCount: 2, seed: 4, bpm: 120 });

function introPlan(song = SONG, options = {}) {
  return planIntro({ duration: 1, slices: SLICES, sampleRate: SR, song }, options);
}

/** Every buffer a vocal chop can play. */
function chopBuffers(res) {
  return new Set(res.sliceBuffers.flatMap((b) => [b.forward, b.reverse]));
}

describe('scheduleIntro', () => {
  it('plays the clip clean, then again, tape-stopping the second play', () => {
    const ctx = new FakeAudioContext(SR);
    const g = createGraph(ctx);
    const res = resources(ctx);
    const plan = introPlan();
    scheduleIntro(ctx, g, 2, plan, res);

    const plays = ctx.ofKind('bufferSource').filter((s) => s.buffer === res.source);
    expect(plays.map((s) => s.started[0])).toEqual([2, 2 + plan.secondPlay]);
    expect(plays[0].playbackRate.events).toEqual([]);
    const warpEnd = 2 + plan.warpTime + plan.tapeStopDuration;
    expect(plays[1].playbackRate.events.at(-1)).toEqual(['linear', plan.tapeStopRate, warpEnd]);
    expect(plays[1].stopped[0]).toBeCloseTo(warpEnd + 0.02);
    for (const play of plays) {
      expect(reaches(play, g.masterGain)).toBe(true);
      expect(reaches(play, g.blowoutShaper)).toBe(false);
    }
  });

  it('plays the loud hit on the voice’s own bus, at the hit time', () => {
    for (const lane of ['melody', 'bass']) {
      const ctx = new FakeAudioContext(SR);
      const g = createGraph(ctx);
      const base = introPlan();
      const plan = {
        ...base,
        hit: { ...base.hit, lane, voice: lane === 'bass' ? '808' : 'cowbell', note: 40 },
      };
      scheduleIntro(ctx, g, 1, plan, resources(ctx));
      const bus = lane === 'bass' ? g.bassBus : g.melodyBus;
      const hitGate = ctx.ofKind('gain').find((n) => n.outputs.includes(bus));
      expect(hitGate).toBeDefined();
      const oscs = ctx.ofKind('oscillator').filter((o) => reaches(o, hitGate));
      expect(oscs.length).toBeGreaterThan(0);
      expect(Math.min(...oscs.map((o) => o.started[0]))).toBeCloseTo(1 + plan.hit.time);
    }
  });

  it('runs a riser under the creep-in', () => {
    const ctx = new FakeAudioContext(SR);
    const g = createGraph(ctx);
    const plan = introPlan();
    scheduleIntro(ctx, g, 0, plan, resources(ctx));
    const riser = ctx.ofKind('bufferSource').find((s) => s.buffer === g.noiseBuffer);
    expect(riser.started[0]).toBeCloseTo(plan.creepStart);
    expect(reaches(riser, g.chopBus)).toBe(true);
  });

  it('stop() closes every gate and stops both plays; safe to call twice', () => {
    const ctx = new FakeAudioContext(SR);
    const g = createGraph(ctx);
    const res = resources(ctx);
    const handle = scheduleIntro(ctx, g, 0, introPlan(), res);
    handle.stop();
    handle.stop();
    const targets = [g.masterGain, g.chopBus, g.melodyBus, g.bassBus];
    const closed = ctx
      .ofKind('gain')
      .filter((n) => targets.includes(n.outputs[0]))
      .filter((n) => n.gain.events.some((e) => e[0] === 'set' && e[1] === 0));
    expect(closed).toHaveLength(3);
    const plays = ctx.ofKind('bufferSource').filter((s) => s.buffer === res.source);
    for (const play of plays) expect(play.stopped.length).toBeGreaterThan(0);
  });

  it('handles a missing gain', () => {
    const ctx = new FakeAudioContext(SR);
    const res = { ...resources(ctx), gain: undefined };
    expect(() => scheduleIntro(ctx, createGraph(ctx), 0, introPlan(), res)).not.toThrow();
  });
});

describe('Transport with intro', () => {
  function make(ctx, { plan, source = true, song = SONG }) {
    const res = resources(ctx);
    const graph = createGraph(ctx);
    const timers = {
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
      setTimeout: vi.fn(() => 2),
      clearTimeout: vi.fn(),
    };
    const onIntro = vi.fn();
    const onLoop = vi.fn();
    const getIntro = vi.fn(() => plan);
    const t = new Transport(ctx, {
      getSong: () => song,
      getGraph: () => graph,
      getResources: () => (source ? res : { ...res, source: null }),
      getMix: () => DEFAULT_MIX,
      getIntro,
      onIntro,
      onLoop,
      timers,
    });
    return { t, onIntro, onLoop, getIntro, graph, res };
  }

  /** Advance the fake clock to `time`, letting the transport catch up. */
  function runTo(ctx, t, time) {
    while (ctx.currentTime < time) {
      ctx.currentTime = Math.min(time, ctx.currentTime + 0.05);
      t.tick();
    }
  }

  it('starts the muffled creep-in and reports when the beat drops', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = introPlan();
    const { t, onIntro, graph } = make(ctx, { plan });
    t.start();
    expect(onIntro).toHaveBeenCalledWith(plan.beatStart * 1000);
    expect(t.inIntro).toBe(true);
    expect(t.step).toBe(0);
    expect(t.nextTime).toBeCloseTo(0.06 + plan.creepStart);
    expect(graph.beatFade.gain.events.at(-1)).toEqual([
      'set',
      plan.creepLevel,
      0.06 + plan.creepStart,
    ]);
  });

  it('plays the creep-in without chops, then drops from step 0 on its bar line', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = introPlan();
    const { t, graph, onLoop, res } = make(ctx, { plan });
    t.start();
    runTo(ctx, t, 0.06 + plan.beatStart - 0.2);
    const chops = chopBuffers(res);
    expect(ctx.ofKind('bufferSource').filter((s) => chops.has(s.buffer))).toHaveLength(0);
    expect(t.inIntro).toBe(true);

    runTo(ctx, t, 0.06 + plan.beatStart + 0.01);
    expect(t.inIntro).toBe(false);
    expect(t.dropTime).toBeCloseTo(0.06 + plan.beatStart);
    expect(graph.beatFade.gain.events.at(-1)).toEqual(['set', 1, t.dropTime]);
    // Back at the top of the song, a step or two past the drop.
    expect(t.step).toBeGreaterThan(0);
    expect(t.step).toBeLessThan(4);
    // The creep-in is not a loop.
    expect(onLoop).not.toHaveBeenCalled();
    expect(t.loops).toBe(0);
  });

  it('counts loops from the drop, and never replays the intro', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = introPlan();
    const { t, onLoop, getIntro } = make(ctx, { plan });
    t.start();
    // onLoop fires as the last step is scheduled, one look-ahead early.
    runTo(ctx, t, 0.06 + plan.beatStart + 8 - 0.5);
    expect(onLoop).not.toHaveBeenCalled();
    runTo(ctx, t, 0.06 + plan.beatStart + 16 + 0.01);
    expect(onLoop.mock.calls).toEqual([[1], [2]]);
    expect(getIntro).toHaveBeenCalledTimes(1);
  });

  it('drops straight away with a zero-length creep-in', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = introPlan(SONG, { creepSteps: 0 });
    const { t, graph } = make(ctx, { plan });
    t.start();
    expect(t.creepLeft).toBe(0);
    expect(graph.beatFade.gain.events).toEqual([]);
  });

  it('stopping mid-intro silences it and leaves the beat open', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = introPlan();
    const { t, graph } = make(ctx, { plan });
    t.start();
    runTo(ctx, t, 0.06 + plan.creepStart + 0.5);
    t.stop();
    expect(t.intro).toBeNull();
    expect(t.inIntro).toBe(false);
    expect(t.creepLeft).toBe(0);
    expect(graph.beatFade.gain.events.at(-1)).toEqual(['set', 1, ctx.currentTime]);
  });

  it('skips the intro when there is no plan or no source', () => {
    const ctx = new FakeAudioContext(SR);
    const plan = introPlan();
    for (const opts of [{ plan: null }, { plan, source: false }]) {
      const { t, onIntro } = make(ctx, opts);
      t.start();
      expect(onIntro).not.toHaveBeenCalled();
      expect(t.inIntro).toBe(false);
      expect(t.step).toBeGreaterThan(0);
      t.stop();
    }
  });
});

describe('render with intro', () => {
  async function render(song, plan, res) {
    return renderSong(song, res, DEFAULT_MIX, {
      sampleRate: SR,
      loops: 1,
      intro: plan,
      OfflineCtx: FakeOfflineContext,
    });
  }

  it('renders the intro once, the creep-in without chops, then the loop from the drop', async () => {
    const song = generateSong({ style: 'funk', sliceCount: 2, seed: 4, bpm: 120 });
    const plan = introPlan(song);
    const res = resources(new FakeAudioContext(SR));
    const buf = await render(song, plan, res);
    expect(buf.length).toBe(Math.ceil((plan.beatStart + 8 + RENDER_TAIL) * SR));
    const ctx = FakeOfflineContext.last;
    const firstOsc = Math.min(...ctx.ofKind('oscillator').map((o) => o.started[0]));
    expect(firstOsc).toBeGreaterThanOrEqual(plan.hit.time - 1e-9);
    expect(firstOsc).toBeLessThan(plan.creepStart);
    const chops = chopBuffers(res);
    const early = ctx
      .ofKind('bufferSource')
      .filter((s) => chops.has(s.buffer) && s.started[0] < plan.beatStart - 1e-9);
    expect(early).toHaveLength(0);
  });

  it('muffles the creep-in and opens at the drop', async () => {
    const song = generateSong({ style: 'phonk', sliceCount: 2, seed: 9, bpm: 120 });
    const plan = introPlan(song);
    await render(song, plan, resources(new FakeAudioContext(SR)));
    const filter = FakeOfflineContext.last
      .ofKind('biquad')
      .find((n) => n.type === 'lowpass' && n.frequency.value === BEAT_OPEN_CUTOFF);
    const sets = filter.frequency.events.filter((e) => e[0] === 'set');
    expect(sets).toEqual([
      ['set', INTRO_DEFAULTS.creepCutoff, plan.creepStart],
      ['set', BEAT_OPEN_CUTOFF, plan.beatStart],
    ]);
  });

  it('ignores the intro for Original and when there is no source', async () => {
    const plan = introPlan();
    const res = resources(new FakeAudioContext(SR));
    const original = generateSong({ style: 'original', sliceCount: 2, seed: 1 });
    const a = await renderSong(original, res, DEFAULT_MIX, {
      sampleRate: SR,
      intro: plan,
      OfflineCtx: FakeOfflineContext,
    });
    expect(a.length).toBe(Math.ceil((1 + RENDER_TAIL) * SR));
    const phonk = generateSong({ style: 'phonk', sliceCount: 0, seed: 1, bpm: 120 });
    const b = await render(phonk, plan, { source: null, sliceBuffers: [] });
    expect(b.length).toBe(Math.ceil((8 + RENDER_TAIL) * SR));
  });
});
