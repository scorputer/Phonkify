/**
 * Application controller: wires the DOM to the audio engine and generators.
 */
import { generateSong, toggleDrumStep } from '../core/pattern.js';
import { getStyle, ORIGINAL_STYLE } from '../core/styles.js';
import { skinFromSearch, skinForStyle, skinUrl, themeVariables, SKINS } from '../core/skins.js';
import { sliceAudio, toMono } from '../core/slicer.js';
import { randomSeed } from '../core/random.js';
import { clamp } from '../core/music.js';
import { generateDemoClip } from '../core/demo.js';
import { peakOf, normalizeGain } from '../core/level.js';
import { planIntro } from '../core/intro.js';
import { VOICES, VOICE_LANES, LAYER_INTERVALS } from '../core/voices.js';
import { BPM_MIN, BPM_MAX, presetForBpm, presetsForStyle } from '../core/tempo.js';
import { clipLevel, describeInputLevel } from '../core/level.js';
import {
  AUTO_REMIX_EVERY,
  AUTO_REMIX_STORAGE_KEY,
  isRemixLoop,
  parseAutoRemix,
  serializeAutoRemix,
} from '../core/autoremix.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../core/beatcode.js';
import {
  addClip,
  clipLabel,
  createClipList,
  DEMO_CLIP_ID,
  findClip,
  recordingFileName,
  recordingName,
} from '../core/clips.js';
import { encodeWav } from '../core/wav.js';
import { createGraph, applyMix, DEFAULT_MIX } from '../audio/graph.js';
import { buildSliceBuffers } from '../audio/sampler.js';
import { SampleBank } from '../audio/samplebank.js';
import { getSampledInstrument } from '../core/sampled.js';
import { drumKitUrls } from '../core/drumkits.js';
import { getVoice } from '../core/voices.js';
import { Transport } from '../audio/scheduler.js';
import { renderSongToWav } from '../audio/render.js';
import { startRecording, decodeBlob } from '../audio/recorder.js';
import { drawWaveform } from './waveform.js';
import { renderGrid, setPlayhead, describeVoices } from './grid.js';

export const DEMO_SAMPLE_RATE = 44100;

const $ = (id) => document.getElementById(id);

/**
 * Recorded instruments, fetched when a song first uses them. Decoding needs
 * no user gesture in an offline context, and the buffers play in any context.
 */
const sampleBank = new SampleBank(new OfflineAudioContext(1, 1, 44100));

/** The app skin, from the page address (see core/skins.js). */
const skin = skinFromSearch(globalThis.location?.search ?? '');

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
  /** Peak of the loaded clip before any gain. */
  rawPeak: 0,
  /** User input gain for the clip, in dB. */
  inputDb: 0,
  /** Auto-remix setting, remembered across visits. */
  auto: parseAutoRemix(readStorage(AUTO_REMIX_STORAGE_KEY)),
  intro: true,
  /** Voices the user has locked, by lane; Remix keeps these. */
  lockedVoices: {},
  /** Layer interval the user chose; locked together with the layer voice. */
  layerInterval: /** @type {string | null} */ (null),
  style: skin.defaultStyle,
  seed: randomSeed(),
  bpmOverride: /** @type {number | null} */ (null),
  sensitivity: 0.5,
  mix: { ...DEFAULT_MIX },
  song: null,
  recording: null,
  activeSlice: null,
  /** Source clips for this visit (see core/clips.js); `data` is the AudioBuffer. */
  clips: [],
  clipId: DEMO_CLIP_ID,
  /** Ids handed out to loaded clips, and recordings made, this visit. */
  clipSeq: 0,
  recordings: 0,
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
        setStatus('Intro… the beat drops soon');
        clearTimeout(setStatus.timer);
        setStatus.timer = setTimeout(() => setStatus(''), ms);
      },
      onStep: handleStep,
      onLoop: handleLoop,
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
  return {
    source: app.source,
    sliceBuffers: app.sliceBuffers,
    gain: currentClipLevel(),
    samples: sampleBank,
  };
}

/**
 * Start loading the recordings the song's melody, layer and bass voices use. Until
 * they arrive, their stand-in synths play.
 * @returns {Promise<void>}
 */
function preloadSamples(song) {
  // Layer voices are melody voices.
  const picks = [
    ['melody', song.voices.melody],
    ['melody', song.voices.layer],
    ['bass', song.voices.bass],
  ];
  const ids = new Set(
    picks
      .filter(([, id]) => id && id !== 'none')
      .map(([lane, id]) => getVoice(lane, id).sampled)
      .filter(Boolean),
  );
  const jobs = [...ids].map((id) => sampleBank.loadZones(getSampledInstrument(id).zones));
  // The genre's recorded drum kit, if it has one.
  for (const url of drumKitUrls(getStyle(song.style).drumKit)) jobs.push(sampleBank.load(url));
  return Promise.all(jobs).then(
    () => undefined,
    (err) => {
      console.error(err);
      if (!preloadSamples.warned) toast('Could not load an instrument; a synth stands in.');
      preloadSamples.warned = true;
    },
  );
}

