/**
 * KIEM TRA & TOI UU LICH TRINH (AI + bo luat + toi uu to hop)
 *
 *   B1. Doc lich trinh: van ban tu do -> Gemini (function calling) -> danh sach diem + gio  (itineraryAi.parse)
 *   B2. Giai tung diem -> toa do, gio mo cua (theo dung NGAY di: mua he/dong, ngay nghi), thoi gian tham quan goi y
 *   B3. Mo phong ca ngay voi lo trinh THAT (Dijkstra + OSRM) giua cac diem, theo gio khoi hanh tung chang
 *   B4. BO LUAT (code, khong phai AI) phat hien van de -> cham diem 0-100
 *   B5. TOI UU thu tu (TSPTW, optimizer.ts) tren ma tran thoi gian di chuyen -> kiem tra lai bang lo trinh that
 *   B6. Gemini viet nhan xet tu KET QUA da tinh (+ kinh nghiem tham quan truy xuat bang RAG)   (itineraryAi.review)
 * AI chi "doc" va "dien giai"; danh gia va toi uu do thuat toan lam -> ket qua kiem chung duoc.
 */
import { attractionRepository } from '../../repositories/attraction.repository';
import { routingService } from '../routing.service';
import { placeSearchService } from '../ai/placeSearch.service';
import { visitMinutes } from '../../utils/visit';
import { AppError } from '../../utils/AppError';
import { haversineMeters } from '../../utils/geo';
import { detailedWindows, openingDay } from '../../utils/openingHours';
import { sunTimes } from '../../utils/sun';
import { currentHanoiTime, minutesToTime, timeToMinutes } from '../../utils/time';
import { LocationInput, ResolvedLocation, RouteResult, RoutePreference, ROUTE_PREFERENCES } from '../../types/routing.types';
import { CheckInput, CheckResult, Evaluation, Goal, Issue, Leg, ResolvedStop, Severity, StopInput, TimelineItem } from './itinerary.types';
import { OptProblem, optimizeOrder } from './optimizer';

const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;
const PENALTY: Record<Severity, number> = { high: 20, medium: 8, low: 3, info: 0 };
const WEEKDAY_VI = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const MODE_VI: Record<string, string> = { WALK: 'Đi bộ', BUS: 'Xe buýt', METRO: 'Metro', BICYCLE: 'Xe đạp', ELECTRIC_VEHICLE: 'Xe điện' };
const FOOD = /ẩm thực|chợ|phố|quán|ăn uống|food/i;
export const MAX_STOPS = 10;

const t = (m: number) => minutesToTime(Math.round(m));
const pad2 = (n: number) => String(n).padStart(2, '0');

export function hanoiToday(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return p; // YYYY-MM-DD
}
const dateAt = (date: string) => new Date(`${date}T12:00:00+07:00`);

function toInput(l: ResolvedLocation): LocationInput {
  if (l.attractionId) return { attractionId: l.attractionId, name: l.name };
  if (l.stationId) return { stationId: l.stationId, name: l.name };
  return { latitude: l.latitude, longitude: l.longitude, name: l.name };
}

/** "attraction:12" | "station:5" | "geo:21.0,105.8" | "geo:21.0,105.8|Ten" | ten -> LocationInput + ref */
async function parsePlace(value: string, label: string): Promise<{ input: LocationInput; ref: string; name: string }> {
  const v = String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!v) throw AppError.badRequest(`Thiếu ${label}`, 'ITINERARY_INVALID');
  let m = /^attraction:\s*(\d+)$/i.exec(v);
  if (m) return { input: { attractionId: Number(m[1]) }, ref: `attraction:${m[1]}`, name: '' };
  m = /^station:\s*(\d+)$/i.exec(v);
  if (m) return { input: { stationId: Number(m[1]) }, ref: `station:${m[1]}`, name: '' };
  // "geo:21.03,105.85" hoac "geo:21.03,105.85|Ten diem" (app Android gui kem ten dia chi / diem chon tren ban do)
  m = /^geo:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*\|\s*(.+))?/i.exec(v);
  if (m) {
    const name = m[3]?.trim().slice(0, 120) || label;
    return { input: { latitude: Number(m[1]), longitude: Number(m[2]), name }, ref: `geo:${m[1]},${m[2]}`, name };
  }
  const [best] = await placeSearchService.find(v, 1);
  if (!best) throw AppError.badRequest(`Không tìm thấy "${v}" ở Hà Nội`, 'PLACE_NOT_FOUND');
  const [kind, id] = best.ref.split(':');
  if (kind === 'attraction') return { input: { attractionId: Number(id), name: best.name }, ref: best.ref, name: best.name };
  if (kind === 'station') return { input: { stationId: Number(id), name: best.name }, ref: best.ref, name: best.name };
  return { input: { latitude: best.latitude, longitude: best.longitude, name: best.name }, ref: best.ref, name: best.name };
}

