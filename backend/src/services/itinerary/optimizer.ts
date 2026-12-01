/**
 * TOI UU THU TU THAM QUAN - bai toan nguoi du lich co khung gio (TSP with Time Windows, TSPTW)
 *
 *  Dau vao : ma tran thoi gian di chuyen T[i][j] (phut, tinh bang Dijkstra cua he thong), thoi gian o lai,
 *            khung gio mo cua tung diem, gio hen, muc tieu (ngam hoang hon / binh minh), diem "giu nguyen vi tri".
 *  Ham chi phi (cang nho cang tot):
 *      di chuyen + 0,6 x cho mo cua + 0,3 x cho gio hen + di bo/200
 *      + 500 neu toi luc da dong cua + 4 x so phut bi dong cua giua chung
 *      + 3 x so phut tre gio hen (qua 10 phut) + phat lo hoang hon / binh minh + phat ve qua 21:30
 *  Thuat toan:
 *      n <= 8 diem: duyet nhanh can (branch & bound) - vet can co cat nhanh khi chi phi tam tinh >= phuong an thu 3
 *                   tot nhat da biet (giu 3 phuong an tot nhat de kiem tra lai bang lo trinh that)
 *      n > 8     : tham lam (diem gan nhat) + cai thien cuc bo 2-opt va doi cho 1 diem (or-opt)
 */
export interface OptStop {
  stay: number;
  /** Khung gio mo cua hom do (phut tu 0:00), null = khong ro / mo ca ngay */
  windows: [number, number][] | null;
  closedDay: boolean;
  time: number | null;
  goal: 'SUNSET' | 'SUNRISE' | 'MEAL' | null;
  /** Vi tri bat buoc (0-based) neu nguoi dung ghim, null = tu do */
  fixedPos: number | null;
}

export interface OptProblem {
  stops: OptStop[];
  /** T[a][b]: phut di chuyen. Chi so 0..n-1 = diem tham quan, n = diem xuat phat (neu co) */
  travel: number[][];
  walk: number[][];
  hasStart: boolean;
  returnToStart: boolean;
  startTime: number;
  sunrise: number;
  sunset: number;
}

export interface OptResult {
  orders: { order: number[]; cost: number }[];
  explored: number;
  method: string;
}

/** Chi phi cua 1 thu tu (mo phong theo ma tran) */
export function orderCost(p: OptProblem, order: number[]): number {
  const n = p.stops.length;
  let clock = p.startTime;
  let cost = 0;
  let prev = p.hasStart ? n : -1;
  for (const s of order) {
    const st = p.stops[s];
    if (prev >= 0) {
      clock += p.travel[prev][s];
      cost += p.travel[prev][s] + p.walk[prev][s] / 200;
    }
    const arrive = clock;
    if (st.time !== null) {
      if (arrive < st.time) {
        cost += (st.time - arrive) * 0.3;
        clock = st.time;
      } else if (arrive - st.time > 10) cost += (arrive - st.time) * 3;
    }
    if (st.windows && st.windows.length && !st.closedDay) {
      const t = clock % 1440;
      const inside = st.windows.find(([o, c]) => t >= o && t < c);
      if (!inside) {
        const later = st.windows.find(([o]) => o > t);
        if (later) {
          cost += (later[0] - t) * 0.6;
          clock += later[0] - t;
        } else cost += 500;
      }
      const t2 = clock % 1440;
      const win = st.windows.find(([o, c]) => t2 >= o && t2 < c);
      if (win && t2 + st.stay > win[1]) cost += (t2 + st.stay - win[1]) * 4;
    }
    const visitEnd = clock + st.stay;
    if (st.goal === 'SUNSET') {
      if (arrive > p.sunset - 15) cost += 200 + (arrive - (p.sunset - 15)) * 3;
      if (visitEnd < p.sunset) cost += (p.sunset - visitEnd) * 1.5;
    } else if (st.goal === 'SUNRISE') {
      if (arrive > p.sunrise - 10) cost += 200 + (arrive - (p.sunrise - 10)) * 3;
    } else if (st.goal === 'MEAL' && st.time === null) {
      // Bua an nen roi vao trua (11:00 - 13:30) hoac toi (18:00 - 20:00): phat theo so phut lech
      const m = clock % 1440;
      const off = Math.min(Math.max(0, 11 * 60 - m, m - (13 * 60 + 30)), Math.max(0, 18 * 60 - m, m - 20 * 60));
      cost += off * 1.5;
    }
    clock = visitEnd;
    prev = s;
  }
  if (p.returnToStart && p.hasStart && prev >= 0) {
    clock += p.travel[prev][n];
    cost += p.travel[prev][n];
  }
  if (clock > 21 * 60 + 30) cost += (clock - (21 * 60 + 30)) * 2;
  return cost;
}

