import { describe, it, expect, vi } from 'vitest';
import { FakeAudioContext, FakeOfflineContext, bufferFrom } from '../helpers/fakeAudio.js';
import {
  createGraph,
  applyMix,
  duckAt,
  createNoiseBuffer,
  blowoutDrive,
  blowoutBassBoost,
  bassClipDrive,
  DEFAULT_MIX,
} from '../../src/audio/graph.js';
import {
  play808,
  playKick,
  playSnare,
  playHat,
  playCowbell,
  playStab,
} from '../../src/audio/instruments.js';
import {
  reverseSamples,
  buildSliceBuffers,
  stutterTimes,
  playChop,
  playWhole,
  DISTORTION_GAIN_TRIM,
} from '../../src/audio/sampler.js';
import {
  scheduleStep,
  chopSpanSteps,
  melodySpanSteps,
  MAX_MELODY_STEPS,
  MELODY_VOL,
  LAYER_VOL,
  songDuration,
  Transport,
  MAX_CHOP_STEPS,
} from '../../src/audio/scheduler.js';
import { renderSong, renderSongToWav, RENDER_TAIL } from '../../src/audio/render.js';
import { startRecording, decodeBlob, MAX_RECORD_SECONDS } from '../../src/audio/recorder.js';
import { generateSong } from '../../src/core/pattern.js';
import { midiToFreq } from '../../src/core/music.js';

const sources = (ctx) => [...ctx.ofKind('oscillator'), ...ctx.ofKind('bufferSource')];

describe('graph', () => {
  it('maps mix amounts to drive and boost', () => {
    expect(blowoutDrive(0)).toBe(0);
    expect(blowoutDrive(1)).toBe(12);
    expect(blowoutBassBoost(1)).toBe(9);
    expect(bassClipDrive(0.5)).toBe(20);
  });

  it('creates a noise buffer of the requested length', () => {
    const ctx = new FakeAudioContext(1000);
    const b = createNoiseBuffer(ctx, 0.5);
    expect(b.length).toBe(500);
    expect(b.getChannelData(0).some((v) => v !== 0)).toBe(true);
  });

  it('wires every bus through to the destination', () => {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    const reaches = (node, seen = new Set()) => {
      if (node === ctx.destination) return true;
      if (seen.has(node)) return false;
      seen.add(node);
      return node.outputs.some((o) => reaches(o, seen));
    };
    for (const bus of ['bassBus', 'drumBus', 'chopBus', 'melodyBus']) {
      expect(reaches(g[bus])).toBe(true);
    }
    expect(g.bassShaper.curve).toBeInstanceOf(Float32Array);
    expect(g.lowShelf.type).toBe('lowshelf');
  });

  it('applies channel levels after the clipper and on top of Beat', () => {
    const ctx = new FakeAudioContext();
    const base = createGraph(ctx, DEFAULT_MIX);
    const loud = createGraph(ctx, {
      ...DEFAULT_MIX,
      melodyLevel: 1.5,
      bassLevel: 0.5,
      drumLevel: 0,
    });
    expect(loud.melodyBus.gain.value).toBeCloseTo(base.melodyBus.gain.value * 1.5);
    expect(loud.bassGain.gain.value).toBeCloseTo(base.bassGain.gain.value * 0.5);
    expect(loud.drumBus.gain.value).toBe(0);
    // Levels do not touch the clipper drive.
    expect(loud.bassShaper.curve).toEqual(base.bassShaper.curve);
    // Mixes without levels (older saved state) behave as 1.
    const { melodyLevel, bassLevel, drumLevel, ...old } = DEFAULT_MIX;
    expect([melodyLevel, bassLevel, drumLevel]).toEqual([1, 1, 1]);
    expect(createGraph(ctx, old).drumBus.gain.value).toBe(base.drumBus.gain.value);
  });

  it('applies mix immediately or smoothed', () => {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx, { ...DEFAULT_MIX, masterVolume: 0.3 });
    expect(g.masterGain.gain.value).toBe(0.3);
    applyMix(ctx, g, { ...DEFAULT_MIX, masterVolume: 0.6 });
    expect(g.masterGain.gain.events.at(-1)).toEqual(['target', 0.6, 0, 0.02]);
  });

  it('ducks the chop bus and recovers', () => {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    duckAt(g, 1, 0.8, 0.2);
    const ev = g.duck.gain.events;
    expect(ev[0]).toEqual(['cancel', 1]);
    expect(ev.at(-1)).toEqual(['linear', 1, 1.21]);
    expect(ev[2][1]).toBeCloseTo(0.28);
  });

  it('does not duck at zero depth', () => {
    const ctx = new FakeAudioContext();
    const g = createGraph(ctx);
    duckAt(g, 1, 0);
    expect(g.duck.gain.events).toEqual([]);
  });
});