/** Normalisation times the user's input gain. */
function currentClipLevel() {
  return clipLevel(app.gain, app.inputDb);
}

/** Rebuild the slice buffers at the current clip level (slices unchanged). */
function rebuildSliceBuffers() {
  app.sliceBuffers = buildSliceBuffers(bufferFactory, app.source, app.slices, currentClipLevel());
}

function syncInputUI() {
  const { text, hot } = describeInputLevel(app.inputDb, app.rawPeak * currentClipLevel());
  $('input-gain').value = String(app.inputDb);
  $('input-level').textContent = text;
  $('input-level').classList.toggle('hot', hot);
}

function setInputGain(db) {
  app.inputDb = db;
  if (app.source) rebuildSliceBuffers();
  syncInputUI();
}

/** localStorage access that tolerates private modes and blocked storage. */
function readStorage(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Storage unavailable: the setting just is not remembered.
  }
}

/** The intro plan for the current clip and song, or null when the intro is off. */
function currentIntro() {
  if (!app.intro || !app.song || app.song.original || !app.source) return null;
  return planIntro({
    duration: app.source.duration,
    slices: app.slices,
    sampleRate: app.source.sampleRate,
    song: app.song,
  });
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
  rebuildSliceBuffers();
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
  app.rawPeak = peakOf(channels);
  app.gain = normalizeGain(app.rawPeak);
  syncInputUI();
  $('source-name').textContent = name;
  reslice();
  regenerate();
  // A new clip mid-intro starts the intro again with it; after the drop the
  // loop just carries on with the new slices.
  if (app.transport?.inIntro) restartIfPlaying();
}

/** Refill the clip dropdown from the session list. */
function syncClipUI() {
  const select = $('clip-select');
  select.replaceChildren(...app.clips.map((c) => new Option(clipLabel(c, c.data.duration), c.id)));
  select.value = app.clipId;
  const current = findClip(app.clips, app.clipId);
  $('btn-save-recording').disabled = current?.kind !== 'recording';
}

/** Switch to a clip from the dropdown. */
function selectClip(id) {
  const clip = findClip(app.clips, id);
  if (!clip) return;
  app.clipId = id;
  setSource(clip.data, clip.name);
  syncClipUI();
}

/**
 * Add a loaded file or recording to this visit's clips and switch to it.
 * @param {'file' | 'recording'} kind
 * @param {string} name
 * @param {AudioBuffer} buffer
 */
function addSessionClip(kind, name, buffer) {
  app.clipSeq += 1;
  const id = `clip-${app.clipSeq}`;
  app.clips = addClip(app.clips, { id, name, kind, data: buffer });
  selectClip(id);
}

/** Download the selected mic recording as a WAV file. */
function saveRecording() {
  const clip = findClip(app.clips, app.clipId);
  if (clip?.kind !== 'recording') return;
  const buffer = clip.data;
  const channels = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) channels.push(buffer.getChannelData(ch));
  const blob = new Blob([encodeWav(channels, buffer.sampleRate)], { type: 'audio/wav' });
  downloadBlob(blob, recordingFileName(clip.name));
  toast(`Saved ${clip.name} as a WAV file`);
}

/** Offer a Blob as a download. */
function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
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
  preloadSamples(app.song);
  renderGrid($('grid'), app.song, onToggleCell);
  syncBpmUI();
  syncBeatCodeUI();
  $('style-desc').textContent = getStyle(app.style).description;
  document.querySelectorAll('[data-style]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.style === app.style));
  });
  const original = app.style === ORIGINAL_STYLE;
  $('btn-remix').disabled = original;
  $('btn-bpm-down').disabled = original;
  $('btn-bpm-up').disabled = original;
  $('bpm-preset').disabled = original;
  syncAutoUI();
  $('intro-toggle').disabled = original;
}

function onToggleCell(lane, step) {
  app.song = toggleDrumStep(app.song, lane, step);
  renderGrid($('grid'), app.song, onToggleCell);
}

/** Called by the transport each time the loop wraps. */
function handleLoop(loopsDone) {
  if (!app.auto.on || app.song.original || !isRemixLoop(loopsDone, app.auto.every)) return;
  // Keep the tempo too, so the groove carries on; locks and mix are untouched.
  app.bpmOverride = app.song.bpm;
  app.seed = randomSeed();
  regenerate();
  toast(`Auto-remix: ${describeVoices(app.song)}`);
}