async function resolveStop(s: StopInput, index: number): Promise<ResolvedStop> {
  const p = await parsePlace(s.place, `điểm thứ ${index + 1}`);
  const location = await routingService.resolve(p.input, `điểm thứ ${index + 1}`);
  const a: any = location.attractionId ? await attractionRepository.getById(location.attractionId) : null;
  const goal: Goal | null = s.goal && ['SUNSET', 'SUNRISE', 'MEAL'].includes(s.goal) ? s.goal : null;
  // Bua an: mac dinh 60 phut (dia diem "Nua ngay" nhu Pho co khong ap cho 1 bua an)
  const recommendedStay = goal === 'MEAL' ? 60 : a ? visitMinutes(a.visitDuration) : 30;
  const given = Number(s.stayMinutes);
  const stayGiven = s.stayMinutes !== undefined && s.stayMinutes !== null && Number.isFinite(given) && given > 0;
  return {
    index,
    ref: p.ref,
    name: a?.name ?? location.name,
    location,
    attractionId: location.attractionId ?? null,
    category: a?.category ?? null,
    imageUrl: a?.imageUrl ?? null,
    hoursSummary: a?.hoursSummary ?? null,
    openingHours: a?.openingHours ?? null,
    visitDuration: a?.visitDuration ?? null,
    recommendedStay,
    stay: stayGiven ? Math.min(600, Math.round(given)) : recommendedStay,
    stayGiven,
    time: s.time && HHMM.test(String(s.time)) ? timeToMinutes(String(s.time).padStart(5, '0')) : null,
    goal,
    fixed: Boolean(s.fixed),
  };
}

/* ============================== Chang di chuyen ============================== */
function walkLeg(from: { name: string; ref: string; l: ResolvedLocation }, to: { name: string; ref: string; l: ResolvedLocation }, noRoute = true): Leg {
  const m = haversineMeters(from.l.latitude, from.l.longitude, to.l.latitude, to.l.longitude) * 1.3;
  const minutes = Math.max(1, Math.round(m / 75));
  return {
    fromName: from.name,
    toName: to.name,
    fromRef: from.ref,
    toRef: to.ref,
    minutes,
    fare: 0,
    walking: Math.round(m),
    transfers: 0,
    summary: 'Đi bộ',
    modes: ['WALK'],
    steps: [{ mode: 'WALK', instruction: `Đi bộ tới ${to.name}`, minutes, fare: 0, distance: Math.round(m) }],
    noRoute,
  };
}

function legOf(r: RouteResult, from: { name: string; ref: string }, to: { name: string; ref: string }, departure: number): Leg {
  const ride = r.steps.filter((s) => s.mode !== 'WALK');
  const ended = ride.find((s) => s.routeCode && Array.isArray(s.nextDepartures) && s.nextDepartures.length === 0);
  return {
    fromName: from.name,
    toName: to.name,
    fromRef: from.ref,
    toRef: to.ref,
    minutes: r.totalDuration,
    fare: r.fareToPay,
    walking: r.walkingDistance,
    transfers: r.transfers,
    summary: r.summary,
    modes: r.modes,
    steps: r.steps.map((s) => ({
      mode: s.mode,
      routeCode: s.routeCode,
      instruction: s.instruction,
      minutes: s.duration,
      waitMinutes: s.waitTime || undefined,
      fare: s.fare,
      distance: s.distance,
    })),
    lastService: ended ? `Tuyến ${ended.routeCode} không còn chuyến nào sau ${t(departure)} theo lịch chạy` : null,
  };
}

type Node = { name: string; ref: string; l: ResolvedLocation };

/** Gio mo cua ngay di: uu tien khung gio trong HoursSummary; khong co -> doc OpeningHours chi tiet (theo mua + thu) */
export function hoursOn(s: Pick<ResolvedStop, 'hoursSummary' | 'openingHours'>, date: Date) {
  if (!s.hoursSummary && !s.openingHours) return null;
  const od = openingDay(s.hoursSummary, s.openingHours, date);
  // "Ca ngay", "Theo lich dien" -> khong ap khung gio (tranh doc nham gio cho dem / pho di bo thanh gio mo cua)
  if (/cả ngày|24\/24|tự do|theo lịch/i.test(s.hoursSummary ?? '')) return od;
  if (!od.closedToday && !od.windows?.length) {
    const w = detailedWindows(s.openingHours, date);
    if (w?.length) return { ...od, windows: w };
  }
  return od;
}