describe('instruments', () => {
  it('each instrument starts and stops its sources and connects to dest', () => {
    const cases = [
      (ctx, d) => play808(ctx, d, 0, { note: 29, duration: 0.5, glideTo: 31 }),
      (ctx, d) => playKick(ctx, d, 0),
      (ctx, d, n) => playSnare(ctx, d, n, 0),
      (ctx, d, n) => playSnare(ctx, d, n, 0, { clap: true }),
      (ctx, d, n) => playHat(ctx, d, n, 0),
      (ctx, d) => playCowbell(ctx, d, 0, { semitones: 3 }),
      (ctx, d) => playStab(ctx, d, 0, { note: 65, duration: 0.2, warp: 1 }),
    ];
    for (const play of cases) {
      const ctx = new FakeAudioContext();
      const dest = ctx.createGain();
      const noise = createNoiseBuffer(ctx, 0.1);
      play(ctx, dest, noise);
      const srcs = sources(ctx);
      expect(srcs.length).toBeGreaterThan(0);
      for (const s of srcs) {
        expect(s.started).toHaveLength(1);
        expect(s.stopped).toHaveLength(1);
      }
      expect(ctx.nodes.some((n) => n.outputs.includes(dest))).toBe(true);
    }
  });

  it('808 glides only when asked', () => {
    const ctx = new FakeAudioContext();
    play808(ctx, ctx.createGain(), 0, { note: 29, duration: 0.5 });
    expect(ctx.ofKind('oscillator')[0].frequency.events).toHaveLength(2);
  });

  it('808 enforces a minimum length', () => {
    const ctx = new FakeAudioContext();
    play808(ctx, ctx.createGain(), 0, { note: 29, duration: 0.01 });
    expect(ctx.ofKind('oscillator')[0].stopped[0]).toBeCloseTo(0.14);
  });

  it('stab warp controls the vibrato depth', () => {
    const ctx = new FakeAudioContext();
    playStab(ctx, ctx.createGain(), 0, { note: 69, duration: 0.2, warp: 0 });
    const depth = ctx.ofKind('gain').find((g) => g.gain.value === 0);
    expect(depth).toBeDefined();
  });
});

