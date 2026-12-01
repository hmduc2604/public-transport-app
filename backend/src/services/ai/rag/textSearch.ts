/**
 * Tim kiem tu khoa cho RAG: BM25 tren van ban tieng Viet da bo dau.
 *  - Token = tung am tiet (bo tu dung) + cap 2 am tiet lien nhau (bigram: "ve thang", "mo cua", "ho tay")
 *    vi tu tieng Viet thuong gom 2 am tiet -> bigram giu duoc nghia cua tu.
 *  - BM25 (k1 = 1.2, b = 0.75): tu hiem (IDF cao) quan trong hon, van ban dai bi tru diem nhe.
 */
import { fold } from '../placeSearch.service';

const STOPWORDS = new Set(
  'la va cua co cac nhung mot nhu thi o tai cho den tu toi ban minh gi nao khong duoc voi trong nay do de khi se da dang bi ra vao len the nha a oi u vay ha hay hoac thu cung rat lam nen neu ma bao'.split(' '),
);

export function tokenize(text: string): string[] {
  const words = fold(text).split(' ').filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!STOPWORDS.has(w) && w.length > 1) out.push(w);
    // Ma tuyen "09a", "2a": them phan so ("09", "2") de cau hoi "xe buyt so 09" van khop
    const code = /^(\d+)[a-z]{1,2}$/.exec(w);
    if (code) out.push(code[1]);
    if (i + 1 < words.length) out.push(`${w}_${words[i + 1]}`);
  }
  return out;
}

export class Bm25 {
  private readonly tf: Map<string, number>[] = [];
  private readonly len: number[] = [];
  private readonly df = new Map<string, number>();
  private readonly avgLen: number;

  constructor(
    docs: string[],
    private readonly k1 = 1.2,
    private readonly b = 0.75,
  ) {
    for (const d of docs) {
      const tokens = tokenize(d);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      this.tf.push(tf);
      this.len.push(tokens.length);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    }
    this.avgLen = this.len.reduce((s, x) => s + x, 0) / Math.max(1, this.len.length);
  }

  get size() {
    return this.tf.length;
  }

  /** Diem BM25 cua tung van ban (chi tinh cac van ban trong `only`, neu co) */
  scores(query: string, only?: Set<number>): number[] {
    const q = [...new Set(tokenize(query))];
    const N = this.tf.length;
    const out = new Array<number>(N).fill(0);
    for (const t of q) {
      const df = this.df.get(t);
      if (!df) continue;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      for (let i = 0; i < N; i++) {
        if (only && !only.has(i)) continue;
        const f = this.tf[i].get(t);
        if (!f) continue;
        out[i] += (idf * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * this.len[i]) / this.avgLen));
      }
    }
    return out;
  }
}

/** Cat van ban dai thanh doan ~maxChars ky tu theo ranh gioi cau, gom 1 cau chong lan giua 2 doan */
export function splitText(text: string, maxChars = 900): string[] {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean ? [clean] : [];
  const sentences = clean.match(/[^.!?…]+[.!?…]+["”')\]]*\s*|[^.!?…]+$/g) ?? [clean];
  const out: string[] = [];
  let cur: string[] = [];
  let size = 0;
  for (const s of sentences) {
    if (size + s.length > maxChars && cur.length) {
      out.push(cur.join('').trim());
      const overlap = cur[cur.length - 1];
      cur = overlap.length < maxChars / 3 ? [overlap] : [];
      size = cur.reduce((n, x) => n + x.length, 0);
    }
    cur.push(s);
    size += s.length;
  }
  if (cur.length) out.push(cur.join('').trim());
  return out;
}
