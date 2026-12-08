// HypeHost audio engine
// pads -> bus input -> duck -> fader -> mute -> master -> [patch] -> output channels
//
// Multi-channel output: the AudioContext's destination is opened with every
// channel the selected interface offers (X32 USB = 32, Scarlett 4i4 = 4, ...).
// Each bus is patched to a stereo pair or a mono channel through a ChannelMerger.

export const FADER_TABLE = [[0, -Infinity], [0.0625, -60], [0.25, -30], [0.5, -10], [0.75, 0], [1, 10]];

export function posToDb(pos) {
  if (pos <= 0) return -Infinity;
  for (let i = 1; i < FADER_TABLE.length; i++) {
    const [p1, d1] = FADER_TABLE[i - 1], [p2, d2] = FADER_TABLE[i];
    if (pos <= p2) {
      if (d1 === -Infinity) return -90 + (pos / p2) * (d2 + 90);
      return d1 + ((pos - p1) / (p2 - p1)) * (d2 - d1);
    }
  }
  return 10;
}
export const dbToGain = (db) => (db === -Infinity || db <= -89 ? 0 : Math.pow(10, db / 20));

export class Engine extends EventTarget {
  constructor() {
    super();
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.buses = {};
    this.voices = new Set();
    this.duck = { on: true, db: -12, attack: 0.08, release: 0.6 };
    this.duckCount = 0;
    this.exclusiveMusic = true;
    this.master = { pos: 0.75, mute: false };
    this.deviceId = '';
    this.channels = 2;
    this.merger = null;
    // iPad / iPhone: play even with the ring/silent switch on
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
  }

  get canPickDevice() { return typeof this.ctx.setSinkId === 'function'; }

  resume() { return this.ctx.state !== 'running' ? this.ctx.resume() : Promise.resolve(); }

  // ------------------------------------------------------------------ buses
  addBus({ id, name, color, ducked = false, ducks = false }) {
    const c = this.ctx;
    const b = {
      id, name, color, ducked, ducks, pos: 0.75, mute: false, solo: false,
      patch: { start: 0, fmt: 'stereo' },
      input: c.createGain(), duckG: c.createGain(), fader: c.createGain(), muteG: c.createGain(), masterG: c.createGain(),
      splitter: c.createChannelSplitter(2), mono: c.createGain(),
      meterSplit: c.createChannelSplitter(2), meters: [c.createAnalyser(), c.createAnalyser()],
    };
    b.mono.channelCount = 1; b.mono.channelCountMode = 'explicit'; b.mono.channelInterpretation = 'speakers';
    b.input.connect(b.duckG); b.duckG.connect(b.fader); b.fader.connect(b.muteG); b.muteG.connect(b.masterG);
    b.masterG.connect(b.meterSplit);
    b.meters.forEach((a, i) => { a.fftSize = 512; b.meterSplit.connect(a, i); });
    b.masterG.connect(this.masterTap());
    this.buses[id] = b;
    this.applyGains();
    return b;
  }

  // a silent sum of every bus, used only for the master meter
  masterTap() {
    if (!this._tap) {
      const c = this.ctx;
      this._tap = c.createGain();
      const sp = c.createChannelSplitter(2);
      this.masterMeters = [c.createAnalyser(), c.createAnalyser()];
      this._tap.connect(sp);
      this.masterMeters.forEach((a, i) => { a.fftSize = 512; sp.connect(a, i); });
      // keep analysers pulled on every browser without making sound
      const sink = c.createGain(); sink.gain.value = 0;
      this.masterMeters.forEach((a) => a.connect(sink));
      this.buses && Object.values(this.buses).forEach((b) => b.meters.forEach((a) => a.connect(sink)));
      sink.connect(c.destination);
      this._sink = sink;
    }
    return this._tap;
  }