describe('sampler', () => {
  it('reverses samples', () => {
    expect(Array.from(reverseSamples(new Float32Array([1, 2, 3])))).toEqual([3, 2, 1]);
  });

  it('builds forward and reversed slice buffers with fades', () => {
    const ctx = new FakeAudioContext(1000);
    const data = new Float32Array(100).fill(1);
    const src = bufferFrom([data, data], 1000);
    const bufs = buildSliceBuffers(ctx, src, [
      { start: 0, end: 40 },
      { start: 40, end: 100 },
    ]);
    expect(bufs).toHaveLength(2);
    expect(bufs[1].forward.length).toBe(60);
    expect(bufs[1].forward.numberOfChannels).toBe(2);
    expect(bufs[0].forward.getChannelData(0)[0]).toBe(0);
    expect(bufs[0].forward.getChannelData(0)[20]).toBe(1);
    expect(bufs[0].reverse.getChannelData(0)[39]).toBe(0);
  });

  it('computes stutter hit times', () => {
    expect(stutterTimes(1, 0.4, 1)).toEqual({ times: [1], gate: 0.4 });
    const s = stutterTimes(0, 0.4, 4);
    expect(s.times).toHaveLength(4);
    expect(s.times[1]).toBeCloseTo(0.1);
    expect(s.gate).toBeCloseTo(0.09);
  });

  it('plays a chop with pitch, reverse and stutter', () => {
    const ctx = new FakeAudioContext(1000);
    const src = bufferFrom([new Float32Array(500).fill(0.5)], 1000);
    const bufs = buildSliceBuffers(ctx, src, [{ start: 0, end: 500 }]);
    const n = playChop(
      ctx,
      ctx.createGain(),
      0,
      bufs,
      { slice: 0, pitch: 12, reverse: true, stutter: 2, gain: 1 },
      0.4,
    );
    expect(n).toBe(2);
    const players = ctx.ofKind('bufferSource');
    expect(players).toHaveLength(2);
    expect(players[0].buffer).toBe(bufs[0].reverse);
    expect(players[0].playbackRate.value).toBeCloseTo(2);
  });

  describe('break effects', () => {
    const setup = () => {
      const ctx = new FakeAudioContext(1000);
      const src = bufferFrom([new Float32Array(500).fill(0.5)], 1000);
      return {
        ctx,
        dest: ctx.createGain(),
        bufs: buildSliceBuffers(ctx, src, [{ start: 0, end: 500 }]),
      };
    };
    const ev = { slice: 0, pitch: 0, reverse: false, stutter: 1, gain: 1 };

    it('glides the playback rate by the drift, scaled by Break FX', () => {
      const { ctx, dest, bufs } = setup();
      playChop(ctx, dest, 0, bufs, { ...ev, drift: -4 }, 0.3, 0.5);
      const [set, ramp] = ctx.ofKind('bufferSource')[0].playbackRate.events;
      expect(set).toEqual(['set', 1, 0]);
      expect(ramp[0]).toBe('linear');
      expect(ramp[1]).toBeCloseTo(2 ** (-2 / 12));
    });

    it('routes distorted hits through a waveshaper, then a make-up gain cut', () => {
      const { ctx, dest, bufs } = setup();
      const event = { ...ev, gain: 0.9, distortion: { type: 'clip', amount: 0.5 } };
      playChop(ctx, dest, 0, bufs, event, 0.3, 1);
      const shaper = ctx.ofKind('waveshaper')[0];
      expect(shaper.curve).toBeInstanceOf(Float32Array);
      const makeup = shaper.outputs[0];
      expect(makeup.outputs).toContain(dest);
      expect(makeup.gain.value).toBeCloseTo(1 - DISTORTION_GAIN_TRIM.clip * 0.5);
      // The hit itself keeps its gain, so the shaper is driven as designed.
      const amp = ctx.ofKind('gain').find((g) => g.outputs.includes(shaper));
      expect(amp.gain.events[0][1]).toBe(0.9);
    });

    it('trims clip most, fuzz less and bitcrush not at all', () => {
      expect(DISTORTION_GAIN_TRIM.clip).toBeGreaterThan(DISTORTION_GAIN_TRIM.fuzz);
      expect(DISTORTION_GAIN_TRIM.crush).toBe(0);
      const { ctx, dest, bufs } = setup();
      playChop(ctx, dest, 0, bufs, { ...ev, distortion: { type: 'crush', amount: 1 } }, 0.3, 1);
      expect(ctx.ofKind('waveshaper')[0].outputs[0].gain.value).toBe(1);
    });

    it('plays clean when Break FX is 0 or the hit has no effects', () => {
      for (const [event, fx] of [
        [{ ...ev, drift: -3, distortion: { type: 'fuzz', amount: 1 } }, 0],
        [ev, 1],
      ]) {
        const { ctx, dest, bufs } = setup();
        playChop(ctx, dest, 0, bufs, event, 0.3, fx);
        expect(ctx.ofKind('waveshaper')).toHaveLength(0);
        expect(ctx.ofKind('bufferSource')[0].playbackRate.events).toHaveLength(0);
        expect(ctx.ofKind('gain').at(-1).outputs).toContain(dest);
      }
    });

    it('is applied by the scheduler using the mix Break FX', () => {
      const ctx = new FakeAudioContext(1000);
      const g = createGraph(ctx);
      const src = bufferFrom([new Float32Array(500).fill(0.5)], 1000);
      const res = { sliceBuffers: buildSliceBuffers(ctx, src, [{ start: 0, end: 500 }]) };
      const s = {
        ...generateSong({ style: 'phonk', sliceCount: 1, seed: 1 }),
        steps: 1,
      };
      s.lanes = {
        ...s.lanes,
        kick: [0],
        snare: [0],
        hat: [0],
        perc: [0],
        bass: [null],
        melody: [null],
        layer: [null],
        chop: [{ ...ev, distortion: { type: 'fuzz', amount: 0.8 } }],
      };
      const shapers = () => ctx.ofKind('waveshaper').length;
      const before = shapers();
      scheduleStep(ctx, g, s, 0, 0, res, { ...DEFAULT_MIX, breakFx: 0 });
      expect(shapers()).toBe(before);
      scheduleStep(ctx, g, s, 0, 1, res, DEFAULT_MIX);
      expect(shapers()).toBe(before + 1);
    });
  });

  it('ignores chops for missing slices', () => {
    const ctx = new FakeAudioContext();
    expect(
      playChop(
        ctx,
        ctx.createGain(),
        0,
        [],
        { slice: 3, pitch: 0, reverse: false, stutter: 1, gain: 1 },
        0.2,
      ),
    ).toBe(0);
  });

  it('plays the whole source', () => {
    const ctx = new FakeAudioContext();
    const buf = bufferFrom([new Float32Array(10)]);
    const dest = ctx.createGain();
    const { src, amp } = playWhole(ctx, dest, 0.5, buf, 3);
    expect(src.buffer).toBe(buf);
    expect(src.started).toEqual([0.5]);
    expect(amp.gain.value).toBe(3);
    expect(amp.outputs).toContain(dest);
  });

  it('plays the whole source at unity gain by default', () => {
    const ctx = new FakeAudioContext();
    const { amp } = playWhole(ctx, ctx.createGain(), 0, bufferFrom([new Float32Array(4)]));
    expect(amp.gain.value).toBe(1);
  });

  it('applies a level gain to slice buffers', () => {
    const ctx = new FakeAudioContext(1000);
    const src = bufferFrom([new Float32Array(100).fill(0.25)], 1000);
    const [bufs] = buildSliceBuffers(ctx, src, [{ start: 0, end: 100 }], 4);
    expect(bufs.forward.getChannelData(0)[50]).toBeCloseTo(1);
  });
});

