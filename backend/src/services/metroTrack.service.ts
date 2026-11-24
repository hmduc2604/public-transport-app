/**
 * Ve buoc di Metro theo DUONG RAY THAT thay vi noi thang giua cac ga.
 *
 * Duong ray lay tu OpenStreetMap (data/metroTracks.ts). Ga len / ga xuong duoc chieu
 * vuong goc len duong ray -> cat doan ray giua 2 diem chieu, giu thu tu theo chieu tau chay.
 * Ga nao cach duong ray qua xa (du lieu khong khop) -> tra null, giu cach ve cu.
 */
import { METRO_TRACKS } from '../data/metroTracks';

type LatLng = [number, number];
interface Pt {
  latitude: number;
  longitude: number;
}

/** Ga cach duong ray xa hon muc nay thi coi la khong thuoc tuyen */
const MAX_OFFSET_M = 150;

// Toa do phang quanh Ha Noi (sai so khong dang ke trong pham vi vai chuc km)
const M_PER_DEG_LAT = 110_574;
const M_PER_DEG_LNG = 111_320 * Math.cos((21.0 * Math.PI) / 180);
const toXY = (lat: number, lng: number): [number, number] => [lng * M_PER_DEG_LNG, lat * M_PER_DEG_LAT];

interface PreparedTrack {
  points: LatLng[];
  xy: [number, number][];
  /** quang duong tich luy (m) tai moi diem */
  cum: number[];
}

const prepared = new Map<string, PreparedTrack>();
function track(code: string): PreparedTrack | null {
  const t = METRO_TRACKS[code];
  if (!t) return null;
  let p = prepared.get(code);
  if (!p) {
    const xy = t.points.map(([la, lo]) => toXY(la, lo));
    const cum = [0];
    for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
    p = { points: t.points, xy, cum };
    prepared.set(code, p);
  }
  return p;
}

interface Projection {
  /** khoang cach tu ga toi duong ray (m) */
  offset: number;
  /** vi tri doc theo duong ray (m tu dau tuyen) */
  along: number;
  /** chi so doan [seg, seg+1] chua diem chieu */
  seg: number;
  point: LatLng;
}

function project(t: PreparedTrack, p: Pt): Projection {
  const [px, py] = toXY(p.latitude, p.longitude);
  let best: Projection = { offset: Infinity, along: 0, seg: 0, point: t.points[0] };
  for (let i = 0; i < t.xy.length - 1; i++) {
    const [ax, ay] = t.xy[i];
    const [bx, by] = t.xy[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const k = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    const d = Math.hypot(px - (ax + k * dx), py - (ay + k * dy));
    if (d < best.offset) {
      const [la1, lo1] = t.points[i];
      const [la2, lo2] = t.points[i + 1];
      best = {
        offset: d,
        along: t.cum[i] + k * Math.sqrt(len2),
        seg: i,
        point: [la1 + k * (la2 - la1), lo1 + k * (lo2 - lo1)],
      };
    }
  }
  return best;
}

/** Doan ray giua 2 diem chieu, theo chieu tu a -> b */
function slice(t: PreparedTrack, a: Projection, b: Projection): LatLng[] {
  if (a.along <= b.along) {
    return [a.point, ...t.points.slice(a.seg + 1, b.seg + 1), b.point];
  }
  return [a.point, ...t.points.slice(b.seg + 1, a.seg + 1).reverse(), b.point];
}

/**
 * Duong ve cho 1 buoc Metro tu ga `from` toi ga `to`.
 * routeCode (vd. METRO2A) chon duong ray; khong co / khong khop thi thu moi tuyen, lay tuyen khop nhat.
 */
export function metroTrackPath(routeCode: string | undefined, from: Pt, to: Pt): LatLng[] | null {
  const codes = routeCode && METRO_TRACKS[routeCode] ? [routeCode] : Object.keys(METRO_TRACKS);
  let best: { path: LatLng[]; score: number } | null = null;
  for (const code of codes) {
    const t = track(code);
    if (!t) continue;
    const a = project(t, from);
    const b = project(t, to);
    if (a.offset > MAX_OFFSET_M || b.offset > MAX_OFFSET_M || Math.abs(a.along - b.along) < 1) continue;
    const score = a.offset + b.offset;
    if (!best || score < best.score) {
      best = {
        score,
        path: [[from.latitude, from.longitude], ...slice(t, a, b), [to.latitude, to.longitude]],
      };
    }
  }
  return best?.path ?? null;
}

/** Ma ngan cua tuyen metro de hien tren ban do (METRO2A -> 2A) */
export const metroShortCode = (routeCode?: string) => (routeCode && METRO_TRACKS[routeCode]?.short) || routeCode;
