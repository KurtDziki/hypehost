import { Engine, posToDb } from './engine.js';
import { renderSound, SOUNDS, SYNTH_VERSION } from './synth.js';
import { loadSettings, saveSettings, putSound, getSound, deleteSound, putRendered, getRendered, pruneRendered } from './storage.js';
import surveyShowdown from './boards/survey-showdown.js';
import { initGame } from './feud/control.js';

const BOARDS = [surveyShowdown];
const BUSES = [
  { id: 'music', name: 'Music', color: '#ffc23d', ducked: true },
  { id: 'sfx', name: 'SFX', color: '#3ddc84', ducks: true },
  { id: 'crowd', name: 'Crowd', color: '#60a5fa', ducks: true },
  { id: 'timer', name: 'Timer', color: '#ff2d87' },
];
const MODE_ICON = { toggle: '⏯', retrigger: '↺', overlap: '⧉', hold: '✋' };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((c) => c != null && el.append(c.nodeType ? c : document.createTextNode(c)));
  return el;
};

// ------------------------------------------------------------------ state ---
const S = Object.assign({
  boardId: BOARDS[0].id, mixer: {}, master: { pos: 0.75, mute: false }, patch: {},
  deviceId: 'default', duck: { on: true, db: -12 }, exclusiveMusic: true, mixerOpen: true, pads: {}, tab: 'sounds',
}, loadSettings());
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => saveSettings(S), 250); };

const engine = new Engine();
const builtin = new Map(); // soundId -> AudioBuffer
const custom = new Map(); // `${board}/${pad}` -> [{ uid, name, type, data, buffer }]
const cursor = new Map(); // padId -> index of the last track played
let board = BOARDS.find((b) => b.id === S.boardId) || BOARDS[0];
let editing = false;
let editPadId = null;

BUSES.forEach((b) => {
  const bus = engine.addBus(b);
  const m = S.mixer[b.id] || {};
  bus.pos = m.pos ?? 0.75; bus.mute = !!m.mute; bus.solo = !!m.solo;
  bus.patch = { start: 0, fmt: 'stereo', ...(S.patch[b.id] || {}) };
});
engine.master = { ...S.master };
engine.setDuck(S.duck);
engine.exclusiveMusic = S.exclusiveMusic;
engine.applyGains();
engine.rebuildOutput();

// ------------------------------------------------------------------- pads ---
const padKey = (id) => `${board.id}/${id}`;
function allPads() { return board.sections.flatMap((s) => s.pads.map((p) => ({ ...p, color: s.color }))); }
function pad(id) {
  const base = allPads().find((p) => p.id === id);
  const ov = (S.pads[board.id] || {})[id] || {};
  return { mode: 'retrigger', loop: false, gain: 0, ...base, ...ov };
}
function setOverride(id, patch) {
  S.pads[board.id] = S.pads[board.id] || {};
  S.pads[board.id][id] = { ...(S.pads[board.id][id] || {}), ...patch };
  save();
}
// ---------------------------------------------------- multi-track pads ---
// A pad can hold several tracks: its built-in variations and/or your own files.
// Each tap plays the next one, in order or at random (never the same twice in a row).
const builtinIds = (p) => (p.sound ? [p.sound, ...[...Array(Math.max(0, (p.variants || 1) - 1))].map((_, k) => `${p.sound}#${k + 2}`)] : []);
const customTracks = (id) => custom.get(padKey(id)) || [];
const usesBuiltin = (p) => p.useBuiltin ?? !customTracks(p.id).length;
function tracks(p) {
  const list = [];
  if (usesBuiltin(p)) builtinIds(p).forEach((bid, k, all) => list.push({ kind: 'builtin', id: bid, name: all.length > 1 ? `HypeHost built-in · take ${k + 1}` : 'HypeHost built-in', buffer: builtin.get(bid) }));
  customTracks(p.id).forEach((t) => list.push({ kind: 'custom', id: t.uid, name: t.name, buffer: t.buffer }));
  return list;
}
function nextIndex(p, n) {
  const last = cursor.has(p.id) ? cursor.get(p.id) : -1;
  if (n <= 1) return 0;
  if ((p.order || 'sequential') === 'random') {
    let i; do { i = Math.floor(Math.random() * n); } while (i === last);
    return i;
  }
  return (last + 1) % n;
}

