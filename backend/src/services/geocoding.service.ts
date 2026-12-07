/**
 * Tim dia chi that tren ban do OpenStreetMap (OSM), den muc SO NHA:
 *   1. Dia chi co so nha ("20 Thụy Khuê", "33 Trích Sài"): tra chi muc ~27.000 so nha OSM cua Ha Noi trong RAM
 *      (address/addressIndex.service.ts). Co dung so -> vi tri that; chua co -> noi suy giua 2 so gan nhat.
 *   2. Ten dia diem / pho / dia chi chi muc chua co: Nominatim (OSM), gioi han trong vung Ha Noi he thong ho tro.
 *      Van khong co so nha -> tra mot diem tren pho do, ghi ro la vi tri gan dung.
 * Tim nguoc (bam len ban do -> ten dia chi): Nominatim reverse.
 *
 * Theo chinh sach su dung cua Nominatim: toi da 1 request / giay (xep hang), co User-Agent rieng,
 * cache ket qua, chi goi khi nguoi dung bam tim (goi y khi dang go chi dung chi muc trong RAM).
 * Dat GEOCODER=off trong .env de tat cac loi goi ra ngoai.
 */
import { env } from '../config/env';
import { ROUTING_CONFIG } from '../config/routing.config';
import { AppError } from '../utils/AppError';
import { AddressPrecision, AddressResult, fold, parseHouse, streetCore } from './address/addressCommon';
import { addressIndex } from './address/addressIndex.service';

export type { AddressPrecision, AddressResult };

interface NomRow {
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  category?: string;
  address?: Record<string, string>;
  error?: string;
}

