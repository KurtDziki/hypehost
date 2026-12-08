// HypeHost built-in sound library.
// Every sound here is ORIGINAL and generated in code with the Web Audio API
// (OfflineAudioContext). No samples or recordings are used, so the whole
// library can be shipped and shared freely.

// Bump this whenever a built-in sound changes so devices rebuild their cache.
export const SYNTH_VERSION = 1;

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);

const CHORDS = {
  maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10], sus4: [0, 5, 7], dim: [0, 3, 6], add9: [0, 4, 7, 14],
};
const ROOTS = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUAL = { '': 'maj', m: 'min', 7: 'dom7', maj7: 'maj7', m7: 'min7', sus: 'sus4', dim: 'dim', add9: 'add9' };

function chord(name) {
  const m = name.match(/^([A-G][b#]?)(.*)$/);
  return { root: ROOTS[m[1]], iv: CHORDS[QUAL[m[2]]] };
}
// close voicing around middle C
function voicing(ch) {
  let r = 48 + ch.root;
  let top = r + 12;
  if (top > 64) top -= 12;
  return ch.iv.map((i) => top + i);
}
const bassNote = (ch) => 36 + ch.root;

// ---------------------------------------------------------------- studio ----
class Studio {
  constructor(c) {
    this.c = c;
    this.noise = Studio.noiseBuffer(c);
    this.bus = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.15;
    this.bus.connect(comp); comp.connect(c.destination);
    this.verbIn = c.createGain();
    const verb = c.createConvolver();
    verb.buffer = Studio.impulse(c, 1.9, 3.2);
    this.verbIn.connect(verb); verb.connect(this.bus);
  }
  static noiseBuffer(c) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  static impulse(c, sec, decay) {
    const len = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }
  // a mixer channel inside the render: gain -> pan -> bus (+ reverb send)
  ch(gain = 1, pan = 0, verb = 0.18) {
    const g = this.c.createGain(); g.gain.value = gain;
    const p = this.c.createStereoPanner(); p.pan.value = pan;
    g.connect(p); p.connect(this.bus);
    if (verb) { const s = this.c.createGain(); s.gain.value = verb; p.connect(s); s.connect(this.verbIn); }
    return g;
  }
  osc(type, f, t, end, detune = 0) {
    const o = this.c.createOscillator();
    t = Math.max(0, t);
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    o.start(t); o.stop(end);
    return o;
  }
  noiseSrc(t, end) {
    const s = this.c.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    t = Math.max(0, t);
    s.start(t, Math.random() * 1.5); s.stop(end);
    return s;
  }
  filter(type, f, q = 1) {
    const b = this.c.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q;
    return b;
  }
  gain(v = 0) { const g = this.c.createGain(); g.gain.value = v; return g; }
}

function adsr(p, t, dur, { a = 0.005, d = 0.1, s = 0.7, r = 0.1, peak = 1 } = {}) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(peak * s, t + a, d / 3);
  p.setTargetAtTime(0, t + Math.max(dur, a + 0.01), r / 3);
}
function perc(p, t, peak, decay, a = 0.001) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.exponentialRampToValueAtTime(0.0001, t + a + decay);
}

// ----------------------------------------------------------- instruments ----
const I = {
  brass(st, dest, t, n, dur, vel = 1) {
    const f0 = NOTE(n), end = t + dur + 0.4;
    const f = st.filter('lowpass', f0 * 1.5, 1.4);
    [-9, 0, 9].forEach((dt) => st.osc('sawtooth', f0, t, end, dt).connect(f));
    f.frequency.setValueAtTime(f0 * 1.2, t);
    f.frequency.linearRampToValueAtTime(Math.min(f0 * 9, 9000) * (0.55 + 0.45 * vel), t + 0.045);
    f.frequency.setTargetAtTime(f0 * 3.2, t + 0.06, 0.18);
    const g = st.gain(); f.connect(g); g.connect(dest);
    adsr(g.gain, t, dur, { a: 0.018, d: 0.25, s: 0.62, r: 0.14, peak: 0.12 * vel });
  },
  lead(st, dest, t, n, dur, vel = 1) {
    const f0 = NOTE(n), end = t + dur + 0.3;
    const f = st.filter('lowpass', 4200, 0.8);
    const o1 = st.osc('square', f0, t, end), o2 = st.osc('sawtooth', f0, t, end, 6);
    const lfo = st.osc('sine', 5.5, t, end), lg = st.gain(0);
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f0 * 0.012, t + Math.min(dur, 0.5));
    o1.connect(f); o2.connect(f);
    const g = st.gain(); f.connect(g); g.connect(dest);
    adsr(g.gain, t, dur, { a: 0.01, d: 0.15, s: 0.75, r: 0.1, peak: 0.085 * vel });
  },
  pluck(st, dest, t, n, dur, vel = 1) {
    const f0 = NOTE(n), end = t + dur + 0.4;
    const f = st.filter('lowpass', f0 * 6, 2);
    f.frequency.setValueAtTime(f0 * 10, t); f.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + 0.25);
    st.osc('sawtooth', f0, t, end).connect(f);
    st.osc('square', f0 * 2, t, end, -5).connect(f);
    const g = st.gain(); f.connect(g); g.connect(dest);
    perc(g.gain, t, 0.09 * vel, Math.max(0.2, dur));
  },
  bass(st, dest, t, n, dur, vel = 1) {
    const f0 = NOTE(n), end = t + dur + 0.2;
    const f = st.filter('lowpass', 500, 2);
    f.frequency.setValueAtTime(1400, t); f.frequency.setTargetAtTime(420, t, 0.06);
    st.osc('sawtooth', f0, t, end).connect(f);
    const sub = st.osc('sine', f0, t, end);
    const g = st.gain(); f.connect(g); sub.connect(g); g.connect(dest);
    adsr(g.gain, t, dur * 0.92, { a: 0.004, d: 0.12, s: 0.75, r: 0.05, peak: 0.26 * vel });
  },
  pad(st, dest, t, n, dur, vel = 1) {
    const f0 = NOTE(n), end = t + dur + 1.2;
    const f = st.filter('lowpass', 1800, 0.6);
    st.osc('triangle', f0, t, end, -6).connect(f);
    st.osc('sawtooth', f0, t, end, 7).connect(f);
    const g = st.gain(); f.connect(g); g.connect(dest);
    adsr(g.gain, t, dur, { a: 0.35, d: 0.5, s: 0.8, r: 0.9, peak: 0.05 * vel });
  },
  bell(st, dest, t, n, dur = 1.5, vel = 1) {
    const f0 = NOTE(n), end = t + dur + 0.1;
    [[1, 1, 1], [2.0, 0.55, 0.65], [2.76, 0.35, 0.45], [4.07, 0.2, 0.3], [5.4, 0.16, 0.22], [8.93, 0.08, 0.12]].forEach(([ratio, amp, dec]) => {
      if (f0 * ratio > st.c.sampleRate * 0.45) return;
      const o = st.osc('sine', f0 * ratio, t, end);
      const g = st.gain(); o.connect(g); g.connect(dest);
      perc(g.gain, t, 0.22 * amp * vel, dur * dec, 0.002);
    });
  },
  kick(st, dest, t, vel = 1) {
    const o = st.osc('sine', 160, t, t + 0.5);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    const g = st.gain(); o.connect(g); g.connect(dest);
    perc(g.gain, t, 0.85 * vel, 0.42);
    const c = st.noiseSrc(t, t + 0.03), cf = st.filter('highpass', 3000), cg = st.gain();
    c.connect(cf); cf.connect(cg); cg.connect(dest); perc(cg.gain, t, 0.12 * vel, 0.015);
  },
  snare(st, dest, t, vel = 1) {
    const n = st.noiseSrc(t, t + 0.3), f = st.filter('highpass', 1300), g = st.gain();
    n.connect(f); f.connect(g); g.connect(dest); perc(g.gain, t, 0.38 * vel, 0.17);
    const o = st.osc('triangle', 190, t, t + 0.2), og = st.gain();
    o.frequency.exponentialRampToValueAtTime(150, t + 0.1);
    o.connect(og); og.connect(dest); perc(og.gain, t, 0.3 * vel, 0.1);
  },
  hat(st, dest, t, vel = 1, open = false) {
    const n = st.noiseSrc(t, t + 0.5), f = st.filter('highpass', 7500), g = st.gain();
    n.connect(f); f.connect(g); g.connect(dest); perc(g.gain, t, 0.11 * vel, open ? 0.28 : 0.045);
  },
  clap(st, dest, t, vel = 1) {
    const n = st.noiseSrc(t, t + 0.4), f = st.filter('bandpass', 1400, 1.1), g = st.gain();
    n.connect(f); f.connect(g); g.connect(dest);
    const p = g.gain;
    p.setValueAtTime(0, t);
    [0, 0.011, 0.022].forEach((o) => { p.setValueAtTime(0.35 * vel, t + o); p.setTargetAtTime(0.02, t + o + 0.001, 0.004); });
    p.setValueAtTime(0.3 * vel, t + 0.03); p.exponentialRampToValueAtTime(0.0001, t + 0.25);
  },
  crash(st, dest, t, vel = 1, len = 2.2) {
    const n = st.noiseSrc(t, t + len + 0.1), f = st.filter('highpass', 4200), g = st.gain();
    n.connect(f); f.connect(g); g.connect(dest); perc(g.gain, t, 0.26 * vel, len);
    const n2 = st.noiseSrc(t, t + len), f2 = st.filter('bandpass', 9000, 3), g2 = st.gain();
    n2.connect(f2); f2.connect(g2); g2.connect(dest); perc(g2.gain, t, 0.2 * vel, len * 0.7);
  },
  tom(st, dest, t, f0 = 110, vel = 1) {
    const o = st.osc('sine', f0, t, t + 0.6), g = st.gain();
    o.frequency.exponentialRampToValueAtTime(f0 * 0.65, t + 0.35);
    o.connect(g); g.connect(dest); perc(g.gain, t, 0.6 * vel, 0.5);
  },
  woodblock(st, dest, t, f0 = 1200, vel = 1) {
    const o = st.osc('sine', f0, t, t + 0.15), g = st.gain();
    o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.08);
    o.connect(g); g.connect(dest); perc(g.gain, t, 0.5 * vel, 0.07);
    const n = st.noiseSrc(t, t + 0.02), f = st.filter('bandpass', f0 * 2, 4), ng = st.gain();
    n.connect(f); f.connect(ng); ng.connect(dest); perc(ng.gain, t, 0.25 * vel, 0.01);
  },
};