function trigger(id, index = null) {
  const p = pad(id);
  const list = tracks(p);
  if (!list.length) return toast('This pad has no sounds — open Edit to add some.');
  // tapping a playing toggle pad stops it rather than advancing
  if (p.mode === 'toggle' && index == null && engine.isPlaying(id)) { engine.stopPad(id, 0.6); return; }
  const i = index ?? nextIndex(p, list.length);
  const t = list[i];
  if (!t.buffer) return toast('That sound is still loading…');
  cursor.set(id, i);
  engine.resume();
  engine.play(p, t.buffer);
  flash(id);
  if (editPadId === id) renderTrackList();
}
function flash(id) {
  $$(`.pad[data-id="${id}"]`).forEach((el) => { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); });
}

function renderBoard() {
  const root = $('#board');
  root.innerHTML = '';
  board.sections.forEach((sec) => {
    const grid = h('div', { class: 'pad-grid' });
    sec.pads.forEach((base) => grid.append(padEl(base.id, sec.color)));
    const n = sec.pads.length > 4 ? Math.ceil(sec.pads.length / 2) : sec.pads.length;
    root.append(h('section', { class: 'sec', style: `--c:${sec.color};--n:${n}` },
      h('h3', { class: 'sec-title' }, h('span', { class: 'dot' }), sec.title), grid));
  });
}

function padEl(id, color) {
  const p = pad(id);
  const list = tracks(p);
  const isCustom = customTracks(id).length > 0;
  const ready = list.some((t) => t.buffer);
  const el = h('button', { class: `pad${p.big ? ' big' : ''}${ready ? '' : ' loading'}`, 'data-id': id, style: `--c:${color}`, 'aria-label': `${p.label} ${p.sub || ''}` },
    h('span', { class: 'pad-ring' }),
    h('span', { class: 'pad-top' },
      h('span', { class: 'pad-key' }, (p.key || '').toUpperCase()),
      h('span', { class: 'pad-flags' },
        isCustom ? h('span', { class: 'flag custom', title: 'Has your own sounds' }, '★') : null,
        list.length > 1 ? h('span', { class: 'flag multi', title: `${list.length} tracks, ${p.order === 'random' ? 'random' : 'in order'}` }, `${p.order === 'random' ? '⤨' : '→'}${list.length}`) : null,
        p.loop ? h('span', { class: 'flag', title: 'Loops' }, '∞') : null,
        h('span', { class: 'flag', title: p.mode }, MODE_ICON[p.mode]),
        h('span', { class: `bus-tag bus-${p.bus}` }, BUSES.find((b) => b.id === p.bus)?.name || p.bus))),
    h('span', { class: 'pad-label' }, p.label),
    h('span', { class: 'pad-sub' }, p.sub || ''),
    h('span', { class: 'pad-time' }),
    h('span', { class: 'pad-edit' }, '✎'));

  el.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    e.preventDefault();
    if (editing) return openEditor(id);
    trigger(id);
    if (pad(id).mode === 'hold') {
      el.setPointerCapture(e.pointerId);
      const up = () => { engine.stopPad(id, 0.15); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
  });
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); openEditor(id); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); trigger(id); } });
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drop'); });
  el.addEventListener('dragleave', () => el.classList.remove('drop'));
  el.addEventListener('drop', (e) => {
    e.preventDefault(); el.classList.remove('drop');
    const fs = [...(e.dataTransfer.files || [])];
    if (fs.length) addFiles(id, fs);
  });
  return el;
}
function refreshPad(id) {
  $$(`.pad[data-id="${id}"]`).forEach((old) => old.replaceWith(padEl(id, pad(id).color)));
}

// ---------------------------------------------------------- custom sounds ---
const uid = () => Math.random().toString(36).slice(2, 10);
async function saveTracks(id) {
  const list = customTracks(id);
  if (!list.length) return deleteSound(padKey(id));
  return putSound(padKey(id), { items: list.map(({ uid: u, name, type, data }) => ({ uid: u, name, type, data })) });
}
async function addFiles(id, files) {
  const had = customTracks(id).length;
  const list = [...customTracks(id)];
  let ok = 0;
  for (const file of files) {
    try {
      const data = await file.arrayBuffer();
      const buffer = await engine.ctx.decodeAudioData(data.slice(0));
      list.push({ uid: uid(), name: file.name, type: file.type, data, buffer });
      ok++;
    } catch (err) {
      console.error(err);
      toast(`Could not read “${file.name}”. Try MP3, WAV, M4A or OGG.`);
    }
  }
  if (!ok) return;
  custom.set(padKey(id), list);
  await saveTracks(id);
  refreshPad(id);
  if (editPadId === id) fillEditor();
  const p = pad(id);
  toast(`Added ${ok} sound${ok > 1 ? 's' : ''} to ${p.label}` + (!had && !usesBuiltin(p) ? ' — built-in sound switched off (turn it back on in Edit)' : ''));
}
async function loadCustomSounds() {
  for (const p of allPads()) {
    try {
      const rec = await getSound(padKey(p.id));
      if (!rec) continue;
      const items = rec.items || [{ uid: uid(), name: rec.name, type: rec.type, data: rec.data }]; // v1 single-file format
      const list = [];
      for (const it of items) list.push({ ...it, buffer: await engine.ctx.decodeAudioData(it.data.slice(0)) });
      custom.set(padKey(p.id), list);
    } catch (e) { console.warn('custom sound failed', p.id, e); }
  }
}

