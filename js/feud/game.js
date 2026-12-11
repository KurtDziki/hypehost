// Survey Showdown game state — shared by the host controls (Game tab) and the
// audience display (board.html). The two talk over a BroadcastChannel, so the
// display can be a second browser window on a TV / projector, and the state is
// also saved in localStorage so nothing is lost on reload.

export const CHANNEL = 'hypehost-board';
const STORE = 'hypehost.feud.v1';
export const MAX_ANSWERS = 8;
export const FM_QUESTIONS = 5;

// Ready-made question sets that ship with the app (question-sets/*.json)
export const BUILTIN_SETS = [
  { id: 'christmas', name: 'Christmas Showdown', url: 'question-sets/christmas-church.json' },
  { id: 'bible-01', name: 'Bible Showdown 1', url: 'question-sets/bible-01.json' },
  { id: 'bible-02', name: 'Bible Showdown 2', url: 'question-sets/bible-02.json' },
  { id: 'bible-03', name: 'Bible Showdown 3', url: 'question-sets/bible-03.json' },
  { id: 'bible-04', name: 'Bible Showdown 4', url: 'question-sets/bible-04.json' },
  { id: 'bible-05', name: 'Bible Showdown 5', url: 'question-sets/bible-05.json' },
  { id: 'bible-06', name: 'Bible Showdown 6', url: 'question-sets/bible-06.json' },
  { id: 'bible-07', name: 'Bible Showdown 7', url: 'question-sets/bible-07.json' },
  { id: 'bible-08', name: 'Bible Showdown 8', url: 'question-sets/bible-08.json' },
  { id: 'bible-09', name: 'Bible Showdown 9', url: 'question-sets/bible-09.json' },
  { id: 'bible-10', name: 'Bible Showdown 10', url: 'question-sets/bible-10.json' },
  { id: 'bible-extended-1', name: 'Extended Bible Game 1 (20 rounds)', url: 'question-sets/bible-extended-1.json' },
  { id: 'bible-extended-2', name: 'Extended Bible Game 2 (20 rounds)', url: 'question-sets/bible-extended-2.json' },
  { id: 'eyewitness', name: 'Eyewitness Showdown (lighthearted Bible)', url: 'question-sets/eyewitness-showdown.json' },
];

export const THEMES = {
  retro: { name: 'Classic TV (rolling tiles)' },
  classic: { name: 'Studio Blue' },
  neon: { name: 'HypeHost Neon' },
  gold: { name: 'Black & Gold' },
};

// Original sample questions so the board works out of the box.
const SAMPLE_ROUNDS = [
  { q: 'Name something people bring to a picnic', mult: 1, answers: [['Sandwiches', 32], ['Blanket', 21], ['Drinks', 14], ['Chips', 11], ['Fruit', 8], ['Cooler', 6]] },
  { q: 'Name a reason you might be late for work', mult: 1, answers: [['Traffic', 38], ['Overslept', 24], ['Car trouble', 13], ['Kids', 9], ['Bad weather', 7]] },
  { q: 'Name something you see at a birthday party', mult: 2, answers: [['Cake', 41], ['Balloons', 22], ['Presents', 15], ['Candles', 9], ['Party hats', 5], ['A clown', 3]] },
  { q: 'Name a board game families play', mult: 3, answers: [['Monopoly', 35], ['Scrabble', 18], ['Chess', 14], ['Clue', 12], ['Sorry!', 8], ['Checkers', 6], ['Life', 4]] },
];
const SAMPLE_FAST = [
  { q: 'Name a fruit that is yellow', answers: [['Banana', 62], ['Lemon', 21], ['Pineapple', 8], ['Mango', 4]] },
  { q: 'Name something you do right before bed', answers: [['Brush teeth', 44], ['Read', 18], ['Watch TV', 14], ['Pray', 9], ['Shower', 7]] },
  { q: 'Name a pizza topping', answers: [['Pepperoni', 51], ['Sausage', 15], ['Mushrooms', 12], ['Cheese', 9], ['Pineapple', 6]] },
  { q: 'Name a place people go on vacation', answers: [['Beach', 39], ['Disney', 22], ['Mountains', 12], ['Las Vegas', 10], ['Cruise', 8]] },
  { q: 'Name something that has wheels', answers: [['Car', 45], ['Bike', 24], ['Skateboard', 11], ['Bus', 8], ['Wagon', 5]] },
];

