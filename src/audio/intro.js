/**
 * Schedules the "Original → warp → drop" intro planned by core/intro.js.
 */
import { playRiser } from './instruments.js';
import { playChop, playWhole } from './sampler.js';

/**
 * Schedule the intro.
 * @param {BaseAudioContext} ctx
 * @param {ReturnType<import('./graph.js').createGraph>} g
 * @param {number} time - When the intro starts.
 * @param {import('../core/intro.js').IntroPlan} plan
 * @param {{ source: AudioBuffer, sliceBuffers: any[], gain?: number }} res
 * @returns {{ stop: () => void }} Silences the intro early (e.g. when the user hits Stop).
 */
export function scheduleIntro(ctx, g, time, plan, res) {
  // Stutters and riser share one gain so Stop can silence what is already scheduled.
  const introBus = ctx.createGain();
  introBus.connect(g.chopBus);

  // 1. The clip plays clean, then the tape slows and fades: the "warp".
  const { src, amp } = playWhole(ctx, g.masterGain, time, res.source, res.gain ?? 1);
  const warpAt = time + plan.warpTime;
  const warpEnd = warpAt + plan.tapeStopDuration;
  src.playbackRate.setValueAtTime(1, warpAt);
  src.playbackRate.linearRampToValueAtTime(plan.tapeStopRate, warpEnd);
  amp.gain.setValueAtTime(res.gain ?? 1, warpAt);
  amp.gain.linearRampToValueAtTime(0, warpEnd);
  src.stop(warpEnd + 0.02);

  // 2. The last syllable stutters down in pitch into the drop.
  const span = plan.stutters.length > 1 ? plan.stutters[1].time - plan.stutters[0].time : 0.1;
  for (const s of plan.stutters) {
    playChop(
      ctx,
      introBus,
      time + s.time,
      res.sliceBuffers,
      { slice: plan.lastSlice, pitch: s.pitch, reverse: false, stutter: 1, gain: 1 },
      span * 0.9,
    );
  }

  // 3. A noise riser under the warp and stutters.
  playRiser(ctx, introBus, g.noiseBuffer, time + plan.riserStart, {
    duration: plan.beatStart - plan.riserStart,
  });

  return {
    stop() {
      introBus.gain.cancelScheduledValues(ctx.currentTime);
      introBus.gain.setValueAtTime(0, ctx.currentTime);
      try {
        src.stop();
      } catch {
        // Already stopped.
      }
    },
  };
}