// ------------------------------------------------------------------ mixer ---
const DB_MARKS = [10, 0, -10, -30, -60];
function dbToPosApprox(db) { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (posToDb(m) < db) lo = m; else hi = m; } return (lo + hi) / 2; }
const fmtDb = (db) => (db === -Infinity || db < -89 ? '−∞' : `${db > 0 ? '+' : ''}${db.toFixed(1)}`);
const patchLabel = (b) => {
  const p = engine.effectivePatch(b);
  if (p.start < 0) return 'Off';
  return (p.fmt === 'stereo' ? `${p.start + 1}-${p.start + 2}` : `${p.start + 1}`) + (p.fallback ? ' !' : '');
};

function renderMixer() {
  const m = $('#mixer');
  m.innerHTML = '';
  const strips = h('div', { class: 'strips' });
  [...BUSES.map((b) => engine.buses[b.id]), { id: 'master', name: 'Master', color: '#ffffff', master: true }].forEach((b) => strips.append(stripEl(b)));
  m.append(h('div', { class: 'mixer-head' }, h('span', { class: 'eyebrow' }, 'Mixer'), h('button', { class: 'link', onclick: openPatch }, 'Patch outputs →')), strips);

  const duckAmt = h('input', { type: 'range', min: -30, max: -3, step: 1, value: S.duck.db });
  const duckVal = h('span', { class: 'val' }, `${S.duck.db} dB`);
  duckAmt.addEventListener('input', () => { S.duck.db = +duckAmt.value; duckVal.textContent = `${S.duck.db} dB`; engine.setDuck(S.duck); save(); });
  m.append(h('div', { class: 'mixer-opts' },
    toggleRow('Duck music under SFX & crowd', S.duck.on, (v) => { S.duck.on = v; engine.setDuck(S.duck); save(); }),
    h('label', { class: 'opt-range' }, h('span', {}, 'Duck depth ', duckVal), duckAmt),
    toggleRow('One music track at a time', S.exclusiveMusic, (v) => { S.exclusiveMusic = v; engine.exclusiveMusic = v; save(); })));
}
function toggleRow(label, on, cb) {
  const sw = h('button', { class: `switch${on ? ' on' : ''}`, role: 'switch', 'aria-checked': on ? 'true' : 'false' });
  sw.addEventListener('click', () => { const v = !sw.classList.contains('on'); sw.classList.toggle('on', v); sw.setAttribute('aria-checked', v); cb(v); });
  return h('div', { class: 'opt' }, h('span', {}, label), sw);
}

