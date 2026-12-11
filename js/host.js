// HypeHost Host Notes: a step-by-step script for the host's iPad.
// It runs on its own (no connection to the board laptop), so every step shows
// what the board operator should be doing at the same moment.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((c) => c != null && el.append(c.nodeType ? c : document.createTextNode(c)));
  return el;
};

const STORE = 'hypehost.host.v1';
import { BUILTIN_SETS as BUILTIN, drawFast, setIdOf } from './feud/game.js';
const S = Object.assign({ step: 0, size: 0, peek: 'hidden', source: 'christmas', custom: null, teams: ['', ''] }, JSON.parse(localStorage.getItem(STORE) || '{}'));
const save = () => localStorage.setItem(STORE, JSON.stringify(S));

// Lines used when a question set has no host notes of its own
const GENERIC = {
  event: 'Survey Showdown',
  welcome: ['Welcome, everybody, to SURVEY SHOWDOWN!', 'Tonight two teams go head to head to guess what 100 people said.', 'Let’s give a big thank-you to everyone who helped set up tonight!'],
  prayer: '',
  teams: ['Let’s meet our teams! Captain, tell us who you’ve got.'],
  rounds: [],
  fast: { intro: 'Our champions are playing FAST MONEY! Two players, five questions, 200 points to win.', quips: ['Player two, we’re sending you out of the room. No peeking!'], win: 'You did it! Give it up for our champions!', lose: 'So close! Let’s hear it for them anyway!' },
  closing: ['What a night! Let’s hear it one more time for both teams!', 'Thanks for coming, and good night!'],
};

let set = null; // { title, rounds, fast, host }

// --------------------------------------------------------------- loading ---
async function loadSet() {
  try {
    if (S.source === 'custom' && S.custom) set = S.custom;
    else if (S.source === 'device') {
      const g = JSON.parse(localStorage.getItem('hypehost.feud.v1'));
      set = { title: g.title, rounds: g.rounds, fast: g.fast.questions, host: null };
    } else {
      const b = BUILTIN.find((x) => x.id === S.source) || BUILTIN[0];
      set = await (await fetch(b.url)).json();
    }
  } catch (e) {
    console.error(e);
    toast('Couldn’t load that question set. Using the built-in one.');
    S.source = 'christmas';
    set = await (await fetch(BUILTIN[0].url)).json();
  }
  applyDraw();
  steps = buildSteps();
  S.step = Math.min(S.step, steps.length - 1);
  save(); fillSettings(); render();
}

// A set with a Fast Money pool: pick the same 5 questions the laptop picks
function applyDraw() {
  if (!set.fastPool?.length) return;
  S.draws = S.draws || {};
  const id = setIdOf(set);
  set.fast = drawFast(set.fastPool, id, S.draws[id] || 1);
}
const drawNo = () => (S.draws || {})[setIdOf(set)] || 1;

// ----------------------------------------------------------------- steps ---
// block types: cue(kind,text) · say(lines) · do(items) · card(round) · quips(lines) · timer(secs) · teams · fmlist(player)
let steps = [];
const team = (i) => S.teams[i] || (i ? 'Team B' : 'Team A');

