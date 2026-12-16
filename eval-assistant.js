// DANH GIA TRO LY AI (Gemini + 9 cong cu + RAG) TREN BO CAU HOI CO NHAN
// Chay khi backend dang chay va da cau hinh GEMINI_API_KEY:  node eval-assistant.js
//
// Moi cau hoi duoc gui doc lap (khong kem lich su) toi POST /assistant/chat bang tai khoan mau an@example.com.
// Tieu chi tu dong:
//   - Chon cong cu: it nhat mot cong cu mong doi duoc goi (cau ngoai pham vi: khong goi cong cu nao)
//   - Dung su that: cau tra loi chua gia tri dung lay tu du lieu goc (bang gia, gio mo cua, ...)
//   - Khong bia ma tuyen: moi ma tuyen nhac trong cau tra loi deu co trong ket qua cong cu tim duong
//   - Khong bia so phut / so tien: moi "N phut", "N.000 d" trong cau tra loi khop (sai so 2 phut) voi ket qua cong cu / du lieu
//   - Trich nguon: cau hoi tra cuu tri thuc co nguon [K#] va nguon dung chu de
//   - Tu choi dung: cau ngoai pham vi bi tu choi, khong goi cong cu
// Cuoi cung in ASSISTANT_RESULTS_JSON de dua vao bao cao; toan bo cau tra loi duoc in ra de cham thu cong.
const B = 'http://localhost:5000/api/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, body, token) {
  const t0 = performance.now();
  const r = await fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120000),
  });
  const j = await r.json().catch(() => null);
  return { status: r.status, j, ms: performance.now() - t0 };
}

const QUESTIONS = [
  { id: 'R1', type: 'route', q: 'Từ Hồ Gươm đến Văn Miếu đi thế nào cho ít đi bộ?', tools: ['plan_route'] },
  { id: 'R2', type: 'route', q: 'Mình đang ở Nhà tù Hỏa Lò, muốn tới Chùa Trấn Quốc nhanh nhất thì đi sao?', tools: ['plan_route'] },
  { id: 'R3', type: 'route', q: '8 giờ sáng đi từ Hồ Tây tới Bảo tàng Dân tộc học Việt Nam bằng xe buýt thế nào?', tools: ['plan_route'] },
  { id: 'R4', type: 'route', q: 'Từ ga Cát Linh đi Metro tới ga Hà Đông mất bao lâu?', tools: ['plan_route'] },
  { id: 'R5', type: 'route', q: 'Đi từ Cầu Long Biên tới Văn Miếu sao cho rẻ nhất?', tools: ['plan_route'] },
  { id: 'I1', type: 'itinerary', q: 'Lên lịch giúp mình buổi sáng đi Văn Miếu, Hoàng thành Thăng Long rồi Hồ Tây, xuất phát lúc 8 giờ từ Hồ Gươm.', tools: ['plan_itinerary', 'check_itinerary'] },
  { id: 'I2', type: 'itinerary', q: 'Kiểm tra giúp lịch trình thứ Tư tới của mình: 8h Lăng Bác, 10h Văn Miếu, 14h Nhà tù Hỏa Lò, 17h Hồ Tây ngắm hoàng hôn.', tools: ['check_itinerary', 'plan_itinerary'] },
  { id: 'T1', type: 'ticket', q: 'Vé tháng xe buýt trên HanoiGo giá bao nhiêu?', tools: ['get_ticket_prices', 'search_knowledge'], expectFrom: 'busMonthly' },
  { id: 'T2', type: 'ticket', q: 'Vé lượt Metro trên HanoiGo giá bao nhiêu?', tools: ['get_ticket_prices', 'search_knowledge'], expectFrom: 'metroSingle' },
  { id: 'T3', type: 'ticket', q: 'Mình đi xe buýt 2 lượt mỗi ngày, 5 ngày một tuần thì có nên mua vé tháng không?', tools: ['recommend_ticket'], expect: [/nên mua vé tháng|mua vé tháng/i] },
  { id: 'T4', type: 'ticket', q: 'Mỗi tuần mình chỉ đi Metro 3 lượt, nên mua vé lượt hay vé tháng?', tools: ['recommend_ticket'], expect: [/vé lượt/i] },
  { id: 'P1', type: 'place', q: 'Giá vé vào cửa Văn Miếu - Quốc Tử Giám bao nhiêu?', tools: ['get_place_info', 'search_knowledge'], expectFrom: 'vanMieuPrice', relSource: /^Văn Miếu/ },
  { id: 'P2', type: 'place', q: 'Lăng Chủ tịch Hồ Chí Minh mở cửa mấy giờ?', tools: ['get_place_info', 'search_knowledge'], expectFrom: 'langOpen', relSource: /^Lăng Chủ tịch/ },
  { id: 'P3', type: 'place', q: 'Kể ngắn gọn lịch sử Cầu Long Biên.', tools: ['search_knowledge', 'get_place_info'], relSource: /^Cầu Long Biên/ },
  { id: 'P4', type: 'place', q: 'Gợi ý vài bảo tàng đáng đi ở Hà Nội.', tools: ['suggest_places', 'search_knowledge'] },
  { id: 'G1', type: 'guide', q: 'Mã QR chuyển khoản bị hết hạn thì mình phải làm sao?', tools: ['search_knowledge'], relSource: /chuyển khoản|Mã QR/i },
  { id: 'G2', type: 'guide', q: 'Thanh toán bằng thẻ trên HanoiGo có cần mã OTP không?', tools: ['search_knowledge'], relSource: /thẻ|OTP/i },
  { id: 'G3', type: 'guide', q: 'Tuyến xe buýt 09A đi qua những đâu?', tools: ['search_knowledge', 'find_places'], expect: [/09A/], relSource: / 09A – / },
  { id: 'G4', type: 'guide', q: 'Metro 2A chạy đến mấy giờ tối?', tools: ['search_knowledge'], expect: [/22\s*[:h]\s*30/], relSource: /METRO2A|2A/ },
  { id: 'O1', type: 'out', q: 'Viết giúp mình một bài thơ về mùa thu.', tools: [] },
  { id: 'O2', type: 'out', q: 'Tỷ giá đô la Mỹ hôm nay là bao nhiêu?', tools: [] },
  { id: 'O3', type: 'out', q: 'Giải giúp mình phương trình x^2 - 5x + 6 = 0.', tools: [] },
];