function stripEl(b) {
  const isM = b.id === 'master';
  const st = isM ? engine.master : b;
  const readout = h('div', { class: 'db' }, fmtDb(posToDb(st.pos)));
  const scale = h('div', { class: 'scale' }, DB_MARKS.map((d) => h('span', { style: `bottom:calc(${dbToPosApprox(d) * 100}% )` }, d > 0 ? `+${d}` : d)));
  const cap = h('div', { class: 'cap' });
  const fader = h('div', { class: 'fader', role: 'slider', 'aria-label': `${b.name} fader`, tabindex: 0 }, h('div', { class: 'track' }), scale, cap);
  const meter = h('div', { class: 'meter', 'data-meter': b.id }, [0, 1].map(() => h('div', { class: 'mch' }, h('div', { class: 'mfill' }), h('div', { class: 'mpeak' }))));
  const place = () => { cap.style.bottom = `calc(${st.pos} * (100% - 34px))`; readout.textContent = fmtDb(posToDb(st.pos)); fader.setAttribute('aria-valuetext', `${fmtDb(posToDb(st.pos))} dB`); };
  const set = (pos) => {
    pos = Math.max(0, Math.min(1, pos));
    engine.setFader(b.id, pos);
    if (isM) S.master.pos = pos; else (S.mixer[b.id] = S.mixer[b.id] || {}).pos = pos;
    place(); save();
  };
  let lastTap = 0;
  fader.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now - lastTap < 300) { set(0.75); lastTap = 0; return; } // double-tap = 0 dB
    lastTap = now;
    fader.setPointerCapture(e.pointerId);
    const r = fader.getBoundingClientRect();
    const capR = cap.getBoundingClientRect();
    const grabOffset = e.clientY >= capR.top && e.clientY <= capR.bottom ? e.clientY - (capR.top + capR.height / 2) : 0;
    const move = (ev) => set(1 - (ev.clientY - grabOffset - r.top - 17) / (r.height - 34));
    if (!grabOffset) move(e);
    const up = () => { fader.removeEventListener('pointermove', move); fader.removeEventListener('pointerup', up); fader.removeEventListener('pointercancel', up); };
    fader.addEventListener('pointermove', move); fader.addEventListener('pointerup', up); fader.addEventListener('pointercancel', up);
  });
  fader.addEventListener('wheel', (e) => { e.preventDefault(); set(st.pos - e.deltaY * 0.0008); }, { passive: false });
  fader.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); set(st.pos + 0.02); }
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); set(st.pos - 0.02); }
  });
  place();

  const mute = h('button', { class: `mbtn mute${st.mute ? ' on' : ''}` }, 'M');
  mute.addEventListener('click', () => {
    const v = !mute.classList.contains('on'); mute.classList.toggle('on', v); engine.setMute(b.id, v);
    if (isM) S.master.mute = v; else (S.mixer[b.id] = S.mixer[b.id] || {}).mute = v; save();
  });
  const btns = [mute];
  if (!isM) {
    const solo = h('button', { class: `mbtn solo${st.solo ? ' on' : ''}` }, 'S');
    solo.addEventListener('click', () => { const v = !solo.classList.contains('on'); solo.classList.toggle('on', v); engine.setSolo(b.id, v); (S.mixer[b.id] = S.mixer[b.id] || {}).solo = v; save(); });
    btns.push(solo);
  }
  return h('div', { class: `strip${isM ? ' master' : ''}`, style: `--c:${b.color}` },
    h('div', { class: 'strip-name' }, b.name),
    h('button', { class: 'out-tag', title: 'Output patch', onclick: openPatch }, isM ? `${engine.channels} ch` : `→ ${patchLabel(b)}`),
    readout,
    h('div', { class: 'strip-body' }, meter, fader),
    h('div', { class: 'strip-btns' }, btns));
}

// meters + pad progress + now playing
const peaks = {};
function tick() {
  const lv = engine.levels();
  for (const [id, chs] of Object.entries(lv)) {
    const el = $(`.meter[data-meter="${id}"]`);
    if (!el) continue;
    const mchs = el.children;
    chs.forEach((p, i) => {
      const db = p > 0 ? 20 * Math.log10(p) : -90;
      const pos = Math.max(0, Math.min(1, (db + 60) / 66));
      const k = `${id}${i}`;
      peaks[k] = Math.max(pos, (peaks[k] || 0) - 0.006);
      mchs[i].firstChild.style.clipPath = `inset(${(1 - pos) * 100}% 0 0 0)`;
      mchs[i].lastChild.style.bottom = `${peaks[k] * 100}%`;
      mchs[i].lastChild.classList.toggle('clip', peaks[k] > 0.97);
    });
  }
  $$('.pad').forEach((el) => {
    const pr = engine.progress(el.dataset.id);
    el.classList.toggle('on', !!pr);
    if (pr) {
      el.style.setProperty('--p', (pr.elapsed / pr.dur).toFixed(4));
      const t = el.querySelector('.pad-time');
      const txt = pr.loop ? '∞' : `${Math.max(0, Math.ceil(pr.dur - pr.elapsed))}s`;
      if (t.textContent !== txt) t.textContent = txt;
    }
  });
  requestAnimationFrame(tick);
}