const inMealTime = (m: number) => (m >= 10 * 60 + 45 && m <= 14 * 60) || (m >= 17 * 60 + 30 && m <= 20 * 60 + 30);

/* ============================== Mo phong + BO LUAT ============================== */
interface SimCtx {
  stops: ResolvedStop[];
  start: Node | null;
  returnToStart: boolean;
  startTime: number;
  date: Date;
  sunrise: number;
  sunset: number;
}

function gradeOf(score: number): Pick<Evaluation, 'grade' | 'gradeLabel'> {
  if (score >= 85) return { grade: 'excellent', gradeLabel: 'Rất hợp lý' };
  if (score >= 70) return { grade: 'good', gradeLabel: 'Hợp lý' };
  if (score >= 50) return { grade: 'fair', gradeLabel: 'Cần điều chỉnh' };
  return { grade: 'poor', gradeLabel: 'Chưa hợp lý' };
}

const node = (s: ResolvedStop): Node => ({ name: s.name, ref: s.ref, l: s.location });

/**
 * Mo phong 1 thu tu voi bo cap "chang" cho truoc -> dong thoi gian + van de + diem.
 * getLeg(from, to, gio khoi hanh) tra ve chang da tinh san.
 */
function simulate(order: number[], c: SimCtx, getLeg: (from: Node, to: Node, dep: number) => Leg): Evaluation {
  const issues: Issue[] = [];
  const timeline: TimelineItem[] = [];
  const add = (i: Issue) => issues.push(i);
  let clock = c.startTime;
  let travel = 0;
  let visit = 0;
  let wait = 0;
  let walking = 0;
  let fare = 0;
  let transfers = 0;
  let prev: Node | null = c.start;
  if (c.start) timeline.push({ kind: 'start', from: t(clock), to: t(clock), minutes: 0, name: c.start.name, ref: c.start.ref });

  const doLeg = (from: Node, to: Node, stopIndex: number | null) => {
    const leg = getLeg(from, to, clock);
    const codes: string[] = [];
    if (leg.noRoute) {
      codes.push('NO_ROUTE');
      add({ code: 'NO_ROUTE', severity: 'high', stopIndex, title: `Không tìm được lộ trình ${from.name} → ${to.name}`, detail: `Hệ thống chưa có phương tiện công cộng phù hợp, tạm ước lượng đi bộ ${leg.minutes} phút.`, suggestion: 'Đổi điểm hoặc chọn điểm gần trạm xe hơn.' });
    }
    if (leg.lastService) {
      codes.push('LAST_SERVICE');
      add({ code: 'LAST_SERVICE', severity: 'high', stopIndex, title: `Hết chuyến ở chặng ${from.name} → ${to.name}`, detail: leg.lastService, suggestion: 'Đi chặng này sớm hơn hoặc rút ngắn thời gian ở các điểm trước.' });
    }
    if (clock % 1440 >= 22 * 60) {
      codes.push('LATE_NIGHT');
      add({ code: 'LATE_NIGHT', severity: 'medium', stopIndex, title: `Di chuyển muộn sau 22:00`, detail: `Chặng ${from.name} → ${to.name} khởi hành lúc ${t(clock)}, xe công cộng rất thưa hoặc đã nghỉ.`, suggestion: 'Kết thúc lịch trình sớm hơn.' });
    }
    if (!leg.noRoute && leg.walking > 1500) {
      codes.push('LONG_WALK_LEG');
      add({ code: 'LONG_WALK_LEG', severity: 'low', stopIndex, title: `Chặng ${from.name} → ${to.name} đi bộ ${(leg.walking / 1000).toFixed(1).replace('.', ',')} km`, detail: 'Quãng đi bộ của chặng này khá dài.', suggestion: 'Chọn tiêu chí "Ít đi bộ".' });
    }
    timeline.push({ kind: 'travel', from: t(clock), to: t(clock + leg.minutes), minutes: leg.minutes, name: `${from.name} → ${to.name}`, leg, stopIndex: stopIndex ?? undefined, issues: codes });
    clock += leg.minutes;
    travel += leg.minutes;
    walking += leg.walking;
    fare += leg.fare;
    transfers += leg.transfers;
  };

  const seen = new Set<string>();
  for (const idx of order) {
    const s = c.stops[idx];
    const here = node(s);
    if (prev) doLeg(prev, here, s.index);
    const codes: string[] = [];
    const arrive = clock;
    if (seen.has(s.ref)) {
      codes.push('DUPLICATE');
      add({ code: 'DUPLICATE', severity: 'low', stopIndex: s.index, title: `${s.name} xuất hiện nhiều lần`, detail: 'Cùng một điểm có mặt 2 lần trong lịch trình.', suggestion: 'Bỏ bớt 1 lần.' });
    }
    seen.add(s.ref);

    // Gio hen: den som -> cho; den tre -> canh bao
    if (s.time !== null) {
      if (arrive < s.time) {
        timeline.push({ kind: 'wait', from: t(arrive), to: t(s.time), minutes: s.time - arrive, name: `Chờ tới giờ hẹn ở ${s.name}`, stopIndex: s.index });
        wait += s.time - arrive;
        clock = s.time;
      } else if (arrive - s.time > 10) {
        const late = arrive - s.time;
        codes.push('LATE');
        add({ code: 'LATE', severity: late > 30 ? 'high' : 'medium', stopIndex: s.index, title: `Trễ giờ hẹn ở ${s.name} ${late} phút`, detail: `Bạn muốn có mặt lúc ${t(s.time)} nhưng sớm nhất tới nơi lúc ${t(arrive)}.`, suggestion: 'Bớt thời gian ở điểm trước, xuất phát sớm hơn hoặc dời giờ hẹn.' });
      }
    }

    // Gio mo cua theo dung ngay di
    const od = hoursOn(s, c.date);
    let stayEff = s.stay;
    if (od?.closedToday) {
      codes.push('CLOSED_DAY');
      add({ code: 'CLOSED_DAY', severity: 'high', stopIndex: s.index, title: `${s.name} nghỉ vào ${od.closedToday}`, detail: `Theo giờ mở cửa (${s.hoursSummary ?? s.openingHours}), ngày đi là ngày nghỉ của địa điểm.`, suggestion: 'Bỏ điểm này hoặc chọn ngày khác.' });
    } else if (od?.windows?.length) {
      const now = clock % 1440;
      const inside = od.windows.find(([o, e]) => now >= o && now < e);
      if (!inside) {
        const later = od.windows.find(([o]) => o > now);
        if (later) {
          const w = later[0] - now;
          timeline.push({ kind: 'wait', from: t(clock), to: t(clock + w), minutes: w, name: `Chờ ${s.name} mở cửa`, stopIndex: s.index });
          wait += w;
          clock += w;
          if (w > 15) {
            codes.push('WAIT_OPEN');
            add({ code: 'WAIT_OPEN', severity: w > 45 ? 'medium' : 'low', stopIndex: s.index, title: `Phải chờ ${s.name} mở cửa ${w} phút`, detail: `Tới nơi lúc ${t(now)}, ${later === od.windows[0] ? 'mở cửa' : 'mở cửa lại'} lúc ${t(later[0])}.`, suggestion: 'Đi điểm khác trước hoặc xuất phát muộn hơn.' });
          }
        } else {
          codes.push('AFTER_CLOSE');
          stayEff = 0;
          add({ code: 'AFTER_CLOSE', severity: 'high', stopIndex: s.index, title: `Tới ${s.name} khi đã đóng cửa`, detail: `Tới nơi lúc ${t(now)}, giờ mở cửa ngày đi: ${od.windows.map(([o, e]) => `${t(o)}–${t(e)}`).join(', ')}.`, suggestion: `Đưa ${s.name} lên sớm hơn trong ngày.` });
        }
      }
      const begin = clock % 1440;
      const win = od.windows.find(([o, e]) => begin >= o && begin < e);
      if (win && begin + s.stay > win[1]) {
        const remain = win[1] - begin;
        codes.push('CLOSES_DURING');
        add({ code: 'CLOSES_DURING', severity: remain < s.stay / 2 ? 'high' : 'medium', stopIndex: s.index, title: `${s.name} đóng cửa khi bạn đang tham quan`, detail: `Chỉ còn ${remain} phút trong ${s.stay} phút dự kiến (đóng cửa lúc ${t(win[1])}).`, suggestion: 'Tới sớm hơn hoặc giảm thời gian ở các điểm trước.' });
      }
    } else if (od?.season === 'transition') {
      add({ code: 'HOURS_UNCERTAIN', severity: 'info', stopIndex: s.index, title: `Giờ mở cửa của ${s.name} có thể thay đổi`, detail: 'Tháng 4 và tháng 10 là giao mùa, các di tích đổi giờ mở cửa vào ngày khác nhau.', suggestion: 'Kiểm tra lại giờ mở cửa trước khi đi.' });
    }

    if (s.stayGiven && s.stay < s.recommendedStay * 0.5) {
      codes.push('SHORT_VISIT');
      add({ code: 'SHORT_VISIT', severity: 'low', stopIndex: s.index, title: `Thời gian ở ${s.name} hơi ngắn`, detail: `${s.stay} phút, thời gian tham quan gợi ý khoảng ${s.recommendedStay} phút.`, suggestion: 'Tăng thời gian ở lại hoặc bỏ bớt điểm.' });
    }
    const begin = clock;
    const end = clock + s.stay;
    if (s.goal === 'SUNSET') {
      if (arrive > c.sunset - 10) {
        codes.push('MISS_SUNSET');
        add({ code: 'MISS_SUNSET', severity: 'medium', stopIndex: s.index, title: `Lỡ hoàng hôn ở ${s.name}`, detail: `Tới nơi lúc ${t(arrive)}, mặt trời lặn lúc ${t(c.sunset)}.`, suggestion: `Tới ${s.name} trước ${t(c.sunset - 20)}.` });
      } else if (end < c.sunset) {
        codes.push('LEAVE_BEFORE_SUNSET');
        add({ code: 'LEAVE_BEFORE_SUNSET', severity: 'low', stopIndex: s.index, title: `Rời ${s.name} trước hoàng hôn`, detail: `Rời lúc ${t(end)}, mặt trời lặn lúc ${t(c.sunset)}.`, suggestion: 'Ở lại lâu hơn hoặc tới muộn hơn một chút.' });
      }
    } else if (s.goal === 'MEAL' && s.time === null && !inMealTime(begin % 1440)) {
      codes.push('MEAL_TIME');
      add({ code: 'MEAL_TIME', severity: 'low', stopIndex: s.index, title: `Giờ ăn ở ${s.name} chưa hợp lý`, detail: `Bữa ăn bắt đầu lúc ${t(begin)}, ngoài khung giờ ăn trưa (11:00 – 14:00) hay ăn tối (17:30 – 20:30).`, suggestion: 'Dời điểm ăn uống vào giữa trưa hoặc buổi tối.' });
    } else if (s.goal === 'SUNRISE' && arrive > c.sunrise - 5) {
      codes.push('MISS_SUNRISE');
      add({ code: 'MISS_SUNRISE', severity: 'medium', stopIndex: s.index, title: `Lỡ bình minh ở ${s.name}`, detail: `Tới nơi lúc ${t(arrive)}, mặt trời mọc lúc ${t(c.sunrise)}.`, suggestion: `Xuất phát sớm hơn để tới trước ${t(c.sunrise - 15)}.` });
    }
    timeline.push({ kind: 'visit', from: t(begin), to: t(end), minutes: s.stay, name: s.name, stopIndex: s.index, ref: s.ref, issues: codes, note: stayEff === 0 ? 'Đã đóng cửa' : undefined });
    visit += s.stay;
    clock = end;
    prev = here;
  }
  if (c.returnToStart && c.start && prev) doLeg(prev, c.start, null);
  timeline.push({ kind: 'end', from: t(clock), to: t(clock), minutes: 0, name: c.returnToStart && c.start ? `Về ${c.start.name}` : 'Kết thúc' });

  // Luat cap ca ngay
  const day = clock - c.startTime;
  if (walking > 4000) add({ code: 'WALKING_HEAVY', severity: 'medium', stopIndex: null, title: `Tổng quãng đi bộ ${(walking / 1000).toFixed(1).replace('.', ',')} km`, detail: 'Đi bộ nhiều dễ mệt, nhất là trời nắng hoặc mưa.', suggestion: 'Chọn tiêu chí "Ít đi bộ" hoặc bớt điểm.' });
  if (clock > 21 * 60 + 30) add({ code: 'LATE_END', severity: 'medium', stopIndex: null, title: `Kết thúc muộn lúc ${t(clock)}`, detail: 'Sau 21:30 xe công cộng thưa chuyến, nhiều nơi đã đóng cửa.', suggestion: 'Bớt điểm hoặc xuất phát sớm hơn.' });
  else if (day > 12 * 60) add({ code: 'LONG_DAY', severity: 'medium', stopIndex: null, title: `Lịch trình dài ${Math.round(day / 60)} giờ`, detail: 'Một ngày quá dày dễ mệt và trễ giờ.', suggestion: 'Tách sang 2 ngày hoặc bớt điểm.' });
  const lunchFrom = 11 * 60;
  const lunchTo = 14 * 60;
  if (c.startTime < 12 * 60 && clock > 13 * 60 + 30) {
    const overlap = (it: TimelineItem) => timeToMinutes(it.from) < lunchTo && timeToMinutes(it.to) > lunchFrom;
    const meal = timeline.some(
      (it) =>
        overlap(it) &&
        ((it.kind === 'visit' && it.stopIndex !== undefined && (c.stops.find((s) => s.index === it.stopIndex)?.goal === 'MEAL' || FOOD.test(`${c.stops.find((s) => s.index === it.stopIndex)?.category ?? ''} ${it.name}`))) ||
          (it.kind === 'wait' && it.minutes >= 45)),
    );
    if (!meal) add({ code: 'NO_LUNCH', severity: 'low', stopIndex: null, title: 'Chưa có thời gian ăn trưa', detail: 'Không có điểm ăn uống hay khoảng nghỉ từ 45 phút trong khoảng 11:00 – 14:00.', suggestion: 'Thêm 1 điểm ăn trưa (đánh dấu "Ăn uống") giữa buổi.' });
  }
  if (order.length > 6) add({ code: 'TOO_MANY', severity: 'low', stopIndex: null, title: `${order.length} điểm trong một ngày là khá dày`, detail: 'Mỗi điểm chỉ còn ít thời gian, dễ trễ giờ.', suggestion: 'Giữ 4 – 6 điểm mỗi ngày.' });
  if (day > 0 && travel / day > 0.45 && order.length > 1) add({ code: 'TRAVEL_HEAVY', severity: 'low', stopIndex: null, title: `Di chuyển chiếm ${Math.round((travel / day) * 100)}% thời gian`, detail: 'Phần lớn thời gian ở trên đường thay vì tham quan.', suggestion: 'Gom các điểm gần nhau, xem phương án đề xuất.' });

  const score = Math.max(0, 100 - issues.reduce((s, i) => s + PENALTY[i.severity], 0));
  const sevRank: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };
  issues.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);
  return {
    order,
    score,
    ...gradeOf(score),
    issues,
    timeline,
    totals: { start: t(c.startTime), end: t(clock), dayMinutes: day, travelMinutes: travel, visitMinutes: visit, waitMinutes: wait, walkingMeters: walking, fare, transfers },
  };
}

