/**
 * Minimal Web Audio fake for unit tests. Records node creation, connections,
 * start/stop calls and AudioParam automation so tests can assert on them.
 */

export class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.events = [];
  }
  setValueAtTime(v, t) {
    this.events.push(['set', v, t]);
    return this;
  }
  linearRampToValueAtTime(v, t) {
    this.events.push(['linear', v, t]);
    return this;
  }
  exponentialRampToValueAtTime(v, t) {
    if (v <= 0) throw new RangeError('exponential ramp target must be > 0');
    this.events.push(['exp', v, t]);
    return this;
  }
  setTargetAtTime(v, t, c) {
    this.events.push(['target', v, t, c]);
    return this;
  }
  cancelScheduledValues(t) {
    this.events.push(['cancel', t]);
    return this;
  }
}

export class FakeNode {
  constructor(ctx, kind) {
    this.ctx = ctx;
    this.kind = kind;
    this.outputs = [];
    this.started = [];
    this.stopped = [];
  }
  connect(dest) {
    this.outputs.push(dest);
    return dest;
  }
  disconnect() {
    this.outputs = [];
  }
  start(t = 0) {
    this.started.push(t);
  }
  stop(t = 0) {
    this.stopped.push(t);
  }
}

export class FakeBuffer {
  constructor(numberOfChannels, length, sampleRate) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  getChannelData(ch) {
    return this.channels[ch];
  }
}

/**
 * Build a fake buffer filled from arrays.
 * @param {Float32Array[]} channels
 * @param {number} sampleRate
 */
export function bufferFrom(channels, sampleRate = 8000) {
  const b = new FakeBuffer(channels.length, channels[0].length, sampleRate);
  channels.forEach((c, i) => b.channels[i].set(c));
  return b;
}

export class FakeAudioContext {
  constructor(sampleRate = 8000) {
    this.sampleRate = sampleRate;
    this.currentTime = 0;
    this.destination = new FakeNode(this, 'destination');
    this.nodes = [];
  }
  track(node) {
    this.nodes.push(node);
    return node;
  }
  createGain() {
    const n = new FakeNode(this, 'gain');
    n.gain = new FakeParam(1);
    return this.track(n);
  }
  createOscillator() {
    const n = new FakeNode(this, 'oscillator');
    n.type = 'sine';
    n.frequency = new FakeParam(440);
    n.detune = new FakeParam(0);
    return this.track(n);
  }
  createBiquadFilter() {
    const n = new FakeNode(this, 'biquad');
    n.type = 'lowpass';
    n.frequency = new FakeParam(350);
    n.Q = new FakeParam(1);
    n.gain = new FakeParam(0);
    return this.track(n);
  }
  createWaveShaper() {
    const n = new FakeNode(this, 'waveshaper');
    n.curve = null;
    n.oversample = 'none';
    return this.track(n);
  }
  createDynamicsCompressor() {
    const n = new FakeNode(this, 'compressor');
    for (const p of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[p] = new FakeParam(0);
    return this.track(n);
  }
  createAnalyser() {
    const n = new FakeNode(this, 'analyser');
    n.fftSize = 2048;
    return this.track(n);
  }
  createBufferSource() {
    const n = new FakeNode(this, 'bufferSource');
    n.buffer = null;
    n.playbackRate = new FakeParam(1);
    return this.track(n);
  }
  createBuffer(channels, length, sampleRate) {
    return new FakeBuffer(channels, length, sampleRate);
  }
  /** "Decodes" any non-empty data into a mono buffer one sample per byte long. */
  async decodeAudioData(data) {
    if (!data || data.byteLength === 0) throw new Error('Unable to decode audio data');
    return new FakeBuffer(1, data.byteLength, this.sampleRate);
  }
  /** Nodes of a given kind. */
  ofKind(kind) {
    return this.nodes.filter((n) => n.kind === kind);
  }
}

/** Fake OfflineAudioContext constructor compatible with render.js. */
export class FakeOfflineContext extends FakeAudioContext {
  constructor(channels, length, sampleRate) {
    super(sampleRate);
    this.renderChannels = channels;
    this.renderLength = length;
    FakeOfflineContext.last = this;
  }
  async startRendering() {
    const b = new FakeBuffer(this.renderChannels, this.renderLength, this.sampleRate);
    b.channels[0][0] = 0.5;
    return b;
  }
}
