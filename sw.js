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

// نوتفكيشن السواق بره التطبيق: العنوان والنص من السيرفر، والضغطة
// تفتح صفحة التنبيهات في نفس الأيقونة. التطبيق المفتوح يعرف على
// طول برسالة، فيحدّث العداد من غير تحميل دوري على السيرفر.
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const title = payload.title || 'جوّه كابتن محافظات';
  const body = payload.body || 'وصلك تنبيه جديد. افتح التنبيهات.';
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({
      type: 'window', includeUncontrolled: true,
    });
    clients.forEach((client) => client.postMessage({
      type: 'mohafzat-driver-push', title, body, id: payload.id || null,
    }));
    await self.registration.showNotification(title, {
      body,
      tag: payload.id ? `mohafzat-driver-${payload.id}` : undefined,
      icon: 'assets/icon.svg',
      badge: 'assets/icon.svg',
      dir: 'rtl',
      lang: 'ar',
      data: { url: './#/alerts' },
    });
  })());
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL('./#/alerts', self.registration.scope).href;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({
      type: 'window', includeUncontrolled: true,
    });
    const open = clients.find((client) => 'focus' in client);
    if (open) {
      if ('navigate' in open) await open.navigate(target).catch(() => undefined);
      return open.focus();
    }
    return self.clients.openWindow(target);
  })());
});