// --------------------------------------------------------------- arranger ---
// A small arranger that turns chord charts, melodies and groove styles into notes.
class Song {
  constructor(st, bpm) {
    this.st = st; this.spb = 60 / bpm;
    this.drums = st.ch(0.95, 0, 0.06);
    this.bassCh = st.ch(0.95, 0, 0.02);
    this.compCh = st.ch(0.9, -0.15, 0.2);
    this.leadCh = st.ch(1, 0.12, 0.24);
    this.bellCh = st.ch(0.8, 0.25, 0.35);
    this.padCh = st.ch(0.9, 0, 0.3);
  }
  T(beat) { return beat * this.spb; }
  // chords: array of names (one per bar) or [name, name] for two per bar
  groove(startBar, chords, { drums = 'four', bass = 'eighth', comp = 'pump', vel = 1, fillLast = false } = {}) {
    chords.forEach((c, i) => {
      const bar = startBar + i, b0 = bar * 4;
      const parts = Array.isArray(c) ? c : [c];
      parts.forEach((name, k) => {
        const ch = chord(name), span = 4 / parts.length, s = b0 + k * span;
        this.bassPart(bass, ch, s, span, vel);
        this.compPart(comp, ch, s, span, vel);
      });
      const last = fillLast && i === chords.length - 1;
      this.drumPart(drums, b0, vel, last);
    });
  }
  bassPart(style, ch, s, span, vel) {
    const n = bassNote(ch), st = this.st;
    if (style === 'eighth') for (let b = 0; b < span; b += 0.5) I.bass(st, this.bassCh, this.T(s + b), (b * 2) % 2 ? n + 12 : n, this.T(0.45), vel);
    else if (style === 'pulse') for (let b = 0; b < span; b += 0.25) I.bass(st, this.bassCh, this.T(s + b), n, this.T(0.22), vel * (b % 1 === 0 ? 1 : 0.7));
    else if (style === 'walk') [0, 7, 12, 7].forEach((iv, k) => k < span && I.bass(st, this.bassCh, this.T(s + k), n + iv, this.T(0.9), vel));
    else if (style === 'whole') I.bass(st, this.bassCh, this.T(s), n, this.T(span * 0.97), vel);
  }
  compPart(style, ch, s, span, vel) {
    const v = voicing(ch), st = this.st;
    if (style === 'pump') for (let b = 0.5; b < span; b += 1) v.forEach((n) => I.brass(st, this.compCh, this.T(s + b), n, this.T(0.3), 0.7 * vel));
    else if (style === 'stab') [0, 1.5, 2.5].forEach((b) => b < span && v.forEach((n) => I.brass(st, this.compCh, this.T(s + b), n, this.T(0.4), 0.85 * vel)));
    else if (style === 'pad') v.forEach((n) => I.pad(st, this.padCh, this.T(s), n, this.T(span), vel));
    else if (style === 'arp') {
      const seq = [...v, v[1] + 12, v[0] + 12, v[2]];
      for (let b = 0, k = 0; b < span; b += 0.25, k++) I.pluck(st, this.compCh, this.T(s + b), seq[k % seq.length] + 12, this.T(0.2), 0.8 * vel);
    }
  }
  drumPart(style, b0, vel, fill) {
    const st = this.st, d = this.drums, T = (x) => this.T(b0 + x);
    if (style === 'none') return;
    if (style === 'four' || style === 'drive') {
      [0, 1, 2, 3].forEach((b) => I.kick(st, d, T(b), vel));
      if (!fill) [1, 3].forEach((b) => { I.snare(st, d, T(b), vel); if (style === 'drive') I.clap(st, d, T(b), 0.6 * vel); });
      const step = style === 'drive' ? 0.25 : 0.5;
      for (let b = 0; b < 4; b += step) I.hat(st, d, T(b), (b % 1 === 0.5 ? 1 : 0.6) * vel, style === 'four' && b % 1 === 0.5 && b === 3.5);
    } else if (style === 'rock') {
      [0, 1.5, 2].forEach((b) => I.kick(st, d, T(b), vel));
      if (!fill) [1, 3].forEach((b) => I.snare(st, d, T(b), vel));
      for (let b = 0; b < 4; b += 0.5) I.hat(st, d, T(b), 0.8 * vel);
    } else if (style === 'tension') {
      [0, 2].forEach((b) => I.kick(st, d, T(b), 0.8 * vel));
      [1, 3].forEach((b) => I.tom(st, d, T(b), 90, 0.4 * vel));
      for (let b = 0; b < 4; b += 0.25) I.hat(st, d, T(b), (b % 1 ? 0.35 : 0.7) * vel);
    } else if (style === 'heartbeat') {
      [0, 0.4, 2, 2.4].forEach((b, k) => I.kick(st, d, T(b), (k % 2 ? 0.55 : 0.85) * vel));
    }
    if (fill) for (let b = 2; b < 4; b += 0.25) I.snare(st, d, T(b), (0.4 + (b - 2) * 0.3) * vel);
  }
  melody(inst, notes, offset = 0, vel = 1) {
    const ch = inst === 'bell' ? this.bellCh : this.leadCh;
    notes.forEach(([b, n, len, v = 1]) => I[inst](this.st, ch, this.T(offset + b), n, this.T(len), v * vel));
  }
  hit(beat, name, len = 0.5, vel = 1, withBass = true) {
    const ch = chord(name);
    voicing(ch).forEach((n) => { I.brass(this.st, this.compCh, this.T(beat), n, this.T(len), vel); I.brass(this.st, this.compCh, this.T(beat), n + 12, this.T(len), 0.6 * vel); });
    if (withBass) I.bass(this.st, this.bassCh, this.T(beat), bassNote(ch), this.T(len), vel);
  }
  roll(fromBeat, toBeat, v0 = 0.3, v1 = 1) {
    const n = Math.round((toBeat - fromBeat) * 6);
    for (let k = 0; k < n; k++) I.snare(this.st, this.drums, this.T(fromBeat + k / 6), v0 + (v1 - v0) * (k / n));
  }
  crash(beat, vel = 1, len = 2.4) { I.crash(this.st, this.drums, this.T(beat), vel, len); I.kick(this.st, this.drums, this.T(beat), vel); }
}