describe('scheduler', () => {
  const song = generateSong({ style: 'funk', sliceCount: 3, seed: 21 });

  it('measures chop spans, wrapping and capping', () => {
    const chops = new Array(8).fill(null);
    chops[0] = {};
    chops[2] = {};
    expect(chopSpanSteps(chops, 0)).toBe(2);
    expect(chopSpanSteps(chops, 2)).toBe(MAX_CHOP_STEPS);
    chops[7] = {};
    expect(chopSpanSteps(chops, 7)).toBe(1);
  });

  it('measures melody spans, wrapping and capping', () => {
    const melody = [65, null, null, 67, 68, null, null, null];
    expect(melodySpanSteps(melody, 0)).toBe(MAX_MELODY_STEPS);
    expect(melodySpanSteps(melody, 3)).toBe(1);
    expect(melodySpanSteps(melody, 4)).toBe(MAX_MELODY_STEPS);
    expect(melodySpanSteps([65, null, 66, null], 2)).toBe(2);
    expect(melodySpanSteps([65, 66], 1)).toBe(1);
  });

  it('plays the layer on the melody bus, quieter than the melody', () => {
    const ctx = new FakeAudioContext(1000);
    const g = createGraph(ctx);
    const quiet = (lanes, voices) => ({
      ...song,
      voices: { ...song.voices, ...voices },
      lanes: {
        ...song.lanes,
        kick: [0],
        snare: [0],
        hat: [0],
        perc: [0],
        bass: [null],
        chop: [null],
        ...lanes,
      },
      steps: 1,
    });
    const run = (s) => {
      const before = ctx.nodes.length;
      scheduleStep(ctx, g, s, 0, 0, { sliceBuffers: [] }, DEFAULT_MIX);
      return ctx.nodes.slice(before);
    };
    const melodyOnly = run(quiet({ melody: [72], layer: [null] }, { melody: 'pluck' }));
    const layerOnly = run(
      quiet({ melody: [null], layer: [72] }, { melody: 'pluck', layer: 'pluck' }),
    );
    const peak = (nodes) => nodes.find((n) => n.kind === 'gain').gain.events[0][1];
    expect(peak(layerOnly) / peak(melodyOnly)).toBeCloseTo(LAYER_VOL / MELODY_VOL);
    expect(layerOnly.some((n) => n.outputs.includes(g.melodyBus))).toBe(true);
    expect(run(quiet({ melody: [null], layer: [72] }, { layer: 'none' }))).toHaveLength(0);
  });

  it('plays the song voices on their lanes', () => {
    const ctx = new FakeAudioContext(1000);
    const g = createGraph(ctx);
    const custom = {
      ...song,
      voices: { melody: 'marimba', bass: 'tuba', perc: 'conga' },
      lanes: {
        ...song.lanes,
        kick: [1, 0],
        snare: [0, 0],
        hat: [0, 0],
        perc: [0, 1],
        bass: [{ note: 29, glide: false }, null],
        melody: [72, null],
        chop: [null, null],
      },
      steps: 2,
    };
    const before = ctx.ofKind('oscillator').length;
    scheduleStep(ctx, g, custom, 0, 0, { sliceBuffers: [] }, DEFAULT_MIX);
    const step0 = ctx.ofKind('oscillator').slice(before);
    expect(step0.some((o) => o.type === 'sawtooth')).toBe(true); // tuba
    expect(step0.some((o) => o.frequency.value === midiToFreq(72) * 4)).toBe(true); // marimba
    const mid = ctx.ofKind('oscillator').length;
    scheduleStep(ctx, g, custom, 1, 0.1, { sliceBuffers: [] }, DEFAULT_MIX);
    const congas = ctx.ofKind('oscillator').slice(mid);
    expect(congas.map((o) => o.frequency.value)).toContain(220);
  });

  it('computes song duration', () => {
    expect(songDuration({ ...song, bpm: 120 }, null)).toBeCloseTo(8);
    expect(songDuration({ original: true }, { duration: 2.5 })).toBe(2.5);
    expect(songDuration({ original: true }, null)).toBe(0);
  });

  it('schedules every lane over a full song without errors', () => {
    const ctx = new FakeAudioContext(1000);
    const g = createGraph(ctx);
    const src = bufferFrom([new Float32Array(900).fill(0.3)], 1000);
    const res = {
      sliceBuffers: buildSliceBuffers(ctx, src, [
        { start: 0, end: 300 },
        { start: 300, end: 600 },
        { start: 600, end: 900 },
      ]),
    };
    for (let s = 0; s < song.steps; s++) scheduleStep(ctx, g, song, s, s * 0.1, res, DEFAULT_MIX);
    expect(ctx.ofKind('bufferSource').length).toBeGreaterThan(10);
    expect(g.duck.gain.events.length).toBeGreaterThan(0);
  });

  it('Transport loops steps and reports them', () => {
    const ctx = new FakeAudioContext();
    const timers = {
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
      setTimeout: vi.fn((fn) => fn()),
      clearTimeout: vi.fn(),
    };
    const steps = [];
    const onStop = vi.fn();
    const t = new Transport(ctx, {
      getSong: () => song,
      getGraph: () => createGraph(ctx),
      getResources: () => ({ source: null, sliceBuffers: [] }),
      getMix: () => DEFAULT_MIX,
      onStep: (s) => steps.push(s),
      onStop,
      timers,
    });
    t.start();
    expect(t.playing).toBe(true);
    expect(steps[0]).toBe(0);
    ctx.currentTime = 100; // jump far ahead: tick must wrap around the song
    t.tick();
    expect(steps.length).toBeGreaterThan(song.steps);
    t.start(); // no-op while playing
    t.stop();
    t.stop();
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(timers.clearInterval).toHaveBeenCalledWith(1);
  });

  it('Transport reports each completed loop and picks up a new song on the boundary', () => {
    const ctx = new FakeAudioContext();
    const timers = {
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
      setTimeout: vi.fn(),
      clearTimeout: vi.fn(),
    };
    const songs = [song, { ...song, bpm: song.bpm * 2 }];
    let current = 0;
    const loops = [];
    const t = new Transport(ctx, {
      getSong: () => songs[current],
      getGraph: () => createGraph(ctx),
      getResources: () => ({ source: null, sliceBuffers: [] }),
      getMix: () => DEFAULT_MIX,
      onLoop: (n) => {
        loops.push({ n, step: t.step, at: t.nextTime });
        current = 1;
      },
      timers,
    });
    t.start(); // schedules from currentTime (0) + 0.06
    const start = 0.06;
    ctx.currentTime = 100;
    t.tick();
    expect(loops[0].n).toBe(1);
    expect(loops[0].step).toBe(0);
    // The first loop ran at the first song's tempo, then the swap halved the step length.
    const stepDur = 60 / song.bpm / 4;
    expect(loops[0].at - start).toBeCloseTo(song.steps * stepDur, 6);
    expect(loops[1].at - loops[0].at).toBeCloseTo((song.steps * stepDur) / 2, 6);
    expect(loops.map((l) => l.n).slice(0, 3)).toEqual([1, 2, 3]);
    t.stop();
    t.start();
    expect(t.loops).toBe(0);
    t.stop();
  });

  it('Transport plays Original once and stops when no source', () => {
    const ctx = new FakeAudioContext();
    const original = generateSong({ style: 'original', sliceCount: 0, seed: 1 });
    const timers = {
      setInterval: vi.fn(),
      clearInterval: vi.fn(),
      setTimeout: vi.fn(() => 7),
      clearTimeout: vi.fn(),
    };
    const mk = (source) =>
      new Transport(ctx, {
        getSong: () => original,
        getGraph: () => createGraph(ctx),
        getResources: () => ({ source, sliceBuffers: [] }),
        getMix: () => DEFAULT_MIX,
        timers,
      });

    const silent = mk(null);
    silent.start();
    expect(silent.playing).toBe(false);

    const t = mk(bufferFrom([new Float32Array(8000)], 8000));
    t.start();
    expect(t.playing).toBe(true);
    expect(timers.setInterval).not.toHaveBeenCalled();
    expect(timers.setTimeout.mock.calls[0][1]).toBeCloseTo(1100);
    t.stop();
    expect(timers.clearTimeout).toHaveBeenCalledWith(7);
  });
});

