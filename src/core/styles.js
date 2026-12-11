/**
 * Style (genre) definitions: Original, Phonk, Funk, Polka, House, Country, Death metal,
 * Trance, K-pop and Jazz.
 *
 * Drum patterns are one bar of 16 sixteenth-note steps (1 = hit, 0 = rest).
 *
 * Styles describe themselves, so the rest of the app never names one: the
 * beat-code letter (`codeLetter`, unique, never reused), whether the snare is
 * played as a clap (`clapSnare`) and so on. Adding a genre means adding an
 * entry here (plus voice weights in voices.js) and listing it in a skin.
 */
import {
  DORIAN,
  HARMONIC_MINOR,
  MAJOR_SCALE,
  MINOR_SCALE,
  PHRYGIAN,
  PHRYGIAN_DOMINANT,
} from './music.js';

/**
 * @typedef {'original' | 'phonk' | 'funk' | 'polka' | 'house' | 'country' | 'deathmetal'
 *   | 'trance' | 'kpop' | 'jazz'} StyleId
 */

export const STEPS_PER_BAR = 16;
export const BARS = 4;
export const SONG_STEPS = STEPS_PER_BAR * BARS;

/** The clip as recorded: no beat, no beat code. */
export const ORIGINAL_STYLE = 'original';

/** F1: the root of the 808 bass line. */
export const BASS_ROOT_MIDI = 29;

/** F4: the root of the melody lane. */
export const MELODY_ROOT_MIDI = 65;

