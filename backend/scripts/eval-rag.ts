/**
 * DANH GIA TRUY XUAT RAG (khong goi mo hinh sinh van ban)
 *
 * Cung mot kho tri thuc (collectChunks) va cung mot bo cau hoi co nhan dap an (ground truth), so sanh 4 cach xep hang:
 *   (1) BM25      : tu khoa tren van ban bo dau (+ bigram), k1 = 1,2, b = 0,75
 *   (2) Vector    : cosine giua vector cau hoi va vector doan (gemini-embedding-001, 768 chieu)
 *   (3) RRF       : 1/(60 + hang BM25) + 1/(60 + hang vector) tren hop top 50 cua moi danh sach
 *   (4) He thong  : knowledgeBase.search(q, { k: 5 }) - RRF + loc nguong lien quan + toi da 2 doan / nguon
 * Chi so: Hit@1, Hit@3, Hit@5 (co it nhat 1 doan dung trong top k), MRR@10; tach theo nhom cau hoi.
 * "Doan dung" cua moi cau hoi duoc xac dinh bang dieu kien tren khoa / tieu de doan (giai lai tu du lieu hien tai).
 *
 * Chay:  cd backend  &&  npx ts-node --transpile-only scripts/eval-rag.ts
 */
import crypto from 'crypto';
import { collectChunks, KnowledgeChunk } from '../src/services/ai/rag/knowledgeSources';
import { Bm25 } from '../src/services/ai/rag/textSearch';
import { knowledgeRepository } from '../src/repositories/knowledge.repository';
import { knowledgeBase } from '../src/services/ai/rag/knowledgeBase.service';
import { gemini, cosine } from '../src/services/ai/gemini.client';
import { env } from '../src/config/env';
import { closePool } from '../src/config/database';

type Pred = (c: KnowledgeChunk) => boolean;
interface Item {
  id: string;
  group: 'A' | 'B' | 'C' | 'D';
  q: string;
  rel: Pred;
}

const GROUPS = {
  A: 'Mã tuyến, tên tuyến (từ khóa chính xác)',
  B: 'Thông tin địa điểm có nêu tên',
  C: 'Vé, thanh toán, hướng dẫn sử dụng',
  D: 'Diễn đạt gián tiếp, không nêu tên',
};

/* ---- Dieu kien xac dinh doan dung ---- */
const route = (code: string): Pred => (c) => c.sourceType === 'ROUTE' && c.title.includes(` ${code} – `);
const att =
  (name: RegExp, parts?: string[]): Pred =>
  (c) =>
    c.sourceType === 'ATTRACTION' && name.test(c.title) && (!parts || parts.some((p) => c.key.includes(`:${p}`)));
const guideSection = (heading: string): Pred => (c) => c.sourceType === 'GUIDE' && c.title.endsWith(`– ${heading}`);
const guide = (slug: string): Pred => (c) => c.key.startsWith(`guide:${slug}:`);
const ticket = (name: RegExp): Pred => (c) => c.sourceType === 'TICKET' && name.test(c.title);
const any = (...ps: Pred[]): Pred => (c) => ps.some((p) => p(c));

