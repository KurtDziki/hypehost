// Host controls for the Survey Showdown answer board (the "Game" tab).
import { loadGame, saveGame, defaultGame, openChannel, currentRound, fmTotal, exportQuestions, importQuestions, THEMES, MAX_ANSWERS, FM_QUESTIONS, BUILTIN_SETS, redrawFast } from './game.js';

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((c) => c != null && el.append(c.nodeType ? c : document.createTextNode(c)));
  return el;
};

// Pads shown in the quick strip under the game controls
const QUICK_PADS = ['survey_says', 'number_one', 'strike', 'big_strike', 'buzz_a', 'buzz_b', 'good_answer', 'applause_short', 'cheer', 'ooh', 'drumroll', 'round_win'];

export function initGame({ root, play, padEl, toast, showSheet }) {
  let g = loadGame();
  const ch = openChannel((m) => { if (m.type === 'hello') broadcast(); });
  const broadcast = () => ch.post({ type: 'state', game: g });
  const fx = (m) => ch.post({ type: 'fx', ...m });
  const sound = (id) => { if (g.autoSounds) play(id); };
  // commit: save, tell the display, and optionally rebuild the controls
  const commit = (rerender = true) => { saveGame(g); broadcast(); if (rerender) render(); };

  // Reveal rest: one answer every REST_GAP ms
  const REST_GAP = 3000;
  let restTimer = null;
  const stopRest = () => { const was = !!restTimer; clearTimeout(restTimer); restTimer = null; return was; };

  // ------------------------------------------------------------ actions ---
  const A = {
    view(v) { g.view = v; commit(); },
    reveal(i) {
      const r = currentRound(g), a = r.answers[i];
      if (!a) return;
      if (!g.revealed[i]) {
        g.revealed[i] = true;
        if (g.addToBank) { g.bank += a.points * r.mult; g.banked[i] = true; }
        sound(i === 0 ? 'number_one' : 'survey_says');
      } else {
        g.revealed[i] = false;
        if (g.banked[i]) { g.bank = Math.max(0, g.bank - a.points * r.mult); g.banked[i] = false; }
      }
      commit();
    },
    // Reveal the unrevealed answers one at a time, 3 seconds apart, so the
    // host has time to read each one out. Tap again to stop.
    revealRest() {
      if (stopRest()) return render();
      const round = g.round;
      const todo = currentRound(g).answers.map((_, i) => i).filter((i) => !g.revealed[i]);
      const next = () => {
        const i = todo.shift();
        if (i === undefined || g.round !== round) { stopRest(); return render(); }
        if (!g.revealed[i]) { g.revealed[i] = true; sound('answer_flip'); }
        restTimer = todo.length ? setTimeout(next, REST_GAP) : null;
        commit();
      };
      next();
    },
    strike() {
      g.strikes = Math.min(3, g.strikes + 1);
      fx({ fx: 'strike', n: g.strikes });
      sound(g.strikes >= 3 ? 'big_strike' : 'strike');
      commit();
    },
    soloStrike() { fx({ fx: 'strike', n: 1 }); sound('strike'); }, // face-off miss: show one X, don't count it
    clearStrikes() { g.strikes = 0; commit(); },
    award(t) {
      if (!g.bank) return toast('The bank is empty.');
      g.teams[t].score += g.bank; g.bank = 0;
      sound('point_tally');
      commit();
      toast(`${g.teams[t].name} banks the points!`);
    },
    clearBank() { g.bank = 0; g.banked = []; commit(); },
    resetRound() { stopRest(); g.revealed = []; g.banked = []; g.bank = 0; g.strikes = 0; commit(); },
    goRound(i) {
      stopRest();
      if (i < 0 || i >= g.rounds.length) return;
      if (g.bank) toast('Heads up: the bank wasn’t awarded — it was cleared.');
      g.round = i; g.revealed = []; g.banked = []; g.bank = 0; g.strikes = 0;
      if (g.view === 'title') g.view = 'main';
      commit();
    },
    newGame() {
      stopRest();
      if (!confirm('Start a new game? Scores and the board reset; your questions stay.')) return;
      g.teams.forEach((t) => { t.score = 0; });
      g.round = 0; g.revealed = []; g.banked = []; g.bank = 0; g.strikes = 0; g.view = 'title';
      g.fast.players = defaultGame().fast.players; g.fast.hideP1 = false;
      commit();
    },
    // fast money
    fmShow(p, i, key) {
      const a = g.fast.players[p][i];
      a[key] = !a[key];
      if (a[key] && key === 'showPts') sound(+a.points ? 'fm_reveal' : 'zero_points');
      if (a[key] && key === 'showText') sound('answer_flip');
      commit();
    },
    fmClock(secs) { fx({ fx: 'timer', secs }); play(secs === 20 ? 'timer_20' : 'timer_25'); },
    fmStopClock() { fx({ fx: 'stopTimer' }); },
    fmWin() { fx({ fx: 'win', text: `${fmTotal(g, 0) + fmTotal(g, 1)} POINTS!` }); sound('fm_win'); },
    fmReset() {
      if (!confirm('Clear both players’ Fast Money answers?')) return;
      g.fast.players = defaultGame().fast.players; g.fast.hideP1 = false; commit();
    },
  };

  // --------------------------------------------------------------- view ---
  // the preview iframe is built once; re-creating it would reload the display
  const preview = h('div', { class: 'g-preview' }, h('iframe', { src: 'board.html?preview=1', title: 'Board preview', tabindex: -1 }), h('span', { class: 'g-live' }, 'LIVE PREVIEW'));
  const sideHost = h('div', { class: 'g-side' });
  const panelHost = h('div', { class: 'g-panel' });
  const padsHost = h('section', { class: 'g-card' });
  root.append(h('div', { class: 'g-top' }, preview, sideHost), panelHost, padsHost);

  function render() {
    const r = currentRound(g);
    const views = [['title', 'Title'], ['main', 'Main Board'], ['fast', 'Fast Money']];

    const teamCard = (t) => {
      const team = g.teams[t];
      const score = h('input', { type: 'number', class: 'g-score', value: team.score, 'aria-label': `${team.name} score` });
      score.addEventListener('change', () => { team.score = +score.value || 0; commit(); });
      const name = h('input', { class: 'g-tname', value: team.name, maxlength: 24, 'aria-label': 'Team name' });
      name.addEventListener('input', () => { team.name = name.value; commit(false); });
      return h('div', { class: `g-team t${t}` }, name, score,
        h('button', { class: 'btn g-award', onclick: () => A.award(t), disabled: !g.bank }, `+ Bank → ${team.name || 'Team'}`));
    };
    sideHost.replaceChildren(
      h('div', { class: 'seg' }, views.map(([v, label]) => h('button', { class: g.view === v ? 'on' : '', onclick: () => A.view(v) }, label))),
      h('div', { class: 'g-bankrow' },
        h('div', { class: 'g-bank' }, h('span', { class: 'eyebrow' }, 'Round bank'), h('b', {}, g.bank)),
        h('button', { class: 'btn chip', onclick: A.clearBank, disabled: !g.bank }, 'Clear')),
      h('div', { class: 'g-teams' }, teamCard(0), teamCard(1)),
      h('div', { class: 'g-row' },
        h('button', { class: 'btn btn-primary', onclick: openDisplay }, '📺 Open TV display'),
        h('button', { class: 'btn', onclick: openQuestions }, '✎ Questions & look'),
        h('button', { class: 'btn btn-ghost', onclick: A.newGame }, 'New game')));

    panelHost.replaceChildren(g.view === 'fast' ? fastPanel() : mainPanel(r));

    // quick sound pads
    const strip = h('div', { class: 'g-pads' });
    QUICK_PADS.forEach((id) => { const el = padEl(id); if (el) strip.append(el); });
    padsHost.replaceChildren(h('h3', { class: 'g-h' }, 'Quick sounds'), strip);
  }

  function toggle(label, key) {
    const b = h('button', { class: `g-toggle${g[key] ? ' on' : ''}`, onclick: () => { g[key] = !g[key]; commit(); } }, h('i'), label);
    return b;
  }

  function mainPanel(r) {
    const total = r.answers.reduce((t, a) => t + a.points, 0);
    const nav = h('div', { class: 'g-roundnav' },
      h('button', { class: 'btn', onclick: () => A.goRound(g.round - 1), disabled: g.round === 0, 'aria-label': 'Previous round' }, '◀'),
      h('div', { class: 'g-roundinfo' },
        h('div', { class: 'eyebrow' }, `Round ${g.round + 1} of ${g.rounds.length}`, r.mult > 1 ? h('span', { class: 'g-mult' }, r.mult === 2 ? 'DOUBLE' : 'TRIPLE') : null),
        h('div', { class: 'g-q' }, r.q || h('i', {}, 'No question text'))),
      h('button', { class: 'btn', onclick: () => A.goRound(g.round + 1), disabled: g.round >= g.rounds.length - 1, 'aria-label': 'Next round' }, '▶'));
    const grid = h('div', { class: 'g-answers' });
    for (let i = 0; i < MAX_ANSWERS; i++) {
      const a = r.answers[i];
      if (!a) { grid.append(h('div', { class: 'g-ans empty' })); continue; }
      grid.append(h('button', { class: `g-ans${g.revealed[i] ? ' open' : ''}`, onclick: () => A.reveal(i), title: g.revealed[i] ? 'Tap to hide again' : 'Tap to reveal' },
        h('span', { class: 'g-n' }, i + 1), h('span', { class: 'g-t' }, a.text), h('span', { class: 'g-p' }, a.points)));
    }
    const strikes = h('div', { class: 'g-strikes' }, [0, 1, 2].map((k) => h('i', { class: k < g.strikes ? 'on' : '' }, '✕')));
    return h('section', { class: 'g-card' },
      nav,
      grid,
      h('div', { class: 'g-actions' },
        h('button', { class: 'btn g-strike', onclick: A.strike }, '✕ Strike'), strikes,
        h('button', { class: 'btn chip', onclick: A.soloStrike, title: 'Shows one big X without counting it (face-off miss)' }, 'Face-off ✕'),
        h('button', { class: 'btn chip', onclick: A.clearStrikes, disabled: !g.strikes }, 'Clear ✕'),
        h('span', { class: 'g-spacer' }),
        h('button', { class: `btn chip${restTimer ? ' on' : ''}`, onclick: A.revealRest, title: 'Shows the hidden answers one at a time, 3 seconds apart. Tap again to stop.' }, restTimer ? '■ Stop reveal' : 'Reveal rest'),
        h('button', { class: 'btn chip', onclick: A.resetRound }, 'Reset round')),
      h('div', { class: 'g-actions' },
        toggle('Add reveals to bank', 'addToBank'), toggle('Show question on TV', 'showQuestion'), toggle('Auto sounds', 'autoSounds'),
        h('span', { class: 'g-spacer' }), h('span', { class: 'hint' }, `Survey total ${total} · tap an answer to reveal / hide`)));
  }

  function fastPanel() {
    const f = g.fast;
    const playerCell = (p, i) => {
      const a = f.players[p][i];
      const q = f.questions[i];
      const text = h('input', { class: 'fm-in', value: a.text, placeholder: 'Answer', 'aria-label': `Player ${p + 1} answer ${i + 1}` });
      text.addEventListener('input', () => { a.text = text.value; commit(false); });
      const pts = h('input', { class: 'fm-in pts', type: 'number', value: a.points, placeholder: 'pts', 'aria-label': 'Points' });
      pts.addEventListener('input', () => { a.points = pts.value; commit(false); });
      const pick = h('select', { class: 'fm-pick', 'aria-label': 'Pick a survey answer' }, h('option', { value: '' }, '⌄'),
        (q?.answers || []).map((s, k) => h('option', { value: k }, `${s.text} (${s.points})`)), h('option', { value: 'x' }, 'Not on board (0)'));
      pick.addEventListener('change', () => {
        if (pick.value === 'x') { a.points = 0; if (!a.text) a.text = '—'; } else if (pick.value !== '') { const s = q.answers[+pick.value]; a.text = s.text; a.points = s.points; }
        commit();
      });
      return h('div', { class: 'fm-cell' }, text, pick, pts,
        h('button', { class: `tbtn fm-b${a.showText ? ' on' : ''}`, title: 'Show answer on TV', onclick: () => A.fmShow(p, i, 'showText') }, 'A'),
        h('button', { class: `tbtn fm-b${a.showPts ? ' on' : ''}`, title: 'Show points on TV', onclick: () => A.fmShow(p, i, 'showPts') }, '#'));
    };
    const rows = [...Array(FM_QUESTIONS)].map((_, i) => h('div', { class: 'fm-row-c' },
      h('div', { class: 'fm-q' }, h('b', {}, i + 1), f.questions[i]?.q || h('i', {}, 'No question')),
      playerCell(0, i),
      h('div', { class: 'fm-cell2' }, playerCell(1, i), h('button', { class: 'tbtn dup', title: 'Duplicate answer buzzer', onclick: () => play('duplicate') }, '⧉'))));
    const goal = h('input', { type: 'number', class: 'fm-in pts', value: f.target, 'aria-label': 'Goal' });
    goal.addEventListener('change', () => { f.target = +goal.value || 200; commit(); });
    const tot = fmTotal(g, 0) + fmTotal(g, 1);
    return h('section', { class: 'g-card' },
      h('div', { class: 'fm-head-c' }, h('span', { class: 'eyebrow' }, 'Question'), h('span', { class: 'eyebrow' }, 'Player 1'), h('span', { class: 'eyebrow' }, 'Player 2')),
      rows,
      h('div', { class: 'g-actions' },
        h('button', { class: 'btn', onclick: () => A.fmClock(20) }, '⏱ 20s clock'),
        h('button', { class: 'btn', onclick: () => A.fmClock(25) }, '⏱ 25s clock'),
        h('button', { class: 'btn chip', onclick: A.fmStopClock }, 'Hide clock'),
        h('button', { class: `g-toggle${f.hideP1 ? ' on' : ''}`, onclick: () => { f.hideP1 = !f.hideP1; commit(); } }, h('i'), 'Cover Player 1'),
        h('span', { class: 'g-spacer' }),
        h('span', { class: 'fm-tot' }, 'Total ', h('b', { class: tot >= f.target ? 'won' : '' }, tot), ' / goal '), goal,
        h('button', { class: 'btn btn-primary', onclick: A.fmWin }, '🏆 Winner!'),
        h('button', { class: 'btn chip', onclick: A.fmReset }, 'Clear')),
      g.fastPool ? h('div', { class: 'g-actions' },
        h('span', { class: 'hint' }, `Fast Money draw ${g.fmDraw || 1}: 5 random questions from this set’s pool of ${g.fastPool.length}. Host Notes shows the same draw number.`),
        h('button', { class: 'btn chip', onclick: () => {
          if (!confirm('Draw 5 different Fast Money questions? Ask the host to tap “Draw again” in Host Notes too.')) return;
          redrawFast(g, (g.fmDraw || 1) + 1); A.fmReset(); commit(); toast(`Fast Money draw ${g.fmDraw}`);
        } }, '🔀 Draw again')) : null,
      h('p', { class: 'hint' }, 'Type the answer (or pick it from the survey list ⌄), then tap A to show the answer and # to show the points. Cover Player 1 hides their answers while Player 2 plays.'));
  }

  // ------------------------------------------------------- tv display ---
  function openDisplay() {
    const w = window.open('board.html', 'hypehost-board', 'popup,width=1280,height=720');
    if (!w) toast('Pop-up blocked — allow pop-ups for this site, or open board.html in a new window.');
    else toast('Drag that window onto your TV / projector, then double-click it for full screen.');
  }

  // ---------------------------------------------- questions & look sheet ---
  const sheet = $('#qsheet');
  function openQuestions() { fillQuestions(); showSheet('#qsheet'); }
  function fillQuestions() {
    const body = $('#qBody');
    body.innerHTML = '';
    const title = h('input', { value: g.title, maxlength: 40 });
    title.addEventListener('input', () => { g.title = title.value; commit(false); });
    const theme = h('select', {}, Object.entries(THEMES).map(([id, t]) => h('option', { value: id }, t.name)));
    theme.value = g.theme;
    theme.addEventListener('change', () => { g.theme = theme.value; commit(false); });
    body.append(h('div', { class: 'row' }, h('label', { class: 'grow' }, 'Board title', title), h('label', {}, 'Look', theme)));

    body.append(h('h4', { class: 'q-h' }, 'Main rounds'));
    g.rounds.forEach((r, ri) => body.append(roundEditor(r, ri)));
    body.append(h('button', { class: 'btn', onclick: () => { g.rounds.push({ q: '', mult: 1, answers: [{ text: '', points: 0 }] }); commit(); fillQuestions(); } }, '+ Add round'));

    body.append(h('h4', { class: 'q-h' }, 'Fast Money survey'));
    g.fast.questions.forEach((q, qi) => body.append(roundEditor(q, qi, true)));
  }
  function roundEditor(r, ri, fast = false) {
    const q = h('input', { value: r.q, placeholder: fast ? `Fast Money question ${ri + 1}` : 'Question, e.g. Name something people bring to a picnic' });
    q.addEventListener('input', () => { r.q = q.value; commit(false); });
    const rows = h('div', { class: 'q-answers' });
    const drawRows = () => {
      rows.innerHTML = '';
      r.answers.forEach((a, ai) => {
        const t = h('input', { value: a.text, placeholder: `Answer ${ai + 1}` });
        t.addEventListener('input', () => { a.text = t.value; commit(false); });
        const p = h('input', { type: 'number', value: a.points, class: 'pts', min: 0 });
        p.addEventListener('input', () => { a.points = +p.value || 0; commit(false); });
        rows.append(h('div', { class: 'q-a' }, h('span', { class: 'q-n' }, ai + 1), t, p,
          h('button', { class: 'tbtn del', title: 'Remove answer', onclick: () => { r.answers.splice(ai, 1); commit(false); drawRows(); } }, '✕')));
      });
      if (r.answers.length < MAX_ANSWERS) rows.append(h('button', { class: 'btn chip', onclick: () => { r.answers.push({ text: '', points: 0 }); commit(false); drawRows(); } }, '+ Answer'));
    };
    drawRows();
    const head = [q];
    if (!fast) {
      const mult = h('select', { 'aria-label': 'Points multiplier' }, h('option', { value: 1 }, 'Single'), h('option', { value: 2 }, 'Double'), h('option', { value: 3 }, 'Triple'));
      mult.value = r.mult;
      mult.addEventListener('change', () => { r.mult = +mult.value; commit(false); });
      head.push(mult, h('button', { class: 'tbtn del', title: 'Delete round', onclick: () => {
        if (g.rounds.length <= 1) return toast('You need at least one round.');
        g.rounds.splice(ri, 1); g.round = Math.min(g.round, g.rounds.length - 1); commit(); fillQuestions();
      } }, '🗑'));
    }
    return h('div', { class: 'q-round' }, h('div', { class: 'q-head' }, h('b', { class: 'q-num' }, fast ? `FM ${ri + 1}` : `R${ri + 1}`), ...head), rows);
  }
  $('#qExport').addEventListener('click', () => {
    const blob = new Blob([exportQuestions(g)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `${(g.title || 'survey-showdown').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#qImport').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { importQuestions(g, await f.text()); commit(); fillQuestions(); toast(`Loaded ${g.rounds.length} rounds`); }
    catch (err) { toast(`Couldn’t load that file: ${err.message}`); }
  });
  const qb = $('#qBuiltin');
  BUILTIN_SETS.forEach((b) => qb.append(h('option', { value: b.url }, b.name)));
  qb.addEventListener('change', async () => {
    const url = qb.value; const name = qb.selectedOptions[0].textContent; qb.value = '';
    if (!url || !confirm(`Replace all questions with “${name}”?`)) return;
    try { importQuestions(g, await (await fetch(url)).text()); commit(); fillQuestions(); toast(`Loaded ${g.rounds.length} rounds`); }
    catch (err) { toast(`Couldn’t load that set: ${err.message}`); }
  });
  $('#qSample').addEventListener('click', () => {
    if (!confirm('Replace all questions with the sample set?')) return;
    const d = defaultGame(); g.rounds = d.rounds; g.fast.questions = d.fast.questions; g.round = 0; g.revealed = []; g.banked = []; g.bank = 0;
    commit(); fillQuestions();
  });
  sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) render(); });

  render();
  broadcast();
  return { render };
}
