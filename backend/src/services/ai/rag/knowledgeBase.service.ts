/**
 * KHO TRI THUC + TRUY XUAT LAI (hybrid retrieval) cho RAG
 *
 *  Lap chi muc:  collectChunks() -> moi doan 1 vector Gemini embedding (RETRIEVAL_DOCUMENT, 768 chieu)
 *                luu bang KnowledgeChunks, chi tinh lai doan co ContentHash thay doi.
 *  Truy xuat:    cau hoi -> 2 cach tim song song
 *                  (1) ngu nghia: cosine(vector cau hoi, vector doan)      - hieu dong nghia, dien dat khac
 *                  (2) tu khoa : BM25 tren van ban bo dau (+ bigram)        - bat dung ten rieng, so tuyen, "vé tháng"
 *                -> gop thu hang bang Reciprocal Rank Fusion: RRF = Σ 1 / (60 + hang)
 *                -> loc do lien quan, toi da 2 doan / 1 nguon (da dang), lay top k.
 *  Khong co GEMINI_API_KEY / embedding loi -> chi dung BM25 (van chay).
 */
import crypto from 'crypto';
import { env } from '../../../config/env';
import { knowledgeRepository } from '../../../repositories/knowledge.repository';
import { cosine, gemini } from '../gemini.client';
import { collectChunks, KnowledgeChunk, SourceType } from './knowledgeSources';
import { Bm25 } from './textSearch';

export interface RetrievedChunk extends KnowledgeChunk {
  score: { fused: number; dense: number | null; sparse: number; denseRank: number | null; sparseRank: number | null };
}

interface Indexed extends KnowledgeChunk {
  hash: string;
  vector: number[] | null;
}

interface Index {
  chunks: Indexed[];
  bm25: Bm25;
  builtAt: Date;
  buildMs: number;
  embedError: string | null;
}

const TTL_MS = 60 * 60 * 1000;
const RRF_K = 60;
/** Duoi nguong nay coi nhu khong lien quan ve ngu nghia (gemini-embedding-001, vector chuan hoa) */
const DENSE_MIN = 0.58;
const PER_SOURCE = 2;

let index: Index | null = null;
let building: Promise<Index> | null = null;
let lastEmbedAttempt = 0;
const queryCache = new Map<string, number[]>();

const hashOf = (c: KnowledgeChunk) =>
  crypto.createHash('sha256').update(`${env.ai.embeddingModel}|${env.ai.embeddingDimensions}|${c.title}\n${c.content}`).digest('hex');
const docText = (c: KnowledgeChunk) => `${c.title}\n${c.content}`;

async function build(force = false): Promise<Index> {
  const t0 = Date.now();
  const chunks = await collectChunks();
  const stored = new Map((await knowledgeRepository.all()).map((s) => [s.chunkKey, s]));
  const model = env.ai.embeddingModel;
  const indexed: Indexed[] = chunks.map((c) => {
    const hash = hashOf(c);
    const prev = stored.get(c.key);
    const reuse = prev && prev.contentHash === hash && prev.model === model && prev.vector?.length ? prev.vector : null;
    return { ...c, hash, vector: reuse };
  });

  // Doan moi / doi noi dung: luu van ban truoc (de BM25 + trang quan tri thay ngay), vector tinh sau
  const changed = indexed.filter((c) => stored.get(c.key)?.contentHash !== c.hash);
  for (const c of changed) {
    await knowledgeRepository.upsert({ chunkKey: c.key, sourceType: c.sourceType, sourceId: c.sourceId, title: c.title, content: c.content, contentHash: c.hash, model: null, vector: null });
  }
  const keys = new Set(indexed.map((c) => c.key));
  await knowledgeRepository.remove([...stored.keys()].filter((k) => !keys.has(k)));

  const embedError = !gemini.configured() && indexed.some((c) => !c.vector) ? 'Chưa cấu hình GEMINI_API_KEY: chỉ tìm theo từ khóa (BM25)' : null;
  const idx: Index = { chunks: indexed, bm25: new Bm25(indexed.map(docText)), builtAt: new Date(), buildMs: Date.now() - t0, embedError };
  console.log(`[RAG] Index: ${indexed.length} chunks, ${indexed.filter((c) => c.vector).length} có vector, ${idx.buildMs}ms`);
  if (gemini.configured() && indexed.some((c) => !c.vector)) void embedMissing(idx, force);
  return idx;
}

/**
 * Tinh vector cho cac doan con thieu O NEN, gioi han toc do: goi mien phi chi cho 100 doan / phut
 * -> moi lot 40 doan, nghi 30 giay; gap 429 thi doi 60 giay roi thu lai (toi da 5 lan lien tiep).
 * Trong luc cho, truy xuat van chay (doan chua co vector chi duoc tim theo tu khoa).
 */
