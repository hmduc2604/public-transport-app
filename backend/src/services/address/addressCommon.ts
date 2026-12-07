/** Kieu du lieu + ham xu ly chu dung chung cho tim dia chi (geocoding.service, addressIndex) */

/** exact: dung so nha tren OSM · interpolated: uoc tinh giua 2 so nha · street: mot diem tren pho · place: dia diem / khu vuc */
export type AddressPrecision = 'exact' | 'interpolated' | 'street' | 'place';

export interface AddressResult {
  /** "20 Đường Thụy Khuê", "Phố Trích Sài", "Đại học Bách khoa Hà Nội" */
  name: string;
  /** "VIB · Phường Tây Hồ" */
  detail: string;
  latitude: number;
  longitude: number;
  precision: AddressPrecision;
  /** Giai thich khi vi tri chi la uoc tinh */
  note?: string;
}

/** Bo dau, chu thuong: "Phố Trích Sài" -> "pho trich sai" */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** "Phố Trích Sài" / "đường trich sai" / "Lieu Giai Street" -> "trich sai", "lieu giai" */
export const streetCore = (s: string) =>
  fold(s)
    .replace(/^(pho|duong|p|d)\s+/, '')
    .replace(/\s+(street|st|road|rd)$/, '');

/** "20 Thụy Khuê", "Số 33 trich sai, Tây Hồ" -> { num: "33", street: "trich sai" }. "Ngõ 5 Láng Hạ" khong tinh. */
export function parseHouse(q: string): { num: string; street: string } | null {
  const m = /^\s*(?:s[oố]\s*(?:nh[aà]\s*)?)?(\d{1,4}[a-zA-Z]?)\s*,?\s+(.{2,})$/i.exec(q);
  if (!m) return null;
  const street = m[2].split(',')[0].trim();
  if (/^(ng[oõ]|ng[aá]ch|h[eẻ]m|ki[eệ]t)\b/i.test(street) || streetCore(street).length < 2) return null;
  return { num: m[1].toLowerCase(), street };
}