function buildSteps() {
  const H = { ...GENERIC, ...(set.host || {}), fast: { ...GENERIC.fast, ...(set.host?.fast || {}) } };
  const title = set.title || H.event;
  const out = [];
  out.push({ title: 'Before the show', blocks: [
    { type: 'do', items: [
      'Teams: 2 teams of 4–5 players, plus a captain for each.',
      'Write down team names below so your lines use them.',
      'Tech check with the board operator: TV display open, sound coming out of the speakers.',
      'Set up the buzzer table (or a bell) between the two face-off players.',
      'Turn the iPad brightness up and silence notifications (Control Center → Focus).',
    ] },
    { type: 'teams' },
    { type: 'cue', kind: 'board', text: 'Title screen on the TV' },
    { type: 'cue', kind: 'sound', text: 'Walk-On Bed playing quietly as people arrive' },
  ] });
  out.push({ title: 'Welcome', blocks: [
    { type: 'cue', kind: 'sound', text: 'Theme Intro (wait for it to finish)' },
    { type: 'say', lines: H.welcome.map((l) => l.replace(/SURVEY SHOWDOWN|CHRISTMAS SHOWDOWN/g, title)) },
    { type: 'cue', kind: 'sound', text: 'Applause' },
  ] });
  if (H.prayer) out.push({ title: 'Opening prayer', blocks: [
    { type: 'do', items: ['Optional: ask the pastor or a volunteer to pray, or pray yourself.'] },
    { type: 'say', lines: [H.prayer] },
  ] });
  out.push({ title: 'Meet the teams', blocks: [
    { type: 'cue', kind: 'sound', text: 'Walk-On Bed under the introductions' },
    { type: 'say', lines: [`On my left, ${team(0)}! On my right, ${team(1)}!`, ...H.teams] },
    { type: 'cue', kind: 'sound', text: 'Applause after each team' },
  ] });
  out.push({ title: 'How to play', blocks: [
    { type: 'say', lines: [
      H.howto || 'Here’s how it works. We surveyed 100 people, and the most popular answers are on the board.',
      'Each round starts with a face-off. One player from each team, hand on the buzzer. First to buzz gets to answer.',
      'Whoever has the higher answer chooses: play the round, or pass it to the other team.',
      'The playing team goes down the line, one answer each. Find every answer on the board to win the points.',
      'But three wrong answers, three strikes, and the other team gets ONE chance to steal all the points.',
      multLine(set.rounds),
    ] },
  ] });
  set.rounds.forEach((r, i) => out.push(roundStep(r, i, H)));
  out.push({ title: 'Who goes to Fast Money?', blocks: [
    { type: 'cue', kind: 'board', text: 'Final scores on the TV' },
    { type: 'say', lines: ['Let’s look at the scoreboard…', 'And our winners, headed to FAST MONEY, are… [winning team]!'] },
    { type: 'cue', kind: 'sound', text: 'Team Wins! then Applause' },
    { type: 'say', lines: [`Let’s give it up for our runners-up too! You played a great game.`] },
  ] });
  out.push({ title: 'Fast Money: setup', blocks: [
    { type: 'cue', kind: 'board', text: 'Switch the TV to Fast Money' },
    { type: 'cue', kind: 'sound', text: 'Fast Money theme' },
    ...(set.fastPool ? [{ type: 'draw' }] : []),
    { type: 'say', lines: [H.fast.intro, 'Pick two players. Player two, you’ll step out where you can’t hear.', ...H.fast.quips] },
    { type: 'do', items: ['Send player 2 out of the room (or give them headphones with music).', 'Player 1 gets 20 seconds; player 2 gets 25.', 'If player 2 repeats an answer, you’ll hear the double buzz: say “Try again!”'] },
  ] });
  out.push({ title: 'Fast Money: player 1', blocks: [
    { type: 'say', lines: ['Player one, 20 seconds on the clock. Answer as fast as you can. If you get stuck, say “pass” and we’ll come back to it.', 'Ready? Start the clock!'] },
    { type: 'cue', kind: 'sound', text: '20 Sec Clock starts when you say “Start the clock!”' },
    { type: 'timer', secs: 20 },
    { type: 'fmlist', player: 1 },
    { type: 'do', items: ['Read each question, say the answer back so the board operator can type it.', 'Then reveal player 1’s answers one by one: “The survey said…”'] },
    { type: 'cue', kind: 'board', text: 'A then # to reveal each answer and its points, then Cover Player 1' },
  ] });
  out.push({ title: 'Fast Money: player 2', blocks: [
    { type: 'say', lines: ['Bring back player two! Your partner did great. Here’s the total so far…', 'You have 25 seconds. If you repeat an answer, you’ll hear this… and you try again. Start the clock!'] },
    { type: 'cue', kind: 'sound', text: '25 Sec Clock' },
    { type: 'timer', secs: 25 },
    { type: 'fmlist', player: 2 },
    { type: 'cue', kind: 'sound', text: 'Duplicate when an answer repeats' },
  ] });
  out.push({ title: 'Fast Money: the big reveal', blocks: [
    { type: 'cue', kind: 'sound', text: 'Drumroll before the last answer' },
    { type: 'say', lines: ['We need [points] more to win… Survey said…'] },
    { type: 'say', lines: [`If they WIN (200+): ${H.fast.win}`], tone: 'win' },
    { type: 'cue', kind: 'sound', text: '200 Points! (BOARD taps Winner! for confetti)' },
    { type: 'say', lines: [`If they fall short: ${H.fast.lose}`], tone: 'lose' },
    { type: 'cue', kind: 'sound', text: 'Applause (long one)' },
  ] });
  out.push({ title: 'Closing', blocks: [
    { type: 'cue', kind: 'sound', text: 'Theme Outro' },
    { type: 'say', lines: H.closing },
    { type: 'cue', kind: 'board', text: 'Back to the Title screen' },
  ] });
  return out;
}