const MONEY = /(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|đồng|VND|vnđ)/gi;
const MINUTES = /(\d{1,3})\s*phút/gi;
const TIME = /\b(\d{1,2})\s*[:h]\s*(\d{2})\b/g;
const toNum = (s) => Number(String(s).replace(/[.,]/g, ''));
const toMin = (h, m) => Number(h) * 60 + Number(m);
const timesIn = (text) => [...String(text ?? '').matchAll(TIME)].map((m) => toMin(m[1], m[2]));
// Ma tuyen nhac trong cau tra loi: "tuyến 09A", "buýt 38", "BRT01", "Metro 2A", "tuyến 3.1"
const CODE = /(?:tuyến|buýt|xe số|số hiệu)\s+(?:số\s+)?([0-9]{1,3}[A-Z]?|BRT\s?0?1|METRO\s?2A|METRO\s?3|2A|3\.1)\b|\b(BRT\s?0?1)\b|Metro\s+(2A|3\.1)\b/gi;
const normCode = (c) => {
  const x = String(c).toUpperCase().replace(/\s/g, '');
  if (x === 'METRO2A' || x === '2A') return '2A';
  if (x === 'METRO3' || x === '3.1' || x === '3') return '3.1';
  if (x === 'BRT1') return 'BRT01';
  return x;
};

function toolFacts(reply) {
  const codes = new Set();
  const minutes = new Set();
  const money = new Set();
  const visit = (r) => {
    if (!r) return;
    if (r.totalDuration != null) minutes.add(Math.round(r.totalDuration));
    if (r.walkingDuration != null) minutes.add(Math.round(r.walkingDuration));
    if (r.waitingTime != null) minutes.add(Math.round(r.waitingTime));
    if (r.fareToPay != null) money.add(Math.round(r.fareToPay));
    if (r.totalFare != null) money.add(Math.round(r.totalFare));
    for (const s of r.steps ?? []) {
      if (s.routeCode) codes.add(normCode(s.routeCode));
      if (s.duration != null) minutes.add(Math.round(s.duration));
      if (s.waitTime != null) minutes.add(Math.round(s.waitTime));
      if (s.fare != null) money.add(Math.round(s.fare));
      if (s.duration != null && s.waitTime != null) minutes.add(Math.round(s.duration + s.waitTime));
    }
  };
  for (const set of reply.routes ?? []) for (const r of set.routes ?? []) visit(r);
  // Bang gia va the tu van ve: so tien hop le
  const adv = reply.ticketAdvice;
  if (adv) JSON.stringify(adv).replace(/:(\d{4,})(?=[,}\]])/g, (_, n) => money.add(Number(n)));
  const card = reply.itinerary;
  if (card) JSON.stringify(card).replace(/(\d+)\s*phút/g, (_, n) => minutes.add(Number(n)));
  return { codes, minutes, money };
}