  setFader(id, pos) {
    if (id === 'master') this.master.pos = pos; else this.buses[id].pos = pos;
    this.applyGains();
  }
  setMute(id, on) {
    if (id === 'master') this.master.mute = on; else this.buses[id].mute = on;
    this.applyGains();
  }
  setSolo(id, on) { this.buses[id].solo = on; this.applyGains(); }

  applyGains() {
    const t = this.ctx.currentTime;
    const anySolo = Object.values(this.buses).some((b) => b.solo);
    const mg = this.master.mute ? 0 : dbToGain(posToDb(this.master.pos));
    for (const b of Object.values(this.buses)) {
      b.fader.gain.setTargetAtTime(dbToGain(posToDb(b.pos)), t, 0.015);
      const audible = !b.mute && (!anySolo || b.solo);
      b.muteG.gain.setTargetAtTime(audible ? 1 : 0, t, 0.01);
      b.masterG.gain.setTargetAtTime(mg, t, 0.015);
      if (this._sink) b.meters.forEach((a) => { try { a.connect(this._sink); } catch (e) { /* already */ } });
    }
  }

  // ---------------------------------------------------------------- ducking
  duckIn() {
    this.duckCount++;
    if (!this.duck.on) return;
    const t = this.ctx.currentTime;
    for (const b of Object.values(this.buses)) if (b.ducked) {
      b.duckG.gain.cancelScheduledValues(t);
      b.duckG.gain.setTargetAtTime(dbToGain(this.duck.db), t, this.duck.attack / 3);
    }
  }
  duckOut() {
    this.duckCount = Math.max(0, this.duckCount - 1);
    if (this.duckCount > 0) return;
    const t = this.ctx.currentTime;
    for (const b of Object.values(this.buses)) if (b.ducked) {
      b.duckG.gain.cancelScheduledValues(t);
      b.duckG.gain.setTargetAtTime(1, t, this.duck.release / 3);
    }
  }
  setDuck(opts) {
    Object.assign(this.duck, opts);
    if (!this.duck.on) { this.duckCount = 0; const t = this.ctx.currentTime; Object.values(this.buses).forEach((b) => b.ducked && b.duckG.gain.setTargetAtTime(1, t, 0.1)); }
  }

  // ----------------------------------------------------------------- voices
  // pad: { id, bus, mode, loop, gain (dB) }
  play(pad, buffer, { exclusive = this.exclusiveMusic } = {}) {
    if (!buffer) return null;
    const c = this.ctx, bus = this.buses[pad.bus] || Object.values(this.buses)[0];
    const existing = [...this.voices].filter((v) => v.padId === pad.id);
    if (pad.mode === 'toggle' && existing.length) { existing.forEach((v) => this.stopVoice(v, 0.6)); return null; }
    if (pad.mode === 'retrigger' || pad.mode === 'hold') existing.forEach((v) => this.stopVoice(v, 0.03));
    if (exclusive && bus.ducked) {
      [...this.voices].filter((v) => v.bus === bus.id && v.padId !== pad.id).forEach((v) => this.stopVoice(v, 1.2));
    }
    const src = c.createBufferSource();
    src.buffer = buffer; src.loop = !!pad.loop;
    const g = c.createGain(); g.gain.value = dbToGain(pad.gain || 0);
    src.connect(g); g.connect(bus.input);
    const v = { padId: pad.id, label: pad.label, bus: bus.id, src, g, start: c.currentTime, dur: buffer.duration, loop: !!pad.loop, ducks: bus.ducks, stopped: false };
    if (v.ducks) this.duckIn();
    src.onended = () => this._ended(v);
    src.start();
    this.voices.add(v);
    this.emit('voices');
    return v;
  }
  _ended(v) {
    if (!this.voices.has(v)) return;
    this.voices.delete(v);
    if (v.ducks) this.duckOut();
    try { v.g.disconnect(); } catch (e) { /* ignore */ }
    this.emit('voices');
  }
  stopVoice(v, fade = 0.05) {
    if (v.stopped) return;
    v.stopped = true;
    const t = this.ctx.currentTime;
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.linearRampToValueAtTime(0, t + fade);
    try { v.src.stop(t + fade + 0.02); } catch (e) { this._ended(v); }
    this.emit('voices');
  }
  stopPad(padId, fade = 0.08) { [...this.voices].filter((v) => v.padId === padId).forEach((v) => this.stopVoice(v, fade)); }
  stopAll(fade = 0.04) { [...this.voices].forEach((v) => this.stopVoice(v, fade)); }
  fadeAll(sec = 2) { this.stopAll(sec); }
  isPlaying(padId) { return [...this.voices].some((v) => v.padId === padId && !v.stopped); }
  progress(padId) {
    const v = [...this.voices].find((x) => x.padId === padId && !x.stopped);
    if (!v) return null;
    const el = this.ctx.currentTime - v.start;
    return { elapsed: v.loop ? el % v.dur : el, dur: v.dur, loop: v.loop };
  }

