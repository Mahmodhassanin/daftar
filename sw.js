const CACHE = 'daftar-v2';
const CHART = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
const FILES = ['./','index.html','css/style.css','js/utils.js','js/db.js','js/sync.js','js/modules/accounts.js','js/modules/transactions.js','js/modules/reports.js','js/app.js','manifest.json','icons/icon-192.png','icons/icon-512.png', CHART];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('daftar-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const own = new URL(e.request.url).origin === location.origin;
  // طلبات Google لا تُخزَّن أبداً
  if (e.request.method !== 'GET' || (!own && e.request.url !== CHART)) return;
  const net = () => fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  });
  const cached = () => caches.match(e.request, { ignoreSearch: true });
  // ملفات التطبيق: الشبكة أولاً لتصل التحديثات، ثم النسخة المخزنة دون اتصال
  e.respondWith(own ? net().catch(cached) : cached().then(hit => hit || net()));
});
