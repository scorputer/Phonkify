/**
 * Application controller: wires the DOM to the audio engine and generators.
 */
import { generateSong, toggleDrumStep } from '../core/pattern.js';
import { getStyle, STYLE_IDS } from '../core/styles.js';
import { sliceAudio, toMono } from '../core/slicer.js';
import { randomSeed } from '../core/random.js';
import { clamp } from '../core/music.js';
import { generateDemoClip } from '../core/demo.js';
import { createGraph, applyMix, DEFAULT_MIX } from '../audio/graph.js';
import { buildSliceBuffers } from '../audio/sampler.js';
import { Transport } from '../audio/scheduler.js';
import { renderSongToWav } from '../audio/render.js';
import { startRecording, decodeBlob } from '../audio/recorder.js';
import { drawWaveform } from './waveform.js';
import { renderGrid, setPlayhead } from './grid.js';

export const BPM_MIN = 60;
export const BPM_MAX = 200;
export const DEMO_SAMPLE_RATE = 44100;

const $ = (id) => document.getElementById(id);

const app = {
  ctx: /** @type {AudioContext | null} */ (null),
  graph: null,
  transport: null,
  source: /** @type {AudioBuffer | null} */ (null),
  mono: new Float32Array(0),
  slices: [],
  sliceBuffers: [],
  style: 'phonk',
  seed: randomSeed(),
  bpmOverride: /** @type {number | null} */ (null),
  sensitivity: 0.5,
  mix: { ...DEFAULT_MIX },
  song: null,
  recording: null,
  activeSlice: null,
};

/** Lazily create the AudioContext and mixing graph. */
function ensureAudio() {
  if (!app.ctx) {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    app.ctx = new Ctx();
    app.graph = createGraph(app.ctx, app.mix);
    app.transport = new Transport(app.ctx, {
      getSong: () => app.song,
      getGraph: () => app.graph,
      getResources: () => ({ source: app.source, sliceBuffers: app.sliceBuffers }),
      getMix: () => app.mix,
      onStep: handleStep,
      onStop: () => {
        setPlayhead($('grid'), null);
        app.activeSlice = null;
        redrawWaveform();
        updatePlayButton();
      },
    });
    if (app.source) app.sliceBuffers = buildSliceBuffers(app.ctx, app.source, app.slices);
  }
  if (app.ctx.state === 'suspended') app.ctx.resume();
  return app.ctx;
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}

/** Re-slice the current source and rebuild slice buffers. */
function reslice() {
  app.slices = sliceAudio(app.mono, app.source.sampleRate, { sensitivity: app.sensitivity });
  if (app.ctx) app.sliceBuffers = buildSliceBuffers(app.ctx, app.source, app.slices);
  $('slice-count').textContent = `${app.slices.length} slice${app.slices.length === 1 ? '' : 's'}`;
  redrawWaveform();
}

/**
 * Use a new AudioBuffer as the source clip.
 * @param {AudioBuffer} buffer
 * @param {string} name
 */
function setSource(buffer, name) {
  app.source = buffer;
  const channels = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) channels.push(buffer.getChannelData(ch));
  app.mono = toMono(channels);
  $('source-name').textContent = name;
  reslice();
  regenerate();
}

/** Rebuild the song from the current style, seed and slices. */
function regenerate() {
  app.song = generateSong({
    style: app.style,
    sliceCount: app.slices.length,
    seed: app.seed,
    bpm: app.bpmOverride ?? undefined,
  });
  renderGrid($('grid'), app.song, onToggleCell);
  $('bpm-value').textContent = String(app.song.bpm);
  $('seed-value').textContent = `seed ${app.seed.toString(16).padStart(8, '0')}`;
  $('style-desc').textContent = getStyle(app.style).description;
  document.querySelectorAll('[data-style]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.style === app.style));
  });
  const original = app.style === 'original';
  $('btn-remix').disabled = original;
  $('btn-bpm-down').disabled = original;
  $('btn-bpm-up').disabled = original;
}

function onToggleCell(lane, step) {
  app.song = toggleDrumStep(app.song, lane, step);
  renderGrid($('grid'), app.song, onToggleCell);
}

function handleStep(step) {
  setPlayhead($('grid'), step);
  const chop = app.song.lanes.chop[step];
  if (chop && chop.slice !== app.activeSlice) {
    app.activeSlice = chop.slice;
    redrawWaveform();
  }
}

function redrawWaveform() {
  drawWaveform($('waveform'), {
    samples: app.mono,
    slices: app.slices,
    activeSlice: app.activeSlice,
  });
}

function updatePlayButton() {
  const playing = Boolean(app.transport?.playing);
  $('btn-play').textContent = playing ? 'Stop' : 'Play';
  $('btn-play').setAttribute('aria-pressed', String(playing));
}

function togglePlay() {
  ensureAudio();
  if (app.transport.playing) app.transport.stop();
  else app.transport.start();
  updatePlayButton();
}

/** Restart playback if it is running, so structural changes take effect. */
function restartIfPlaying() {
  if (app.transport?.playing) {
    app.transport.stop();
    app.transport.start();
    updatePlayButton();
  }
}

