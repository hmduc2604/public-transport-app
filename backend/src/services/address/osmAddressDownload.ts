/**
 * Tai du lieu SO NHA that cua Ha Noi tu OpenStreetMap (Overpass API) -> backend/data/osm-addresses.json
 *   - Moi so nha: ten pho (addr:street), so nha (addr:housenumber), toa do, ten toa nha / cua hang (neu co)
 *   - Gan phuong / xa (ranh gioi hanh chinh admin_level=6 sau sap nhap 2025) bang thuat toan tia (ray casting)
 * Dung boi: scripts/update-addresses.ts (update-addresses.bat) va addressIndex (tu tai khi chua co file).
 * Du lieu © OpenStreetMap contributors, giay phep ODbL 1.0 (https://www.openstreetmap.org/copyright)
 */
import fs from 'fs';
import path from 'path';
import { ROUTING_CONFIG } from '../../config/routing.config';

export type AddressRow = [street: string, housenumber: string, lat: number, lng: number, name: string, wardIndex: number];

export interface AddressSnapshot {
  source: string;
  fetchedAt: string;
  count: number;
  columns: string[];
  wards: string[];
  rows: AddressRow[];
}

/** Cac may chu Overpass cong khai (may chu chinh hay qua tai -> thu may khac) */
const MIRRORS = [
  process.env.OVERPASS_URL,
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
].filter((u): u is string => Boolean(u));
const A = ROUTING_CONFIG.serviceArea;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface El {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

/** Thu lan luot cac may chu Overpass, 3 vong, cho lau dan neu ban */
async function overpass(query: string, label: string): Promise<El[]> {
  for (let round = 0; round < 3; round++) {
    for (const url of MIRRORS) {
      const t0 = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 240_000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'HanoiGo/1.0 (do an tot nghiep)' },
          body: `data=${encodeURIComponent(query)}`,
          signal: ctrl.signal,
        });
        const text = await res.text();
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = JSON.parse(text) as { elements: El[]; remark?: string };
        if (json.remark && /error|timed out/i.test(json.remark)) throw new Error(json.remark.slice(0, 120));
        console.log(`  ${label}: ${json.elements.length} phan tu tu ${new URL(url).host} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
        return json.elements;
      } catch (e) {
        console.log(`  ${label}: ${new URL(url).host} loi (${(e as Error).message}), thu may khac...`);
      } finally {
        clearTimeout(timer);
      }
    }
    await sleep(10_000 * (round + 1));
  }
  throw new Error(`Khong tai duoc ${label} tu Overpass, vui long thu lai sau`);
}

/* ---------- Phuong / xa: tap cac doan bien (khong can noi thanh vong, tia dem so lan cat) ---------- */
interface Ward {
  name: string;
  box: [number, number, number, number];
  segs: number[][];
}

function toWard(e: El): Ward | null {
  const name = e.tags?.name;
  if (!name) return null;
  const segs: number[][] = [];
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const m of e.members ?? []) {
    if (m.type !== 'way' || !m.geometry || (m.role !== 'outer' && m.role !== 'inner')) continue;
    for (let i = 1; i < m.geometry.length; i++) {
      const p = m.geometry[i - 1];
      const q = m.geometry[i];
      segs.push([p.lat, p.lon, q.lat, q.lon]);
      minLat = Math.min(minLat, p.lat, q.lat);
      maxLat = Math.max(maxLat, p.lat, q.lat);
      minLng = Math.min(minLng, p.lon, q.lon);
      maxLng = Math.max(maxLng, p.lon, q.lon);
    }
  }
  return segs.length ? { name, box: [minLat, minLng, maxLat, maxLng], segs } : null;
}

function inWard(w: Ward, lat: number, lng: number) {
  const [a, b, c, d] = w.box;
  if (lat < a || lat > c || lng < b || lng > d) return false;
  let inside = false;
  for (const [y1, x1, y2, x2] of w.segs) {
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

export async function downloadOsmAddresses(outFile: string) {
  console.log(`Tai so nha OpenStreetMap trong vung ${A.minLat},${A.minLng} - ${A.maxLat},${A.maxLng}`);
  const midLat = (A.minLat + A.maxLat) / 2;
  const midLng = (A.minLng + A.maxLng) / 2;
  const tiles = [
    [A.minLat, A.minLng, midLat, midLng],
    [A.minLat, midLng, midLat, A.maxLng],
    [midLat, A.minLng, A.maxLat, midLng],
    [midLat, midLng, A.maxLat, A.maxLng],
  ];
  const elements: El[] = [];
  for (const [i, t] of tiles.entries()) {
    const q = `[out:json][timeout:200];nwr["addr:housenumber"]["addr:street"](${t.join(',')});out center tags;`;
    elements.push(...(await overpass(q, `So nha, o ${i + 1}/4`)));
    await sleep(3000);
  }

  const wardEls = await overpass(
    `[out:json][timeout:200];rel["boundary"="administrative"]["admin_level"="6"](${A.minLat},${A.minLng},${A.maxLat},${A.maxLng});out geom;`,
    'Ranh gioi phuong / xa',
  );
  const wards = wardEls.map(toWard).filter((w): w is Ward => w !== null);
  const wardNames = [...new Set(wards.map((w) => w.name))].sort((a, b) => a.localeCompare(b, 'vi'));

  const seen = new Set<string>();
  const rows: AddressRow[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    const street = (t['addr:street'] ?? '').trim().replace(/\s+/g, ' ');
    const num = (t['addr:housenumber'] ?? '').trim();
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (!street || !/\d/.test(num) || lat === undefined || lng === undefined) continue;
    const key = `${e.type}${e.id}`;
    if (seen.has(key)) continue; // phan tu nam tren ranh gioi 2 o
    seen.add(key);
    const ward = wards.find((w) => inWard(w, lat, lng));
    rows.push([street, num, +lat.toFixed(6), +lng.toFixed(6), (t.name ?? '').trim(), ward ? wardNames.indexOf(ward.name) : -1]);
  }
  rows.sort((a, b) => a[0].localeCompare(b[0], 'vi') || parseInt(a[1], 10) - parseInt(b[1], 10) || a[1].localeCompare(b[1]));

  const data: AddressSnapshot = {
    source: '© OpenStreetMap contributors, ODbL 1.0 - https://www.openstreetmap.org/copyright',
    fetchedAt: new Date().toISOString(),
    count: rows.length,
    columns: ['street', 'housenumber', 'lat', 'lng', 'name', 'wardIndex'],
    wards: wardNames,
    rows,
  };
  // Ghi file tam roi doi ten: tien trinh bi dung giua chung khong de lai file hong
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(`${outFile}.tmp`, JSON.stringify(data));
  fs.renameSync(`${outFile}.tmp`, outFile);
  const streets = new Set(rows.map((r) => r[0])).size;
  const withWard = rows.filter((r) => r[5] >= 0).length;
  console.log(`Xong: ${rows.length} so nha tren ${streets} pho, ${withWard} co phuong/xa (${wardNames.length} phuong/xa) -> ${outFile}`);
  console.log(`Kich thuoc: ${(fs.statSync(outFile).size / 1024 / 1024).toFixed(2)} MB`);
  return data;
}
