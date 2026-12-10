/**
 * Microphone recording and file decoding.
 */

/** Longest recording allowed, in seconds. */
export const MAX_RECORD_SECONDS = 15;

/**
 * Start recording from the microphone.
 * @param {{ mediaDevices?: MediaDevices, Recorder?: typeof MediaRecorder, maxSeconds?: number }} [deps]
 * @returns {Promise<{ stop: () => Promise<Blob>, done: Promise<Blob> }>}
 *   `stop()` ends the recording early; `done` resolves when it ends for any reason.
 */
export async function startRecording(deps = {}) {
  const mediaDevices = deps.mediaDevices ?? globalThis.navigator?.mediaDevices;
  const Recorder = deps.Recorder ?? globalThis.MediaRecorder;
  if (!mediaDevices?.getUserMedia || !Recorder) {
    throw new Error('Recording is not supported in this browser.');
  }
  const stream = await mediaDevices.getUserMedia({ audio: true });
  const recorder = new Recorder(stream);
  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const done = new Promise((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
    };
  });
  recorder.start();
  const limit = setTimeout(
    () => {
      if (recorder.state !== 'inactive') recorder.stop();
    },
    (deps.maxSeconds ?? MAX_RECORD_SECONDS) * 1000,
  );

  return {
    done,
    stop() {
      clearTimeout(limit);
      if (recorder.state !== 'inactive') recorder.stop();
      return done;
    },
  };
}

/**
 * Decode an encoded audio file (Blob/File) into an AudioBuffer.
 * @param {BaseAudioContext} ctx
 * @param {Blob} blob
 * @returns {Promise<AudioBuffer>}
 */
export async function decodeBlob(ctx, blob) {
  const data = await blob.arrayBuffer();
  return ctx.decodeAudioData(data);
}
