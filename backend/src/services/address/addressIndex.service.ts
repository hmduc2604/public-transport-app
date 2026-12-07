/**
 * Chi muc SO NHA OpenStreetMap trong RAM (doc tu backend/data/osm-addresses.json, khoang 27.000 so nha o Ha Noi):
 *   - goi y dia chi ngay khi dang go ("20 Thụy Kh" -> 20 Đường Thụy Khuê), khong goi dich vu ngoai
 *   - tim dung so nha; so nha OSM chua co -> noi suy giua 2 so gan nhat cung ben duong (cung le / cung chan)
 * Pho trung ten o 2 noi khac nhau duoc tach thanh cac cum rieng (cac so nha cach nhau > 1,2 km).
 * Chua co file -> tu tai tu OpenStreetMap trong nen (1 lan); file duoc cap nhat -> tu nap lai (kiem tra moi phut).
 */
import fs from 'fs';
import path from 'path';
import { env } from '../../config/env';
import { haversineMeters } from '../../utils/geo';
import { AddressResult, fold, parseHouse, streetCore } from './addressCommon';
import { AddressSnapshot, downloadOsmAddresses } from './osmAddressDownload';

const CANDIDATES = [path.resolve(__dirname, '../../../data/osm-addresses.json'), path.resolve(process.cwd(), 'data/osm-addresses.json')];
export const ADDRESS_FILE = CANDIDATES.find((f) => fs.existsSync(f)) ?? CANDIDATES[0];

interface HousePoint {
  n: number;
  num: string;
  lat: number;
  lng: number;
  name: string;
  street: string;
  ward: string;
}

interface StreetCluster {
  /** Ten pho hay dung nhat: "Phố Trích Sài" */
  name: string;
  ward: string;
  /** Sap theo so nha */
  points: HousePoint[];
}

/** Cac so nha cach nhau toi da bao nhieu met thi coi la cung 1 pho */
const LINK_M = 1200;

let clusters = new Map<string, StreetCluster[]>();
let meta = { count: 0, streets: 0, fetchedAt: '', source: '' };
let loadedMtime = 0;
let lastCheck = 0;
let downloading: Promise<unknown> | null = null;
let lastDownloadFail = 0;

const mostCommon = (xs: string[]) => {
  const c = new Map<string, number>();
  for (const x of xs) if (x) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] ?? '';
};

/** Gom cac so nha cung ten pho thanh cum (lien ket don: 2 diem <= 1,2 km thi chung cum) */
function splitClusters(pts: HousePoint[]): HousePoint[][] {
  const sorted = [...pts].sort((a, b) => a.lat - b.lat);
  const parent = sorted.map((_, i) => i);
  const find = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const dLat = LINK_M / 111_000;
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j].lat - sorted[i].lat <= dLat; j++) {
      if (haversineMeters(sorted[i].lat, sorted[i].lng, sorted[j].lat, sorted[j].lng) <= LINK_M) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, HousePoint[]>();
  sorted.forEach((p, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), p]);
  });
  return [...groups.values()];
}

function build(snap: AddressSnapshot) {
  const byCore = new Map<string, HousePoint[]>();
  for (const [street, num, lat, lng, name, wi] of snap.rows) {
    const n = parseInt(num, 10);
    const core = streetCore(street);
    if (!Number.isFinite(n) || !core) continue;
    const list = byCore.get(core) ?? [];
    list.push({ n, num, lat, lng, name, street, ward: snap.wards[wi] ?? '' });
    byCore.set(core, list);
  }
  const next = new Map<string, StreetCluster[]>();
  let streets = 0;
  for (const [core, pts] of byCore) {
    const cs = splitClusters(pts).map((g) => ({
      name: mostCommon(g.map((p) => p.street)),
      ward: mostCommon(g.map((p) => p.ward)),
      points: g.sort((a, b) => a.n - b.n || a.num.localeCompare(b.num)),
    }));
    next.set(core, cs.sort((a, b) => b.points.length - a.points.length));
    streets += cs.length;
  }
  clusters = next;
  meta = { count: snap.rows.length, streets, fetchedAt: snap.fetchedAt, source: snap.source };
}

/** Nap file (lan dau / khi file doi). Chua co file -> tai trong nen. */
function ensureLoaded() {
  const now = Date.now();
  if (loadedMtime && now - lastCheck < 60_000) return;
  lastCheck = now;
  let mtime = 0;
  try {
    mtime = fs.statSync(ADDRESS_FILE).mtimeMs;
  } catch {
    startDownload();
    return;
  }
  if (mtime === loadedMtime) return;
  try {
    const t0 = Date.now();
    build(JSON.parse(fs.readFileSync(ADDRESS_FILE, 'utf8')) as AddressSnapshot);
    loadedMtime = mtime;
    console.log(`[Address] ${meta.count} số nhà OpenStreetMap trên ${meta.streets} phố (dữ liệu ${meta.fetchedAt.slice(0, 10)}), nạp ${Date.now() - t0} ms`);
  } catch (e) {
    console.error('[Address] Không đọc được', ADDRESS_FILE, (e as Error).message);
  }
}