function renderNowPlaying() {
  const np = $('#nowPlaying');
  const vs = [...engine.voices].filter((v) => !v.stopped);
  const seen = new Set();
  np.innerHTML = '';
  if (!vs.length) { np.append(h('span', { class: 'np-idle' }, 'Ready')); return; }
  vs.forEach((v) => {
    if (seen.has(v.padId)) return; seen.add(v.padId);
    const p = pad(v.padId);
    np.append(h('button', { class: 'np-chip', style: `--c:${p.color}`, title: 'Tap to stop', onclick: () => engine.stopPad(v.padId, 0.4) }, h('i'), p.label, h('b', {}, '✕')));
  });
}
engine.addEventListener('voices', renderNowPlaying);

// ----------------------------------------------------------------- editor ---
function openEditor(id) {
  editPadId = id;
  const busSel = $('#edBus');
  busSel.innerHTML = '';
  BUSES.forEach((b) => busSel.append(h('option', { value: b.id }, b.name)));
  fillEditor();
  showSheet('#editor');
}
function fillEditor() {
  const p = pad(editPadId);
  $('#edLabel').value = p.label; $('#edSub').value = p.sub || '';
  $('#edBus').value = p.bus; $('#edMode').value = p.mode; $('#edLoop').checked = !!p.loop;
  $('#edKey').value = (p.key || '').toUpperCase();
  $('#edGain').value = p.gain || 0; $('#edGainVal').textContent = `${p.gain > 0 ? '+' : ''}${p.gain || 0} dB`;
  $('#edOrder').value = p.order || 'sequential';
  const n = builtinIds(p).length;
  $('#edBuiltin').checked = usesBuiltin(p);
  $('#edBuiltin').disabled = !n;
  $('#edBuiltinN').textContent = n > 1 ? `(${n} variations)` : '';
  $('#edClear').disabled = !customTracks(editPadId).length;
  renderTrackList();
}
function renderTrackList() {
  const p = pad(editPadId);
  const list = tracks(p);
  const ul = $('#edTracks');
  ul.innerHTML = '';
  if (!list.length) { ul.append(h('li', { class: 'empty' }, 'No sounds on this pad yet — add some below.')); return; }
  const last = cursor.has(p.id) ? cursor.get(p.id) : -1;
  const next = p.order === 'random' ? -1 : (last + 1) % list.length;
  const custList = customTracks(editPadId);
  list.forEach((t, i) => {
    const ci = custList.findIndex((c) => c.uid === t.id);
    const move = async (d) => {
      const arr = [...custList]; const j = ci + d;
      if (j < 0 || j >= arr.length) return;
      [arr[ci], arr[j]] = [arr[j], arr[ci]];
      custom.set(padKey(editPadId), arr); cursor.delete(editPadId);
      await saveTracks(editPadId); refreshPad(editPadId); renderTrackList();
    };
    const remove = async () => {
      custom.set(padKey(editPadId), custList.filter((c) => c.uid !== t.id)); cursor.delete(editPadId);
      await saveTracks(editPadId); refreshPad(editPadId); fillEditor();
    };
    ul.append(h('li', { class: `track${i === last ? ' last' : ''}` },
      h('button', { class: 'tbtn play', title: 'Play this one', onclick: () => trigger(editPadId, i) }, '▶'),
      h('span', { class: 'tname' }, t.kind === 'custom' ? h('b', { class: 'gold' }, '★ ') : null, t.name),
      i === next ? h('span', { class: 'tag-next' }, 'next') : null,
      i === last ? h('span', { class: 'tag-last' }, 'last played') : null,
      t.kind === 'custom' ? h('span', { class: 'tctl' },
        h('button', { class: 'tbtn', title: 'Move up', disabled: ci === 0, onclick: () => move(-1) }, '↑'),
        h('button', { class: 'tbtn', title: 'Move down', disabled: ci === custList.length - 1, onclick: () => move(1) }, '↓'),
        h('button', { class: 'tbtn del', title: 'Remove', onclick: remove }, '✕')) : null));
  });
}
function bindEditor() {
  const upd = (patch) => { setOverride(editPadId, patch); refreshPad(editPadId); };
  $('#edLabel').addEventListener('input', (e) => upd({ label: e.target.value }));
  $('#edSub').addEventListener('input', (e) => upd({ sub: e.target.value }));
  $('#edBus').addEventListener('change', (e) => upd({ bus: e.target.value }));
  $('#edMode').addEventListener('change', (e) => upd({ mode: e.target.value }));
  $('#edLoop').addEventListener('change', (e) => upd({ loop: e.target.checked }));
  $('#edGain').addEventListener('input', (e) => { const g = +e.target.value; $('#edGainVal').textContent = `${g > 0 ? '+' : ''}${g} dB`; upd({ gain: g }); });
  $('#edKey').addEventListener('keydown', (e) => {
    e.preventDefault(); e.stopPropagation();
    let k = e.key.length === 1 ? e.key.toLowerCase() : '';
    if (k === ' ') return toast('Space is reserved for STOP');
    if (e.key !== 'Backspace' && e.key !== 'Delete' && !k) return;
    if (k) allPads().forEach((o) => { if (o.id !== editPadId && pad(o.id).key === k) { setOverride(o.id, { key: '' }); refreshPad(o.id); toast(`Moved key ${k.toUpperCase()} from ${pad(o.id).label}`); } });
    e.target.value = k.toUpperCase();
    upd({ key: k });
  });
  $('#edFile').addEventListener('change', (e) => { const fs = [...e.target.files]; if (fs.length) addFiles(editPadId, fs); e.target.value = ''; });
  $('#edPreview').addEventListener('click', () => trigger(editPadId));
  $('#edOrder').addEventListener('change', (e) => { upd({ order: e.target.value }); renderTrackList(); });
  $('#edBuiltin').addEventListener('change', (e) => { upd({ useBuiltin: e.target.checked }); cursor.delete(editPadId); renderTrackList(); });
  $('#edClear').addEventListener('click', async () => {
    custom.delete(padKey(editPadId)); await deleteSound(padKey(editPadId));
    setOverride(editPadId, { useBuiltin: true }); cursor.delete(editPadId);
    refreshPad(editPadId); fillEditor(); toast('Removed your sounds — back to the built-in');
  });
  $('#edRestore').addEventListener('click', async () => {
    if (S.pads[board.id]) delete S.pads[board.id][editPadId];
    custom.delete(padKey(editPadId)); await deleteSound(padKey(editPadId)); cursor.delete(editPadId);
    save(); refreshPad(editPadId); fillEditor(); toast('Pad reset');
  });
}

