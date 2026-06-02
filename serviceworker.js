// ============================================================
//  Service Worker — ядро PWA. Кэширует файлы приложения и
//  отдаёт их офлайн (стратегия cache-first).
//
//  Исправлены проблемы примера препода:
//   • кэшируем и './' (корень), и 'index.html' — иначе при заходе
//     на адрес без index.html офлайн не работал;
//   • в runtime-кэш кладём только успешные (ok, basic) ответы —
//     препод кэшировал любой ответ, включая 404/500;
//   • есть офлайн-фолбэк на index.html для навигационных запросов;
//   • относительные пути в PRECACHE_URLS → работает и на
//     GitHub Pages (/<repo>/), и локально.
// ============================================================

const CACHE = 'calc-pwa-v1';  // меняем версию при обновлении файлов

const PRECACHE_URLS = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

// INSTALL — заранее кладём все файлы приложения в кэш.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())   // активировать новый SW сразу
  );
});

// ACTIVATE — удаляем старые версии кэша.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n !== CACHE).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())  // взять контроль над открытыми вкладками
  );
});

// FETCH — cache-first: сначала кэш, если нет — сеть (и кладём копию в кэш).
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Обрабатываем только GET того же origin.
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;  // нашли в кэше — отдаём мгновенно

      return fetch(req).then((response) => {
        // Кэшируем только корректные ответы (не 404/500, не opaque).
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return response;
      }).catch(() => {
        // Сети нет и в кэше нет — для навигации отдаём index.html
        // (чтобы SPA-подобный заход работал офлайн).
        if (req.mode === 'navigate') return caches.match('index.html');
        return new Response('Офлайн: ресурс недоступен', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    })
  );
});
