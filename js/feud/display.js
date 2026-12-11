// Audience display for Survey Showdown. Driven by the Game tab in HypeHost.
import { loadGame, openChannel, currentRound, fmTotal, MAX_ANSWERS, FM_QUESTIONS } from './game.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const stage = $('#stage');
const preview = new URLSearchParams(location.search).has('preview');
if (preview) document.body.classList.add('preview');

let g = loadGame();
let built = { view: null, sig: null, fmSig: null };

// ------------------------------------------------------------- scaling ---
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
}
addEventListener('resize', fit); fit();

// --------------------------------------------------------- number tween ---
const tweens = new WeakMap();
function tweenNumber(el, to, ms = 900) {
  const from = +(el.dataset.v ?? el.textContent) || 0;
  el.dataset.v = to;
  if (from === to) { el.textContent = to; return; }
  cancelAnimationFrame(tweens.get(el));
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) tweens.set(el, requestAnimationFrame(step));
  };
  tweens.set(el, requestAnimationFrame(step));
  const box = el.closest('.team, .bank, .fm-total');
  if (box && to > from) { box.classList.remove('pulse'); void box.offsetWidth; box.classList.add('pulse'); }
}

// ---------------------------------------------------------------- views ---
function showView(v) {
  $$('.view').forEach((el) => el.classList.toggle('active', el.dataset.view === v));
}

function buildGrid() {
  const r = currentRound(g);
  const grid = $('#grid');
  grid.innerHTML = '';
  for (let i = 0; i < MAX_ANSWERS; i++) {
    const a = r.answers[i];
    const tile = document.createElement('div');
    tile.className = `tile${a ? '' : ' empty'}`;
    tile.style.setProperty('--i', i);
    tile.innerHTML = a
      // f2 / f3 are blank sides of the drum, seen only in the Classic TV rolling reveal
      ? `<div class="flip"><div class="face front"><span class="num">${i + 1}</span></div><div class="face f2"></div><div class="face f3"></div><div class="face back"><span class="ans"></span><span class="pts"></span></div></div>`
      : '<div class="flip"><div class="face front blank"></div></div>';
    if (a) { tile.querySelector('.ans').textContent = a.text; tile.querySelector('.pts').textContent = a.points; }
    grid.append(tile);
  }
  // pop-in
  grid.classList.remove('enter'); void grid.offsetWidth; grid.classList.add('enter');
}

function buildFast() {
  $$('.fm-col').forEach((col) => {
    col.innerHTML = '';
    for (let i = 0; i < FM_QUESTIONS; i++) {
      const row = document.createElement('div');
      row.className = 'fm-row';
      row.style.setProperty('--i', i);
      row.innerHTML = '<div class="fm-ans"><span></span></div><div class="fm-pts"><div class="fm-flip"><div class="face f"></div><div class="face b"><span></span></div></div></div>';
      col.append(row);
    }
  });
  $('.fm-board').classList.remove('enter'); void $('.fm-board').offsetWidth; $('.fm-board').classList.add('enter');
}

// Long answers: shrink the text to fit its tile, then allow two lines if needed
function fitText() {
  $$('.ans, .fm-ans span').forEach((el) => {
    const w = el.clientWidth;
    if (!w) return;
    const key = `${el.textContent}|${w}`;
    if (el.dataset.fit === key) return;
    el.style.fontSize = ''; el.style.whiteSpace = ''; el.style.lineHeight = '';
    const base = parseFloat(getComputedStyle(el).fontSize);
    let size = base;
    while (el.scrollWidth > w + 1 && size > base * 0.62) { size -= 2; el.style.fontSize = `${size}px`; }
    if (el.scrollWidth > w + 1) {
      el.style.whiteSpace = 'normal'; el.style.lineHeight = '1.02';
      size = base * 0.62; el.style.fontSize = `${size}px`;
      const maxH = el.parentElement.clientHeight * 0.88; // two lines inside the tile
      while (el.scrollHeight > maxH && size > base * 0.4) { size -= 2; el.style.fontSize = `${size}px`; }
    }
    el.dataset.fit = key;
  });
}