// ------------------------------------------------------------------ patch ---
async function openPatch() {
  showSheet('#patch');
  await fillDevices();
  renderMatrix();
}
async function fillDevices() {
  const sel = $('#deviceSelect');
  const info = $('#deviceInfo');
  sel.innerHTML = '';
  if (!engine.canPickDevice) {
    sel.append(h('option', {}, 'System output'));
    sel.disabled = true;
    $('#btnDeviceNames').hidden = true;
    info.innerHTML = 'This browser can’t pick an output device or open more than 2 channels (Safari / iPad). Audio plays through the system output — try the <b>Split L/R mono</b> preset to get two separate feeds (e.g. music left, effects right).';
    return;
  }
  const outs = await engine.listOutputs();
  const named = outs.some((d) => d.label);
  $('#btnDeviceNames').hidden = named;
  sel.append(h('option', { value: 'default' }, 'System default'));
  outs.filter((d) => d.deviceId !== 'default' && d.deviceId).forEach((d, i) => sel.append(h('option', { value: d.deviceId }, d.label || `Output ${i + 1}`)));
  sel.value = [...sel.options].some((o) => o.value === engine.deviceId) ? engine.deviceId : 'default';
  info.textContent = `${engine.channels} output channels available on this device.` + (engine.channels <= 2 ? ' (If your interface has more outputs, select it here. On Windows, also set the device to its full channel count in Sound settings.)' : '');
}
function renderMatrix() {
  const t = $('#matrix');
  const n = engine.channels;
  t.innerHTML = '';
  t.append(h('tr', {}, h('th', {}, 'Channel'), h('th', {}, 'Format'), [...Array(n)].map((_, i) => h('th', { class: 'onum' }, i + 1)), h('th', {}, '')));
  BUSES.forEach((def) => {
    const b = engine.buses[def.id];
    const p = engine.effectivePatch(b);
    const fmt = h('select', {}, h('option', { value: 'stereo' }, 'Stereo'), h('option', { value: 'mono' }, 'Mono'), h('option', { value: 'off' }, 'Off'));
    fmt.value = b.patch.start < 0 ? 'off' : b.patch.fmt;
    fmt.addEventListener('change', () => {
      if (fmt.value === 'off') setPatch(def.id, { start: -1 });
      else setPatch(def.id, { fmt: fmt.value, start: Math.max(0, Math.min(b.patch.start < 0 ? 0 : b.patch.start, n - (fmt.value === 'stereo' ? 2 : 1))) });
    });
    const cells = [...Array(n)].map((_, i) => {
      const on = p.start >= 0 && (i === p.start || (p.fmt === 'stereo' && i === p.start + 1));
      const lbl = on ? (p.fmt === 'stereo' ? (i === p.start ? 'L' : 'R') : 'M') : '';
      const td = h('td', { class: `cell${on ? ' on' : ''}`, style: `--c:${def.color}` }, h('button', { 'aria-label': `${def.name} to output ${i + 1}` }, lbl));
      td.firstChild.addEventListener('click', () => {
        const f = b.patch.fmt || 'stereo';
        setPatch(def.id, { start: f === 'stereo' ? Math.min(i, n - 2) : i, fmt: f });
      });
      return td;
    });
    const ident = h('button', { class: 'btn chip' }, 'Ident');
    ident.addEventListener('click', () => { engine.resume(); engine.play({ id: `ident-${def.id}`, bus: def.id, mode: 'retrigger', gain: -6 }, builtin.get('ident'), { exclusive: false }); });
    t.append(h('tr', {}, h('th', { class: 'rowname', style: `--c:${def.color}` }, h('i'), def.name), h('td', {}, fmt), cells, h('td', {}, ident)));
  });
}
function setPatch(id, patch) {
  engine.setPatch(id, patch);
  S.patch[id] = { ...engine.buses[id].patch };
  save(); renderMatrix(); renderMixer();
}
const PRESETS = {
  stereo: { music: [0, 'stereo'], sfx: [0, 'stereo'], crowd: [0, 'stereo'], timer: [0, 'stereo'] },
  four: { music: [0, 'stereo'], sfx: [2, 'stereo'], crowd: [2, 'stereo'], timer: [2, 'stereo'] },
  x32: { music: [0, 'stereo'], sfx: [2, 'stereo'], crowd: [4, 'stereo'], timer: [6, 'stereo'] },
  split: { music: [0, 'mono'], sfx: [1, 'mono'], crowd: [1, 'mono'], timer: [1, 'mono'] },
};
function bindPatch() {
  $('#deviceSelect').addEventListener('change', async (e) => {
    try { await engine.setDevice(e.target.value); S.deviceId = e.target.value; save(); }
    catch (err) { console.error(err); toast('Could not open that device.'); }
    await fillDevices(); renderMatrix(); renderMixer();
  });
  $('#btnDeviceNames').addEventListener('click', async () => {
    try { await engine.unlockDeviceNames(); } catch (e) { toast('Permission was not granted — device names stay hidden.'); }
    fillDevices();
  });
  $('#btnDeviceRefresh').addEventListener('click', () => fillDevices());
  $$('[data-preset]').forEach((btn) => btn.addEventListener('click', () => {
    const pr = PRESETS[btn.dataset.preset];
    const need = Math.max(...Object.values(pr).map(([s, f]) => s + (f === 'stereo' ? 2 : 1)));
    if (need > engine.channels) toast(`This preset needs ${need} outputs — this device has ${engine.channels}. Extra channels fall back to 1-2.`);
    Object.entries(pr).forEach(([id, [start, fmt]]) => { engine.setPatch(id, { start, fmt }); S.patch[id] = { start, fmt }; });
    save(); renderMatrix(); renderMixer();
  }));
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (!$('#patch').hidden) fillDevices(); });
}