/* ============================== Dieu phoi ============================== */
export async function checkItinerary(input: CheckInput, userId?: number): Promise<Omit<CheckResult, 'review'> & { review: null }> {
  const t0 = Date.now();
  const raw = Array.isArray(input.stops) ? input.stops.filter((s) => s && String(s.place ?? '').trim()) : [];
  if (raw.length < 1) throw AppError.badRequest('Lịch trình cần ít nhất 1 điểm', 'ITINERARY_INVALID');
  if (raw.length > MAX_STOPS) throw AppError.badRequest(`Tối đa ${MAX_STOPS} điểm mỗi lịch trình`, 'ITINERARY_INVALID');
  const preference: RoutePreference = ROUTE_PREFERENCES.includes(input.preference as RoutePreference) ? (input.preference as RoutePreference) : 'FASTEST';
  const today = hanoiToday();
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !Number.isNaN(dateAt(input.date).getTime()) ? input.date : today;
  const dObj = dateAt(date);
  const startTime = input.startTime && HHMM.test(input.startTime) ? timeToMinutes(input.startTime.padStart(5, '0')) : date === today ? timeToMinutes(currentHanoiTime()) : 8 * 60;
  const sun = sunTimes(dObj, 21.0285, 105.8542, 7);
  const warnings: string[] = [];
  if (date < today) warnings.push('Ngày đã chọn ở quá khứ, hệ thống vẫn kiểm tra theo giờ mở cửa của ngày đó.');

  const stops = await Promise.all(raw.map((s, i) => resolveStop(s, i)));
  let start: Node | null = null;
  if (input.start && String(input.start).trim()) {
    const p = await parsePlace(String(input.start), 'Nơi xuất phát');
    const l = await routingService.resolve(p.input, 'nơi xuất phát');
    start = { name: p.name || l.name, ref: p.ref, l };
  }
  const returnToStart = Boolean(input.returnToStart && start);
  const ctx: SimCtx = { stops, start, returnToStart, startTime, date: dObj, sunrise: timeToMinutes(sun.sunrise), sunset: timeToMinutes(sun.sunset) };

  /* ---- Chang THAT (Dijkstra + duong pho OSRM), co cache theo cap diem + gio ---- */
  const realCache = new Map<string, Promise<Leg>>();
  const realLeg = (from: Node, to: Node, dep: number) => {
    const key = `${from.ref}|${to.ref}|${Math.round(dep / 10)}`;
    if (!realCache.has(key)) {
      realCache.set(
        key,
        routingService
          .search({ origin: toInput(from.l), destination: toInput(to.l), preference, departureTime: t(dep % 1440) }, userId)
          .then((r) => legOf(r.routes[0], from, to, dep))
          .catch((e) => {
            // Hai diem qua gan (cung tram) -> di bo; loi khac -> uoc luong
            const near = haversineMeters(from.l.latitude, from.l.longitude, to.l.latitude, to.l.longitude) < 700;
            if (e?.errorCode !== 'NO_ROUTE_FOUND' && !near) console.warn(`[Itinerary] leg ${from.name} -> ${to.name}: ${e?.message ?? e}`);
            return walkLeg(from, to, !near);
          }),
      );
    }
    return realCache.get(key)!;
  };

  /* ---- Ma tran thoi gian NHANH (chi Dijkstra) cho bo toi uu ---- */
  const nodes: Node[] = [...stops.map(node), ...(start ? [start] : [])];
  const n = stops.length;
  const travel: number[][] = nodes.map(() => nodes.map(() => 0));
  const walk: number[][] = nodes.map(() => nodes.map(() => 0));
  let matrixLegs = 0;
  const quick = new Map<string, Leg>();
  for (let i = 0; i < nodes.length; i++) {
    for (let j = 0; j < nodes.length; j++) {
      if (i === j || (j === n && !returnToStart) || (i === n && j === n)) continue;
      if (i === n && j >= n) continue;
      const a = nodes[i];
      const b = nodes[j];
      let leg: Leg;
      if (a.ref === b.ref) leg = { ...walkLeg(a, b, false), minutes: 0, walking: 0 };
      else {
        const r = await routingService.quickPlan(a.l, b.l, startTime, preference).catch(() => null);
        leg = r ? legOf(r, a, b, startTime) : walkLeg(a, b, haversineMeters(a.l.latitude, a.l.longitude, b.l.latitude, b.l.longitude) >= 700);
      }
      matrixLegs++;
      travel[i][j] = leg.minutes;
      walk[i][j] = leg.walking;
      quick.set(`${a.ref}|${b.ref}`, leg);
    }
  }
  const quickLeg = (from: Node, to: Node) => quick.get(`${from.ref}|${to.ref}`) ?? walkLeg(from, to);

  /** Danh gia 1 thu tu bang lo trinh that: mo phong nhanh de biet gio khoi hanh tung chang -> goi song song */
  const evaluate = async (order: number[]) => {
    const est = simulate(order, ctx, (f, to) => quickLeg(f, to));
    const needs = est.timeline.filter((x) => x.kind === 'travel' && x.leg);
    const legs = await Promise.all(
      needs.map((x) => {
        const from = nodes.find((nd) => nd.ref === x.leg!.fromRef)!;
        const to = nodes.find((nd) => nd.ref === x.leg!.toRef)!;
        return realLeg(from, to, timeToMinutes(x.from)).then((leg) => [`${from.ref}|${to.ref}`, leg] as const);
      }),
    );
    const real = new Map(legs);
    return simulate(order, ctx, (f, to) => real.get(`${f.ref}|${to.ref}`) ?? quickLeg(f, to));
  };

  const originalOrder = stops.map((_, i) => i);
  const original = await evaluate(originalOrder);

  /* ---- Toi uu ---- */
  let optimized: Evaluation | null = null;
  let dropped: CheckResult['dropped'] = [];
  let optimizer: CheckResult['optimizer'] = null;
  let improvement: CheckResult['improvement'] = null;
  if (input.optimize !== false && n >= 1) {
    const tOpt = Date.now();
    // Diem nghi ca ngay hom do -> de xuat bo (neu con diem khac)
    const closed = new Set(original.issues.filter((i) => i.code === 'CLOSED_DAY' && i.stopIndex !== null).map((i) => i.stopIndex!));
    const keep = originalOrder.filter((i) => !closed.has(i) || closed.size === n);
    if (keep.length < n) dropped = [...closed].map((i) => ({ stopIndex: i, name: stops[i].name, reason: 'Nghỉ vào ngày đi' }));

    const problem: OptProblem = {
      stops: keep.map((i) => {
        const s = stops[i];
        const od = hoursOn(s, dObj);
        return { stay: s.stay, windows: od?.windows ?? null, closedDay: Boolean(od?.closedToday), time: s.time, goal: s.goal, fixedPos: s.fixed ? Math.min(keep.indexOf(i), keep.length - 1) : null };
      }),
      travel: [...keep, ...(start ? [n] : [])].map((a) => [...keep, ...(start ? [n] : [])].map((b) => travel[a][b])),
      walk: [...keep, ...(start ? [n] : [])].map((a) => [...keep, ...(start ? [n] : [])].map((b) => walk[a][b])),
      hasStart: Boolean(start),
      returnToStart,
      startTime,
      sunrise: ctx.sunrise,
      sunset: ctx.sunset,
    };
    const res = keep.length >= 2 ? optimizeOrder(problem) : { orders: [{ order: keep.map((_, k) => k), cost: 0 }], explored: 0, method: 'Không cần sắp xếp (1 điểm)' };
    const candidates = res.orders.map((o) => o.order.map((k) => keep[k])).filter((o) => o.join(',') !== originalOrder.join(','));
    const evaluated = await Promise.all(candidates.slice(0, 2).map((o) => evaluate(o)));
    const best = evaluated.sort((a, b) => b.score - a.score || timeToMinutes(a.totals.end) - timeToMinutes(b.totals.end))[0];
    if (best) {
      const gain = best.score - original.score;
      const saved = timeToMinutes(original.totals.end) - timeToMinutes(best.totals.end);
      const highBefore = original.issues.filter((i) => i.severity === 'high').length;
      const highAfter = best.issues.filter((i) => i.severity === 'high').length;
      if (gain >= 3 || (gain >= 0 && saved >= 10) || dropped.length || highAfter < highBefore) {
        optimized = best;
        const changes: string[] = [];
        if (best.order.join(',') !== originalOrder.filter((i) => !closed.has(i)).join(',')) changes.push(`Đổi thứ tự: ${best.order.map((i) => stops[i].name).join(' → ')}`);
        for (const d of dropped) changes.push(`Bỏ ${d.name} (${d.reason.toLowerCase()})`);
        if (saved > 0) changes.push(`Kết thúc sớm hơn ${saved} phút (${best.totals.end} thay vì ${original.totals.end})`);
        if (best.totals.travelMinutes < original.totals.travelMinutes) changes.push(`Bớt ${original.totals.travelMinutes - best.totals.travelMinutes} phút di chuyển`);
        if (best.totals.waitMinutes < original.totals.waitMinutes) changes.push(`Bớt ${original.totals.waitMinutes - best.totals.waitMinutes} phút chờ`);
        original.issues.push({
          code: 'ORDER_BETTER',
          severity: 'medium',
          stopIndex: null,
          title: 'Có cách sắp xếp tốt hơn',
          detail: `Phương án đề xuất đạt ${best.score} điểm${saved > 0 ? `, kết thúc sớm hơn ${saved} phút` : ''}.`,
          suggestion: 'Xem và áp dụng phương án đề xuất.',
        });
        original.score = Math.max(0, original.score - PENALTY.medium);
        Object.assign(original, gradeOf(original.score));
        // Diem tang tinh tren diem da hien cho nguoi dung (sau khi tru loi tren), vd 61 -> 77 la +16 (truoc day bao +8)
        improvement = { scoreGain: best.score - original.score, minutesSaved: saved, changes };
      }
    }
    optimizer = { method: res.method, candidates: candidates.length, exploredNodes: res.explored, matrixLegs, tookMs: Date.now() - tOpt };
  }

  const strip = ({ location, ...rest }: ResolvedStop) => ({ ...rest, latitude: location.latitude, longitude: location.longitude });
  const wd = WEEKDAY_VI[new Date(`${date}T12:00:00+07:00`).getUTCDay()];
  return {
    date,
    weekday: wd,
    sunrise: sun.sunrise,
    sunset: sun.sunset,
    preference,
    start: start ? { ref: start.ref, name: start.name } : null,
    stops: stops.map(strip),
    original,
    optimized,
    dropped,
    improvement,
    optimizer,
    review: null,
    warnings,
    tookMs: Date.now() - t0,
  };
}

export const itineraryLabels = { MODE_VI, pad2 };
