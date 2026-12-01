/**
 * Danh so nguon cho RAG: moi doan tri thuc dua vao prompt duoc gan nhan [K1], [K2]...
 * AI ghi nhan nguon ngay sau thong tin lay tu doan do -> backend tra ve danh sach nguon DA DUOC TRICH
 * de giao dien hien "Nguon tham khao" (nguoi dung kiem chung duoc cau tra loi).
 */
import { RetrievedChunk } from './knowledgeBase.service';

export interface Citation {
  id: string;
  key: string;
  title: string;
  sourceType: string;
  sourceId: number | null;
  url: string | null;
}

export class CitationRegistry {
  private items: (Citation & { content: string })[] = [];
  private byKey = new Map<string, string>();

  /** Dang ky cac doan (bo qua doan da co) -> tra ve doan kem nhan K# */
  add(chunks: RetrievedChunk[]) {
    return chunks.map((c) => {
      let id = this.byKey.get(c.key);
      if (!id) {
        id = `K${this.items.length + 1}`;
        this.byKey.set(c.key, id);
        this.items.push({ id, key: c.key, title: c.title, sourceType: c.sourceType, sourceId: c.sourceId, url: c.url, content: c.content });
      }
      return { id, chunk: c };
    });
  }

  get size() {
    return this.items.length;
  }

  /** Khoi van ban dua vao prompt */
  block(labeled: { id: string; chunk: RetrievedChunk }[], maxChars = 1100) {
    return labeled.map(({ id, chunk }) => `[${id}] ${chunk.title}\n${chunk.content.slice(0, maxChars)}`).join('\n\n');
  }

  /** Cac nguon duoc trich trong cau tra loi (theo thu tu xuat hien) */
  cited(text: string): Citation[] {
    const ids = [...new Set([...String(text ?? '').matchAll(/\[K(\d+)\]/g)].map((m) => `K${m[1]}`))];
    return ids
      .map((id) => this.items.find((x) => x.id === id))
      .filter((x): x is Citation & { content: string } => Boolean(x))
      .map(({ content: _c, ...rest }) => rest);
  }

  /** Bo nhan nguon khong ton tai (AI doi khi bia [K9]); gop [K1][K2] -> [K1] [K2] */
  clean(text: string) {
    return String(text ?? '')
      // "[K2, K3]" / "[K2,K3]" -> "[K2] [K3]"
      .replace(/\[(K\d+(?:\s*[,;]\s*K\d+)+)\]/g, (_m, list: string) => list.split(/\s*[,;]\s*/).map((x) => `[${x}]`).join(' '))
      .replace(/\[K(\d+)\]/g, (m, n) => (this.items.some((x) => x.id === `K${n}`) ? m : ''))
      .replace(/\]\[K/g, '] [K')
      .replace(/[ \t]+([,.;:!?])/g, '$1');
  }
}