function render(prev) {
  stage.className = `stage theme-${g.theme || 'classic'}`;
  $('#tTitle').textContent = g.title || 'SURVEY SHOWDOWN';
  $('#tTeam0').textContent = g.teams[0].name; $('#tTeam1').textContent = g.teams[1].name;

  const r = currentRound(g);
  const sig = JSON.stringify([g.round, r.answers.map((a) => [a.text, a.points])]);
  const viewChanged = built.view !== g.view;
  if (viewChanged) showView(g.view);

  // main board
  if (g.view === 'main' && (viewChanged || built.sig !== sig)) { buildGrid(); built.sig = sig; }
  if (g.view !== 'main') built.sig = null;
  $$('.team').forEach((el) => {
    const t = g.teams[+el.dataset.team];
    el.querySelector('.tname').textContent = t.name;
    tweenNumber(el.querySelector('.tscore'), t.score);
  });
  tweenNumber($('#bank'), g.bank, 700);
  $('#mult').textContent = r.mult === 2 ? 'DOUBLE POINTS' : r.mult === 3 ? 'TRIPLE POINTS' : '';
  $('#mult').classList.toggle('on', r.mult > 1);
  const q = $('#question');
  q.textContent = r.q; q.classList.toggle('on', !!g.showQuestion && !!r.q);
  q.classList.toggle('long', (r.q || '').length > 60);
  $$('#grid .tile').forEach((tile, i) => {
    const open = !!g.revealed[i];
    if (open && !tile.classList.contains('open') && built.view === g.view) { tile.classList.remove('flash'); void tile.offsetWidth; tile.classList.add('flash'); }
    tile.classList.toggle('open', open);
  });
  $$('#strikeDots i').forEach((d, i) => d.classList.toggle('on', i < g.strikes));

  // fast money
  const fmSig = 'fm';
  if (g.view === 'fast' && (viewChanged || built.fmSig !== fmSig)) { buildFast(); built.fmSig = fmSig; }
  if (g.view !== 'fast') built.fmSig = null;
  $$('.fm-col').forEach((col) => {
    const p = +col.dataset.p;
    col.classList.toggle('covered', p === 0 && g.fast.hideP1);
    [...col.children].forEach((row, i) => {
      const a = g.fast.players[p][i];
      const ans = row.querySelector('.fm-ans'), pts = row.querySelector('.fm-pts');
      ans.querySelector('span').textContent = a.text;
      ans.classList.toggle('show', a.showText && !!a.text);
      pts.querySelector('.b span').textContent = a.points === '' ? '' : a.points;
      pts.classList.toggle('show', a.showPts);
      pts.classList.toggle('zero', a.showPts && !(+a.points));
    });
  });
  tweenNumber($('#fmTotal'), fmTotal(g, 0) + fmTotal(g, 1), 800);
  $('#fmGoal').textContent = g.fast.target;
  $('.fm-total').classList.toggle('won', fmTotal(g, 0) + fmTotal(g, 1) >= g.fast.target);

  built.view = g.view;
  fitText();
}

// -------------------------------------------------------------- effects ---
let xT;
function strike(n) {
  const o = $('#xover');
  o.innerHTML = '';
  for (let i = 0; i < Math.max(1, Math.min(3, n)); i++) {
    const x = document.createElement('div');
    x.className = 'bigx'; x.style.setProperty('--i', i);
    x.innerHTML = '<svg viewBox="0 0 100 100"><path d="M18 18 L82 82 M82 18 L18 82"/></svg>';
    o.append(x);
  }
  o.classList.remove('show'); void o.offsetWidth; o.classList.add('show');
  clearTimeout(xT); xT = setTimeout(() => o.classList.remove('show'), 1700);
}

let clockT, clockEnd = 0;
function startClock(secs) {
  const c = $('#clock');
  clockEnd = performance.now() + secs * 1000;
  c.classList.add('on'); c.classList.remove('done');
  cancelAnimationFrame(clockT);
  const step = () => {
    const left = Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000));
    c.querySelector('span').textContent = left;
    c.classList.toggle('hurry', left <= 5 && left > 0);
    c.style.setProperty('--k', Math.max(0, (clockEnd - performance.now()) / (secs * 1000)));
    if (left > 0) clockT = requestAnimationFrame(step);
    else { c.classList.add('done'); setTimeout(() => c.classList.remove('on', 'done', 'hurry'), 2500); }
  };
  step();
}
function stopClock() { cancelAnimationFrame(clockT); $('#clock').classList.remove('on', 'hurry', 'done'); }

let bannerT;
function banner(text) {
  const b = $('#banner');
  b.querySelector('span').textContent = text;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('show'), 4200);
  confetti();
}

function confetti() {
  const cv = $('#confetti'), ctx = cv.getContext('2d');
  const colors = ['#ffcc33', '#ff2d87', '#2de2ff', '#3ddc84', '#ffffff', '#a855f7'];
  const parts = [...Array(260)].map(() => ({
    x: 960 + (Math.random() - 0.5) * 400, y: 600, vx: (Math.random() - 0.5) * 26, vy: -Math.random() * 30 - 12,
    r: Math.random() * 10 + 6, c: colors[Math.floor(Math.random() * colors.length)], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4,
  }));
  const t0 = performance.now();
  const step = (now) => {
    ctx.clearRect(0, 0, 1920, 1080);
    parts.forEach((p) => {
      p.vy += 0.7; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
    });
    if (now - t0 < 4500) requestAnimationFrame(step); else ctx.clearRect(0, 0, 1920, 1080);
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------- messages ---
const ch = openChannel((m) => {
  if (m.type === 'state') { g = m.game; render(); }
  else if (m.type === 'fx') {
    if (m.fx === 'strike') strike(m.n);
    else if (m.fx === 'timer') startClock(m.secs);
    else if (m.fx === 'stopTimer') stopClock();
    else if (m.fx === 'win') banner(m.text || 'WINNER!');
  }
});
ch.post({ type: 'hello' });
// a display opened on its own still follows saved changes
addEventListener('storage', (e) => { if (e.key === 'hypehost.feud.v1') { g = loadGame(); render(); } });

// ----------------------------------------------------------- fullscreen ---
function toggleFs() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.();
}
if (!preview) {
  addEventListener('dblclick', toggleFs);
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f') toggleFs(); });
  setTimeout(() => $('#fsHint').classList.add('gone'), 4000);
  let idle; addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2500); });
}

render();
document.fonts?.ready.then(() => { $$('[data-fit]').forEach((el) => delete el.dataset.fit); fitText(); });
