/**
 * Recorded drum kits, the audio part: play a kit's recording for a hit, or
 * report that it could not so the caller plays the synth drum instead.
 */
import { drumHit } from '../core/drumkits.js';
import { playSampleNote } from './samplebank.js';

/**
 * Play a drum hit from a recorded kit.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} time
 * @param {import('./samplebank.js').SampleBank | undefined} bank
 * @param {string | null | undefined} kitId - The style's `drumKit`.
 * @param {string} drum - kick, snare or hat.
 * @param {number} step - Sixteenth step in the bar (accents on the beat).
 * @param {number} vol - The synth drum's level.
 * @returns {boolean} Whether a recording played; false when there is no kit,
 *   the kit leaves this drum to the synth, or the file is not loaded yet.
 */
export function playDrumHit(ctx, dest, time, bank, kitId, drum, step, vol) {
  const hit = drumHit(kitId, drum, step);
  const buffer = hit && bank?.buffers.get(hit.url);
  if (!buffer) return false;
  playSampleNote(ctx, dest, time, buffer, { duration: buffer.duration, vol: vol * hit.gain });
  return true;
}
