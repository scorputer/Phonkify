/**
 * Schedules the clip-and-hit part of the intro planned by core/intro.js: the
 * clean play, the loud hit, the second play with its tape-stop warp, and the
 * riser under the creep-in. The creep-in beat itself is scheduled step by step
 * by the transport (or the offline render), muffled with muffleBeat.
 */
import { playRiser } from './instruments.js';
import { playWhole } from './sampler.js';
import { playMelody, playBass } from './voices.js';

/**
 * Schedule the intro.
 * @param {BaseAudioContext} ctx
 * @param {ReturnType<import('./graph.js').createGraph>} g
 * @param {number} time - When the intro starts.
 * @param {import('../core/intro.js').IntroPlan} plan
 * @param {{ source: AudioBuffer, gain?: number }} res
 * @returns {{ stop: () => void }} Silences the intro early (e.g. when the user hits Stop).
 */
export function scheduleIntro(ctx, g, time, plan, res) {
  const level = res.gain ?? 1;
  // Everything the intro schedules ahead goes through gates Stop can close.
  const clipGate = ctx.createGain();
  clipGate.connect(g.masterGain);
  const riserGate = ctx.createGain();
  riserGate.connect(g.chopBus);
  const hitGate = ctx.createGain();
  hitGate.connect(plan.hit.lane === 'bass' ? g.bassBus : g.melodyBus);

  // 1. The clip, clean.
  const first = playWhole(ctx, clipGate, time, res.source, level);

  // 2. One loud hit from the coming beat, through the beat's own bus.
  const hitAt = time + plan.hit.time;
  const params = { note: plan.hit.note, duration: plan.hit.duration, vol: plan.hit.vol };
  if (plan.hit.lane === 'bass') playBass(ctx, hitGate, hitAt, plan.hit.voice, params);
  else playMelody(ctx, hitGate, hitAt, plan.hit.voice, params);

  // 3. The clip again, tape-stopping (the "warp") into the drop.
  const second = playWhole(ctx, clipGate, time + plan.secondPlay, res.source, level);
  const warpAt = time + plan.warpTime;
  const warpEnd = warpAt + plan.tapeStopDuration;
  second.src.playbackRate.setValueAtTime(1, warpAt);
  second.src.playbackRate.linearRampToValueAtTime(plan.tapeStopRate, warpEnd);
  second.amp.gain.setValueAtTime(level, warpAt);
  second.amp.gain.linearRampToValueAtTime(0, warpEnd);
  second.src.stop(warpEnd + 0.02);

  // 4. A noise riser under the creep-in.
  playRiser(ctx, riserGate, g.noiseBuffer, time + plan.riserStart, {
    duration: plan.beatStart - plan.riserStart,
  });

  return {
    stop() {
      for (const gate of [clipGate, riserGate, hitGate]) {
        gate.gain.cancelScheduledValues(ctx.currentTime);
        gate.gain.setValueAtTime(0, ctx.currentTime);
      }
      for (const { src } of [first, second]) {
        try {
          src.stop();
        } catch {
          // Already stopped.
        }
      }
    },
  };
}