let embedding = false;
async function embedMissing(idx: Index, force: boolean) {
  if (embedding) return;
  if (!force && Date.now() - lastEmbedAttempt < 10 * 60 * 1000 && idx.embedError) return;
  embedding = true;
  lastEmbedAttempt = Date.now();
  const model = env.ai.embeddingModel;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let fails = 0;
  let done = 0;
  try {
    for (;;) {
      const part = idx.chunks.filter((c) => !c.vector).slice(0, 40);
      if (!part.length) break;
      try {
        const vecs = await gemini.embed(part.map(docText), 'document');
        for (let j = 0; j < part.length; j++) {
          part[j].vector = vecs[j];
          await knowledgeRepository.upsert({
            chunkKey: part[j].key,
            sourceType: part[j].sourceType,
            sourceId: part[j].sourceId,
            title: part[j].title,
            content: part[j].content,
            contentHash: part[j].hash,
            model,
            vector: vecs[j],
          });
        }
        done += part.length;
        fails = 0;
        idx.embedError = null;
        if (idx.chunks.some((c) => !c.vector)) await sleep(30_000);
      } catch (e: any) {
        fails++;
        idx.embedError = `${e?.message ?? e} (đã có ${idx.chunks.filter((c) => c.vector).length}/${idx.chunks.length} vector, sẽ thử lại)`;
        if (fails >= 5 || e?.statusCode !== 429) break;
        await sleep(60_000);
      }
    }
  } finally {
    embedding = false;
    lastEmbedAttempt = Date.now();
    if (done) console.log(`[RAG] Embedded ${done} chunk(s) with ${model}; ${idx.chunks.filter((c) => !c.vector).length} còn thiếu`);
  }
}

async function ensureIndex(force = false): Promise<Index> {
  const stale =
    !index ||
    Date.now() - index.builtAt.getTime() > TTL_MS ||
    (!embedding && index.chunks.some((c) => !c.vector) && gemini.configured() && Date.now() - lastEmbedAttempt > 10 * 60 * 1000);
  if (!force && index && !stale) return index;
  if (!building) {
    building = build(force)
      .then((i) => (index = i))
      .finally(() => {
        building = null;
      });
  }
  // Da co chi muc cu -> dung tam, khong bat nguoi dung cho lap lai
  if (index && !force) return index;
  return building;
}

async function queryVector(q: string): Promise<number[] | null> {
  if (!gemini.configured()) return null;
  const key = q.trim().toLowerCase().slice(0, 500);
  const hit = queryCache.get(key);
  if (hit) return hit;
  try {
    const [v] = await gemini.embed([q.slice(0, 2000)], 'query');
    if (queryCache.size > 300) queryCache.delete(queryCache.keys().next().value as string);
    queryCache.set(key, v);
    return v;
  } catch {
    return null;
  }
}

export interface SearchOptions {
  k?: number;
  sourceTypes?: SourceType[];
  /** Chi lay doan cua cac dia diem nay (loc theo metadata) */
  attractionIds?: number[];
  /** Bo doan cua cac dia diem nay (vd. trang hoi dap da co san toan bo du lieu dia diem) */
  excludeAttractionIds?: number[];
  /** Bo qua nguong lien quan (trang quan tri xem diem so) */
  raw?: boolean;
}