/** Chi phi tam tinh cua tien to (de cat nhanh): chi cong phan da xac dinh */
function prefixCost(p: OptProblem, prefix: number[]) {
  return orderCost({ ...p, returnToStart: false }, prefix);
}

function keepTop(top: { order: number[]; cost: number }[], order: number[], cost: number, size = 3) {
  const key = order.join(',');
  if (top.some((t) => t.order.join(',') === key)) return;
  top.push({ order: [...order], cost });
  top.sort((a, b) => a.cost - b.cost);
  if (top.length > size) top.pop();
}

function branchAndBound(p: OptProblem): OptResult {
  const n = p.stops.length;
  const top: { order: number[]; cost: number }[] = [];
  const used = new Array<boolean>(n).fill(false);
  const pinnedAt = new Map<number, number>();
  p.stops.forEach((s, i) => s.fixedPos !== null && pinnedAt.set(s.fixedPos, i));
  let explored = 0;
  const cur: number[] = [];

  const dfs = () => {
    explored++;
    if (cur.length === n) {
      keepTop(top, cur, orderCost(p, cur));
      return;
    }
    const bound = top.length >= 3 ? top[top.length - 1].cost : Infinity;
    // Chi phi tien to khong giam khi them diem (moi thanh phan >= 0) -> cat nhanh an toan
    if (cur.length && prefixCost(p, cur) >= bound) return;
    const pos = cur.length;
    const forced = pinnedAt.get(pos);
    const cands = forced !== undefined ? [forced] : [...Array(n).keys()].filter((i) => p.stops[i].fixedPos === null);
    for (const i of cands) {
      if (used[i]) continue;
      used[i] = true;
      cur.push(i);
      dfs();
      cur.pop();
      used[i] = false;
    }
  };
  dfs();
  return { orders: top, explored, method: `Nhánh cận (branch & bound) trên ${n}! = ${factorial(n).toLocaleString('vi-VN')} thứ tự` };
}

function factorial(n: number): number {
  return n <= 1 ? 1 : n * factorial(n - 1);
}

function localSearch(p: OptProblem): OptResult {
  const n = p.stops.length;
  const movable = (i: number) => p.stops[i].fixedPos === null;
  // Khoi tao tham lam: diem gan nhat, ton trong diem ghim
  const greedy: number[] = new Array(n).fill(-1);
  p.stops.forEach((s, i) => s.fixedPos !== null && s.fixedPos < n && (greedy[s.fixedPos] = i));
  const left = new Set([...Array(n).keys()].filter((i) => !greedy.includes(i)));
  let prev = p.hasStart ? n : -1;
  for (let pos = 0; pos < n; pos++) {
    if (greedy[pos] >= 0) {
      prev = greedy[pos];
      continue;
    }
    let best = -1;
    for (const i of left) if (best < 0 || (prev >= 0 ? p.travel[prev][i] < p.travel[prev][best] : i < best)) best = i;
    greedy[pos] = best;
    left.delete(best);
    prev = best;
  }
  const top: { order: number[]; cost: number }[] = [];
  let explored = 0;
  const starts = [greedy, [...Array(n).keys()]];
  for (const init of starts) {
    let order = [...init];
    let cost = orderCost(p, order);
    let improved = true;
    while (improved) {
      improved = false;
      // 2-opt: dao nguoc doan [i..j]
      for (let i = 0; i < n - 1 && !improved; i++) {
        for (let j = i + 1; j < n && !improved; j++) {
          const seg = order.slice(i, j + 1);
          if (!seg.every(movable)) continue;
          const cand = [...order.slice(0, i), ...seg.reverse(), ...order.slice(j + 1)];
          explored++;
          const c = orderCost(p, cand);
          if (c < cost - 0.01) [order, cost, improved] = [cand, c, true];
        }
      }
      // or-opt: chuyen 1 diem sang vi tri khac
      for (let i = 0; i < n && !improved; i++) {
        if (!movable(order[i])) continue;
        for (let j = 0; j < n && !improved; j++) {
          if (i === j) continue;
          const rest = order.filter((_, k) => k !== i);
          const cand = [...rest.slice(0, j), order[i], ...rest.slice(j)];
          if (cand.some((s, k) => p.stops[s].fixedPos !== null && p.stops[s].fixedPos !== k)) continue;
          explored++;
          const c = orderCost(p, cand);
          if (c < cost - 0.01) [order, cost, improved] = [cand, c, true];
        }
      }
    }
    keepTop(top, order, cost);
  }
  return { orders: top, explored, method: 'Tham lam (điểm gần nhất) + cải thiện cục bộ 2-opt / or-opt' };
}

export function optimizeOrder(p: OptProblem): OptResult {
  return p.stops.length <= 8 ? branchAndBound(p) : localSearch(p);
}