const ITEMS: Item[] = [
  // A. Ma tuyen / ten tuyen
  { id: 'A1', group: 'A', q: 'Tuyến xe buýt 09A đi từ đâu đến đâu?', rel: route('09A') },
  { id: 'A2', group: 'A', q: 'Tuyến BRT01 chạy qua những trạm nào?', rel: route('BRT01') },
  { id: 'A3', group: 'A', q: 'Giờ chuyến cuối của tuyến buýt 32?', rel: route('32') },
  { id: 'A4', group: 'A', q: 'Tuyến 38 Mai Động - Tân Xuân có bao nhiêu trạm?', rel: route('38') },
  { id: 'A5', group: 'A', q: 'Metro 2A Cát Linh - Hà Đông chạy đến mấy giờ?', rel: route('METRO2A') },
  { id: 'A6', group: 'A', q: 'Tuyến Nhổn - Cầu Giấy có những ga nào?', rel: route('METRO3') },
  { id: 'A7', group: 'A', q: 'Xe buýt số 01 có đi Bến xe Gia Lâm không?', rel: route('01') },
  { id: 'A8', group: 'A', q: 'tuyen 60A di dau', rel: route('60A') },
  { id: 'A9', group: 'A', q: 'Chuyến đầu tiên của tuyến 24 lúc mấy giờ?', rel: route('24') },
  { id: 'A10', group: 'A', q: 'Tuyến 13 Công viên nước Hồ Tây - Cổ Nhuế', rel: route('13') },
  // B. Dia diem co neu ten
  { id: 'B1', group: 'B', q: 'Giá vé vào Văn Miếu - Quốc Tử Giám bao nhiêu?', rel: att(/^Văn Miếu/, ['visit']) },
  { id: 'B2', group: 'B', q: 'Lăng Chủ tịch Hồ Chí Minh mở cửa giờ nào?', rel: att(/^Lăng Chủ tịch/, ['visit']) },
  { id: 'B3', group: 'B', q: 'Lịch sử Nhà tù Hỏa Lò', rel: att(/^Nhà tù Hỏa Lò/, ['history']) },
  { id: 'B4', group: 'B', q: 'Hoàng thành Thăng Long được UNESCO công nhận năm nào?', rel: att(/^Hoàng thành Thăng Long/, ['history', 'overview', 'tips']) },
  { id: 'B5', group: 'B', q: 'Đi xe buýt nào đến Bảo tàng Dân tộc học Việt Nam?', rel: att(/^Bảo tàng Dân tộc học/, ['access']) },
  { id: 'B6', group: 'B', q: 'Kinh nghiệm tham quan Chùa Trấn Quốc', rel: att(/^Chùa Trấn Quốc/, ['tips']) },
  { id: 'B7', group: 'B', q: 'Nhà hát Múa rối Thăng Long giá vé và giờ diễn', rel: att(/Múa rối/, ['visit']) },
  { id: 'B8', group: 'B', q: 'Cầu Long Biên được xây dựng năm nào?', rel: att(/^Cầu Long Biên/, ['history', 'overview', 'tips']) },
  { id: 'B9', group: 'B', q: 'Bảo tàng Chiến thắng B-52 mở cửa giờ nào?', rel: att(/^Bảo tàng Chiến thắng B-52/, ['visit']) },
  { id: 'B10', group: 'B', q: 'Cột cờ Hà Nội có từ thời nào?', rel: att(/^Cột cờ Hà Nội/, ['history', 'overview', 'tips']) },
  { id: 'B11', group: 'B', q: 'Landmark 72 đài quan sát Sky72 giá vé', rel: att(/^Landmark 72/, ['visit']) },
  { id: 'B12', group: 'B', q: 'Trạm xe buýt gần Hồ Hoàn Kiếm nhất', rel: att(/^Hồ Hoàn Kiếm/, ['access']) },
  // C. Ve, thanh toan, huong dan
  { id: 'C1', group: 'C', q: 'Vé tháng xe buýt giá bao nhiêu?', rel: ticket(/^Vé tháng Bus/) },
  { id: 'C2', group: 'C', q: 'Giá vé lượt Metro tính thế nào?', rel: any(ticket(/^Vé lượt Metro/), (c) => c.key.startsWith('fare:')) },
  { id: 'C3', group: 'C', q: 'Mã QR chuyển khoản hết hạn thì phải làm gì?', rel: guideSection('Mã QR hết hạn') },
  { id: 'C4', group: 'C', q: 'Thanh toán bằng thẻ có cần nhập OTP không?', rel: guideSection('Xác thực OTP và giao dịch chờ xử lý') },
  { id: 'C5', group: 'C', q: 'Đơn hàng ở trạng thái chờ thanh toán nghĩa là gì?', rel: guide('payment-status') },
  { id: 'C6', group: 'C', q: 'Vé lượt có hiệu lực trong bao lâu?', rel: any(guideSection('Hiệu lực và trạng thái vé'), ticket(/^Vé lượt/)) },
  { id: 'C7', group: 'C', q: 'Có vé tháng thì khi tìm đường có được miễn tiền không?', rel: guideSection('Vé tháng và tìm đường') },
  { id: 'C8', group: 'C', q: 'Thẻ ATM nội địa có thanh toán được không?', rel: guideSection('Loại thẻ hỗ trợ') },
  { id: 'C9', group: 'C', q: 'Giá thuê xe đạp công cộng một lượt', rel: any(ticket(/Xe đạp/), (c) => c.key.startsWith('transport:') && /xe đạp/i.test(c.title)) },
  { id: 'C10', group: 'C', q: 'Sau khi chuyển khoản bao lâu thì nhận được vé?', rel: guideSection('Xác nhận tiền về và phát hành vé') },
  // D. Dien dat gian tiep
  { id: 'D1', group: 'D', q: 'Trường đại học đầu tiên của Việt Nam ở đâu?', rel: att(/^Văn Miếu/) },
  { id: 'D2', group: 'D', q: 'Nhà tù do thực dân Pháp xây giữa trung tâm Hà Nội', rel: att(/^Nhà tù Hỏa Lò/) },
  { id: 'D3', group: 'D', q: 'Nơi xem múa rối nước truyền thống', rel: att(/Múa rối/) },
  { id: 'D4', group: 'D', q: 'Ngôi chùa cổ nhất Hà Nội nằm trên một bán đảo', rel: att(/^Chùa Trấn Quốc/) },
  { id: 'D5', group: 'D', q: 'Cây cầu sắt cũ bắc qua sông Hồng thời Pháp', rel: att(/^Cầu Long Biên/) },
  { id: 'D6', group: 'D', q: 'Chỗ trưng bày nhà sàn và trang phục các dân tộc Việt Nam', rel: att(/^Bảo tàng Dân tộc học/) },
  { id: 'D7', group: 'D', q: 'Xe buýt có cập nhật vị trí theo thời gian thực không?', rel: guide('data-limits') },
  { id: 'D8', group: 'D', q: 'Trợ lý AI của ứng dụng làm được những gì?', rel: guide('ai-features') },
  { id: 'D9', group: 'D', q: 'Muốn biết lịch đi chơi trong ngày của mình có hợp lý không', rel: guideSection('Kiểm tra và tối ưu lịch trình') },
  { id: 'D10', group: 'D', q: 'Con phố bán sách để đọc và chụp ảnh', rel: att(/Phố sách/) },
];