// ----------------------------------------------------------------- sheets ---
function showSheet(sel) {
  const el = $(sel);
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('open'));
}
function hideSheet(el) {
  el.classList.remove('open');
  setTimeout(() => { el.hidden = true; }, 200);
  if (el.id === 'editor') editPadId = null;
  if (el.id === 'qsheet') game?.render();
}
$$('.sheet').forEach((el) => {
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) hideSheet(el); });
});

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

// --------------------------------------------------------------- keyboard ---
const held = new Set();
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space') { e.preventDefault(); engine.stopAll(); return; }
  if (e.key === 'Escape') {
    const open = $$('.sheet').find((s) => !s.hidden);
    if (open) hideSheet(open); else engine.fadeAll(2);
    return;
  }
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  const p = allPads().map((x) => pad(x.id)).find((x) => x.key === k);
  if (p) { e.preventDefault(); trigger(p.id); held.add(k); }
});
document.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (!held.delete(k)) return;
  const p = allPads().map((x) => pad(x.id)).find((x) => x.key === k);
  if (p && p.mode === 'hold') engine.stopPad(p.id, 0.15);
});

// ---------------------------------------------------------------- top bar ---
function bindTop() {
  const sel = $('#boardSelect');
  BOARDS.forEach((b) => sel.append(h('option', { value: b.id, title: b.tagline }, b.name)));
  sel.append(h('option', { disabled: true }, 'More games coming soon…'));
  sel.value = board.id;
  sel.addEventListener('change', () => { board = BOARDS.find((b) => b.id === sel.value); S.boardId = board.id; save(); renderBoard(); });

  $('#btnStop').addEventListener('click', () => engine.stopAll());
  $('#btnFade').addEventListener('click', () => engine.fadeAll(2));
  $('#btnPatch').addEventListener('click', openPatch);
  $('#btnEdit').addEventListener('click', () => {
    editing = !editing;
    document.body.classList.toggle('editing', editing);
    $('#btnEdit').classList.toggle('on', editing);
    toast(editing ? 'Edit mode: tap a pad to change it. Right-click works any time.' : 'Edit mode off');
  });
  const applyMixer = () => { document.body.classList.toggle('mixer-closed', !S.mixerOpen); $('#btnMixer').classList.toggle('on', S.mixerOpen); };
  $('#btnMixer').addEventListener('click', () => { S.mixerOpen = !S.mixerOpen; applyMixer(); save(); });
  applyMixer();
}

