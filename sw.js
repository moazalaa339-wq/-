/* Hawa Engine — Service Worker (تشغيل أوفلاين مثل البرنامج)
 * - ملفات الكود (html/js/css/json): من الشبكة الأول، ولو مفيش نت يرجع للكاش
 * - الميديا الكبيرة (صور/صوت/فيديو/3D): من الكاش الأول (أسرع)
 * - /api/ مش بيتخزن أبداً (التخزين في IndexedDB)
 */
var CACHE = 'hawa-web-v275';
var MEDIA = /\.(png|jpe?g|gif|webp|svg|ico|mp3|wav|ogg|mp4|webm|glb|gltf|wasm|task|woff2?|ttf)$/i;

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') !== -1) return;

  var isMedia = MEDIA.test(url.pathname);
  e.respondWith((async function () {
    var cache = await caches.open(CACHE);
    var cached = await cache.match(req);
    if (isMedia && cached) return cached;
    try {
      var res = await fetch(req);
      if (res && res.status === 200 && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (cached) return cached;
      return new Response('غير متصل — افتح الصفحة مرة واحدة وأنت متصل عشان تتخزن', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
