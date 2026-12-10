/**
 * Song generation: turns a style, a slice count and a seed into a
 * four-bar arrangement. Pure and deterministic for a given seed.
 */
import { createRng, randInt, pick, chance, shuffle } from './random.js';
import { scaleDegree } from './music.js';
import { getStyle, STEPS_PER_BAR, BARS, SONG_STEPS, BASS_ROOT_MIDI } from './styles.js';

/**
 * @typedef {{ slice: number, pitch: number, reverse: boolean, stutter: 1 | 2 | 4, gain: number }} ChopEvent
 * @typedef {{ note: number, glide: boolean }} BassEvent
 * @typedef {{
 *   kick: number[], snare: number[], hat: number[],
 *   cowbell: (number | null)[], bass: (BassEvent | null)[],
 *   stab: (number | null)[], chop: (ChopEvent | null)[]
 * }} Lanes
 * @typedef {{
 *   style: string, seed: number, bpm: number, swing: number,
 *   steps: number, original: boolean, sliceCount: number,
 *   sections: string[], lanes: Lanes
 * }} Song
 */

/**
 * Song form, one entry per bar. In the `break` bar the beat drops out except
 * for a single kick, so the chopped clip carries the bar.
 */
export const SECTIONS = Object.freeze(['hook', 'groove', 'break', 'climb']);

/** Index of the vocal-break bar in {@link SECTIONS}. */
export const BREAK_BAR = SECTIONS.indexOf('break');

/** Lane names the UI may toggle as simple on/off drum hits. */
export const DRUM_LANES = Object.freeze(['kick', 'snare', 'hat']);

/**
 * Create an array of `SONG_STEPS` copies of a value.
 * @template T
 * @param {T} value
 * @returns {T[]}
 */
function emptyLane(value) {
  return new Array(SONG_STEPS).fill(value);
}

/**
 * Create lanes with nothing in them.
 * @returns {Lanes}
 */
export function emptyLanes() {
  return {
    kick: emptyLane(0),
    snare: emptyLane(0),
    hat: emptyLane(0),
    cowbell: emptyLane(null),
    bass: emptyLane(null),
    stab: emptyLane(null),
    chop: emptyLane(null),
  };
}

/**
 * Repeat a one-bar pattern across the song, with an optional fill in the last bar.
 * @param {number[]} bar - 16 steps.
 * @param {number[] | null} lastBar - Optional replacement for bar 4.
 * @returns {number[]}
 */
export function repeatBar(bar, lastBar = null) {
  const out = [];
  for (let b = 0; b < BARS; b++) {
    const src = b === BARS - 1 && lastBar ? lastBar : bar;
    out.push(...src);
  }
  return out;
}

/**
 * Hi-hat fill: turn the last half-bar into a 16th roll.
 * @param {number[]} bar
 * @returns {number[]}
 */
export function hatRoll(bar) {
  return bar.map((v, i) => (i >= 8 ? 1 : v));
}

/**
 * Generate kick, snare and hat lanes.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {{ kick: number[], snare: number[], hat: number[] }}
 */
export function generateDrums(style, rng) {
  const kickBar = pick(rng, style.kickPatterns);
  const snareBar = pick(rng, style.snarePatterns);
  const hatBar = pick(rng, style.hatPatterns);
  return {
    kick: repeatBar(kickBar),
    snare: repeatBar(snareBar),
    hat: repeatBar(hatBar, chance(rng, 0.7) ? hatRoll(hatBar) : null),
  };
}

/**
 * 808 bass: a note on every kick, following a bar-by-bar progression.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} kick
 * @param {() => number} rng
 * @returns {(BassEvent | null)[]}
 */
export function generateBass(style, kick, rng) {
  const progression = pick(rng, style.progressions);
  return kick.map((hit, step) => {
    if (!hit) return null;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const degree = progression[bar % progression.length];
    return {
      note: BASS_ROOT_MIDI + scaleDegree(style.scale, degree),
      glide: chance(rng, 0.3),
    };
  });
}