// main HypeHost hook (original)
const HOOK_A = [[0, 67, 0.5], [0.5, 72, 0.5], [1, 76, 0.5], [1.5, 79, 1], [3, 77, 0.5], [3.5, 76, 0.5], [4, 74, 1], [5, 72, 0.5], [5.5, 74, 0.5], [6, 76, 1.75]];
const HOOK_B = [[0, 69, 0.5], [0.5, 72, 0.5], [1, 77, 0.5], [1.5, 81, 1], [3, 79, 0.5], [3.5, 77, 0.5], [4, 76, 0.5], [4.5, 74, 0.5], [5, 72, 0.5], [5.5, 74, 0.5], [6, 79, 1.75]];

// -------------------------------------------------------- crowd building ----
function applause(st, dest, t0, dur, { people = 26, density = 1, swell = 0.35, fade = 0.35, vel = 1 } = {}) {
  const master = st.gain(1); master.connect(dest);
  const p = master.gain;
  p.setValueAtTime(0, t0); p.linearRampToValueAtTime(vel, t0 + swell);
  p.setValueAtTime(vel, t0 + dur * (1 - fade)); p.linearRampToValueAtTime(0, t0 + dur);
  for (let k = 0; k < people; k++) {
    const pan = st.c.createStereoPanner(); pan.pan.value = rand(-0.9, 0.9);
    const bp = st.filter('bandpass', rand(800, 2600), rand(0.9, 1.8));
    bp.connect(pan); pan.connect(master);
    const rate = rand(3.4, 5.6) * density, loud = rand(0.25, 0.6);
    let t = t0 + rand(0, 0.35);
    const end = t0 + dur * rand(0.82, 1);
    while (t < end) {
      const s = st.noiseSrc(t, t + 0.08), g = st.gain();
      s.connect(g); g.connect(bp);
      perc(g.gain, t, loud * rand(0.6, 1), rand(0.03, 0.06), 0.002);
      t += (1 / rate) * rand(0.85, 1.15);
    }
  }
  // room tone
  const r = st.noiseSrc(t0, t0 + dur), rf = st.filter('lowpass', 900), rg = st.gain(0.05);
  r.connect(rf); rf.connect(rg); rg.connect(master);
}