// The rules line about double / triple rounds, from the set's own multipliers
function multLine(rounds) {
  const name = (i) => (i === rounds.length - 1 && i > 3 ? 'the last round' : `round ${i + 1}`);
  const parts = rounds.map((r, i) => (r.mult > 1 ? `${name(i)} is worth ${r.mult === 2 ? 'double' : 'triple'}` : null)).filter(Boolean);
  const tail = 'the team with the most points plays Fast Money!';
  if (!parts.length) return `The team with the most points at the end of the night plays Fast Money!`;
  const s = parts.join(', ');
  return `${s[0].toUpperCase()}${s.slice(1)}, and ${tail}`;
}

function roundStep(r, i, H) {
  const extra = H.rounds?.[i] || {};
  const mult = r.mult === 3 ? 'TRIPLE' : r.mult === 2 ? 'DOUBLE' : '';
  return { title: `Round ${i + 1}${mult ? ` (${mult.toLowerCase()} points)` : ''}`, blocks: [
    { type: 'cue', kind: 'board', text: `Main Board, round ${i + 1}` },
    { type: 'cue', kind: 'sound', text: 'Face-Off Bed while players come up' },
    { type: 'say', lines: [extra.intro || `Round ${i + 1}!${mult ? ` And the points are now ${mult}!` : ''}`, H.faceoff || 'Face-off players, hands on the buzzer. We surveyed 100 people…'] },
    { type: 'card', round: r, n: i + 1 },
    { type: 'do', items: [
      'First buzz answers. If it’s not #1, the other player gets a try.',
      '“Play or pass?”',
      'Go down the line on the playing team. Wrong answer = strike.',
      'Three strikes: other team huddles (Steal Bed) and gets ONE answer to steal.',
      `Award the round to the winner, then reveal any answers still hidden.`,
    ] },
    { type: 'quips', lines: extra.quips || ['Good answer! Good answer!', 'Survey says…', 'Ooh, so close!'] },
    { type: 'cue', kind: 'board', text: '“+ Bank → team”, then Reveal rest (one answer every 3 seconds: read each one out)' },
  ] };
}