  // ---------------------------------------------------------------- outputs
  async listOutputs() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'audiooutput');
  }
  // Chrome only shows device names after the page has had microphone permission.
  async unlockDeviceNames() {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
  }
  async setDevice(id) {
    if (this.canPickDevice) {
      await this.ctx.setSinkId(id === 'default' ? '' : id);
    }
    this.deviceId = id;
    this.rebuildOutput();
  }

  rebuildOutput() {
    const c = this.ctx, dest = c.destination;
    const n = Math.max(2, Math.min(32, dest.maxChannelCount || 2));
    this.channels = n;
    try {
      dest.channelCount = n;
      dest.channelCountMode = 'explicit';
      dest.channelInterpretation = 'discrete';
    } catch (e) { console.warn('Could not open multichannel output', e); this.channels = 2; }
    if (this.merger) { try { this.merger.disconnect(); } catch (e) { /* ignore */ } }
    this.merger = c.createChannelMerger(this.channels);
    this.merger.connect(dest);
    Object.values(this.buses).forEach((b) => this.routeBus(b));
    this.emit('outputs');
  }

  setPatch(id, patch) {
    const b = this.buses[id];
    b.patch = { ...b.patch, ...patch };
    this.routeBus(b);
    this.emit('outputs');
  }

  // returns the patch actually in use (falls back to 1-2 if out of range)
  effectivePatch(b) {
    const { start, fmt } = b.patch;
    if (start == null || start < 0) return { start: -1, fmt };
    const need = fmt === 'stereo' ? 2 : 1;
    if (start + need > this.channels) return { start: 0, fmt, fallback: true };
    return { start, fmt };
  }

  routeBus(b) {
    if (!this.merger) return;
    try { b.masterG.disconnect(b.splitter); } catch (e) { /* not connected */ }
    try { b.masterG.disconnect(b.mono); } catch (e) { /* not connected */ }
    try { b.splitter.disconnect(); } catch (e) { /* ignore */ }
    try { b.mono.disconnect(); } catch (e) { /* ignore */ }
    const p = this.effectivePatch(b);
    if (p.start < 0) return; // unpatched / off
    if (p.fmt === 'stereo') {
      b.masterG.connect(b.splitter);
      b.splitter.connect(this.merger, 0, p.start);
      b.splitter.connect(this.merger, 1, p.start + 1);
    } else {
      b.masterG.connect(b.mono);
      b.mono.connect(this.merger, 0, p.start);
    }
  }

  // ------------------------------------------------------------------ meters
  static peak(an) {
    const d = an._buf || (an._buf = new Float32Array(an.fftSize));
    an.getFloatTimeDomainData(d);
    let p = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; }
    return p;
  }
  levels() {
    const out = {};
    for (const b of Object.values(this.buses)) out[b.id] = b.meters.map(Engine.peak);
    if (this.masterMeters) out.master = this.masterMeters.map(Engine.peak);
    return out;
  }

  emit(type) { this.dispatchEvent(new Event(type)); }
}