/** 1 ket qua Nominatim da tach phan */
interface Hit {
  poi: string;
  house?: string;
  road?: string;
  lat: number;
  lng: number;
  /** "Thụy Khuê, Phường Tây Hồ, Hà Nội" */
  area: string;
  isRoad: boolean;
}

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const USER_AGENT = 'HanoiGo/1.0 (do an tot nghiep - tim duong giao thong cong cong Ha Noi)';
const AREA = ROUTING_CONFIG.serviceArea;
const BASE = {
  format: 'jsonv2',
  addressdetails: '1',
  countrycodes: 'vn',
  'accept-language': 'vi',
  bounded: '1',
  viewbox: `${AREA.minLng},${AREA.maxLat},${AREA.maxLng},${AREA.minLat}`,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const inArea = (lat: number, lng: number) =>
  lat >= AREA.minLat && lat <= AREA.maxLat && lng >= AREA.minLng && lng <= AREA.maxLng;
const enabled = () => env.ai.geocoder !== 'off';

/* ---------------- Nominatim: xep hang, moi lan goi cach nhau >= 1,1 giay ---------------- */
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

function nominatim<T>(path: 'search' | 'reverse', params: Record<string, string>): Promise<T> {
  const run = async () => {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${NOMINATIM}/${path}?${new URLSearchParams(params)}`, { headers: { 'User-Agent': USER_AGENT }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (e) {
      console.warn('[Geocoding] Nominatim', path, (e as Error).message);
      throw new AppError(503, 'Không kết nối được bản đồ OpenStreetMap để tìm địa chỉ, vui lòng thử lại sau', 'GEOCODER_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

/* ---------------- Cache 24 gio ---------------- */
const CACHE_TTL = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value as T;
  const value = await load();
  if (cache.size >= 1000) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: Date.now(), value });
  return value;
}

/* ---------------- Tach / dung ket qua Nominatim ---------------- */
function toHit(r: NomRow): Hit {
  const a = r.address ?? {};
  const road = a.road;
  const poi = r.name && r.name !== road ? r.name : '';
  const drop = new Set([r.name, a.house_number, road].filter(Boolean));
  const rest = String(r.display_name ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((p) => p && !drop.has(p) && !/^\d{5,6}$/.test(p) && p !== 'Việt Nam');
  return { poi, house: a.house_number, road, lat: Number(r.lat), lng: Number(r.lon), area: rest.slice(-3).join(', '), isRoad: r.category === 'highway' };
}

/** addressMode: nguoi dung go dia chi -> ten la "so nha + pho"; nguoc lai ten la ten dia diem */
function toResult(h: Hit, addressMode: boolean, precision: AddressPrecision): AddressResult {
  const addr = h.house && h.road ? `${h.house} ${h.road}` : h.road ?? '';
  if (addressMode || !h.poi) {
    return { name: addr || h.poi || h.area, detail: [h.poi, h.area].filter(Boolean).join(' · '), latitude: h.lat, longitude: h.lng, precision };
  }
  return { name: h.poi, detail: [addr, h.area].filter(Boolean).join(', '), latitude: h.lat, longitude: h.lng, precision };
}

/** Bo trung: nhieu cua hang cung 1 so nha, 1 pho bi chia nhieu doan */
function dedupe(list: AddressResult[]) {
  const seen = new Set<string>();
  return list.filter((r) => {
    const k = fold(r.name);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Duong chinh co ten nay (bo ngo / ngach / nga ba cung ten) */
async function findStreet(street: string): Promise<Hit | null> {
  const rows = await nominatim<NomRow[]>('search', { ...BASE, street, city: 'Hà Nội', limit: '10' });
  const core = streetCore(street);
  return rows.map(toHit).find((h) => h.isRoad && h.road && streetCore(h.road) === core && inArea(h.lat, h.lng)) ?? null;
}

export const geocodingService = {
  enabled,

  /** Goi y khi dang go: chi tra chi muc so nha trong RAM (nhanh, khong goi dich vu ngoai) */
  suggest(query: string, limit = 6): AddressResult[] {
    return addressIndex.suggest(query.trim().slice(0, 200), limit);
  },

  /** Tim dia chi / dia diem trong vung Ha Noi he thong ho tro (nguoi dung bam tim) */
  async searchAddress(query: string, limit = 5): Promise<AddressResult[]> {
    const q = query.trim().replace(/\s+/g, ' ').slice(0, 200);
    if (q.length < 2) return [];
    const house = parseHouse(q);
    if (house) {
      const local = addressIndex.house(house.num, house.street);
      if (local.length) return local.slice(0, limit);
    }
    if (!enabled()) return [];
    const list = await cached(`s:${fold(q)}`, async () => {
      const withCity = /\bha noi\b|\bhanoi\b/.test(fold(q)) ? q : `${q}, Hà Nội`;
      const rows = await nominatim<NomRow[]>('search', { ...BASE, q: withCity, limit: '10' });
      const hits = rows.map(toHit).filter((h) => inArea(h.lat, h.lng));
      if (house) {
        const core = streetCore(house.street);
        const exact = hits.filter((h) => h.house && h.road && fold(h.house) === fold(house.num) && streetCore(h.road).includes(core));
        if (exact.length) return dedupe(exact.map((h) => toResult(h, true, 'exact')));
        // Go sai / thieu dau ten pho: lay ten pho chuan tu OSM roi tra lai chi muc so nha quanh pho do
        const st = await findStreet(house.street);
        if (st?.road) {
          const near = addressIndex.house(house.num, st.road, st);
          if (near.length) return near;
          return [{ ...toResult(st, true, 'street'), note: `Bản đồ OSM chưa có số ${house.num}; đây là một điểm trên ${st.road}` }];
        }
      }
      return dedupe(hits.map((h) => toResult(h, Boolean(house), h.house ? 'exact' : h.isRoad ? 'street' : 'place')));
    });
    return list.slice(0, limit);
  },

  /** Bam len ban do -> dia chi gan nhat (null: khong co / ngoai vung) */
  async reverse(lat: number, lng: number): Promise<AddressResult | null> {
    if (!enabled() || !inArea(lat, lng)) return null;
    return cached(`r:${lat.toFixed(4)},${lng.toFixed(4)}`, async () => {
      const r = await nominatim<NomRow>('reverse', {
        format: 'jsonv2',
        zoom: '18',
        addressdetails: '1',
        'accept-language': 'vi',
        lat: String(lat),
        lon: String(lng),
      });
      if (!r || r.error || !r.lat) return null;
      const h = toHit(r);
      return toResult(h, true, h.house ? 'exact' : h.isRoad ? 'street' : 'place');
    });
  },

  stats: () => addressIndex.stats(),
};