function setStyle(style) {
  if (!STYLE_IDS.includes(style) || style === app.style) return;
  app.style = style;
  app.bpmOverride = null;
  regenerate();
  restartIfPlaying();
}

function remix() {
  if (app.style === 'original') return;
  app.seed = randomSeed();
  app.bpmOverride = null;
  regenerate();
  toast('New remix');
}

function nudgeBpm(delta) {
  if (app.style === 'original') return;
  app.bpmOverride = clamp(app.song.bpm + delta, BPM_MIN, BPM_MAX);
  // Keep the pattern; only the tempo changes.
  app.song = { ...app.song, bpm: app.bpmOverride };
  $('bpm-value').textContent = String(app.song.bpm);
}

async function loadFile(file) {
  if (!file) return;
  try {
    const buffer = await decodeBlob(ensureAudio(), file);
    setSource(buffer, file.name);
    toast(`Loaded "${file.name}" (${buffer.duration.toFixed(1)} s)`);
  } catch (err) {
    console.error(err);
    toast('Could not decode that file. Try WAV, MP3, OGG or M4A.');
  }
}

async function toggleRecording() {
  const btn = $('btn-record');
  if (app.recording) {
    app.recording.stop();
    return;
  }
  try {
    ensureAudio();
    app.recording = await startRecording();
    btn.textContent = 'Stop recording';
    btn.classList.add('recording');
    toast('Recording… (max 15 s)');
    const blob = await app.recording.done;
    app.recording = null;
    btn.textContent = 'Record mic';
    btn.classList.remove('recording');
    const buffer = await decodeBlob(app.ctx, blob);
    setSource(buffer, 'Mic recording');
    toast(`Recorded ${buffer.duration.toFixed(1)} s`);
  } catch (err) {
    console.error(err);
    app.recording = null;
    btn.textContent = 'Record mic';
    btn.classList.remove('recording');
    toast(err.name === 'NotAllowedError' ? 'Microphone access was denied.' : String(err.message));
  }
}

function useDemo() {
  const samples = generateDemoClip(DEMO_SAMPLE_RATE);
  const buffer = new AudioBuffer({
    numberOfChannels: 1,
    length: samples.length,
    sampleRate: DEMO_SAMPLE_RATE,
  });
  buffer.copyToChannel(samples, 0);
  setSource(buffer, 'Demo clip');
}

async function exportWav() {
  const btn = $('btn-export');
  btn.disabled = true;
  btn.textContent = 'Rendering…';
  try {
    const blob = await renderSongToWav(
      app.song,
      {
        source: app.source,
        sliceBuffers: app.sliceBuffers.length ? app.sliceBuffers : sliceBuffersFor(),
      },
      app.mix,
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phonkify-${app.style}-${app.seed.toString(16)}.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('WAV exported');
  } catch (err) {
    console.error(err);
    toast('Export failed.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Export WAV';
  }
}

/** Slice buffers built without a live AudioContext (used by export before first play). */
function sliceBuffersFor() {
  const factory = {
    createBuffer: (n, length, sampleRate) =>
      new AudioBuffer({ numberOfChannels: n, length, sampleRate }),
  };
  return buildSliceBuffers(factory, app.source, app.slices);
}

function syncMixUI() {
  document.querySelectorAll('[data-mix]').forEach((input) => {
    const key = input.dataset.mix;
    input.value = String(Math.round(app.mix[key] * 100));
    input.previousElementSibling.textContent = `${input.value}%`;
  });
}

function bindEvents() {
  $('btn-play').addEventListener('click', togglePlay);
  $('btn-remix').addEventListener('click', remix);
  $('btn-export').addEventListener('click', exportWav);
  $('btn-bpm-down').addEventListener('click', () => nudgeBpm(-2));
  $('btn-bpm-up').addEventListener('click', () => nudgeBpm(2));
  $('btn-record').addEventListener('click', toggleRecording);
  $('btn-demo').addEventListener('click', useDemo);
  $('file-input').addEventListener('change', (e) => loadFile(e.target.files[0]));
  document.querySelectorAll('[data-style]').forEach((b) => {
    b.addEventListener('click', () => setStyle(b.dataset.style));
  });
  $('sensitivity').addEventListener('change', (e) => {
    app.sensitivity = Number(e.target.value) / 100;
    reslice();
    regenerate();
  });
  document.querySelectorAll('[data-mix]').forEach((input) => {
    input.addEventListener('input', () => {
      app.mix[input.dataset.mix] = Number(input.value) / 100;
      input.previousElementSibling.textContent = `${input.value}%`;
      if (app.ctx) applyMix(app.ctx, app.graph, app.mix);
    });
  });
  $('btn-reset-mix').addEventListener('click', () => {
    app.mix = { ...DEFAULT_MIX };
    syncMixUI();
    if (app.ctx) applyMix(app.ctx, app.graph, app.mix);
  });

  // Drag-and-drop a file anywhere on the page.
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    loadFile(e.dataTransfer.files[0]);
  });

  document.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'r' || e.key === 'R') {
      remix();
    } else if (['1', '2', '3'].includes(e.key)) {
      setStyle(STYLE_IDS[Number(e.key) - 1]);
    }
  });

  window.addEventListener('resize', redrawWaveform);
}

function init() {
  syncMixUI();
  bindEvents();
  useDemo();
}

init();
