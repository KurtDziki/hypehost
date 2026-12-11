// HypeHost service worker: lets the app open with no internet connection.
// Network first (so updates show up right away), cache as the fallback.
const CACHE = 'hypehost-v9';
const FILES = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest',
  'board.html', 'host.html', 'css/host.css', 'js/host.js', 'question-sets/christmas-church.json', 'question-sets/bible-01.json', 'question-sets/bible-02.json', 'question-sets/bible-03.json', 'question-sets/bible-04.json', 'question-sets/bible-05.json', 'question-sets/bible-06.json', 'question-sets/bible-07.json', 'question-sets/bible-08.json', 'question-sets/bible-09.json', 'question-sets/bible-10.json', 'question-sets/bible-extended-1.json', 'question-sets/bible-extended-2.json', 'question-sets/eyewitness-showdown.json', 'css/board.css', 'js/feud/game.js', 'js/feud/control.js', 'js/feud/display.js',
  'js/app.js', 'js/engine.js', 'js/synth.js', 'js/storage.js', 'js/boards/survey-showdown.js',
  'assets/icon.svg', 'assets/logo.svg', 'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