const toAnswers = (arr) => arr.map(([text, points]) => ({ text, points }));
const blankPlayer = () => [...Array(FM_QUESTIONS)].map(() => ({ text: '', points: '', showText: false, showPts: false }));

export function defaultGame() {
  return {
    v: 1,
    title: 'SURVEY SHOWDOWN',
    theme: 'classic',
    view: 'title', // title | main | fast
    showQuestion: true,
    autoSounds: true,
    addToBank: true,
    teams: [{ name: 'Team A', score: 0 }, { name: 'Team B', score: 0 }],
    rounds: SAMPLE_ROUNDS.map((r) => ({ q: r.q, mult: r.mult, answers: toAnswers(r.answers) })),
    round: 0,
    revealed: [],
    banked: [],
    bank: 0,
    strikes: 0,
    fast: {
      target: 200,
      questions: SAMPLE_FAST.map((r) => ({ q: r.q, answers: toAnswers(r.answers) })),
      players: [blankPlayer(), blankPlayer()],
      hideP1: false,
    },
  };
}

export function loadGame() {
  try {
    const g = JSON.parse(localStorage.getItem(STORE));
    if (g && g.v === 1) return { ...defaultGame(), ...g, fast: { ...defaultGame().fast, ...g.fast } };
  } catch (e) { /* ignore */ }
  return defaultGame();
}
export function saveGame(g) {
  try { localStorage.setItem(STORE, JSON.stringify(g)); } catch (e) { /* ignore */ }
}

export const currentRound = (g) => g.rounds[g.round] || { q: '', mult: 1, answers: [] };
export const fmTotal = (g, p) => g.fast.players[p].reduce((t, a) => t + (a.showPts ? +a.points || 0 : 0), 0);

// Export / import question sets (just the questions — not scores)
export function exportQuestions(g) {
  const d = { hypehost: 'survey-showdown', version: 1, id: g.setId || undefined, title: g.title, rounds: g.rounds, fast: g.fast.questions };
  if (g.fastPool) d.fastPool = g.fastPool;
  return JSON.stringify(d, null, 2);
}
// Fast Money draw: a set with a "fastPool" gets 5 questions picked at random.
// The pick is seeded by the set, today's date and a draw number, so the laptop
// and the host's iPad land on the same 5 questions without talking to each other.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function drawFast(pool, setId, draw = 1) {
  let h = 2166136261;
  for (const c of `${setId}|${today()}|${draw}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = pool.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, FM_QUESTIONS);
}
export const setIdOf = (d) => String(d.id || d.title || 'set');
export function redrawFast(g, draw) {
  if (!g.fastPool?.length) return;
  g.fmDraw = draw;
  const clean = (answers) => (answers || []).slice(0, MAX_ANSWERS).map((a) => ({ text: String(a.text ?? ''), points: +a.points || 0 }));
  g.fast.questions = drawFast(g.fastPool, g.setId, draw).map((q) => ({ q: String(q.q || ''), answers: clean(q.answers) }));
}

export function importQuestions(g, text) {
  const d = JSON.parse(text);
  if (!Array.isArray(d.rounds)) throw new Error('No rounds found in that file');
  const clean = (answers) => (answers || []).slice(0, MAX_ANSWERS).map((a) => ({ text: String(a.text ?? a[0] ?? ''), points: +(a.points ?? a[1] ?? 0) || 0 }));
  g.rounds = d.rounds.map((r) => ({ q: String(r.q || ''), mult: [1, 2, 3].includes(+r.mult) ? +r.mult : 1, answers: clean(r.answers) }));
  g.fastPool = Array.isArray(d.fastPool) && d.fastPool.length ? d.fastPool.map((q) => ({ q: String(q.q || ''), answers: clean(q.answers) })) : null;
  g.setId = setIdOf(d);
  if (g.fastPool) redrawFast(g, 1);
  else if (Array.isArray(d.fast)) g.fast.questions = [...Array(FM_QUESTIONS)].map((_, i) => ({ q: String(d.fast[i]?.q || ''), answers: clean(d.fast[i]?.answers) }));
  if (d.title) g.title = String(d.title);
  g.round = 0; g.revealed = []; g.banked = []; g.bank = 0; g.strikes = 0;
}

// Messages between controller and display
export function openChannel(onMessage) {
  if (typeof BroadcastChannel === 'undefined') return { post() {} };
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e) => onMessage(e.data);
  return { post: (m) => ch.postMessage(m) };
}
