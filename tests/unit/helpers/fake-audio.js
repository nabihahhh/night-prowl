// A minimal fake Web Audio API for Node unit tests. It records what the audio
// module creates and schedules; it makes no sound.

class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.calls = [];
  }
  setValueAtTime(v, t) { this.calls.push(['set', v, t]); this.value = v; return this; }
  linearRampToValueAtTime(v, t) { this.calls.push(['linear', v, t]); return this; }
  exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); return this; }
  cancelScheduledValues(t) { this.calls.push(['cancel', t]); return this; }
}

class FakeNode {
  constructor(ctx, kind) {
    this.ctx = ctx;
    this.kind = kind;
    this.connections = [];
    ctx.created.push(this);
  }
  connect(dest) { this.connections.push(dest); return dest; }
  disconnect() { this.connections = []; this.disconnected = true; }
}

class FakeSource extends FakeNode {
  start(t = 0) { this.startTime = t; }
  stop(t = 0) { this.stopTime = t; }
}

export class FakeAudioContext {
  constructor() {
    this.created = [];
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.destination = { kind: 'destination' };
    this.resumed = false;
  }
  createGain() { const n = new FakeNode(this, 'gain'); n.gain = new FakeParam(1); return n; }
  createOscillator() {
    const n = new FakeSource(this, 'oscillator');
    n.type = 'sine';
    n.frequency = new FakeParam(440);
    return n;
  }
  createBufferSource() { const n = new FakeSource(this, 'bufferSource'); n.buffer = null; n.loop = false; return n; }
  createBiquadFilter() {
    const n = new FakeNode(this, 'biquad');
    n.type = 'lowpass';
    n.frequency = new FakeParam(350);
    n.Q = new FakeParam(1);
    return n;
  }
  createBuffer(channels, length, rate) {
    const data = new Float32Array(length);
    return { numberOfChannels: channels, length, sampleRate: rate, getChannelData: () => data };
  }
  resume() { this.resumed = true; return Promise.resolve(); }
  /** Nodes of one kind created so far. */
  nodes(kind) { return this.created.filter((n) => n.kind === kind); }
}

/** A manual timer pair for the music scheduler. */
export function fakeTimers() {
  const timers = new Map();
  let id = 0;
  return {
    setInterval: (fn, ms) => { timers.set(++id, { fn, ms }); return id; },
    clearInterval: (i) => { timers.delete(i); },
    tick: () => { for (const { fn } of timers.values()) fn(); },
    count: () => timers.size,
  };
}
