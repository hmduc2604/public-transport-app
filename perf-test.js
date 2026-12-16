// DO THOI GIAN PHAN HOI API (tuan tu, moi API >= 30 lan) - chay khi backend dang chay:  node perf-test.js
//
// Cach do: Node.js 18+ (fetch + performance.now()) goi TRUC TIEP backend http://localhost:5000 (khong qua Vite),
// moi lan do tinh tu luc gui yeu cau toi khi doc xong toan bo phan hoi. Truoc moi API goi lam nong 3 lan (khong tinh).
// Ket qua: n, nho nhat, p25, trung vi (p50), p75, p95, lon nhat, trung binh, do lech chuan.
// Tim duong voi cap diem ngau nhien: sinh tu bo sinh so gia ngau nhien co dinh (seed) -> lan chay sau lap lai dung cac cap diem.
const B = 'http://localhost:5000/api/v1';

async function call(method, path, body, token) {
  const t0 = performance.now();
  const r = await fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  const ms = performance.now() - t0;
  let j = null;
  try { j = JSON.parse(text); } catch { /* */ }
  return { status: r.status, ms, bytes: Buffer.byteLength(text), j };
}

// Bo sinh so gia ngau nhien mulberry32 (co dinh seed de tai lap)
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stats(xs) {
  const a = [...xs].sort((x, y) => x - y);
  const q = (p) => {
    // noi suy tuyen tinh giua hai hang (giong Excel PERCENTILE.INC)
    const h = (a.length - 1) * p;
    const lo = Math.floor(h);
    return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (h - lo);
  };
  const mean = a.reduce((s, x) => s + x, 0) / a.length;
  const sd = Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, a.length - 1));
  const r1 = (x) => Math.round(x * 10) / 10;
  return { n: a.length, min: r1(a[0]), p25: r1(q(0.25)), p50: r1(q(0.5)), p75: r1(q(0.75)), p95: r1(q(0.95)), max: r1(a[a.length - 1]), mean: r1(mean), sd: r1(sd) };
}

const RESULTS = [];
async function measure(name, n, gen, { warm = 3, pause = 0, extra } = {}) {
  for (let i = 0; i < warm; i++) await gen(-1 - i);
  const ms = [];
  const server = [];
  let bad = 0;
  let bytes = 0;
  for (let i = 0; i < n; i++) {
    const r = await gen(i);
    if (r.status < 200 || r.status >= 300) bad++;
    ms.push(r.ms);
    bytes = r.bytes;
    if (extra) { const v = extra(r); if (v != null) server.push(v); }
    if (pause) await new Promise((ok) => setTimeout(ok, pause));
  }
  const s = { name, ...stats(ms), errors: bad, lastBytes: bytes, ...(server.length ? { server: stats(server) } : {}) };
  RESULTS.push(s);
  console.log(`${name.padEnd(58)} n=${s.n} min ${s.min} | p50 ${s.p50} | p95 ${s.p95} | max ${s.max} | tb ${s.mean} ± ${s.sd} ms | loi ${bad}${s.server ? ` | may chu p50 ${s.server.p50} ms` : ''}`);
  return s;
}

