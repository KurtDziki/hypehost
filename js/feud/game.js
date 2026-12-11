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
  { id: 'christmas', name: 'Christmas Showdown (4 rounds)', url: 'question-sets/christmas-church.json' },
  { id: 'bible1', name: 'Bible Showdown, game 1 (20 rounds)', url: 'question-sets/bible-game-1.json' },
  { id: 'bible2', name: 'Bible Showdown, game 2 (20 rounds)', url: 'question-sets/bible-game-2.json' },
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
  return JSON.stringify({ hypehost: 'survey-showdown', version: 1, title: g.title, rounds: g.rounds, fast: g.fast.questions }, null, 2);
}
export function importQuestions(g, text) {
  const d = JSON.parse(text);
  if (!Array.isArray(d.rounds)) throw new Error('No rounds found in that file');
  const clean = (answers) => (answers || []).slice(0, MAX_ANSWERS).map((a) => ({ text: String(a.text ?? a[0] ?? ''), points: +(a.points ?? a[1] ?? 0) || 0 }));
  g.rounds = d.rounds.map((r) => ({ q: String(r.q || ''), mult: [1, 2, 3].includes(+r.mult) ? +r.mult : 1, answers: clean(r.answers) }));
  if (Array.isArray(d.fast)) g.fast.questions = [...Array(FM_QUESTIONS)].map((_, i) => ({ q: String(d.fast[i]?.q || ''), answers: clean(d.fast[i]?.answers) }));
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