const VOWELS = { oo: [300, 870, 2240], oh: [570, 840, 2410], ah: [730, 1090, 2440], ee: [270, 2290, 3010], ae: [660, 1720, 2410], eh: [530, 1840, 2480] };

// a single human-ish voice: buzz source -> 3 formant filters
function voice(st, dest, t, dur, { f0 = 150, glide = [], v1 = 'ah', v2 = null, gain = 0.15, pan = 0, breath = 0.25, pulses = null }) {
  const end = t + dur + 0.1;
  const src = st.osc('sawtooth', f0, t, end);
  glide.forEach(([dt, ratio]) => src.frequency.linearRampToValueAtTime(f0 * ratio, t + dt));
  const vib = st.osc('sine', rand(4.5, 6.5), t, end), vg = st.gain(f0 * 0.02);
  vib.connect(vg); vg.connect(src.frequency);
  const nz = st.noiseSrc(t, end), ng = st.gain(breath);
  nz.connect(ng);
  const out = st.gain(0), pn = st.c.createStereoPanner(); pn.pan.value = pan;
  out.connect(pn); pn.connect(dest);
  VOWELS[v1].forEach((fq, k) => {
    const f = st.filter('bandpass', fq * rand(0.95, 1.08), [7, 11, 13][k]);
    if (v2) f.frequency.linearRampToValueAtTime(VOWELS[v2][k], t + dur * 0.7);
    const fg = st.gain([1, 0.55, 0.25][k]);
    src.connect(f); ng.connect(f); f.connect(fg); fg.connect(out);
  });
  const p = out.gain;
  if (pulses) {
    p.setValueAtTime(0, t);
    pulses.forEach(([pt, pd, pv]) => { pt = Math.max(0, t + pt) - t; p.setValueAtTime(0, t + pt); p.linearRampToValueAtTime(gain * pv, t + pt + 0.018); p.exponentialRampToValueAtTime(0.001, t + pt + pd); });
  } else {
    adsr(p, t, dur, { a: rand(0.06, 0.18), d: 0.3, s: 0.85, r: 0.35, peak: gain });
  }
}

function crowdVoices(st, dest, n, fn) {
  for (let k = 0; k < n; k++) {
    const female = Math.random() < 0.5;
    fn({ k, female, f0: female ? rand(200, 290) : rand(105, 160), pan: rand(-0.85, 0.85) }, st, dest);
  }
}