(async () => {
  const t0 = Date.now();
  const login = (email) => call('POST', '/auth/login', { email, password: '123456' });
  const tok = (await login('an@example.com')).j?.data?.token;
  const adm = (await login('admin@example.com')).j?.data?.token;
  if (!tok || !adm) return console.log('Khong dang nhap duoc - kiem tra backend');
  const list = (await call('GET', '/attractions')).j?.data ?? [];
  const ids = list.map((a) => a.attractionId);
  console.log(`Backend san sang: ${ids.length} dia diem. Bat dau do (${new Date().toLocaleString('vi-VN')})\n`);

  await measure('GET /stations (571 tram)', 50, () => call('GET', '/stations'));
  await measure('GET /stations/nearby', 50, () => call('GET', '/stations/nearby?lat=21.0285&lng=105.8542&radius=1'));
  await measure('GET /attractions (50 dia diem)', 50, () => call('GET', '/attractions'));
  await measure('GET /attractions/:id (xoay vong 50 dia diem)', 50, (i) => call('GET', `/attractions/${ids[(i + 50) % ids.length]}`, null, adm));
  await measure('GET /attractions/recommend', 50, () => call('GET', '/attractions/recommend?categories=' + encodeURIComponent('Di tích') + '&lat=21.0285&lng=105.8542'));
  const sugg = ['20 thuy khue', '33 trich sai', 'hang bac', '1 trang tien', 'kim ma', 'pho hue', 'xuan thuy', 'giang vo', 'tay son', 'doi can'];
  await measure('GET /geocode/suggest (10 tu khoa xoay vong)', 50, (i) => call('GET', '/geocode/suggest?q=' + encodeURIComponent(sugg[(i + 10) % sugg.length])));
  // /geocode/search gioi han 30 lan / 5 phut moi IP -> 2 lan lam nong + 25 lan do; dia chi co trong chi muc cuc bo (khong goi Nominatim)
  const addr = ['20 Thụy Khuê', '33 Trích Sài'];
  await measure('GET /geocode/search (so nha chinh xac va noi suy)', 25, (i) => call('GET', '/geocode/search?q=' + encodeURIComponent(addr[(i + 2) % addr.length])), { warm: 2 });
  await measure('GET /admin/knowledge/search (cau hoi lap lai, vector da dem)', 30, () => call('GET', '/admin/knowledge/search?q=' + encodeURIComponent('chuyển khoản hết hạn') + '&k=5', null, adm));
  const kq = ['giờ mở cửa văn miếu', 'vé tháng xe buýt', 'metro 2a mấy giờ', 'thanh toán thẻ otp', 'lịch sử hỏa lò', 'tuyến 09a', 'hồ tây ngắm hoàng hôn', 'mã qr hết hạn', 'trẻ em có miễn vé', 'phố cổ đi bằng xe buýt nào',
    'chùa trấn quốc', 'bảo tàng dân tộc học', 'nhà hát múa rối', 'cầu long biên', 'vé lượt metro', 'xe đạp công cộng giá', 'đơn hàng chờ thanh toán', 'trợ lý ai làm gì', 'lăng bác giờ mở cửa', 'hoàng thành thăng long'];
  await measure('GET /admin/knowledge/search (cau hoi moi, goi embedding)', 20, (i) => call('GET', '/admin/knowledge/search?q=' + encodeURIComponent(i < 0 ? `làm nóng ${i}` : `${kq[i % kq.length]} ${Date.now() % 997}`) + '&k=5', null, adm), { warm: 1 });

  const route = (o, d, pref = 'FASTEST', time = '08:00') => call('POST', '/routing/search', { origin: o, destination: d, preference: pref, departureTime: time }, adm);
  await measure('POST /routing/search (cap diem lap lai)', 50, () => route({ attractionId: 6 }, { attractionId: 16 }), { extra: (r) => r.j?.data?.stats?.computeTimeMs });
  // 50 cap diem ngau nhien trong noi thanh (vung 20,98-21,07 / 105,78-105,88), xoay vong 4 tieu chi
  const rand = rng(20261212);
  const prefs = ['FASTEST', 'CHEAPEST', 'LEAST_WALKING', 'FEWEST_TRANSFERS'];
  const pairs = Array.from({ length: 53 }, () => {
    const p = () => ({ latitude: +(20.98 + rand() * 0.09).toFixed(5), longitude: +(105.78 + rand() * 0.1).toFixed(5) });
    return [p(), p()];
  });
  const perPair = [];
  const randStats = await measure('POST /routing/search (50 cap diem ngau nhien)', 50, (i) => {
    const k = i < 0 ? 50 + (-1 - i) : i;
    const [o, d] = pairs[k];
    return route(o, d, prefs[(k + 4) % 4]).then((r) => {
      if (i >= 0) perPair.push({ k, pref: prefs[(k + 4) % 4], status: r.status, ms: Math.round(r.ms), server: r.j?.data?.stats?.computeTimeMs ?? null, routes: r.j?.data?.routes?.length ?? 0, err: r.j?.errorCode ?? null });
      return r;
    });
  }, { extra: (r) => r.j?.data?.stats?.computeTimeMs });
  console.log(`   co ket qua: ${perPair.filter((x) => x.routes > 0).length}/50, trung binh ${(perPair.reduce((s, x) => s + x.routes, 0) / perPair.length).toFixed(1)} phuong an; loi: ${JSON.stringify(perPair.filter((x) => x.status !== 200).map((x) => x.err))}`);

  const itin = { date: '2026-12-16', startTime: '08:00', start: 'attraction:1', explain: false, stops: [{ place: 'attraction:15' }, { place: 'attraction:11' }, { place: 'attraction:7' }, { place: 'attraction:8' }] };
  await measure('POST /itinerary/check (4 diem, khong goi AI)', 20, () => call('POST', '/itinerary/check', itin, adm));
  await measure('POST /auth/login (bcrypt cost 10)', 30, () => login('an@example.com'));

  console.log('\nPERF_RESULTS_JSON ' + JSON.stringify({ when: new Date().toISOString(), results: RESULTS, randomPairs: perPair, tookSec: Math.round((Date.now() - t0) / 1000) }));
})().catch((e) => console.log('CRASH', e));