describe('render', () => {
  it('renders a looped song with a tail', async () => {
    const song = generateSong({ style: 'phonk', sliceCount: 0, seed: 2, bpm: 120 });
    const buf = await renderSong(song, { source: null, sliceBuffers: [] }, DEFAULT_MIX, {
      sampleRate: 1000,
      OfflineCtx: FakeOfflineContext,
    });
    expect(buf.length).toBe(Math.ceil((8 * 2 + RENDER_TAIL) * 1000));
    expect(FakeOfflineContext.last.ofKind('oscillator').length).toBeGreaterThan(0);
  });

  it('renders Original once', async () => {
    const song = generateSong({ style: 'original', sliceCount: 0, seed: 2 });
    const source = bufferFrom([new Float32Array(2000)], 1000);
    const buf = await renderSong(song, { source, sliceBuffers: [] }, DEFAULT_MIX, {
      sampleRate: 1000,
      OfflineCtx: FakeOfflineContext,
    });
    expect(buf.length).toBe(Math.ceil((2 + RENDER_TAIL) * 1000));
    expect(FakeOfflineContext.last.ofKind('bufferSource')).toHaveLength(1);
  });

  it('encodes the render as a WAV blob', async () => {
    const song = generateSong({ style: 'original', sliceCount: 0, seed: 2 });
    const blob = await renderSongToWav(song, { source: null, sliceBuffers: [] }, DEFAULT_MIX, {
      sampleRate: 1000,
      OfflineCtx: FakeOfflineContext,
    });
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + 1000 * 2 * 2);
  });
});

