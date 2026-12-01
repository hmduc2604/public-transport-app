/**
 * Quan tri KHO TRI THUC AI (RAG):
 *   GET  /admin/knowledge                  -> thong ke chi muc (so doan, so doan co vector, mo hinh embedding...)
 *   GET  /admin/knowledge/search?q=&k=&type= -> thu truy xuat: diem cosine, BM25, RRF tung doan
 *   GET  /admin/knowledge/chunk?key=       -> xem 1 doan
 *   POST /admin/knowledge/reindex          -> lap lai chi muc ngay
 */
import { Request, Response } from 'express';
import { knowledgeBase } from '../services/ai/rag/knowledgeBase.service';
import { ok } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';

const TYPES = ['ATTRACTION', 'ROUTE', 'TICKET', 'GUIDE'] as const;

export const knowledgeController = {
  stats: async (_req: Request, res: Response) => ok(res, await knowledgeBase.stats()),

  async search(req: Request, res: Response) {
    const q = String(req.query.q ?? '').trim();
    if (!q) throw AppError.badRequest('Nhập câu truy vấn', 'VALIDATION_ERROR');
    const k = Math.min(20, Math.max(1, Number(req.query.k) || 8));
    const type = String(req.query.type ?? '').toUpperCase();
    const raw = String(req.query.raw ?? '') === '1';
    const t0 = Date.now();
    const results = await knowledgeBase.search(q.slice(0, 500), {
      k,
      raw,
      sourceTypes: (TYPES as readonly string[]).includes(type) ? [type as (typeof TYPES)[number]] : undefined,
    });
    return ok(res, { query: q, tookMs: Date.now() - t0, results });
  },

  async chunk(req: Request, res: Response) {
    const c = await knowledgeBase.chunk(String(req.query.key ?? ''));
    if (!c) throw AppError.notFound('Không tìm thấy đoạn tri thức', 'CHUNK_NOT_FOUND');
    return ok(res, c);
  },

  reindex: async (_req: Request, res: Response) => ok(res, await knowledgeBase.reindex(), 'Đã lập lại chỉ mục kho tri thức'),
};