function buildAutoUI() {
  for (const n of AUTO_REMIX_EVERY) {
    $('auto-every').append(new Option(n === 1 ? 'every loop' : `every ${n} loops`, String(n)));
  }
}

function syncAutoUI() {
  const original = app.song?.original ?? false;
  $('btn-auto').setAttribute('aria-pressed', String(app.auto.on));
  $('btn-auto').disabled = original;
  $('auto-every').value = String(app.auto.every);
  $('auto-every').disabled = original;
}

function setAuto(next) {
  app.auto = parseAutoRemix(serializeAutoRemix(next));
  writeStorage(AUTO_REMIX_STORAGE_KEY, serializeAutoRemix(app.auto));
  syncAutoUI();
}

function toggleAuto() {
  setAuto({ ...app.auto, on: !app.auto.on });
  const every = app.auto.every === 1 ? 'every loop' : `every ${app.auto.every} loops`;
  toast(app.auto.on ? `Auto-remix on: new beat ${every}, keeping your settings` : 'Auto-remix off');
}

function syncBeatCodeUI() {
  const input = $('beat-code');
  const original = app.song.original;
  input.value = original ? '' : encodeBeatCode(app.song);
  $('btn-copy-code').disabled = original;
}

async function copyBeatCode() {
  const code = $('beat-code').value;
  try {
    await navigator.clipboard.writeText(code);
    toast(`Copied beat code ${code}`);
  } catch {
    $('beat-code').select();
    toast('Press Ctrl+C to copy the beat code');
  }
}

/** Load the beat code typed or pasted into the field. */
function loadBeatCode() {
  const text = $('beat-code').value;
  let settings;
  try {
    settings = settingsForCode(decodeBeatCode(text), app.slices.length);
  } catch (err) {
    toast(err.message);
    syncBeatCodeUI();
    return;
  }
  // A genre this skin does not offer opens in a skin that does.
  const home = skinForStyle(settings.style, skin);
  if (home !== skin) {
    const label = getStyle(settings.style).label;
    const where = home ? home.title : 'this version of the app';
    if (home && globalThis.confirm(`That is a ${label} beat. Open it in ${where}?`)) {
      globalThis.location.assign(skinUrl(home, String(text).trim()));
    } else {
      toast(`${label} beats play in ${where}.`);
      syncBeatCodeUI();
    }
    return;
  }
  const styleChanged = settings.style !== app.style;
  app.style = settings.style;
  app.seed = settings.seed;
  app.bpmOverride = settings.bpmOverride;
  app.lockedVoices = settings.lockedVoices;
  app.layerInterval = settings.layerInterval;
  regenerate();
  if (styleChanged) restartIfPlaying();
  const locked = Object.keys(settings.lockedVoices).length;
  toast(
    `Loaded ${encodeBeatCode(app.song)}` +
      (locked ? ` (${locked} instrument${locked === 1 ? '' : 's'} locked to match)` : ''),
  );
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
  if (!skin.styles.includes(style) || style === app.style) return;
  app.style = style;
  app.bpmOverride = null;
  regenerate();
  restartIfPlaying();
}

function remix() {
  if (app.style === ORIGINAL_STYLE) return;
  app.seed = randomSeed();
  app.bpmOverride = null;
  regenerate();
  toast(`New remix: ${describeVoices(app.song)}`);
}

/** Change the tempo, keeping the pattern. */
function setBpm(bpm) {
  if (app.style === ORIGINAL_STYLE) return;
  app.bpmOverride = clamp(bpm, BPM_MIN, BPM_MAX);
  app.song = { ...app.song, bpm: app.bpmOverride };
  syncBpmUI();
  // The tempo is part of the beat code.
  syncBeatCodeUI();
}

function nudgeBpm(delta) {
  setBpm(app.song.bpm + delta);
}

/** The genre whose presets the dropdown lists (see buildBpmUI). */
let bpmPresetStyle = null;

/**
 * Fill the tempo preset dropdown with the current genre's presets. "Custom"
 * shows when no preset matches.
 */
function buildBpmUI() {
  const select = $('bpm-preset');
  const custom = new Option('Custom', '');
  custom.disabled = true;
  bpmPresetStyle = app.song?.style ?? null;
  select.replaceChildren(
    custom,
    ...presetsForStyle(bpmPresetStyle).map(
      (p) => new Option(`${p.bpm} · ${p.label}`, String(p.bpm)),
    ),
  );
}

