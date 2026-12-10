/**
 * Procedurally generated demo clip so the app makes sound before the user
 * loads or records anything. It is a crude formant-synthesised "voice"
 * singing a few syllables, which gives the slicer clear onsets to find.
 */

/** Vowel formants (F1, F2) in Hz. */
export const VOWELS = Object.freeze({
  a: [800, 1200],
  e: [400, 2000],
  i: [300, 2300],
  o: [450, 800],
  u: [325, 700],
});

/**
 * Default syllables: [vowel, pitch Hz, duration s, gap s].
 * @type {ReadonlyArray<[keyof typeof VOWELS, number, number, number]>}
 */
export const DEMO_SYLLABLES = Object.freeze([
  ['a', 196, 0.22, 0.06],
  ['o', 220, 0.18, 0.05],
  ['e', 262, 0.2, 0.12],
  ['a', 196, 0.16, 0.04],
  ['u', 175, 0.3, 0.1],
  ['i', 294, 0.14, 0.05],
  ['a', 247, 0.32, 0.1],
]);

/**
 * Two-pole resonant band-pass filter applied in place.
 * @param {Float32Array} input
 * @param {number} freq - Centre frequency Hz.
 * @param {number} bandwidth - Hz.
 * @param {number} sampleRate
 * @returns {Float32Array} New filtered array.
 */
export function resonator(input, freq, bandwidth, sampleRate) {
  const r = Math.exp((-Math.PI * bandwidth) / sampleRate);
  const a1 = 2 * r * Math.cos((2 * Math.PI * freq) / sampleRate);
  const a2 = -r * r;
  const gain = 1 - r;
  const out = new Float32Array(input.length);
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const y = gain * input[i] + a1 * y1 + a2 * y2;
    out[i] = y;
    y2 = y1;
    y1 = y;
  }
  return out;
}

/**
 * Render one syllable.
 * @param {keyof typeof VOWELS} vowel
 * @param {number} pitch - Hz.
 * @param {number} duration - Seconds.
 * @param {number} sampleRate
 * @returns {Float32Array}
 */
export function renderSyllable(vowel, pitch, duration, sampleRate) {
  const [f1, f2] = VOWELS[vowel] ?? VOWELS.a;
  const n = Math.max(1, Math.round(duration * sampleRate));
  const source = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const vibrato = 1 + 0.01 * Math.sin((2 * Math.PI * 5.5 * i) / sampleRate);
    phase += (pitch * vibrato) / sampleRate;
    source[i] = 2 * (phase % 1) - 1; // sawtooth "glottal" source
  }
  const a = resonator(source, f1, 90, sampleRate);
  const b = resonator(source, f2, 120, sampleRate);
  const out = new Float32Array(n);
  const attack = Math.min(n, Math.round(0.01 * sampleRate));
  const release = Math.min(n, Math.round(0.05 * sampleRate));
  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < attack) env = i / attack;
    else if (i > n - release) env = (n - i) / release;
    out[i] = (a[i] + 0.6 * b[i]) * env;
  }
  return out;
}

/**
 * Generate the demo clip, peak-normalised to 0.9.
 * @param {number} sampleRate
 * @param {typeof DEMO_SYLLABLES} [syllables=DEMO_SYLLABLES]
 * @returns {Float32Array}
 */
export function generateDemoClip(sampleRate, syllables = DEMO_SYLLABLES) {
  const lead = Math.round(0.05 * sampleRate);
  const parts = syllables.map(([v, p, d, g]) => ({
    audio: renderSyllable(v, p, d, sampleRate),
    gap: Math.round(g * sampleRate),
  }));
  const total = lead + parts.reduce((sum, p) => sum + p.audio.length + p.gap, 0);
  const out = new Float32Array(total);
  let offset = lead;
  for (const p of parts) {
    out.set(p.audio, offset);
    offset += p.audio.length + p.gap;
  }
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * 0.9;
  return out;
}