/**
 * Phonk cowbell: a one-bar melodic motif repeated, varied on bars 2 and 4.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateCowbell(style, rng) {
  const motif = [];
  for (let i = 0; i < STEPS_PER_BAR; i++) {
    const onBeat = i % 4 === 0;
    motif.push(
      chance(rng, onBeat ? 0.85 : 0.45) ? scaleDegree(style.scale, randInt(rng, -1, 4)) : null,
    );
  }
  const variant = motif.map((v) => (v === null || chance(rng, 0.7) ? v : v + 12));
  return [...motif, ...variant, ...motif, ...variant];
}

/**
 * Funk "warp brass" stabs: off-beat notes climbing through the scale.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateStabs(style, rng) {
  const base = 65; // F4
  const out = emptyLane(null);
  let degree = randInt(rng, 0, 2);
  for (let step = 0; step < SONG_STEPS; step++) {
    const pos = step % STEPS_PER_BAR;
    const offbeat = pos % 4 === 2;
    if (offbeat && chance(rng, 0.75)) {
      out[step] = base + scaleDegree(style.scale, degree);
      degree += pick(rng, [-1, 1, 1, 2]);
      if (degree > 7 || degree < -2) degree = randInt(rng, 0, 2);
    }
  }
  return out;
}

/**
 * Build a single chop event.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @param {number} slice
 * @returns {ChopEvent}
 */
function makeChop(style, rng, slice) {
  const stutter = chance(rng, style.stutterChance) ? pick(rng, [2, 2, 4]) : 1;
  return {
    slice,
    pitch: pick(rng, style.chopPitches),
    reverse: chance(rng, style.reverseChance),
    stutter,
    gain: 0.85 + rng() * 0.15,
  };
}

/**
 * Chopped-sample lane. Picks a small "hook" set of slices and follows
 * {@link SECTIONS}: a one-bar hook motif, a varied repeat, a vocal break that
 * plays the hook slices back in order on every eighth note (so the clip is
 * unmistakable), and a stutter-heavy pitch climb.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number} sliceCount
 * @param {() => number} rng
 * @returns {(ChopEvent | null)[]}
 */
export function generateChops(style, sliceCount, rng) {
  const out = emptyLane(null);
  if (sliceCount <= 0) return out;
  const hook = shuffle(
    rng,
    Array.from({ length: sliceCount }, (_, i) => i),
  ).slice(0, Math.min(4, sliceCount));

  // The downbeat always gets the first hook slice so the clip is recognisable.
  const motif = new Array(STEPS_PER_BAR).fill(null);
  motif[0] = { ...makeChop(style, rng, hook[0]), pitch: 0, reverse: false };
  for (const step of style.chopSteps) {
    if (step === 0 || !chance(rng, style.chopDensity)) continue;
    motif[step] = makeChop(style, rng, pick(rng, hook));
  }

  const varied = motif.map((ev) =>
    ev && chance(rng, 0.35)
      ? { ...ev, slice: pick(rng, hook), pitch: pick(rng, style.chopPitches) }
      : ev,
  );

  // Bar B: climb in pitch, double-time stutters.
  const climb = new Array(STEPS_PER_BAR).fill(null);
  const climbSlice = pick(rng, hook);
  for (let i = 0; i < STEPS_PER_BAR; i += 2) {
    climb[i] = {
      slice: i < 8 ? climbSlice : pick(rng, hook),
      pitch: Math.floor(i / 2) * (i < 8 ? 1 : 2),
      reverse: false,
      stutter: i >= 12 ? 4 : 2,
      gain: 0.9,
    };
  }

  // Vocal break: the hook read back in order, ending in stutters.
  const vocal = new Array(STEPS_PER_BAR).fill(null);
  const ordered = hook.slice().sort((a, b) => a - b);
  for (let i = 0; i < STEPS_PER_BAR; i += 2) {
    vocal[i] = {
      slice: ordered[(i / 2) % ordered.length],
      pitch: 0,
      reverse: false,
      stutter: i >= 12 ? 2 : 1,
      gain: 1,
    };
  }

  [motif, varied, vocal, climb].forEach((bar, b) => {
    bar.forEach((ev, i) => {
      out[b * STEPS_PER_BAR + i] = ev ? { ...ev } : null;
    });
  });
  return out;
}

