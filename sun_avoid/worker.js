// Cloudflare Worker: بيمرّر طلبات البحث والطرق والطقس ويحفظها في الكاش،
// وباقي الطلبات بيسيبها لملفات الموقع (public/).

const UA = 'sun-side-app/1.0 (https://github.com/; contact: set-your-email@example.com)';
const NUM = /^-?\d{1,3}(\.\d{1,6})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// صندوق حدود: 4 أرقام مفصولة بفاصلة. بيرجّع null لو مش موجود، و false لو غلط
function parseBox(v) {
  if (!v) return null;
  const a = v.split(',');
  return a.length === 4 && a.every(x => NUM.test(x)) ? a : false;
}

function json(body, status, extra) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8' }, extra || {})
  });
}
const bad = msg => json({ error: msg }, 400, { 'cache-control': 'no-store' });
const langOf = p => (p.get('lang') === 'en' ? 'en' : 'ar');

async function proxy(request, ctx, upstream, ttl, init) {
  const cache = caches.default;
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) return hit;
  let r;
  try {
    r = await fetch(upstream, Object.assign({ headers: { 'user-agent': UA, accept: 'application/json' } }, init || {}));
  } catch (e) {
    return json({ error: 'upstream' }, 502, { 'cache-control': 'no-store' });
  }
  if (!r.ok) return json({ error: 'upstream', status: r.status }, 502, { 'cache-control': 'no-store' });
  const body = await r.text();
  const res = json(body, 200, { 'cache-control': 'public, max-age=' + ttl });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), p = url.searchParams;
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    if (request.method !== 'GET') return json({ error: 'method' }, 405);

    switch (url.pathname) {
      case '/api/health':
        return json({ ok: true }, 200, { 'cache-control': 'no-store' });

      case '/api/geocode': {
        const q = (p.get('q') || '').trim();
        if (q.length < 2 || q.length > 120) return bad('q');
        const vb = parseBox(p.get('vb'));
        if (vb === false) return bad('vb');
        let u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&countrycodes=eg&accept-language=' +
          langOf(p) + '&q=' + encodeURIComponent(q);
        if (vb) u += '&viewbox=' + vb.join(',') + '&bounded=1';
        return proxy(request, ctx, u, 86400);
      }
      case '/api/suggest': {
        const q = (p.get('q') || '').trim();
        if (q.length < 2 || q.length > 80) return bad('q');
        const bb = parseBox(p.get('bbox'));
        if (bb === false) return bad('bbox');
        let u = 'https://photon.komoot.io/api/?limit=15&bbox=' + (bb ? bb.join(',') : '24.6,21.7,36.95,31.7') + '&q=' + encodeURIComponent(q);
        const la = p.get('lat'), ln = p.get('lng');
        if (la || ln) {
          if (!NUM.test(la || '') || !NUM.test(ln || '')) return bad('coords');
          u += '&lat=' + la + '&lon=' + ln;
        }
        if (p.get('lang') === 'en') u += '&lang=en';
        return proxy(request, ctx, u, 86400);
      }
      case '/api/route': {
        const parts = (p.get('c') || '').split(';');
        if (parts.length < 2 || parts.length > 5) return bad('c');
        for (const part of parts) {
          const xy = part.split(',');
          if (xy.length !== 2 || !NUM.test(xy[0]) || !NUM.test(xy[1])) return bad('c');
        }
        const u = 'https://router.project-osrm.org/route/v1/driving/' + parts.join(';') + '?overview=full&geometries=geojson';
        return proxy(request, ctx, u, 3600);
      }
      case '/api/weather': {
        const lat = p.get('lat'), lng = p.get('lng'), s = p.get('start'), e = p.get('end');
        if (!NUM.test(lat || '') || !NUM.test(lng || '') || !DATE.test(s || '') || !DATE.test(e || '')) return bad('weather');
        const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lng +
          '&hourly=cloud_cover,uv_index,temperature_2m&timezone=auto&start_date=' + s + '&end_date=' + e;
        return proxy(request, ctx, u, 1800);
      }
      default:
        return json({ error: 'not found' }, 404, { 'cache-control': 'no-store' });
    }
  }
};