const RRF_K = 60;
const docText = (c: KnowledgeChunk) => `${c.title}\n${c.content}`;
const hashOf = (c: KnowledgeChunk) =>
  crypto.createHash('sha256').update(`${env.ai.embeddingModel}|${env.ai.embeddingDimensions}|${c.title}\n${c.content}`).digest('hex');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Metric {
  hit1: number;
  hit3: number;
  hit5: number;
  rr: number;
}
const metricOf = (ranked: string[], relevant: Set<string>): Metric => {
  const pos = ranked.findIndex((k) => relevant.has(k));
  const r = pos < 0 ? Infinity : pos + 1;
  return { hit1: r <= 1 ? 1 : 0, hit3: r <= 3 ? 1 : 0, hit5: r <= 5 ? 1 : 0, rr: r <= 10 ? 1 / r : 0 };
};
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

(async () => {
  const t0 = Date.now();
  const chunks = await collectChunks();
  console.log(`Kho tri thuc: ${chunks.length} doan | mo hinh embedding ${env.ai.embeddingModel}, ${env.ai.embeddingDimensions} chieu`);

  // Vector doan: dung lai vector da luu neu noi dung khong doi, nguoc lai tinh moi (giong luc lap chi muc)
  const stored = new Map((await knowledgeRepository.all()).map((s) => [s.chunkKey, s]));
  const vec = new Map<string, number[]>();
  const missing: KnowledgeChunk[] = [];
  for (const c of chunks) {
    const s = stored.get(c.key);
    if (s && s.contentHash === hashOf(c) && s.model === env.ai.embeddingModel && s.vector?.length) vec.set(c.key, s.vector);
    else missing.push(c);
  }
  console.log(`Vector: ${vec.size} dung lai, ${missing.length} can tinh moi`);
  for (let i = 0; i < missing.length; i += 40) {
    const part = missing.slice(i, i + 40);
    const vs = await gemini.embed(part.map(docText), 'document');
    part.forEach((c, j) => vec.set(c.key, vs[j]));
    if (i + 40 < missing.length) await sleep(30_000);
  }

  const bm25 = new Bm25(chunks.map(docText));
  const qv = await gemini.embed(
    ITEMS.map((it) => it.q),
    'query',
  );

  const rows: { it: Item; nRel: number; m: Record<string, Metric>; top: Record<string, string[]> }[] = [];
  for (const [n, it] of ITEMS.entries()) {
    const relevant = new Set(chunks.filter(it.rel).map((c) => c.key));
    if (relevant.size === 0) {
      console.log(`CANH BAO ${it.id}: khong xac dinh duoc doan dung -> bo qua cau hoi "${it.q}"`);
      continue;
    }
    // (1) BM25
    const sp = bm25.scores(it.q);
    const sparseOrder = chunks.map((_, i) => i).filter((i) => sp[i] > 0).sort((a, b) => sp[b] - sp[a]);
    // (2) Vector
    const dn = chunks.map((c) => cosine(qv[n], vec.get(c.key)!));
    const denseOrder = chunks.map((_, i) => i).sort((a, b) => dn[b] - dn[a]);
    // (3) RRF tren hop top 50 cua moi danh sach (giong he thong)
    const sRank = new Map(sparseOrder.map((i, r) => [i, r + 1]));
    const dRank = new Map(denseOrder.map((i, r) => [i, r + 1]));
    const cand = new Set([...sparseOrder.slice(0, 50), ...denseOrder.slice(0, 50)]);
    const fused = [...cand]
      .map((i) => ({ i, f: (dRank.has(i) ? 1 / (RRF_K + dRank.get(i)!) : 0) + (sRank.has(i) ? 1 / (RRF_K + sRank.get(i)!) : 0) }))
      .sort((a, b) => b.f - a.f)
      .map((x) => x.i);
    // (4) He thong that
    const sys = (await knowledgeBase.search(it.q, { k: 5 })).map((c) => c.key);

    const keys = (order: number[]) => order.slice(0, 10).map((i) => chunks[i].key);
    const top = { bm25: keys(sparseOrder), vector: keys(denseOrder), rrf: keys(fused), system: sys };
    const m = Object.fromEntries(Object.entries(top).map(([k, v]) => [k, metricOf(v, relevant)])) as Record<string, Metric>;
    rows.push({ it, nRel: relevant.size, m, top });
    const title = (k: string | undefined) => (k ? chunks.find((c) => c.key === k)?.title ?? k : '-');
    const mark = (k: string) => (relevant.has(k) ? '*' : ' ');
    console.log(`\n${it.id} [${it.group}] ${it.q}   (${relevant.size} doan dung)`);
    for (const [name, list] of Object.entries(top)) {
      console.log(`   ${name.padEnd(7)} ${list.slice(0, 3).map((k) => `${mark(k)}${title(k)}`).join(' | ') || '(rong)'}`);
    }
  }

  const methods = ['bm25', 'vector', 'rrf', 'system'];
  const summarize = (subset: typeof rows) =>
    Object.fromEntries(
      methods.map((name) => [
        name,
        {
          hit1: avg(subset.map((r) => r.m[name].hit1)),
          hit3: avg(subset.map((r) => r.m[name].hit3)),
          hit5: avg(subset.map((r) => r.m[name].hit5)),
          mrr: avg(subset.map((r) => r.m[name].rr)),
        },
      ]),
    );
  const overall = summarize(rows);
  const byGroup = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, { n: rows.filter((r) => r.it.group === g).length, ...summarize(rows.filter((r) => r.it.group === g)) }]));

  console.log(`\n=== TONG HOP (${rows.length} cau hoi) ===`);
  console.log('Phuong phap | Hit@1 | Hit@3 | Hit@5 | MRR@10');
  for (const name of methods) {
    const x = overall[name] as any;
    console.log(`${name.padEnd(11)} | ${pct(x.hit1)} | ${pct(x.hit3)} | ${pct(x.hit5)} | ${x.mrr.toFixed(3)}`);
  }
  for (const [g, label] of Object.entries(GROUPS)) {
    const x = byGroup[g] as any;
    console.log(`\nNhom ${g} - ${label} (${x.n} cau): ` + methods.map((name) => `${name} Hit@3 ${pct(x[name].hit3)}, MRR ${x[name].mrr.toFixed(3)}`).join(' | '));
  }
  console.log(
    '\nRAG_RESULTS_JSON ' +
      JSON.stringify({
        chunks: chunks.length,
        questions: rows.length,
        overall,
        byGroup,
        perQuestion: rows.map((r) => ({ id: r.it.id, group: r.it.group, q: r.it.q, nRel: r.nRel, m: r.m, top3: Object.fromEntries(Object.entries(r.top).map(([k, v]) => [k, v.slice(0, 3)])) })),
        tookMs: Date.now() - t0,
      }),
  );
  await closePool().catch(() => undefined);
  process.exit(0);
})().catch(async (e) => {
  console.log('CRASH', e);
  await closePool().catch(() => undefined);
  process.exit(1);
});