function syncBpmUI() {
  if (app.song.style !== bpmPresetStyle) buildBpmUI();
  $('bpm-value').textContent = String(app.song.bpm);
  $('bpm-preset').value = String(presetForBpm(app.song.bpm, app.song.style)?.bpm ?? '');
}

async function loadFile(file) {
  if (!file) return;
  try {
    const buffer = await decodeBlob(ensureAudio(), file);
    addSessionClip('file', file.name, buffer);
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
    const name = recordingName(app.recordings);
    app.recordings += 1;
    addSessionClip('recording', name, buffer);
    toast(`Recorded ${buffer.duration.toFixed(1)} s as "${name}". Save recording keeps a copy.`);
  } catch (err) {
    console.error(err);
    app.recording = null;
    btn.textContent = 'Record mic';
    btn.classList.remove('recording');
    toast(err.name === 'NotAllowedError' ? 'Microphone access was denied.' : String(err.message));
  }
}

/** Build the demo clip, start the clip list with it and select it. */
function initClips() {
  const samples = generateDemoClip(DEMO_SAMPLE_RATE);
  const buffer = new AudioBuffer({
    numberOfChannels: 1,
    length: samples.length,
    sampleRate: DEMO_SAMPLE_RATE,
  });
  buffer.copyToChannel(samples, 0);
  app.clips = createClipList(buffer);
  selectClip(DEMO_CLIP_ID);
}

async function exportWav() {
  const btn = $('btn-export');
  btn.disabled = true;
  btn.textContent = 'Rendering…';
  try {
    // The export must not fall back to stand-in synths.
    await preloadSamples(app.song);
    const blob = await renderSongToWav(app.song, getResources(), app.mix, {
      intro: currentIntro(),
    });
    downloadBlob(blob, `phonkify-${app.style}-${app.seed.toString(16)}.wav`);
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
  $('btn-auto').addEventListener('click', toggleAuto);
  $('auto-every').addEventListener('change', (e) => {
    setAuto({ ...app.auto, every: Number(e.target.value) });
  });
  $('input-gain').addEventListener('input', (e) => setInputGain(Number(e.target.value)));
  $('btn-copy-code').addEventListener('click', copyBeatCode);
  $('btn-load-code').addEventListener('click', loadBeatCode);
  $('beat-code').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadBeatCode();
  });
  $('btn-export').addEventListener('click', exportWav);
  $('btn-bpm-down').addEventListener('click', () => nudgeBpm(-2));
  $('btn-bpm-up').addEventListener('click', () => nudgeBpm(2));
  $('btn-record').addEventListener('click', toggleRecording);
  $('clip-select').addEventListener('change', (e) => selectClip(e.target.value));
  $('btn-save-recording').addEventListener('click', saveRecording);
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
    toast(
      app.intro
        ? 'Intro on: the clip, a hit, the clip again, then the beat creeps in and drops'
        : 'Intro off',
    );
  });
  $('file-input').addEventListener('change', (e) => {
    loadFile(e.target.files[0]);
    // Let the same file be chosen again later.
    e.target.value = '';
  });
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
    } else if (/^[1-9]$/.test(e.key) && Number(e.key) <= skin.styles.length) {
      setStyle(skin.styles[Number(e.key) - 1]);
    }
  });

  window.addEventListener('resize', redrawWaveform);
}

/** Name, colours, genre buttons and shortcuts from the skin. */
function applySkin() {
  document.title = skin.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', skin.tagline);
  $('brand').textContent = skin.name;
  for (const [name, value] of Object.entries(themeVariables(skin))) {
    document.documentElement.style.setProperty(name, value);
  }
  $('style-buttons').replaceChildren(
    ...skin.styles.map((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.style = id;
      b.textContent = getStyle(id).label;
      return b;
    }),
  );
  const n = skin.styles.length;
  $('style-keys').innerHTML = n > 1 ? `<kbd>1</kbd>–<kbd>${n}</kbd>` : '<kbd>1</kbd>';
  const other = Object.values(SKINS).find((s) => s !== skin);
  if (other) {
    $('skin-link').href = skinUrl(other);
    $('skin-link').textContent =
      other.id === 'phonkify'
        ? 'Just here for phonk loops? Try the Phonkify skin'
        : `Part of ${other.title}: ${other.tagline}`;
  }
}

/** Load a beat code given in the address (?code=…), as a shared link. */
function loadCodeFromAddress() {
  const code = new URLSearchParams(globalThis.location?.search ?? '').get('code');
  if (!code) return;
  $('beat-code').value = code;
  loadBeatCode();
}

function init() {
  applySkin();
  syncMixUI();
  buildVoiceUI();
  buildBpmUI();
  buildAutoUI();
  syncInputUI();
  bindEvents();
  initClips();
  loadCodeFromAddress();
}

init();