// --------------------------------------------------------- sound library ----
// dur = render length in seconds; loop = seamless loop of that length
export const SOUNDS = {
  // ---- MUSIC ----------------------------------------------------------------
  theme_intro: {
    dur: 16, build(st) {
      const s = new Song(st, 132);
      // bar 1-2: fanfare hits + build
      s.hit(0, 'C', 0.4, 1); s.hit(1.5, 'C', 0.4, 1); s.hit(2.5, 'F', 0.4, 1); s.hit(3, 'G', 0.9, 1);
      s.crash(0, 0.8);
      s.hit(4, 'G7', 3.4, 0.9, true); s.roll(4, 8, 0.15, 1);
      // bars 3-6: hook
      s.crash(8, 1);
      s.groove(2, ['C', 'G', 'F', 'G'], { drums: 'four', bass: 'eighth', comp: 'pump' });
      s.melody('lead', HOOK_A, 8); s.melody('brass', HOOK_A.map(([b, n, l]) => [b, n - 12, l, 0.6]), 8);
      // bars 7-8: climb + button
      s.groove(6, [['Am', 'F'], 'G'], { drums: 'four', bass: 'eighth', comp: 'pump', fillLast: true });
      s.melody('lead', [[0, 72, 0.5], [0.5, 74, 0.5], [1, 76, 0.5], [1.5, 77, 0.5], [2, 79, 1], [4, 77, 0.5], [4.5, 79, 0.5], [5, 81, 0.5], [5.5, 83, 0.5], [6, 84, 1.5]], 24);
      s.hit(32, 'C', 3, 1.1); s.crash(32, 1.1, 3.2);
      s.melody('lead', [[0, 84, 2.8]], 32);
    },
  },
  walkon_bed: {
    dur: (60 / 124) * 32, loop: true, build(st) {
      const s = new Song(st, 124);
      s.groove(0, ['C', 'Em', 'F', 'G', 'C', 'Em', ['Dm', 'F'], 'G'], { drums: 'four', bass: 'eighth', comp: 'pump', vel: 0.85 });
      const riff = [[0, 79, 0.25], [0.5, 76, 0.25], [1, 72, 0.25], [1.75, 74, 0.25], [2, 76, 0.5]];
      [16, 20, 24].forEach((o) => s.melody('pluck', riff, o, 0.8));
      s.melody('pluck', [[0, 79, 0.25], [0.5, 81, 0.25], [1, 83, 0.25], [1.5, 86, 0.5]], 28, 0.8);
    },
  },
  theme_outro: {
    dur: (60 / 128) * 32, loop: true, build(st) {
      const s = new Song(st, 128);
      s.groove(0, ['C', 'G', 'F', 'G', 'Am', 'F', 'Dm', 'G'], { drums: 'four', bass: 'eighth', comp: 'pump' });
      s.melody('lead', HOOK_A, 0); s.melody('lead', HOOK_B, 8);
      s.melody('lead', HOOK_A.map(([b, n, l]) => [b, n + 2, l]), 16);
      s.melody('lead', [[0, 72, 0.5], [0.5, 74, 0.5], [1, 76, 1], [2, 77, 0.5], [2.5, 76, 0.5], [3, 74, 1], [4, 79, 2], [6, 74, 1.5]], 24);
    },
  },
  bumper: {
    dur: 4.4, build(st) {
      const s = new Song(st, 140);
      s.hit(0, 'F', 0.35); s.hit(0.75, 'G', 0.35); s.hit(1.5, 'C', 0.6); s.crash(1.5, 0.7, 1.2);
      s.melody('lead', [[2.5, 79, 0.25], [2.75, 81, 0.25], [3, 84, 0.5]], 0);
      s.roll(3, 4, 0.2, 0.9);
      s.hit(4, 'C', 2.2, 1.1); s.crash(4, 1, 2.5);
      s.melody('lead', [[4, 84, 2]], 0);
    },
  },
  faceoff_bed: {
    dur: (60 / 120) * 16, loop: true, build(st) {
      const s = new Song(st, 120);
      s.groove(0, ['Am', 'Am', 'F', 'E'], { drums: 'tension', bass: 'pulse', comp: 'arp', vel: 0.85 });
      s.melody('bell', [[0, 81, 2, 0.4], [8, 77, 2, 0.4], [12, 80, 2, 0.4]], 0);
    },
  },
  steal_bed: {
    dur: (60 / 88) * 16, loop: true, build(st) {
      const s = new Song(st, 88);
      s.groove(0, ['Dm', 'Dm', 'Bb', 'A'], { drums: 'heartbeat', bass: 'whole', comp: 'pad' });
      [0, 4, 8, 12].forEach((b, k) => s.melody('bell', [[0, [86, 86, 82, 85][k], 2, 0.35], [2.5, [81, 81, 77, 76][k], 1.5, 0.25]], b));
      for (let b = 0; b < 16; b += 1) I.woodblock(st, s.drums, s.T(b + 0.5), 1500, 0.15);
    },
  },
  fastmoney_theme: {
    dur: (60 / 150) * 32, loop: true, build(st) {
      const s = new Song(st, 150);
      s.groove(0, ['C', 'C', 'F', 'G', 'Am', 'F', 'G', 'G'], { drums: 'drive', bass: 'eighth', comp: 'stab' });
      const run = [[0, 72, 0.25], [0.25, 76, 0.25], [0.5, 79, 0.25], [0.75, 84, 0.5], [1.5, 83, 0.25], [1.75, 79, 0.25], [2, 81, 0.5], [2.5, 79, 0.5], [3, 76, 1]];
      [0, 8, 16].forEach((o) => s.melody('lead', run, o));
      [4, 12, 20].forEach((o) => s.melody('lead', [[0, 77, 0.5], [0.5, 76, 0.5], [1, 74, 0.5], [1.5, 72, 0.5], [2, 74, 1.5]], o));
      s.melody('lead', [[0, 74, 0.5], [0.5, 76, 0.5], [1, 77, 0.5], [1.5, 79, 0.5], [2, 81, 0.5], [2.5, 83, 0.5], [3, 84, 0.5], [3.5, 86, 0.5], [4, 86, 1], [5, 84, 0.5], [5.5, 83, 0.5], [6, 79, 2]], 24);
    },
  },
  // ---- STINGS ---------------------------------------------------------------
  round_win: {
    dur: 4.2, build(st) {
      const s = new Song(st, 140);
      s.melody('brass', [[0, 67, 0.3], [0.33, 67, 0.3], [0.67, 67, 0.3], [1, 72, 1.2]], 0, 1.1);
      s.melody('lead', [[0, 79, 0.3], [0.33, 79, 0.3], [0.67, 79, 0.3], [1, 84, 1.2]], 0);
      s.hit(1, 'C', 0.4); s.hit(2.5, 'Bb', 0.3); s.hit(3, 'C', 3, 1.1);
      s.crash(3, 1, 3); s.melody('lead', [[3, 84, 2.6]], 0); s.roll(2.5, 3, 0.4, 0.9);
    },
  },
  game_win: {
    dur: 9.5, build(st) {
      const s = new Song(st, 132);
      s.roll(0, 2, 0.15, 1);
      s.crash(2, 1); s.groove(0.5, ['C', 'G'], { drums: 'four', bass: 'eighth', comp: 'pump' });
      s.melody('lead', HOOK_A, 2); s.melody('brass', HOOK_A.map(([b, n, l]) => [b, n - 12, l, 0.7]), 2);
      s.hit(10, 'F', 0.9); s.hit(11, 'G', 0.9); s.hit(12, 'Ab', 0.9); s.hit(13, 'Bb', 0.9);
      s.melody('lead', [[10, 81, 0.9], [11, 83, 0.9], [12, 84, 0.9], [13, 86, 0.9]], 0);
      s.roll(13, 14, 0.4, 1);
      s.hit(14, 'C', 4.5, 1.2); s.crash(14, 1.2, 4); s.melody('lead', [[14, 88, 4]], 0);
      s.melody('bell', [[14, 96, 3, 0.6], [14.25, 91, 3, 0.5], [14.5, 88, 3, 0.4]], 0);
    },
  },
  steal_success: {
    dur: 3.2, build(st) {
      const s = new Song(st, 150);
      s.hit(0, 'G', 0.3); s.hit(0.5, 'A', 0.3); s.hit(1, 'B', 0.3); s.hit(1.5, 'C', 2.8, 1.15);
      s.crash(1.5, 1, 2.6);
      s.melody('bell', [[1.5, 84, 2, 0.8], [1.6, 91, 2, 0.6], [1.7, 96, 2, 0.5]], 0);
    },
  },
  steal_fail: {
    dur: 4.6, build(st) {
      const ch = st.ch(1, 0, 0.15);
      [[0, 67, 0.55], [0.62, 66, 0.55], [1.24, 65, 0.55], [1.86, 64, 2.0]].forEach(([t, n, d], k) => {
        const f0 = NOTE(n - 12), end = t + d + 0.3;
        const f = st.filter('lowpass', 700, 4);
        const o = st.osc('sawtooth', f0, t, end), o2 = st.osc('sawtooth', f0, t, end, 8);
        if (k === 3) { // wobble
          const l = st.osc('sine', 6, t, end), lg = st.gain(f0 * 0.035); l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
          const fl = st.osc('sine', 6, t, end), flg = st.gain(350); fl.connect(flg); flg.connect(f.frequency);
          o.frequency.linearRampToValueAtTime(f0 * 0.94, end);
        }
        f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1100, t + 0.15);
        o.connect(f); o2.connect(f);
        const g = st.gain(); f.connect(g); g.connect(ch);
        adsr(g.gain, t, d, { a: 0.05, d: 0.2, s: 0.8, r: 0.15, peak: 0.3 });
      });
    },
  },
  fm_win: {
    dur: 10, build(st) {
      const s = new Song(st, 136);
      s.roll(0, 4, 0.1, 1.1);
      s.hit(4, 'C', 0.5, 1.2); s.crash(4, 1.2);
      s.hit(5, 'F', 0.5, 1.1); s.hit(5.75, 'G', 0.5, 1.1); s.hit(6.5, 'C', 1, 1.2);
      s.melody('lead', [[4, 84, 0.9], [5, 89, 0.7], [5.75, 91, 0.7], [6.5, 96, 1.4]], 0);
      s.groove(2, ['F', 'G'], { drums: 'four', bass: 'eighth', comp: 'pump', vel: 1.05, fillLast: true });
      s.melody('lead', [[8, 81, 0.5], [8.5, 84, 0.5], [9, 89, 1], [10, 88, 1], [11, 84, 1], [12, 86, 0.5], [12.5, 88, 0.5], [13, 89, 0.5], [13.5, 91, 0.5], [14, 93, 1.5]], 0);
      s.hit(16, 'C', 4.5, 1.25); s.crash(16, 1.3, 4); s.melody('lead', [[16, 96, 4]], 0);
      for (let k = 0; k < 14; k++) I.bell(st, s.bellCh, s.T(16) + k * 0.11, [84, 88, 91, 96, 100, 103, 108][k % 7], 1.6, 0.45);
    },
  },
  zero_points: {
    dur: 1.5, build(st) {
      const ch = st.ch(1, 0, 0.12);
      const o = st.osc('sawtooth', 320, 0, 1.3), o2 = st.osc('square', 160, 0, 1.3);
      o.frequency.exponentialRampToValueAtTime(70, 1.1); o2.frequency.exponentialRampToValueAtTime(35, 1.1);
      const f = st.filter('lowpass', 1200, 3); f.frequency.exponentialRampToValueAtTime(200, 1.1);
      const g = st.gain(); o.connect(f); o2.connect(f); f.connect(g); g.connect(ch);
      adsr(g.gain, 0, 1.0, { a: 0.01, d: 0.3, s: 0.8, r: 0.15, peak: 0.45 });
    },
  },
  // ---- BOARD SFX ------------------------------------------------------------
  survey_says: {
    dur: 2.6, build(st) {
      const ch = st.ch(1, 0, 0.3);
      I.bell(st, ch, 0, 84, 2.2, 1.2); I.bell(st, ch, 0, 91, 2.0, 0.9); I.bell(st, ch, 0, 72, 1.6, 0.6);
    },
  },
  number_one: {
    dur: 3.2, build(st) {
      const ch = st.ch(1, 0, 0.35);
      [79, 84, 88, 91].forEach((n, k) => I.bell(st, ch, k * 0.07, n, 1.2, 0.9));
      I.bell(st, ch, 0.3, 96, 2.6, 1.2); I.bell(st, ch, 0.3, 84, 2.4, 0.9); I.bell(st, ch, 0.3, 91, 2.4, 0.8);
      const n = st.noiseSrc(0.3, 3), f = st.filter('bandpass', 9000, 2), g = st.gain();
      n.connect(f); f.connect(g); g.connect(ch); perc(g.gain, 0.3, 0.08, 2.2, 0.05);
    },
  },
  answer_flip: {
    dur: 0.7, build(st) {
      const ch = st.ch(1, 0, 0.1);
      const n = st.noiseSrc(0, 0.4), f = st.filter('bandpass', 400, 2.5), g = st.gain();
      f.frequency.exponentialRampToValueAtTime(3500, 0.22);
      n.connect(f); f.connect(g); g.connect(ch);
      g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.5, 0.18); g.gain.exponentialRampToValueAtTime(0.001, 0.32);
      I.woodblock(st, ch, 0.24, 900, 0.9); I.kick(st, ch, 0.24, 0.35);
    },
  },
  point_tally: {
    dur: 2.6, build(st) {
      const ch = st.ch(1, 0, 0.15);
      let t = 0;
      for (let k = 0; k < 24; k++) { I.woodblock(st, ch, t, 900 + k * 45, 0.55); t += 0.085 - k * 0.0015; }
      I.bell(st, ch, t + 0.05, 96, 1.4, 1); I.bell(st, ch, t + 0.05, 89, 1.2, 0.7);
    },
  },
  // ---- BUZZERS --------------------------------------------------------------
  buzz_a: { dur: 0.75, build: (st) => buzzIn(st, 740) },
  buzz_b: { dur: 0.75, build: (st) => buzzIn(st, 523) },
  strike: { dur: 1.3, build: (st) => buzzer(st, 0, 1.05, 1) },
  big_strike: {
    dur: 2.1, build(st) { buzzer(st, 0, 1.75, 1.1, 0.88); const ch = st.ch(0.8, 0, 0.1); I.kick(st, ch, 0, 1); I.tom(st, ch, 0, 70, 1); },
  },
  duplicate: { dur: 0.75, build(st) { buzzer(st, 0, 0.2, 0.9, 1.6); buzzer(st, 0.3, 0.2, 0.9, 1.6); } },
  fm_reveal: { dur: 1.6, build(st) { const ch = st.ch(1, 0, 0.3); I.bell(st, ch, 0, 88, 1.3, 1); I.bell(st, ch, 0.05, 95, 1.1, 0.7); } },
  times_up: { dur: 1.7, build: (st) => buzzer(st, 0, 1.4, 1, 1.4) },
  timer_20: { dur: 21.8, build: (st) => countdown(st, 20) },
  timer_25: { dur: 26.8, build: (st) => countdown(st, 25) },
  // ---- CROWD ----------------------------------------------------------------
  applause_short: { dur: 3.6, build: (st) => applause(st, st.ch(1, 0, 0.25), 0, 3.5, { people: 24 }) },
  applause_long: { dur: 9.5, build: (st) => applause(st, st.ch(1, 0, 0.25), 0, 9.4, { people: 34, swell: 0.6, fade: 0.3 }) },
  good_answer: {
    dur: 3, build(st) {
      const d = st.ch(1, 0, 0.25);
      applause(st, d, 0.05, 2.8, { people: 20, vel: 0.8 });
      crowdVoices(st, d, 12, ({ female, f0, pan }) => voice(st, d, rand(0, 0.25), rand(0.7, 1.3), { f0: f0 * 1.15, glide: [[0.25, 1.25], [1.1, 1.05]], v1: 'ee', v2: 'ae', gain: 0.09, pan }));
    },
  },
  cheer: {
    dur: 5, build(st) {
      const d = st.ch(1, 0, 0.3);
      applause(st, d, 0.1, 4.8, { people: 30, vel: 0.9 });
      crowdVoices(st, d, 20, ({ k, f0, pan }) => {
        const woo = k % 2 === 0;
        const t = rand(0, 0.6), dur = rand(1.2, 2.4);
        voice(st, d, t, dur, { f0: f0 * 1.2, glide: woo ? [[0.35, 1.45], [dur, 1.2]] : [[0.2, 1.3], [dur, 1.05]], v1: woo ? 'oo' : 'ee', v2: woo ? 'oo' : 'ah', gain: 0.08, pan });
        if (Math.random() < 0.6) voice(st, d, t + dur + rand(0.1, 0.5), rand(0.8, 1.4), { f0: f0 * 1.2, glide: [[0.2, 1.35]], v1: 'ee', v2: 'ae', gain: 0.07, pan });
      });
      [0.4, 1.8].forEach((t) => { // whistles
        const o = st.osc('sine', 2200, t, t + 1.1), g = st.gain();
        o.frequency.linearRampToValueAtTime(3100, t + 0.25); o.frequency.setValueAtTime(3100, t + 0.6); o.frequency.linearRampToValueAtTime(2400, t + 1);
        o.connect(g); g.connect(d); adsr(g.gain, t, 0.9, { a: 0.03, s: 0.9, r: 0.08, peak: 0.06 });
      });
    },
  },
  ooh: {
    dur: 3, build(st) {
      const d = st.ch(1, 0, 0.3);
      crowdVoices(st, d, 22, ({ f0, pan }) => voice(st, d, rand(0, 0.25), rand(1.7, 2.3), { f0, glide: [[0.3, 1.12], [2.1, 0.78]], v1: 'oo', v2: 'oh', gain: 0.075, pan, breath: 0.4 }));
    },
  },
  laughter: {
    dur: 4.5, build(st) {
      const d = st.ch(1, 0, 0.3);
      crowdVoices(st, d, 16, ({ f0, pan }) => {
        const t = rand(0, 0.9), rate = rand(4.6, 6.2), count = Math.floor(rand(6, 12));
        const pulses = []; for (let k = 0; k < count; k++) pulses.push([k / rate + rand(-0.01, 0.01), rand(0.09, 0.15), Math.max(0.3, 1 - k * 0.06)]);
        voice(st, d, t, count / rate + 0.3, { f0: f0 * 1.1, glide: [[count / rate, 0.82]], v1: 'ah', v2: 'eh', gain: 0.16, pan, breath: 0.9, pulses });
      });
      applause(st, d, 0.6, 3.5, { people: 10, vel: 0.35 });
    },
  },
  drumroll: {
    dur: 5.5, build(st) {
      const ch = st.ch(1, 0, 0.15);
      for (let t = 0, k = 0; t < 3.6; t += 1 / 26, k++) I.snare(st, ch, t + rand(0, 0.004), (0.18 + (t / 3.6) * 0.7) * (k % 2 ? 0.85 : 1));
      I.crash(st, ch, 3.7, 1.2, 1.8); I.kick(st, ch, 3.7, 1.1); I.tom(st, ch, 3.7, 80, 1);
    },
  },
  // ---- utility ----
  ident: { dur: 1.5, build(st) { const L = st.ch(1, -1, 0), R = st.ch(1, 1, 0); tone(st, L, 0, 0.6, 880); tone(st, R, 0.75, 0.6, 660); } },
};

