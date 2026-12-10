/**
 * Application controller: wires the DOM to the audio engine and generators.
 */
import { generateSong, toggleDrumStep } from '../core/pattern.js';
import { getStyle, STYLE_IDS } from '../core/styles.js';
import { sliceAudio, toMono } from '../core/slicer.js';
import { randomSeed } from '../core/random.js';
import { clamp } from '../core/music.js';
import { generateDemoClip } from '../core/demo.js';
import { peakOf, normalizeGain } from '../core/level.js';
import { planIntro } from '../core/intro.js';
import { VOICES, VOICE_LANES, LAYER_INTERVALS } from '../core/voices.js';
import { BPM_MIN, BPM_MAX, BPM_PRESETS, presetForBpm } from '../core/tempo.js';
import { createGraph, applyMix, DEFAULT_MIX } from '../audio/graph.js';
import { buildSliceBuffers } from '../audio/sampler.js';
import { Transport } from '../audio/scheduler.js';
import { renderSongToWav } from '../audio/render.js';
import { startRecording, decodeBlob } from '../audio/recorder.js';
import { drawWaveform } from './waveform.js';
import { renderGrid, setPlayhead, describeVoices } from './grid.js';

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
  /** Gain that normalises the loaded clip (see core/level.js). */
  gain: 1,
  intro: true,
  /** Voices the user has locked, by lane; Remix keeps these. */
  lockedVoices: {},
  /** Layer interval the user chose; locked together with the layer voice. */
  layerInterval: /** @type {string | null} */ (null),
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
      getResources,
      getMix: () => app.mix,
      getIntro: currentIntro,
      onIntro: (ms) => {
        setStatus('Original → warp…');
        clearTimeout(setStatus.timer);
        setStatus.timer = setTimeout(() => setStatus(''), ms);
      },
      onStep: handleStep,
      onStop: () => {
        clearTimeout(setStatus.timer);
        setStatus('');
        setPlayhead($('grid'), null);
        app.activeSlice = null;
        redrawWaveform();
        updatePlayButton();
      },
    });
  }
  if (app.ctx.state === 'suspended') app.ctx.resume();
  return app.ctx;
}

/** Audio buffers work across contexts, so slices are built without one. */
const bufferFactory = {
  createBuffer: (numberOfChannels, length, sampleRate) =>
    new AudioBuffer({ numberOfChannels, length, sampleRate }),
};

function getResources() {
  return { source: app.source, sliceBuffers: app.sliceBuffers, gain: app.gain };
}

/** The intro plan for the current song, or null when the intro is off. */
function currentIntro() {
  if (!app.intro || !app.song || app.song.original || !app.source) return null;
  return planIntro({ slices: app.slices, sampleRate: app.source.sampleRate, bpm: app.song.bpm });
}

function setStatus(text) {
  $('play-status').textContent = text;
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
  app.sliceBuffers = buildSliceBuffers(bufferFactory, app.source, app.slices, app.gain);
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
  app.gain = normalizeGain(peakOf(channels));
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
    lockedVoices: app.lockedVoices,
    layerInterval: app.layerInterval,
  });
  syncVoiceUI();
  renderGrid($('grid'), app.song, onToggleCell);
  syncBpmUI();
  $('seed-value').textContent = `seed ${app.seed.toString(16).padStart(8, '0')}`;
  $('style-desc').textContent = getStyle(app.style).description;
  document.querySelectorAll('[data-style]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.style === app.style));
  });
  const original = app.style === 'original';
  $('btn-remix').disabled = original;
  $('btn-bpm-down').disabled = original;
  $('btn-bpm-up').disabled = original;
  $('bpm-preset').disabled = original;
  $('intro-toggle').disabled = original;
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
  toast(`New remix: ${describeVoices(app.song)}`);
}

/** Change the tempo, keeping the pattern. */
function setBpm(bpm) {
  if (app.style === 'original') return;
  app.bpmOverride = clamp(bpm, BPM_MIN, BPM_MAX);
  app.song = { ...app.song, bpm: app.bpmOverride };
  syncBpmUI();
}

function nudgeBpm(delta) {
  setBpm(app.song.bpm + delta);
}

/** Fill the tempo preset dropdown once. "Custom" shows when no preset matches. */
function buildBpmUI() {
  const select = $('bpm-preset');
  const custom = new Option('Custom', '');
  custom.disabled = true;
  select.append(custom);
  for (const p of BPM_PRESETS) select.append(new Option(`${p.bpm} · ${p.label}`, String(p.bpm)));
}

function syncBpmUI() {
  $('bpm-value').textContent = String(app.song.bpm);
  $('bpm-preset').value = String(presetForBpm(app.song.bpm)?.bpm ?? '');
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
    const blob = await renderSongToWav(app.song, getResources(), app.mix, {
      intro: currentIntro(),
    });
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

/** Fill the instrument selects once. */
function buildVoiceUI() {
  for (const lane of VOICE_LANES) {
    const select = $(`voice-${lane}`);
    for (const voice of VOICES[lane]) select.append(new Option(voice.label, voice.id));
  }
  for (const interval of LAYER_INTERVALS) {
    $('layer-interval').append(new Option(interval.label, interval.id));
  }
}

/** Show the current song's voices and lock state. */
function syncVoiceUI() {
  const original = app.song.original;
  for (const lane of VOICE_LANES) {
    const select = $(`voice-${lane}`);
    const lock = $(`lock-${lane}`);
    select.value = app.song.voices[lane];
    select.disabled = original;
    lock.checked = app.lockedVoices[lane] != null;
    lock.disabled = original;
  }
  const interval = $('layer-interval');
  interval.value = app.song.layerInterval ?? 'octave';
  interval.disabled = original || app.song.voices.layer === 'none';
}

/** Choosing an interval locks the layer, so Remix keeps it. */
function chooseLayerInterval(id) {
  app.layerInterval = id;
  app.lockedVoices = { ...app.lockedVoices, layer: app.song.voices.layer };
  regenerate();
}

/** Choosing a sound locks it, so Remix keeps it. */
function chooseVoice(lane, id) {
  app.lockedVoices = { ...app.lockedVoices, [lane]: id };
  regenerate();
}

function setVoiceLock(lane, locked) {
  const next = { ...app.lockedVoices };
  if (locked) next[lane] = app.song.voices[lane];
  else delete next[lane];
  app.lockedVoices = next;
  // The layer's interval is locked and unlocked with its voice.
  if (lane === 'layer') app.layerInterval = locked ? app.song.layerInterval : null;
  syncVoiceUI();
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
  document.querySelectorAll('[data-voice]').forEach((select) => {
    select.addEventListener('change', () => chooseVoice(select.dataset.voice, select.value));
  });
  $('layer-interval').addEventListener('change', (e) => chooseLayerInterval(e.target.value));
  $('bpm-preset').addEventListener('change', (e) => {
    if (e.target.value) setBpm(Number(e.target.value));
  });
  document.querySelectorAll('[data-lock]').forEach((box) => {
    box.addEventListener('change', () => setVoiceLock(box.dataset.lock, box.checked));
  });
  $('intro-toggle').addEventListener('change', (e) => {
    app.intro = e.target.checked;
    toast(app.intro ? 'Intro on: plays the original, then warps into the beat' : 'Intro off');
  });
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
  buildVoiceUI();
  buildBpmUI();
  bindEvents();
  useDemo();
}

init();