/**
 * Strip the beat out of one bar, leaving only a downbeat kick, so the chops
 * are heard on their own. The 808 is removed too: a held, clipped 808 is as
 * loud as the full beat. Returns new lanes; the input is not mutated.
 * @param {Lanes} lanes
 * @param {number} bar
 * @returns {Lanes}
 */
export function applyVocalBreak(lanes, bar) {
  const from = bar * STEPS_PER_BAR;
  const to = from + STEPS_PER_BAR;
  const out = {};
  for (const [name, lane] of Object.entries(lanes)) {
    out[name] = lane.slice();
    if (name === 'chop') continue;
    out[name].fill(DRUM_LANES.includes(name) ? 0 : null, from, to);
  }
  out.kick[from] = 1;
  return out;
}

/**
 * Generate a complete song.
 * @param {{ style: string, sliceCount: number, seed: number, bpm?: number }} params
 * @returns {Song}
 */
export function generateSong({ style: styleId, sliceCount, seed, bpm }) {
  const style = getStyle(styleId);
  const rng = createRng(seed);
  const [lo, hi] = style.bpmRange;
  const songBpm = bpm ?? randInt(rng, lo, hi);

  if (style.id === 'original') {
    return {
      style: style.id,
      seed,
      bpm: songBpm,
      swing: 0,
      steps: SONG_STEPS,
      original: true,
      sliceCount,
      sections: [],
      lanes: emptyLanes(),
    };
  }

  const drums = generateDrums(style, rng);
  const built = {
    ...emptyLanes(),
    ...drums,
    bass: generateBass(style, drums.kick, rng),
    cowbell: style.cowbell ? generateCowbell(style, rng) : emptyLane(null),
    stab: style.stab ? generateStabs(style, rng) : emptyLane(null),
    chop: generateChops(style, sliceCount, rng),
  };
  // Only drop the beat when there is a clip to fill the gap.
  const lanes = sliceCount > 0 ? applyVocalBreak(built, BREAK_BAR) : built;

  return {
    style: style.id,
    seed,
    bpm: songBpm,
    swing: style.swing,
    steps: SONG_STEPS,
    original: false,
    sliceCount,
    sections: [...SECTIONS],
    lanes,
  };
}

/**
 * Return a copy of the song with one drum step toggled. Toggling the kick
 * also adds or removes the matching 808 note so bass follows the kick.
 * @param {Song} song
 * @param {string} lane - One of {@link DRUM_LANES}.
 * @param {number} step
 * @returns {Song}
 */
export function toggleDrumStep(song, lane, step) {
  if (!DRUM_LANES.includes(lane)) throw new RangeError(`Lane "${lane}" is not a drum lane`);
  if (step < 0 || step >= song.steps) throw new RangeError(`Step ${step} out of range`);
  const lanes = { ...song.lanes, [lane]: song.lanes[lane].slice() };
  lanes[lane][step] = lanes[lane][step] ? 0 : 1;

  if (lane === 'kick') {
    lanes.bass = song.lanes.bass.slice();
    if (lanes.kick[step]) {
      const prev = lanes.bass.slice(0, step).reverse().find(Boolean);
      lanes.bass[step] = { note: prev ? prev.note : BASS_ROOT_MIDI, glide: false };
    } else {
      lanes.bass[step] = null;
    }
  }
  return { ...song, lanes };
}

/**
 * Number of steps until the next bass note, next kick (if `kick` is given)
 * or song end; used for 808 length. Stopping at any kick keeps an 808 from
 * ringing through the vocal break, where the kick has no 808.
 * @param {(BassEvent | null)[]} bass
 * @param {number} step
 * @param {number[] | null} [kick=null]
 * @returns {number}
 */
export function stepsUntilNextBass(bass, step, kick = null) {
  for (let i = step + 1; i < bass.length; i++) {
    if (bass[i] || (kick && kick[i])) return i - step;
  }
  return bass.length - step;
}