function tone(st, dest, t, d, f) { const o = st.osc('sine', f, t, t + d), g = st.gain(); o.connect(g); g.connect(dest); adsr(g.gain, t, d - 0.02, { a: 0.01, s: 1, r: 0.02, peak: 0.5 }); }

function buzzIn(st, f) {
  const ch = st.ch(1, 0, 0.12);
  const o1 = st.osc('square', f, 0, 0.6), o2 = st.osc('square', f * 1.5, 0, 0.6, 8);
  o1.frequency.setValueAtTime(f * 0.97, 0); o1.frequency.linearRampToValueAtTime(f, 0.04);
  const trem = st.osc('square', 32, 0, 0.6), tg = st.gain(0.35), g = st.gain(0.6);
  trem.connect(tg); tg.connect(g.gain);
  const f2 = st.filter('lowpass', 3500, 1);
  o1.connect(f2); o2.connect(f2); f2.connect(g);
  const env = st.gain(); g.connect(env); env.connect(ch);
  adsr(env.gain, 0, 0.48, { a: 0.004, d: 0.1, s: 0.85, r: 0.04, peak: 0.32 });
}

function buzzer(st, t, d, vel = 1, pitch = 1) {
  const ch = st.ch(1, 0, 0.08), end = t + d + 0.1;
  const base = 122 * pitch;
  const src = [st.osc('sawtooth', base, t, end), st.osc('sawtooth', base * 1.04, t, end), st.osc('square', base / 2, t, end), st.osc('sawtooth', base * 2.01, t, end)];
  const shaper = st.c.createWaveShaper();
  const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; curve[i] = Math.tanh(x * 3); }
  shaper.curve = curve;
  const mix = st.gain(0.4), f = st.filter('lowpass', 2600, 1.2), g = st.gain();
  src.forEach((o) => o.connect(mix)); mix.connect(shaper); shaper.connect(f); f.connect(g); g.connect(ch);
  adsr(g.gain, t, d, { a: 0.006, d: 0.05, s: 0.95, r: 0.03, peak: 0.42 * vel });
}