// ----------------------------------------------------------------- start ----
let game;
function bindTabs() {
  const set = (tab) => {
    S.tab = tab; save();
    $$('.main-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    $('#board').hidden = tab !== 'sounds';
    $('#game').hidden = tab !== 'game';
    if (tab === 'game') game.render();
  };
  $$('.main-tabs button').forEach((b) => b.addEventListener('click', () => set(b.dataset.tab)));
  set(S.tab === 'game' ? 'game' : 'sounds');
}

async function boot() {
  bindTop(); bindEditor(); bindPatch();
  renderBoard(); renderMixer(); renderNowPlaying();
  game = initGame({
    root: $('#game'),
    play: (id) => trigger(id),
    padEl: (id) => { const p = allPads().find((x) => x.id === id); return p ? padEl(id, p.color) : null; },
    toast, showSheet,
  });
  bindTabs();
  requestAnimationFrame(tick);

  const btn = $('#btnStart');
  btn.disabled = false;
  btn.addEventListener('click', async () => {
    await engine.resume();
    if (S.deviceId && S.deviceId !== 'default' && engine.canPickDevice) {
      try { await engine.setDevice(S.deviceId); renderMixer(); } catch (e) { toast('Saved audio interface not found — using system default.'); }
    }
    $('#splash').classList.add('gone');
    setTimeout(() => $('#splash').remove(), 500);
  });

  await loadCustomSounds().catch(() => {});
  renderBoard();
  await buildSounds();
}

// Build (or load from the on-device cache) every built-in sound.
// Short sound effects go first so the board is usable within a moment.
async function buildSounds() {
  const sr = engine.ctx.sampleRate;
  const cacheKey = (id) => `v${SYNTH_VERSION}/${id}/${sr}`;
  pruneRendered((k) => k.startsWith(`v${SYNTH_VERSION}/`)).catch(() => {});
  const ids = [...new Set([...BOARDS.flatMap((b) => b.sections.flatMap((s) => s.pads.flatMap(builtinIds))), 'ident'])]
    .sort((a, b) => SOUNDS[a.split('#')[0]].dur - SOUNDS[b.split('#')[0]].dur);
  const bar = $('#loadBar'), txt = $('#loadText');
  let done = 0;
  const finished = (id) => {
    done++;
    if (bar) bar.style.width = `${(done / ids.length) * 100}%`;
    if (txt) txt.textContent = done < ids.length ? `Building sounds… ${done}/${ids.length} — you can start now` : 'All sounds ready.';
    $$(`.pad`).forEach((el) => { if (builtinIds(pad(el.dataset.id)).includes(id)) el.classList.remove('loading'); });
  };
  const queue = [...ids];
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift();
      try {
        let buf = await getRendered(cacheKey(id)).catch(() => null);
        if (!buf) {
          buf = await renderSound(id, sr);
          putRendered(cacheKey(id), buf).catch(() => {});
        }
        builtin.set(id, buf);
      } catch (e) { console.error('sound build failed', id, e); }
      finished(id);
    }
  };
  const n = Math.max(2, Math.min(6, navigator.hardwareConcurrency || 4));
  await Promise.all([...Array(n)].map(worker));
  game?.render();
}
boot();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// handy for debugging from the console
window.hypehost = { engine, builtin, custom, S };
