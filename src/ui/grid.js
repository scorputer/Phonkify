/**
 * Read-mostly pattern grid. Drum lanes are clickable; the chop lane shows
 * which slice plays on each step, coloured to match the waveform.
 */
import { DRUM_LANES } from '../core/pattern.js';
import { getVoice, getLayerInterval } from '../core/voices.js';
import { sliceColor } from './waveform.js';

/**
 * Rows shown in the grid. Melody, perc and kick labels name the song's voices.
 * @type {ReadonlyArray<{ id: string, label: string }>}
 */
export const GRID_ROWS = Object.freeze([
  { id: 'chop', label: 'Chops' },
  { id: 'melody', label: 'Melody' },
  { id: 'layer', label: 'Layer' },
  { id: 'perc', label: 'Percussion' },
  { id: 'kick', label: 'Kick + bass' },
  { id: 'snare', label: 'Snare / Clap' },
  { id: 'hat', label: 'Hat' },
]);

/**
 * Label for a grid row, naming the instrument the song uses.
 * @param {import('../core/pattern.js').Song} song
 * @param {{ id: string, label: string }} row
 * @returns {string}
 */
export function rowLabel(song, row) {
  if (song.original) return row.label;
  if (row.id === 'melody') return getVoice('melody', song.voices.melody).label;
  if (row.id === 'layer') {
    if (song.voices.layer === 'none') return 'Layer (off)';
    const interval = getLayerInterval(song.layerInterval).label.toLowerCase();
    return `${getVoice('layer', song.voices.layer).label} (${interval})`;
  }
  if (row.id === 'perc') {
    return song.voices.perc === 'none'
      ? 'Percussion (off)'
      : getVoice('perc', song.voices.perc).label;
  }
  if (row.id === 'kick') {
    const bass = `Kick + ${getVoice('bass', song.voices.bass).label}`;
    return song.boomOnOne ? `${bass} + 808 boom` : bass;
  }
  return row.label;
}