function countdown(st, secs) {
  const ch = st.ch(1, 0, 0.08);
  for (let k = 0; k < secs; k++) {
    const last = secs - k <= 5;
    I.woodblock(st, ch, k, last ? 1650 : 1150, last ? 0.95 : 0.6);
    if (last) I.woodblock(st, ch, k + 0.5, 1650, 0.35);
  }
  buzzer(st, secs, 1.4, 1, 1.4);
}

// ------------------------------------------------------------- rendering ----
export async function renderSound(id, sampleRate) {
  const def = SOUNDS[id.split('#')[0]]; // 'cheer#2' = a second take of 'cheer'
  if (!def) throw new Error(`Unknown sound: ${id}`);
  const tail = def.loop ? 2.5 : 0.6;
  const len = Math.ceil((def.dur + tail) * sampleRate);
  const c = new OfflineAudioContext(2, len, sampleRate);
  def.build(new Studio(c));
  let buf = await c.startRendering();
  if (def.loop) buf = foldLoop(buf, Math.round(def.dur * sampleRate), sampleRate);
  normalize(buf, 0.89);
  return buf;
}

// fold reverb/decay tail back onto the start so the loop is seamless
function foldLoop(src, loopLen, sr) {
  const out = new AudioBuffer({ length: loopLen, numberOfChannels: 2, sampleRate: sr });
  for (let ch = 0; ch < 2; ch++) {
    const s = src.getChannelData(ch), d = out.getChannelData(ch);
    for (let i = 0; i < loopLen; i++) d[i] = s[i] + (i + loopLen < s.length ? s[i + loopLen] : 0);
  }
  return out;
}

function normalize(buf, target) {
  let peak = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  }
  if (peak < 1e-5) return;
  const k = target / peak;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
}
