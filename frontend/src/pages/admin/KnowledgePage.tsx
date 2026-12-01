/**
 * Quan tri KHO TRI THUC AI (RAG)
 *  - Thong ke chi muc: so doan theo nguon, so doan da co vector embedding
 *  - Thu truy xuat: nhap cau hoi -> xem doan nao duoc lay, diem ngu nghia (cosine), tu khoa (BM25), diem gop (RRF)
 *  - Lap lai chi muc sau khi sua du lieu
 */
import { FormEvent, useState } from 'react';
import { adminApi, KnowledgeHit } from '../../services/adminApi';
import { errorMessage } from '../../services/api';
import { useAsync } from '../../utils/useAsync';
import { ErrorBox, Loading } from '../../components/Feedback';
import { formatDateTime } from '../../utils/format';

const SOURCE_LABEL: Record<string, string> = { ATTRACTION: 'Địa điểm', ROUTE: 'Tuyến xe', TICKET: 'Vé & giá', GUIDE: 'Hướng dẫn' };
const EXAMPLES = ['Văn Miếu được xây dựng năm nào', 'chuyển khoản bị hết hạn thì làm sao', 'vé tháng Metro giá bao nhiêu', 'xe buýt 09 đi qua đâu', 'nơi ngắm hoàng hôn'];

export default function KnowledgePage() {
  const { data: stats, loading, error, reload } = useAsync(() => adminApi.knowledgeStats(), []);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [raw, setRaw] = useState(false);
  const [hits, setHits] = useState<KnowledgeHit[] | null>(null);
  const [took, setTook] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const search = async (e?: FormEvent, text = q) => {
    e?.preventDefault();
    if (!text.trim()) return;
    setQ(text);
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminApi.knowledgeSearch(text.trim(), type, raw);
      setHits(r.results);
      setTook(r.tookMs);
    } catch (ex) {
      setMsg(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  const reindex = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await adminApi.knowledgeReindex();
      reload();
      setMsg('Đã lập lại chỉ mục. Đoạn mới hoặc đã sửa được tính vector ở nền (tối đa 100 đoạn / phút theo hạn mức miễn phí).');
    } catch (ex) {
      setMsg(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-head">
        <div>
          <h1>Kho tri thức AI (RAG)</h1>
          <p className="muted">Các đoạn tri thức trợ lý AI truy xuất trước khi trả lời: tìm theo ngữ nghĩa (embedding) kết hợp từ khóa (BM25).</p>
        </div>
        <button className="btn btn-ghost" onClick={reindex} disabled={busy}>
          ↻ Lập lại chỉ mục
        </button>
      </div>
      {msg && <div className="alert alert-info small">{msg}</div>}
      {loading && <Loading />}
      {error && <ErrorBox message={error} />}

      {stats && (
        <>
          <div className="stat-grid">
            <div className="stat card">
              <div className="stat-label">Tổng số đoạn</div>
              <div className="stat-value">{stats.chunks}</div>
              <div className="stat-sub muted small">{stats.withVector} đoạn đã có vector</div>
            </div>
            {Object.entries(stats.bySource).map(([k, v]) => (
              <div key={k} className="stat card">
                <div className="stat-label">{SOURCE_LABEL[k] ?? k}</div>
                <div className="stat-value">{v.chunks}</div>
                <div className="stat-sub muted small">{v.withVector} có vector</div>
              </div>
            ))}
          </div>
          <div className="card small">
            <div>
              <b>Mô hình embedding:</b> {stats.embeddingModel} · {stats.dimensions} chiều
            </div>
            <div>
              <b>Truy xuất:</b> {stats.retrieval.method} (k = {stats.retrieval.rrfK}), ngưỡng cosine ≥ {stats.retrieval.denseMin}, tối đa {stats.retrieval.perSource}{' '}
              đoạn / nguồn
            </div>
            <div className="muted">
              Lập chỉ mục lúc {formatDateTime(stats.builtAt)} ({stats.buildMs} ms){stats.embedding ? ' · đang tính vector ở nền...' : ''}
            </div>
            {stats.embedError && <div className="text-danger">{stats.embedError}</div>}
          </div>
        </>
      )}

      <form className="card kb-search" onSubmit={search}>
        <h3>Thử truy xuất</h3>
        <div className="row gap wrap">
          <input className="input kb-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nhập câu hỏi như người dùng hỏi trợ lý..." />
          <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Nguồn">
            <option value="">Mọi nguồn</option>
            {Object.entries(SOURCE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <label className="row gap small">
            <input type="checkbox" checked={raw} onChange={(e) => setRaw(e.target.checked)} /> Bỏ ngưỡng liên quan
          </label>
          <button className="btn btn-primary" disabled={busy || !q.trim()}>
            Tìm
          </button>
        </div>
        <div className="chips kb-examples">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip chip-btn" onClick={() => search(undefined, x)}>
              {x}
            </button>
          ))}
        </div>
      </form>

      {hits && (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Đoạn tri thức</th>
                <th>Nguồn</th>
                <th className="right" title="Độ tương đồng ngữ nghĩa (cosine)">Cosine</th>
                <th className="right" title="Điểm từ khóa BM25">BM25</th>
                <th className="right" title="Reciprocal Rank Fusion">RRF</th>
              </tr>
            </thead>
            <tbody>
              {hits.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    Không có đoạn nào đủ liên quan{took !== null ? ` (${took} ms)` : ''}.
                  </td>
                </tr>
              )}
              {hits.map((h, i) => (
                <tr key={h.key} onClick={() => setOpen(open === h.key ? null : h.key)} className="kb-row">
                  <td>{i + 1}</td>
                  <td>
                    <b>{h.title}</b>
                    <div className={`small muted${open === h.key ? '' : ' kb-clip'}`}>{h.content}</div>
                  </td>
                  <td>
                    <span className="tag">{SOURCE_LABEL[h.sourceType] ?? h.sourceType}</span>
                  </td>
                  <td className="right mono">
                    {h.score.dense ?? '-'}
                    {h.score.denseRank && <div className="muted small">hạng {h.score.denseRank}</div>}
                  </td>
                  <td className="right mono">
                    {h.score.sparse}
                    {h.score.sparseRank && <div className="muted small">hạng {h.score.sparseRank}</div>}
                  </td>
                  <td className="right mono">{h.score.fused}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {took !== null && hits.length > 0 && <p className="small muted kb-took">Truy xuất trong {took} ms. Bấm một dòng để xem toàn bộ nội dung.</p>}
        </div>
      )}
    </div>
  );
}