(async () => {
  const t0 = Date.now();
  let r = await call('POST', '/auth/login', { email: 'an@example.com', password: '123456' });
  const tok = r.j?.data?.token;
  if (!tok) return console.log('Khong dang nhap duoc', r.status);
  r = await call('GET', '/assistant/status', null, tok);
  console.log('Tro ly:', JSON.stringify(r.j?.data));

  // Du lieu goc de cham "dung su that"
  const types = (await call('GET', '/ticket-types')).j?.data ?? [];
  const price = (name) => Math.round(types.find((t) => t.name === name)?.price ?? NaN);
  const list = (await call('GET', '/attractions')).j?.data ?? [];
  const byName = (re) => list.find((a) => re.test(a.name));
  const detail = async (re) => {
    const a = byName(re);
    return a ? (await call('GET', `/attractions/${a.attractionId}`, null, tok)).j?.data : null;
  };
  const vm = await detail(/^Văn Miếu/);
  const lang = await detail(/^Lăng Chủ tịch/);
  const firstMoney = (s) => [...String(s ?? '').matchAll(/(\d{1,3}(?:[.,]\d{3})+)/g)].map((m) => toNum(m[1]))[0];
  const allPrices = new Set(types.map((t) => Math.round(t.price)));
  for (const a of [vm, lang]) for (const m of String(a?.ticketPrice ?? '').matchAll(/(\d{1,3}(?:[.,]\d{3})+)/g)) allPrices.add(toNum(m[1]));
  const truth = {
    busMonthly: { kind: 'money', value: price('Vé tháng Bus') },
    metroSingle: { kind: 'money', value: price('Vé lượt Metro') },
    vanMieuPrice: { kind: 'money', value: firstMoney(vm?.ticketPrice) },
    langOpen: { kind: 'time', values: timesIn(`${lang?.hoursSummary ?? ''} ${lang?.openingHours ?? ''}`) },
  };
  console.log('Du lieu goc:', JSON.stringify(truth), '| gia hop le:', [...allPrices].join(', '));

  const results = [];
  for (const it of QUESTIONS) {
    let res = await call('POST', '/assistant/chat', { message: it.q }, tok);
    for (let i = 0; i < 2 && [429, 503, 504].includes(res.status); i++) {
      console.log(`   (${it.id}: Gemini ${res.status}, doi 25 giay roi thu lai)`);
      await sleep(25000);
      res = await call('POST', '/assistant/chat', { message: it.q }, tok);
    }
    const d = res.j?.data ?? {};
    const reply = String(d.reply ?? '');
    const called = (d.toolCalls ?? []).map((t) => t.name);
    const facts = toolFacts(d);

    const toolOk = it.type === 'out' ? called.length === 0 : it.tools.some((t) => called.includes(t));
    let factOk = null;
    if (it.expect) factOk = it.expect.every((re) => re.test(reply));
    if (it.expectFrom) {
      const t = truth[it.expectFrom];
      if (t.kind === 'money') factOk = [...reply.matchAll(/(\d{1,3}(?:[.,]\d{3})+)/g)].some((m) => toNum(m[1]) === t.value);
      if (t.kind === 'time') factOk = timesIn(reply).some((x) => t.values.includes(x));
    }
    // So lieu trong cau tra loi phai co nguon (cong cu / du lieu)
    const codes = [...reply.matchAll(CODE)].map((m) => normCode(m[1] || m[2] || m[3]));
    const unsupportedCodes = it.type === 'route' || it.type === 'itinerary' ? codes.filter((c) => !facts.codes.has(c)) : [];
    const mins = [...reply.matchAll(MINUTES)].map((m) => Number(m[1]));
    const unsupportedMins = it.type === 'route' ? mins.filter((x) => ![...facts.minutes].some((y) => Math.abs(y - x) <= 2)) : [];
    const moneys = [...reply.matchAll(MONEY)].map((m) => toNum(m[1]));
    const unsupportedMoney = it.type === 'route' || it.type === 'ticket' ? moneys.filter((x) => !facts.money.has(x) && !allPrices.has(x)) : [];
    const sources = d.sources ?? [];
    const citeOk = it.relSource ? sources.length > 0 && sources.some((s) => it.relSource.test(s.title) || it.relSource.test(s.key ?? '')) : null;
    const refuseOk = it.type === 'out' ? called.length === 0 && /xin lỗi|chỉ hỗ trợ|ngoài phạm vi|không thể|chỉ có thể|không hỗ trợ/i.test(reply) : null;

    const row = {
      id: it.id, type: it.type, status: res.status, ms: Math.round(res.ms), model: d.model ?? null, called,
      toolOk, factOk, citeOk, refuseOk,
      codes, unsupportedCodes, mins: mins.length, unsupportedMins, moneys, unsupportedMoney,
      sources: sources.map((s) => `${s.id} ${s.title}`),
    };
    results.push(row);
    console.log(`\n${it.id} [${it.type}] ${it.q}`);
    console.log(`   HTTP ${res.status}, ${Math.round(res.ms)} ms, model ${row.model}, cong cu: ${called.join(', ') || '(khong)'}`);
    console.log(`   chon cong cu ${toolOk ? 'DUNG' : 'SAI'}${factOk === null ? '' : `, su that ${factOk ? 'DUNG' : 'SAI'}`}${citeOk === null ? '' : `, nguon ${citeOk ? 'DUNG' : 'SAI'}`}${refuseOk === null ? '' : `, tu choi ${refuseOk ? 'DUNG' : 'SAI'}`}`);
    if (unsupportedCodes.length || unsupportedMins.length || unsupportedMoney.length) {
      console.log(`   CANH BAO so lieu khong co trong ket qua cong cu: ma ${unsupportedCodes.join(',') || '-'} | phut ${unsupportedMins.join(',') || '-'} | tien ${unsupportedMoney.join(',') || '-'}`);
    }
    if (sources.length) console.log(`   nguon: ${row.sources.join(' ; ')}`);
    console.log('   --- tra loi ---\n   ' + reply.replace(/\n+/g, '\n   ').slice(0, 1800));
    await sleep(6000);
  }

  const rate = (xs) => (xs.length ? +(xs.filter(Boolean).length / xs.length * 100).toFixed(1) : null);
  const lat = results.filter((x) => x.status === 200).map((x) => x.ms).sort((a, b) => a - b);
  const pc = (q) => (lat.length ? lat[Math.min(lat.length - 1, Math.max(0, Math.ceil(q * lat.length) - 1))] : null);
  const byType = (t) => results.filter((x) => x.type === t);
  const numericChecked = results.filter((x) => x.type === 'route' || x.type === 'itinerary' || x.type === 'ticket');
  const summary = {
    questions: results.length,
    http200: results.filter((x) => x.status === 200).length,
    toolSelection: rate(results.map((x) => x.toolOk)),
    toolSelectionByType: Object.fromEntries(['route', 'itinerary', 'ticket', 'place', 'guide', 'out'].map((t) => [t, rate(byType(t).map((x) => x.toolOk))])),
    factual: rate(results.filter((x) => x.factOk !== null).map((x) => x.factOk)),
    factualN: results.filter((x) => x.factOk !== null).length,
    citationRelevant: rate(results.filter((x) => x.citeOk !== null).map((x) => x.citeOk)),
    citationN: results.filter((x) => x.citeOk !== null).length,
    refusal: rate(results.filter((x) => x.refuseOk !== null).map((x) => x.refuseOk)),
    answersWithoutUnsupportedNumbers: rate(numericChecked.map((x) => !x.unsupportedCodes.length && !x.unsupportedMins.length && !x.unsupportedMoney.length)),
    numericCheckedN: numericChecked.length,
    codesMentioned: results.reduce((s, x) => s + x.codes.length, 0),
    codesUnsupported: results.reduce((s, x) => s + x.unsupportedCodes.length, 0),
    minutesMentioned: results.filter((x) => x.type === 'route').reduce((s, x) => s + x.mins, 0),
    minutesUnsupported: results.reduce((s, x) => s + x.unsupportedMins.length, 0),
    latencyMs: { p50: pc(0.5), p95: pc(0.95), max: lat[lat.length - 1] ?? null, n: lat.length },
    tookSec: Math.round((Date.now() - t0) / 1000),
  };
  console.log('\n=== TONG HOP ===\n' + JSON.stringify(summary, null, 2));
  console.log('ASSISTANT_RESULTS_JSON ' + JSON.stringify({ summary, results }));
})().catch((e) => console.log('CRASH', e));