describe('recorder', () => {
  function fakeRecorderDeps() {
    const track = { stop: vi.fn() };
    const stream = { getTracks: () => [track] };
    class Recorder {
      constructor(s) {
        this.stream = s;
        this.state = 'inactive';
        this.mimeType = 'audio/webm';
      }
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable({ data: new Blob(['abc']) });
        this.onstop();
      }
    }
    return { track, deps: { mediaDevices: { getUserMedia: vi.fn(async () => stream) }, Recorder } };
  }

  it('records until stopped and releases the mic', async () => {
    const { track, deps } = fakeRecorderDeps();
    const rec = await startRecording(deps);
    const blob = await rec.stop();
    expect(blob.size).toBe(3);
    expect(track.stop).toHaveBeenCalled();
    await expect(rec.done).resolves.toBe(blob);
  });

  it('stops automatically at the time limit', async () => {
    vi.useFakeTimers();
    const { deps } = fakeRecorderDeps();
    const rec = await startRecording({ ...deps, maxSeconds: 1 });
    vi.advanceTimersByTime(1000);
    await expect(rec.done).resolves.toBeInstanceOf(Blob);
    vi.useRealTimers();
    expect(MAX_RECORD_SECONDS).toBe(15);
  });

  it('throws when unsupported', async () => {
    await expect(startRecording({ mediaDevices: {}, Recorder: null })).rejects.toThrow(
      /not supported/,
    );
  });

  it('decodes blobs through the context', async () => {
    const ctx = { decodeAudioData: vi.fn(async (data) => data.byteLength) };
    await expect(decodeBlob(ctx, new Blob(['hello']))).resolves.toBe(5);
  });
});
