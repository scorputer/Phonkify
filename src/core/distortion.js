/**
 * Waveshaper transfer curves. Each returns a Float32Array suitable for
 * `WaveShaperNode.curve`, mapping input [-1, 1] across `samples` points.
 */

/**
 * Input value for index `i` of an `n`-point curve.
 * @param {number} i
 * @param {number} n
 * @returns {number}
 */
function inputAt(i, n) {
  return (i * 2) / (n - 1) - 1;
}

/**
 * Smooth tanh saturation, normalised so the output peaks at +/-1.
 * @param {number} drive - >= 0. 0 is (almost) clean.
 * @param {number} [samples=1024]
 * @returns {Float32Array}
 */
export function makeSoftClipCurve(drive, samples = 1024) {
  const k = 1 + Math.max(0, drive);
  const norm = Math.tanh(k);
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) curve[i] = Math.tanh(inputAt(i, samples) * k) / norm;
  return curve;
}

/**
 * Hard clipper: the "blown out" phonk/funk 808 sound. A blend of a linear
 * gain into a brick-wall clip with a little tanh to keep it from sounding thin.
 * @param {number} drive - >= 0. Typical range 0..40.
 * @param {number} [samples=1024]
 * @returns {Float32Array}
 */
export function makeHardClipCurve(drive, samples = 1024) {
  const gain = 1 + Math.max(0, drive);
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = inputAt(i, samples) * gain;
    const hard = Math.max(-1, Math.min(1, x));
    curve[i] = 0.8 * hard + 0.2 * Math.tanh(x);
  }
  return curve;
}

/**
 * Bitcrush quantiser (amplitude only).
 * @param {number} bits - 1..16.
 * @param {number} [samples=1024]
 * @returns {Float32Array}
 */
export function makeBitcrushCurve(bits, samples = 1024) {
  const levels = Math.pow(2, Math.max(1, Math.min(16, Math.round(bits))) - 1);
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) curve[i] = Math.round(inputAt(i, samples) * levels) / levels;
  return curve;
}

/**
 * Output safety curve: unity gain below `knee`, then a smooth tanh knee that
 * never exceeds `ceiling`. WaveShaper clamps inputs beyond +/-1 to the curve
 * ends, so overshoot from the limiter is caught too.
 * @param {number} [ceiling=0.98]
 * @param {number} [knee=0.85]
 * @param {number} [samples=2048]
 * @returns {Float32Array}
 */
export function makeSafetyCurve(ceiling = 0.98, knee = 0.85, samples = 2048) {
  const range = ceiling - knee;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = inputAt(i, samples);
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + range * Math.tanh((a - knee) / range);
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}