export const knowledgeBase = {
  async search(query: string, opts: SearchOptions = {}): Promise<RetrievedChunk[]> {
    const q = String(query ?? '').trim();
    if (!q) return [];
    const idx = await ensureIndex();
    const k = Math.max(1, Math.min(opts.k ?? 5, 20));

    const allowed = new Set<number>();
    idx.chunks.forEach((c, i) => {
      if (opts.sourceTypes && !opts.sourceTypes.includes(c.sourceType)) return;
      if (opts.attractionIds && !(c.sourceType === 'ATTRACTION' && opts.attractionIds.includes(c.sourceId ?? -1))) return;
      if (opts.excludeAttractionIds && c.sourceType === 'ATTRACTION' && opts.excludeAttractionIds.includes(c.sourceId ?? -1)) return;
      allowed.add(i);
    });
    if (!allowed.size) return [];

    // (2) Tu khoa - BM25
    const sparse = idx.bm25.scores(q, allowed);
    const sparseOrder = [...allowed].filter((i) => sparse[i] > 0).sort((a, b) => sparse[b] - sparse[a]);
    const sparseRank = new Map(sparseOrder.map((i, r) => [i, r + 1]));

    // (1) Ngu nghia - cosine
    const qv = idx.chunks.some((c) => c.vector) ? await queryVector(q) : null;
    const dense = new Map<number, number>();
    if (qv) for (const i of allowed) if (idx.chunks[i].vector) dense.set(i, cosine(qv, idx.chunks[i].vector!));
    const denseOrder = [...dense.keys()].sort((a, b) => dense.get(b)! - dense.get(a)!);
    const denseRank = new Map(denseOrder.map((i, r) => [i, r + 1]));

    // Gop: Reciprocal Rank Fusion
    const cand = new Set<number>([...sparseOrder.slice(0, 50), ...denseOrder.slice(0, 50)]);
    const fused = [...cand].map((i) => ({
      i,
      fused: (denseRank.has(i) ? 1 / (RRF_K + denseRank.get(i)!) : 0) + (sparseRank.has(i) ? 1 / (RRF_K + sparseRank.get(i)!) : 0),
    }));
    fused.sort((a, b) => b.fused - a.fused);

    // Loc lien quan: co vector -> can cosine >= nguong HOAC dung top 3 tu khoa; khong co vector -> can BM25 > 0
    // + nguong tuong doi: kem doan tot nhat qua 0.12 thi bo (tranh nhet doan "hoi lien quan" vao prompt)
    const topSparse = new Set(sparseOrder.slice(0, 3));
    const bestDense = denseOrder.length ? dense.get(denseOrder[0])! : 0;
    const denseCut = Math.max(DENSE_MIN, bestDense - 0.12);
    const relevant = (i: number) =>
      opts.raw || (qv ? (dense.get(i) ?? 0) >= denseCut || (topSparse.has(i) && (dense.get(i) ?? 1) >= DENSE_MIN - 0.05) : sparse[i] > 0);

    const perSource = new Map<string, number>();
    const out: RetrievedChunk[] = [];
    for (const { i, fused: f } of fused) {
      if (out.length >= k) break;
      if (!relevant(i)) continue;
      const c = idx.chunks[i];
      const src = `${c.sourceType}:${c.sourceId ?? c.key}`;
      if ((perSource.get(src) ?? 0) >= PER_SOURCE) continue;
      perSource.set(src, (perSource.get(src) ?? 0) + 1);
      const { hash: _h, vector: _v, ...chunk } = c;
      out.push({
        ...chunk,
        score: {
          fused: Math.round(f * 1e5) / 1e5,
          dense: dense.has(i) ? Math.round(dense.get(i)! * 1000) / 1000 : null,
          sparse: Math.round(sparse[i] * 100) / 100,
          denseRank: denseRank.get(i) ?? null,
          sparseRank: sparseRank.get(i) ?? null,
        },
      });
    }
    return out;
  },

  async stats() {
    const idx = await ensureIndex();
    const bySource: Record<string, { chunks: number; withVector: number }> = {};
    for (const c of idx.chunks) {
      bySource[c.sourceType] ??= { chunks: 0, withVector: 0 };
      bySource[c.sourceType].chunks++;
      if (c.vector) bySource[c.sourceType].withVector++;
    }
    return {
      chunks: idx.chunks.length,
      withVector: idx.chunks.filter((c) => c.vector).length,
      bySource,
      embeddingModel: env.ai.embeddingModel,
      dimensions: env.ai.embeddingDimensions,
      retrieval: { method: 'hybrid: cosine (embedding) + BM25, gộp bằng Reciprocal Rank Fusion', rrfK: RRF_K, denseMin: DENSE_MIN, perSource: PER_SOURCE },
      builtAt: idx.builtAt,
      buildMs: idx.buildMs,
      embedError: idx.embedError,
      embedding,
      aiConfigured: gemini.configured(),
    };
  },

  async chunk(key: string) {
    const idx = await ensureIndex();
    const c = idx.chunks.find((x) => x.key === key);
    if (!c) return null;
    const { hash, vector, ...rest } = c;
    return { ...rest, hash, hasVector: Boolean(vector), dimensions: vector?.length ?? null };
  },

  /** Lap lai chi muc ngay (sau khi admin sua du lieu hoac bam "Lap chi muc lai") */
  async reindex() {
    await ensureIndex(true);
    return this.stats();
  },

  /** Du lieu nguon da doi -> lan truy van sau lap lai chi muc (van dung chi muc cu trong luc lap) */
  invalidate() {
    if (index) index = { ...index, builtAt: new Date(0) };
  },

  /** Khoi dong backend: lap chi muc nen (khong chan request) */
  warmUp() {
    ensureIndex().catch((e) => console.warn(`[RAG] warm-up failed: ${e?.message ?? e}`));
  },
};
