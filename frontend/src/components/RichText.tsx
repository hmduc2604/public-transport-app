/**
 * Hien thi van ban AI tra ve: **dam**, *nghieng*, gach dau dong, danh so,
 * nhan nguon RAG [K1] -> so nho (di chuot xem ten nguon).
 * Dung chung cho tro ly AI, tu van chon ve, hoi dap tren trang dia diem.
 */
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Citation } from '../types';

export function inline(text: string, sources?: Citation[]): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*?)\*|\[K(\d+)\]/g;
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[3] !== undefined) {
      const src = sources?.find((s) => s.id === `K${m![3]}`);
      const n = sources ? sources.indexOf(src!) + 1 : Number(m[3]);
      out.push(
        src ? (
          <sup key={k++} className="cite" title={src.title}>
            {n || m[3]}
          </sup>
        ) : null,
      );
    } else out.push(m[1] !== undefined ? <strong key={k++}>{m[1]}</strong> : <em key={k++}>{m[2]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Danh sach "Nguon tham khao" duoi cau tra loi (chi cac nguon AI da trich) */
export function SourceList({ sources }: { sources?: Citation[] }) {
  if (!sources?.length) return null;
  return (
    <div className="cite-list">
      <span className="cite-list-title">Nguồn tham khảo</span>
      <ol>
        {sources.map((s) => (
          <li key={s.id}>{s.url ? <Link to={s.url}>{s.title}</Link> : s.title}</li>
        ))}
      </ol>
    </div>
  );
}

export function RichText({ text, sources }: { text: string; sources?: Citation[] }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: { sub: boolean; text: string }[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{inline(para.join(' '), sources)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((it, i) => (
      <li key={i} className={it.sub ? 'sub' : undefined}>
        {inline(it.text, sources)}
      </li>
    ));
    blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = null;
  };
  for (const raw of lines) {
    const bullet = /^(\s*)[-*•]\s+(.*)$/.exec(raw);
    const numbered = /^(\s*)\d+[.)]\s+(.*)$/.exec(raw);
    if (bullet || numbered) {
      flushPara();
      const ordered = !bullet;
      const [, indent, body] = (bullet ?? numbered)!;
      if (!list || (list.ordered !== ordered && indent.length < 2)) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push({ sub: indent.length >= 2, text: body });
    } else if (!raw.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(raw.replace(/^#+\s*/, '').trim());
    }
  }
  flushPara();
  flushList();
  return <div className="ai-text">{blocks}</div>;
}