// --------------------------------------------------------------- render ---
function render() {
  const st = steps[S.step];
  document.documentElement.style.setProperty('--scale', 1 + S.size * 0.12);
  document.body.dataset.peek = S.peek;
  $('#stepTitle').textContent = st.title;
  $('#stepCount').textContent = `Step ${S.step + 1} of ${steps.length} · ${set.title || 'Survey Showdown'}`;
  $('#progress').style.width = `${((S.step + 1) / steps.length) * 100}%`;
  $('#btnPrev').disabled = S.step === 0;
  $('#btnNext').textContent = S.step === steps.length - 1 ? 'Done ✓' : `Next: ${steps[S.step + 1].title} ▶`;
  const page = $('#page');
  page.replaceChildren(...st.blocks.map(block));
  page.scrollTop = 0;
  page.classList.remove('enter'); void page.offsetWidth; page.classList.add('enter');
  $$('#stepList li').forEach((li, i) => li.classList.toggle('on', i === S.step));
}

function block(b) {
  switch (b.type) {
    case 'cue': return h('div', { class: `cue-row ${b.kind}` }, h('span', { class: `cue ${b.kind}` }, b.kind === 'board' ? 'BOARD' : 'SOUND'), b.text);
    case 'say': return h('div', { class: `say${b.tone ? ` ${b.tone}` : ''}` }, h('div', { class: 'label' }, 'Say'), b.lines.map((l) => h('p', {}, l)));
    case 'do': return h('div', { class: 'do' }, h('div', { class: 'label' }, 'Do'), h('ul', {}, b.items.map((t) => h('li', {}, t))));
    case 'quips': return h('div', { class: 'quips' }, h('div', { class: 'label' }, 'Fun lines (use any)'), b.lines.map((l) => h('p', {}, l)));
    case 'card': return card(b.round, b.n);
    case 'timer': return timer(b.secs);
    case 'teams': return teamsForm();
    case 'fmlist': return fmList();
    case 'draw': return drawBox();
    default: return h('div');
  }
}

function card(r, n) {
  const total = r.answers.reduce((t, a) => t + (+a.points || 0), 0);
  const list = h('ol', { class: 'answers' }, r.answers.map((a) => h('li', {}, h('span', { class: 'a' }, a.text, a.ref ? h('small', {}, a.ref) : null), h('b', {}, a.points))));
  const peek = h('button', { class: 'peek', onclick: () => wrap.classList.toggle('open') }, 'Tap to show answers');
  const wrap = h('div', { class: 'card' },
    h('div', { class: 'card-top' }, h('span', { class: 'label' }, `Question ${n}`), r.mult > 1 ? h('span', { class: 'mult' }, r.mult === 2 ? 'DOUBLE' : 'TRIPLE') : null),
    h('div', { class: 'q' }, `“${r.q}”`),
    peek, list,
    h('div', { class: 'card-foot' }, `${r.answers.length} answers on the board · ${total} of 100 people`));
  return wrap;
}

function fmList() {
  const qs = set.fast || [];
  const wrap = h('div', { class: 'card fm' },
    h('div', { class: 'card-top' }, h('span', { class: 'label' }, 'Read these fast')),
    h('ol', { class: 'fm-qs' }, qs.map((q) => h('li', {}, q.q))),
    h('button', { class: 'peek', onclick: () => wrap.classList.toggle('open') }, 'Tap to show survey answers'),
    h('div', { class: 'fm-answers' }, qs.map((q, i) => h('div', {}, h('b', {}, `${i + 1}. `), q.answers.map((a) => `${a.text} ${a.points}`).join(' · ')))));
  return wrap;
}

function drawBox() {
  const again = () => {
    if (!confirm('Draw 5 different Fast Money questions? The laptop needs to tap “Draw again” too.')) return;
    const id = setIdOf(set); S.draws = S.draws || {}; S.draws[id] = drawNo() + 1;
    applyDraw(); steps = buildSteps(); save(); render(); toast(`Fast Money draw ${drawNo()}`);
  };
  return h('div', { class: 'cue-row board' }, h('span', { class: 'cue board' }, 'CHECK'),
    h('span', {}, `Fast Money draw ${drawNo()}. The laptop’s Fast Money panel should say the same number.`),
    h('button', { class: 'draw-btn', onclick: again }, '🔀 Draw again'));
}