const NOTE_NAMES = Object.freeze(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']);

/**
 * Name of a MIDI note, e.g. 65 -> "F4".
 * @param {number} midi
 * @returns {string}
 */
export function noteName(midi) {
  const n = Math.round(midi);
  return `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

/**
 * Tooltip for a melody or layer cell: the voice and note name.
 * @param {import('../core/pattern.js').Song} song
 * @param {number} step
 * @param {'melody' | 'layer'} [lane='melody']
 * @returns {string}
 */
export function describeMelodyNote(song, step, lane = 'melody') {
  return `${getVoice(lane, song.voices[lane]).label} ${noteName(song.lanes[lane][step])}`;
}

/**
 * Short summary of a song's instruments, e.g. "Accordion + Kalimba · Tuba oom-pah · Clave".
 * Lanes set to none are left out.
 * @param {import('../core/pattern.js').Song} song
 * @returns {string}
 */
export function describeVoices(song) {
  const name = (lane) => {
    const voice = getVoice(lane, song.voices[lane]);
    return voice.id === 'none' ? '' : voice.label;
  };
  const lead = [name('melody'), name('layer')].filter(Boolean).join(' + ');
  return [lead, name('bass'), name('perc')].filter(Boolean).join(' · ');
}

/**
 * Describe one grid cell for a song.
 * @param {import('../core/pattern.js').Song} song
 * @param {string} row - A {@link GRID_ROWS} id.
 * @param {number} step
 * @returns {{ on: boolean, text: string, color: string | null, title: string }}
 */
export function cellInfo(song, row, step) {
  const { lanes } = song;
  if (row === 'chop') {
    const ev = lanes.chop[step];
    if (!ev) return { on: false, text: '', color: null, title: '' };
    const flags = [
      ev.pitch ? `${ev.pitch > 0 ? '+' : ''}${ev.pitch}st` : '',
      ev.reverse ? 'rev' : '',
      ev.stutter > 1 ? `x${ev.stutter}` : '',
      ev.drift ? `drift ${ev.drift > 0 ? '+' : ''}${ev.drift}st` : '',
      ev.distortion ? ev.distortion.type : '',
    ].filter(Boolean);
    return {
      on: true,
      text: String(ev.slice + 1),
      color: sliceColor(ev.slice),
      title: `Slice ${ev.slice + 1}${flags.length ? ` (${flags.join(', ')})` : ''}`,
    };
  }
  if (row === 'melody' || row === 'layer') {
    const note = lanes[row][step];
    return note == null
      ? { on: false, text: '', color: null, title: '' }
      : { on: true, text: '', color: null, title: describeMelodyNote(song, step, row) };
  }
  const on = Boolean(lanes[row][step]);
  return { on, text: '', color: null, title: on ? 'Click to remove' : 'Click to add' };
}

/** Display names for song sections. */
export const SECTION_LABELS = Object.freeze({
  hook: 'Hook',
  groove: 'Groove',
  break: 'Vocal break',
  climb: 'Climb',
});

/**
 * Add a header row naming each bar's section.
 * @param {HTMLElement} container
 * @param {import('../core/pattern.js').Song} song
 */
export function renderSections(container, song) {
  const sections = song.sections ?? [];
  if (!sections.length) return;
  const perBar = song.steps / sections.length;
  container.append(document.createElement('div'));
  for (const name of sections) {
    const el = document.createElement('div');
    el.className = `section-label section-${name}`;
    el.style.gridColumn = `span ${perBar}`;
    el.textContent = SECTION_LABELS[name] ?? name;
    container.append(el);
  }
}

/**
 * Whether a row's cells can be toggled: drum lanes outside Original, except
 * the percussion lane when no percussion voice is chosen (hits would be silent).
 * @param {import('../core/pattern.js').Song} song
 * @param {string} row
 * @returns {boolean}
 */
export function isEditable(song, row) {
  if (song.original || !DRUM_LANES.includes(row)) return false;
  return !(row === 'perc' && song.voices.perc === 'none');
}

/**
 * Render the grid into a container.
 * @param {HTMLElement} container
 * @param {import('../core/pattern.js').Song} song
 * @param {(lane: string, step: number) => void} onToggle
 */
export function renderGrid(container, song, onToggle) {
  container.replaceChildren();
  container.style.setProperty('--steps', String(song.steps));
  renderSections(container, song);
  for (const row of GRID_ROWS) {
    const label = document.createElement('div');
    label.className = 'grid-label';
    label.textContent = rowLabel(song, row);
    // Long labels are cut short with an ellipsis; the tooltip shows them whole.
    label.title = label.textContent;
    container.append(label);

    const editable = isEditable(song, row.id);
    for (let step = 0; step < song.steps; step++) {
      const info = cellInfo(song, row.id, step);
      const cell = document.createElement(editable ? 'button' : 'div');
      cell.className = `cell row-${row.id}`;
      cell.dataset.step = String(step);
      if (step % 16 === 0) cell.classList.add('bar-start');
      else if (step % 4 === 0) cell.classList.add('beat');
      if (info.on) cell.classList.add('on');
      if (info.color) cell.style.background = info.color;
      if (info.text) cell.textContent = info.text;
      if (info.title) cell.title = info.title;
      if (editable) {
        cell.type = 'button';
        cell.setAttribute('aria-label', `${rowLabel(song, row)} step ${step + 1}`);
        cell.setAttribute('aria-pressed', String(info.on));
        cell.addEventListener('click', () => onToggle(row.id, step));
      }
      container.append(cell);
    }
  }
}

/**
 * Highlight the playing step column.
 * @param {HTMLElement} container
 * @param {number | null} step - null clears the highlight.
 */
export function setPlayhead(container, step) {
  container.querySelectorAll('.cell.playing').forEach((c) => c.classList.remove('playing'));
  if (step == null) return;
  container
    .querySelectorAll(`.cell[data-step="${step}"]`)
    .forEach((c) => c.classList.add('playing'));
}
