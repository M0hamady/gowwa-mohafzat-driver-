// سيرفس ووركر شبكة الأول: التحديث يوصل على طول، والكاش بس
// عشان التطبيق يفتح لو النت قطع لحظة. بيانات الباك إند عمرها
// ما تتكاش.
const CACHE = 'gowwa-driver-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(e.request, copy));
      return response;
    }).catch(() => caches.match(e.request)),
  );
});
