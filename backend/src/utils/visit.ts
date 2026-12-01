/** Thoi gian tham quan goi y (chuoi trong database) -> so phut */
/** "1,5 – 2 giờ" -> 105 phut, "30 – 45 phút" -> 40, "Nửa ngày" -> 180 (lay trung binh, lam tron 5 phut) */
export function visitMinutes(text?: string | null): number {
  if (!text) return 60;
  if (/nửa ngày/i.test(text)) return 180;
  const m = /(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*(giờ|tiếng|phút)/i.exec(text);
  if (!m) return 60;
  const a = parseFloat(m[1].replace(',', '.'));
  const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a;
  const v = ((a + b) / 2) * (/phút/i.test(m[3]) ? 1 : 60);
  return Math.max(10, Math.round(v / 5) * 5);
}

