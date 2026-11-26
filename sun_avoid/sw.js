const CACHE = 'sun-side-v11';
// من غير 'index.html': كلاودفلير بيحوّله لـ '/' بـ redirect، والمتصفح بيرفض صفحة redirect جاية من الكاش
const ASSETS = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

// لو الرد جه بعد redirect نعمل منه نسخة نضيفة، عشان المتصفح يقبله في فتح الصفحات
async function clean(res) {
  if (!res || !res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(ASSETS.map(a => fetch(a, { cache: 'reload' }).then(clean).then(r => { if (r.ok) return c.put(a, r); }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ملفات الموقع: من الكاش وتتحدث في الخلفية. طلبات /api والدومينات التانية تروح للنت مباشرة.
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const nav = req.mode === 'navigate';
  // أي فتح للصفحة (/ أو /index.html أو أي مسار) بيتخدم من نسخة '/'
  const key = nav ? new URL('./', self.location).href : req;
  e.respondWith(
    caches.match(key, { ignoreSearch: true }).then(hit => {
      const net = fetch(nav ? key : req).then(clean).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
        return res;
      }).catch(() => hit || (nav ? caches.match('./') : undefined));
      return hit || net;
    })
  );
});