function startDownload() {
  if (downloading || env.ai.geocoder === 'off' || Date.now() - lastDownloadFail < 30 * 60_000) return;
  console.log('[Address] Chưa có dữ liệu số nhà, đang tải từ OpenStreetMap trong nền (vài phút)...');
  downloading = downloadOsmAddresses(ADDRESS_FILE)
    .then(() => {
      lastCheck = 0;
      ensureLoaded();
    })
    .catch((e) => {
      lastDownloadFail = Date.now();
      console.error('[Address] Tải số nhà thất bại:', (e as Error).message, '- chạy update-addresses.bat để thử lại');
    })
    .finally(() => {
      downloading = null;
    });
}

/** Noi suy so nha giua 2 so gan nhat (uu tien cung ben duong: cung le / cung chan) */
function interpolate(points: HousePoint[], n: number) {
  const same = points.filter((h) => h.n % 2 === n % 2);
  for (const list of [same, points]) {
    const lo = [...list].reverse().find((h) => h.n < n);
    const hi = list.find((h) => h.n > n);
    if (lo && hi && haversineMeters(lo.lat, lo.lng, hi.lat, hi.lng) <= 2000) {
      const t = (n - lo.n) / (hi.n - lo.n);
      return {
        lat: lo.lat + (hi.lat - lo.lat) * t,
        lng: lo.lng + (hi.lng - lo.lng) * t,
        note: `Vị trí ước tính giữa số ${lo.num} và số ${hi.num} (bản đồ OSM chưa có số ${n})`,
      };
    }
    const near = [lo, hi].filter((h): h is HousePoint => Boolean(h)).sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n))[0];
    if (near && Math.abs(near.n - n) <= 10) {
      return { lat: near.lat, lng: near.lng, note: `Vị trí gần số ${near.num} (bản đồ OSM chưa có số ${n})` };
    }
  }
  return null;
}

/** So nha `num` trong 1 cum pho: dung so -> exact, khong co -> noi suy */
function resolve(c: StreetCluster, num: string): AddressResult | null {
  const exact = c.points.filter((p) => fold(p.num) === fold(num) || (/^\d+$/.test(num) && p.n === Number(num) && /^\d+([_;,\-/]\d+)?$/.test(p.num)));
  if (exact.length) {
    const p = exact.find((x) => x.name) ?? exact[0];
    return { name: `${num} ${c.name}`, detail: [p.name, p.ward || c.ward].filter(Boolean).join(' · '), latitude: p.lat, longitude: p.lng, precision: 'exact' };
  }
  const n = parseInt(num, 10);
  const est = Number.isFinite(n) ? interpolate(c.points, n) : null;
  if (!est) return null;
  return { name: `${num} ${c.name}`, detail: c.ward, latitude: est.lat, longitude: est.lng, precision: 'interpolated', note: est.note };
}

export const addressIndex = {
  ADDRESS_FILE,

  /** Goi tu server.ts luc khoi dong: nap file (hoac bat dau tai) */
  warmUp() {
    ensureLoaded();
  },

  /** So nha tren pho co ten nay (khop ca khi go khong dau). near: chi lay cum pho gan diem nay (<= 3 km) */
  house(num: string, street: string, near?: { lat: number; lng: number }): AddressResult[] {
    ensureLoaded();
    const list = clusters.get(streetCore(street)) ?? [];
    return list
      .filter((c) => !near || c.points.some((p) => haversineMeters(p.lat, p.lng, near.lat, near.lng) <= 3000))
      .map((c) => resolve(c, num))
      .filter((r): r is AddressResult => r !== null)
      .slice(0, 3);
  },

  /** Goi y khi dang go "20 Thụy Kh": chi dung du lieu trong RAM, khong goi dich vu ngoai */
  suggest(query: string, limit = 6): AddressResult[] {
    ensureLoaded();
    const h = parseHouse(query);
    if (!h) return [];
    const typed = streetCore(h.street);
    if (typed.length < 2) return [];
    const scored: [string, number][] = [];
    for (const core of clusters.keys()) {
      // "Ngách 267/2 Đường Hoàng Hoa Thám" khong phai so nha tren pho Hoang Hoa Tham -> bo ngo / ngach
      const lane = /^(ngo|ngach|hem|kiet) /.test(core);
      const s = core === typed ? 3 : core.startsWith(typed) ? 2 : !lane && core.includes(` ${typed}`) ? 1 : 0;
      if (s) scored.push([core, s]);
    }
    scored.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
    const out: AddressResult[] = [];
    for (const [core] of scored.slice(0, 8)) {
      for (const c of clusters.get(core) ?? []) {
        const r = resolve(c, h.num);
        if (r) out.push(r);
      }
      if (out.length >= limit) break;
    }
    // Ket qua dung so nha truoc, uoc tinh sau
    return out.sort((a, b) => Number(b.precision === 'exact') - Number(a.precision === 'exact')).slice(0, limit);
  },

  stats() {
    ensureLoaded();
    return { ...meta, file: path.basename(ADDRESS_FILE), downloading: Boolean(downloading) };
  },
};