let tT;
function timer(secs) {
  const face = h('div', { class: 'timer-face' }, secs);
  const btn = h('button', { class: 'timer-btn' }, `Start my ${secs}s timer`);
  btn.addEventListener('click', () => {
    clearInterval(tT);
    const end = Date.now() + secs * 1000;
    btn.textContent = 'Restart';
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      face.textContent = left; face.classList.toggle('hurry', left <= 5);
      if (!left) { clearInterval(tT); face.textContent = 'TIME'; navigator.vibrate?.(300); }
    };
    tick(); tT = setInterval(tick, 200);
  });
  return h('div', { class: 'timer' }, face, btn, h('span', { class: 'hint' }, 'Only on this iPad; the TV clock is run by the board operator.'));
}

function teamsForm() {
  const input = (i) => {
    const el = h('input', { value: S.teams[i], placeholder: i ? 'Team B name' : 'Team A name', maxlength: 30 });
    el.addEventListener('input', () => { S.teams[i] = el.value; save(); });
    el.addEventListener('change', () => { steps = buildSteps(); });
    return el;
  };
  return h('div', { class: 'teams' }, h('div', { class: 'label' }, 'Team names'), input(0), input(1));
}

// ------------------------------------------------------------ navigation ---
function go(i) {
  if (i < 0 || i >= steps.length) return;
  clearInterval(tT);
  S.step = i; save(); render();
}
$('#btnPrev').addEventListener('click', () => go(S.step - 1));
$('#btnNext').addEventListener('click', () => go(S.step + 1));
addEventListener('keydown', (e) => {
  if (e.target.matches('input, select')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') go(S.step + 1);
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(S.step - 1);
});
// swipe left / right
let sx = null, sy = null;
$('#page').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
$('#page').addEventListener('touchend', (e) => {
  if (sx == null) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.5) go(S.step + (dx < 0 ? 1 : -1));
  sx = null;
});

// --------------------------------------------------------------- drawers ---
const open = (id) => { const d = $(id); d.hidden = false; requestAnimationFrame(() => d.classList.add('open')); };
const close = (d) => { d.classList.remove('open'); setTimeout(() => { d.hidden = true; }, 200); };
$$('.drawer').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) close(d); }));
$('#btnMenu').addEventListener('click', () => {
  $('#stepList').replaceChildren(...steps.map((s, i) => h('li', { class: i === S.step ? 'on' : '', onclick: () => { go(i); close($('#menu')); } }, s.title)));
  open('#menu');
});
$('#btnSettings').addEventListener('click', () => open('#settings'));

function fillSettings() {
  const sel = $('#setSelect');
  sel.replaceChildren(
    ...BUILTIN.map((b) => h('option', { value: b.id }, b.name)),
    localStorage.getItem('hypehost.feud.v1') ? h('option', { value: 'device' }, 'Game Board questions on this device') : null,
    S.custom ? h('option', { value: 'custom' }, `Loaded file: ${S.custom.title || 'question set'}`) : null);
  sel.value = S.source;
}
$('#setSelect').addEventListener('change', (e) => { S.source = e.target.value; S.step = 0; loadSet(); });
$('#setFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.rounds)) throw new Error('no rounds');
    S.custom = d; S.source = 'custom'; S.step = 0;
    await loadSet(); toast(`Loaded “${d.title || f.name}”`);
  } catch (err) { toast('That file isn’t a HypeHost question set.'); }
});
$$('[data-size]').forEach((b) => b.addEventListener('click', () => {
  const d = +b.dataset.size; S.size = d ? Math.max(-2, Math.min(4, S.size + d)) : 0; save(); render();
}));
$$('[data-peek]').forEach((b) => b.addEventListener('click', () => { S.peek = b.dataset.peek; save(); render(); }));

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

// keep the iPad awake while hosting
async function wake() { try { await navigator.wakeLock?.request('screen'); } catch (e) { /* not supported */ } }
wake(); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

loadSet();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