export const STYLES = Object.freeze({
  original: Object.freeze({
    id: 'original',
    label: 'Original',
    description: 'The clip as recorded, no beat.',
    bpmRange: [120, 120],
  }),
  phonk: Object.freeze({
    id: 'phonk',
    label: 'Phonk',
    codeLetter: 'P',
    description: 'Drift phonk: busy 16th-note melody, sliding bass, chopped and pitched hook.',
    bpmRange: [130, 150],
    swing: 0.12,
    scale: MINOR_SCALE,
    // Bass scale degrees, one per bar.
    progressions: [
      [0, 0, 5, 4],
      [0, 5, 3, 4],
      [0, -2, 0, 4],
    ],
    kickPatterns: [
      [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    ],
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    ],
    hatPatterns: [
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1],
    ],
    // Chance of each melody rhythm: a busy 16th-note motif or off-beat stabs.
    melodyPatterns: { motif: 0.75, offbeat: 0.25 },
    chopSteps: [0, 3, 6, 8, 10, 12, 14],
    chopDensity: 0.65,
    chopPitches: [0, 0, 0, -12, 12, 7, -5, 5],
    stutterChance: 0.25,
    reverseChance: 0.12,
  }),
  funk: Object.freeze({
    id: 'funk',
    label: 'Funk',
    codeLetter: 'F',
    clapSnare: true,
    description: 'Brazilian funk: tresillo kick, blown-out bass, off-beat stabs, stutter chops.',
    bpmRange: [128, 135],
    swing: 0.04,
    scale: PHRYGIAN_DOMINANT,
    progressions: [
      [0, 0, 1, 0],
      [0, 1, 0, -3],
      [0, 0, 3, 1],
    ],
    kickPatterns: [
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
    ],
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
    ],
    hatPatterns: [
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
    ],
    melodyPatterns: { motif: 0.25, offbeat: 0.75 },
    chopSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    chopDensity: 0.7,
    chopPitches: [0, 0, 12, 5, 7, -12, 3],
    stutterChance: 0.45,
    reverseChance: 0.1,
  }),
  polka: Object.freeze({
    id: 'polka',
    label: 'Polka',
    // K for polKa: P is Phonk's.
    codeLetter: 'K',
    description:
      'Polka phonk: tuba oom on 1 and 3, accordion pah on 2 and 4 with a pickup, 808 boom on the 1.',
    bpmRange: [125, 140],
    swing: 0,
    scale: HARMONIC_MINOR,
    // i-iv-V-i and friends; the raised 7th makes the V pull home.
    progressions: [
      [0, 3, 4, 0],
      [0, 0, 3, 4],
      [0, 4, 0, 4],
    ],
    // The "oom": kick and tuba on beats 1 and 3.
    kickPatterns: [[1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]],
    // The tuba plays the bar's root on 1 and its fifth on 3 (scale steps).
    bassStepDegrees: Object.freeze({ 8: 4 }),
    // Tuba notes are short "oom"s; no slides.
    glideChance: 0,
    // A blown-out 808 boom joins the kick on beat 1 of each bar.
    boomOnOne: true,
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    ],
    hatPatterns: [
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    ],
    // The "pah": accordion chords on 2 and 4 and a pickup on the and of 4.
    melodyPatterns: { oompah: 1 },
    chopSteps: [0, 4, 8, 12, 14],
    chopDensity: 0.6,
    chopPitches: [0, 0, 12, -12, 7, 5],
    stutterChance: 0.3,
    reverseChance: 0.1,
  }),
  house: Object.freeze({
    id: 'house',
    label: 'House',
    codeLetter: 'H',
    clapSnare: true,
    description:
      'House: four-on-the-floor kick, offbeat bass and hats, piano chord stabs, chopped vocal hooks.',
    bpmRange: [120, 126],
    swing: 0.06,
    scale: DORIAN,
    progressions: [
      [0, 0, 3, 3],
      [0, 5, 3, 4],
      [0, 3, 5, 4],
    ],
    kickPatterns: [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]],
    // The bass is on the offbeats, between the kicks, not on them.
    bassPattern: Object.freeze([0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]),
    // Root, then up an octave: the bouncing house bass.
    bassStepDegrees: Object.freeze({ 6: 7, 14: 7 }),
    glideChance: 0.15,
    snarePatterns: [[0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]],
    hatPatterns: [
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1],
    ],
    // Piano (or FM) chord stabs in a repeating one-bar rhythm.
    melodyPatterns: { stab: 1 },
    chopSteps: [0, 2, 6, 8, 10, 14],
    chopDensity: 0.6,
    chopPitches: [0, 0, 0, 12, 7, -5],
    stutterChance: 0.35,
    reverseChance: 0.08,
  }),
  country: Object.freeze({
    id: 'country',
    label: 'Country',
    codeLetter: 'C',
    description:
      'Country: boom-chick bass on 1 and 3, brush snare on 2 and 4, banjo and guitar rolls, harmonica.',
    bpmRange: [100, 118],
    // A light shuffle.
    swing: 0.1,
    scale: MAJOR_SCALE,
    // I-IV-V-I and friends.
    progressions: [
      [0, 3, 4, 0],
      [0, 0, 3, 4],
      [0, 4, 3, 0],
      [0, 3, 0, 4],
    ],
    // The "boom": kick and bass on 1 and 3, sometimes a walk-up on the and of 4.
    kickPatterns: [
      [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    ],
    // Root on 1, fifth on 3, the third on the walk-up (scale steps).
    bassStepDegrees: Object.freeze({ 8: 4, 14: 2 }),
    glideChance: 0,
    // Recorded club kit with a brush snare (see core/drumkits.js).
    drumKit: 'country',
    // The "chick": a brush snare on 2 and 4.
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    ],
    // Eighths, or the busy train beat.
    hatPatterns: [
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
    // Banjo-style rolls through each bar's chord.
    melodyPatterns: { roll: 3, motif: 1 },
    chopSteps: [0, 4, 8, 12],
    chopDensity: 0.5,
    chopPitches: [0, 0, 0, 12, -12, 7],
    stutterChance: 0.2,
    reverseChance: 0.05,
  }),
  deathmetal: Object.freeze({
    id: 'deathmetal',
    label: 'Death metal',
    codeLetter: 'D',
    description:
      'Death metal: double-kick or blast beats, chugging power-chord riffs, a growled-down vocal.',
    bpmRange: [140, 180],
    swing: 0,
    scale: PHRYGIAN,
    // Root, flat 2nd, flat 6th and 5th: the dark moves.
    progressions: [
      [0, 0, 1, 0],
      [0, 5, 1, 0],
      [0, 0, 5, 4],
      [0, 1, 0, 5],
    ],
    // Double kick, gallop, or the eighths of a blast beat.
    kickPatterns: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    ],
    // A short, clicky kick that stays clear at sixteenths.
    clickKick: true,
    // Recorded snare and tight hat; the click kick stays synthesised.
    drumKit: 'metal',
    // Eighth-note bass on the bar's root, under the riff, not on every kick.
    bassPattern: Object.freeze([1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]),
    glideChance: 0,
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    ],
    hatPatterns: [
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    ],
    // Low chugging riffs; the guitar voice adds the power chord's fifth.
    melodyPatterns: { riff: 1 },
    chopSteps: [0, 4, 8, 12, 14],
    chopDensity: 0.5,
    // Pitched down for a growl.
    chopPitches: [0, -12, -12, -7, -5, 0],
    stutterChance: 0.4,
    reverseChance: 0.15,
  }),
  trance: Object.freeze({
    id: 'trance',
    label: 'Trance',
    codeLetter: 'T',
    clapSnare: true,
    description:
      'Trance: four-on-the-floor kick, rolling offbeat bass, supersaw arpeggios through minor chords.',
    bpmRange: [134, 142],
    swing: 0,
    scale: MINOR_SCALE,
    // i-VI-III-VII and friends: the epic minor loops.
    progressions: [
      [0, 5, 2, 6],
      [0, 5, 3, 6],
      [0, 3, 5, 4],
      [0, 6, 5, 6],
    ],
    kickPatterns: [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]],
    // The rolling bass: three sixteenths after each kick, never on it.
    bassPattern: Object.freeze([0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1]),
    glideChance: 0,
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    ],
    hatPatterns: [
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1],
    ],
    // Sixteenth-note arpeggios through each bar's chord, sometimes a lead motif.
    melodyPatterns: { arp: 3, motif: 1 },
    chopSteps: [0, 4, 8, 12],
    chopDensity: 0.45,
    chopPitches: [0, 0, 12, 7, -5, 0],
    stutterChance: 0.4,
    reverseChance: 0.15,
  }),
  kpop: Object.freeze({
    id: 'kpop',
    label: 'K-pop',
    // K is Polka's; S for Seoul.
    codeLetter: 'S',
    clapSnare: true,
    description:
      'K-pop: dance-pop or trap beats, sliding 808, catchy whistle and synth hooks over the pop chords.',
    bpmRange: [112, 128],
    swing: 0.04,
    scale: MAJOR_SCALE,
    // vi-IV-I-V, I-V-vi-IV, the "royal road" IV-V-iii-vi, and vi-IV-V-I.
    progressions: [
      [5, 3, 0, 4],
      [0, 4, 5, 3],
      [3, 4, 2, 5],
      [5, 3, 4, 0],
    ],
    // Four on the floor, a dancehall tresillo, or a half-time hip-hop kick.
    kickPatterns: [
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0],
    ],
    glideChance: 0.2,
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    ],
    hatPatterns: [
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
    // Call-and-response hooks, piano stabs or a busy synth motif.
    melodyPatterns: { hook: 3, stab: 1, motif: 1 },
    chopSteps: [0, 4, 6, 8, 12, 14],
    chopDensity: 0.55,
    chopPitches: [0, 0, 12, 7, 5, -12],
    stutterChance: 0.35,
    reverseChance: 0.1,
  }),
  jazz: Object.freeze({
    id: 'jazz',
    label: 'Jazz',
    codeLetter: 'J',
    description:
      'Jazz: swung ride and brushes, walking upright bass, piano or vibes comping and tenor sax lines over ii-V-I.',
    bpmRange: [112, 168],
    // Swung eighths, a little lighter than full triplets.
    swing: 0.8,
    swingEighths: true,
    scale: MAJOR_SCALE,
    // ii-V-I, I-vi-ii-V and iii-vi-ii-V turnarounds.
    progressions: [
      [1, 4, 0, 0],
      [0, 5, 1, 4],
      [2, 5, 1, 4],
      [1, 4, 0, 5],
    ],
    // A feathered kick on every beat, too soft to pump the mix.
    kickPatterns: [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]],
    duck: false,
    // Quarter notes walking through each chord to the next (see generateBass).
    walkingBass: true,
    glideChance: 0,
    // Brushes on 2 and 4, sometimes a comp on the and of 4.
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    ],
    // The ride's "spang-a-lang", played on the hat lane by the jazz kit; no rolls.
    hatPatterns: [[1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0]],
    noHatRoll: true,
    drumKit: 'jazz',
    // Rootless seventh-chord comping, or a swung eighth-note line.
    melodyPatterns: { comp: 2, line: 2 },
    chopSteps: [0, 4, 8, 12],
    chopDensity: 0.4,
    chopPitches: [0, 0, 7, 12, -5, 5],
    stutterChance: 0.15,
    reverseChance: 0.05,
  }),
});

/** @type {StyleId[]} */
export const STYLE_IDS = Object.freeze(Object.keys(STYLES));

/**
 * Look up a style, throwing on unknown ids.
 * @param {string} id
 * @returns {(typeof STYLES)[keyof typeof STYLES]}
 */
export function getStyle(id) {
  const style = STYLES[id];
  if (!style) throw new RangeError(`Unknown style "${id}"`);
  return style;
}
