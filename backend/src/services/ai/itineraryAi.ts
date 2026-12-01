/**
 * AI cho chuc nang KIEM TRA LICH TRINH (Gemini, function calling ep cau truc):
 *   parse()  : van ban tu do -> lich trinh co cau truc (record_itinerary). Khong co AI -> bo doc theo quy tac.
 *   review() : KET QUA da tinh bang thuat toan + kinh nghiem tham quan truy xuat (RAG) -> nhan xet (write_review).
 */
import { gemini } from './gemini.client';
import { placeSearchService, fold } from './placeSearch.service';
import { itineraryParsePrompt, itineraryReviewPrompt } from './prompts';
import { knowledgeBase } from './rag/knowledgeBase.service';
import { CitationRegistry } from './rag/citations';
import { CheckResult, Goal } from '../itinerary/itinerary.types';
import { hanoiToday } from '../itinerary/itinerary.service';
import { currentHanoiTime } from '../../utils/time';
import { RoutePreference } from '../../types/routing.types';

export interface ParsedItinerary {
  date: string | null;
  startTime: string | null;
  start: { ref: string; name: string; query: string } | null;
  returnToStart: boolean;
  preference: RoutePreference | null;
  stops: { ref: string; name: string; query: string; time: string | null; stayMinutes: number | null; goal: Goal | null }[];
  unresolved: string[];
  mode: 'ai' | 'basic';
  model?: string | null;
}

const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;
const PREFS = ['FASTEST', 'CHEAPEST', 'LEAST_WALKING', 'FEWEST_TRANSFERS'];
const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

const PARSE_TOOL = {
  functionDeclarations: [
    {
      name: 'record_itinerary',
      description: 'Ghi lại lịch trình người dùng mô tả.',
      parameters: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'Ngày đi YYYY-MM-DD (bỏ trống nếu không nói)' },
          start_time: { type: 'string', description: 'Giờ bắt đầu cả ngày HH:mm' },
          start_place: { type: 'string', description: 'Nơi xuất phát (khách sạn, nhà...) nếu có' },
          return_to_start: { type: 'boolean', description: 'Cuối ngày quay về nơi xuất phát' },
          preference: { type: 'string', enum: PREFS },
          stops: {
            type: 'array',
            description: 'Các điểm theo đúng thứ tự người dùng viết',
            items: {
              type: 'object',
              properties: {
                place: { type: 'string', description: 'Tên địa điểm như người dùng viết' },
                time: { type: 'string', description: 'Giờ muốn có mặt HH:mm' },
                stay_minutes: { type: 'number', description: 'Số phút ở lại' },
                goal: { type: 'string', enum: ['SUNSET', 'SUNRISE', 'MEAL'] },
              },
              required: ['place'],
            },
          },
        },
        required: ['stops'],
      },
    },
  ],
};

const REVIEW_TOOL = {
  functionDeclarations: [
    {
      name: 'write_review',
      description: 'Nhận xét lịch trình cho người dùng.',
      parameters: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: '1–2 câu đánh giá chung' },
          advice: { type: 'array', items: { type: 'string' }, description: 'Tối đa 5 lời khuyên, mỗi lời khuyên 1 câu' },
        },
        required: ['summary'],
      },
    },
  ],
};

/** "8h", "8h30", "8:30", "2h chieu" -> HH:mm */
function timeOf(text: string): string | null {
  const m = /(\d{1,2})\s*(?:h|giờ|:)\s*(\d{2})?(?:\s*(sáng|trưa|chiều|tối))?/i.exec(text);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const part = (m[3] ?? '').toLowerCase();
  if ((part === 'chiều' || part === 'tối') && h < 12) h += 12;
  if (part === 'trưa' && h < 11) h += 12;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Bo doc du phong khi khong co AI: tach theo dau phay / "roi" / "->", tim gio + ten dia diem */
async function parseBasic(text: string): Promise<ParsedItinerary> {
  const parts = text
    .split(/\n|,|;|→|->|\brồi\b|\bsau đó\b|\btiếp theo\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const stops: ParsedItinerary['stops'] = [];
  const unresolved: string[] = [];
  for (const p of parts) {
    const time = timeOf(p);
    const name = p
      .replace(/(\d{1,2})\s*(?:h|giờ|:)\s*(\d{2})?(\s*(sáng|trưa|chiều|tối))?/gi, ' ')
      .replace(/\b(đi|đến|tới|ghé|thăm|tham quan|ngắm|ăn trưa|ăn tối|ăn|ở|lúc|khoảng|sáng|chiều|tối|rồi)\b/gi, ' ')
      .trim();
    if (name.length < 2) continue;
    const [best] = await placeSearchService.find(name, 1);
    const f = fold(p);
    const goal: Goal | null = /hoang hon/.test(f) ? 'SUNSET' : /binh minh/.test(f) ? 'SUNRISE' : /\ban\b/.test(f) ? 'MEAL' : null;
    if (best) stops.push({ ref: best.ref, name: best.name, query: name, time, stayMinutes: null, goal });
    else unresolved.push(name);
  }
  return { date: null, startTime: null, start: null, returnToStart: false, preference: null, stops, unresolved, mode: 'basic' };
}

async function resolveName(q: string) {
  const [best] = await placeSearchService.find(q, 1);
  return best ? { ref: best.ref, name: best.name, query: q } : null;
}

export const itineraryAi = {
  async parse(text: string): Promise<ParsedItinerary> {
    const clean = String(text ?? '').trim().slice(0, 1500);
    if (!gemini.configured()) return parseBasic(clean);
    const today = hanoiToday();
    const weekday = WEEKDAY[new Date(`${today}T12:00:00+07:00`).getUTCDay()];
    try {
      const r = await gemini.generate({
        systemInstruction: { parts: [{ text: itineraryParsePrompt({ todayIso: today, weekday, nowTime: currentHanoiTime() }) }] },
        contents: [{ role: 'user', parts: [{ text: clean }] }],
        tools: [PARSE_TOOL],
        toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['record_itinerary'] } },
      });
      const a = (r.parts.find((p) => p.functionCall)?.functionCall?.args ?? {}) as Record<string, any>;
      const rawStops: any[] = Array.isArray(a.stops) ? a.stops.slice(0, 10) : [];
      const unresolved: string[] = [];
      const stops: ParsedItinerary['stops'] = [];
      for (const s of rawStops) {
        const q = String(s?.place ?? '').trim();
        if (!q) continue;
        const hit = await resolveName(q);
        if (!hit) {
          unresolved.push(q);
          continue;
        }
        const stay = Number(s.stay_minutes);
        stops.push({
          ...hit,
          time: HHMM.test(String(s.time ?? '')) ? String(s.time).padStart(5, '0') : null,
          stayMinutes: Number.isFinite(stay) && stay > 0 ? Math.round(stay) : null,
          goal: ['SUNSET', 'SUNRISE', 'MEAL'].includes(s.goal) ? s.goal : null,
        });
      }
      const startQ = String(a.start_place ?? '').trim();
      const start = startQ ? await resolveName(startQ) : null;
      if (startQ && !start) unresolved.push(startQ);
      return {
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date ?? '')) ? a.date : null,
        startTime: HHMM.test(String(a.start_time ?? '')) ? String(a.start_time).padStart(5, '0') : null,
        start,
        returnToStart: Boolean(a.return_to_start && start),
        preference: PREFS.includes(a.preference) ? a.preference : null,
        stops,
        unresolved,
        mode: 'ai',
        model: r.model,
      };
    } catch (e: any) {
      console.warn(`[AI] Doc lich trinh: ${e?.errorCode ?? e?.message} -> dung bo doc co ban`);
      return parseBasic(clean);
    }
  },

  /** Nhan xet tu ket qua kiem tra (khong tu tinh lai) + kinh nghiem tham quan tu kho tri thuc */
  async review(res: Omit<CheckResult, 'review'>): Promise<NonNullable<CheckResult['review']>> {
    const basic = (): NonNullable<CheckResult['review']> => {
      const o = res.original;
      const best = res.optimized;
      const summary =
        `Lịch trình đạt ${o.score}/100 (${o.gradeLabel.toLowerCase()}), kết thúc lúc ${o.totals.end}.` +
        (best && res.improvement ? ` Phương án đề xuất đạt ${best.score}/100${res.improvement.minutesSaved > 0 ? `, sớm hơn ${res.improvement.minutesSaved} phút` : ''}.` : '');
      const advice = o.issues.filter((i) => i.severity !== 'info' && i.suggestion).slice(0, 5).map((i) => `${i.title}: ${i.suggestion}`);
      return { summary, advice, mode: 'basic', sources: [] };
    };
    if (!gemini.configured()) return basic();

    const ids = res.stops.map((s) => s.attractionId).filter((x): x is number => Boolean(x));
    const citations = new CitationRegistry();
    const tips = ids.length
      ? await knowledgeBase.search(`kinh nghiệm tham quan, nên đi lúc nào ${res.stops.map((s) => s.name).join(', ')}`, { k: 4, attractionIds: ids }).catch(() => [])
      : [];
    const block = citations.block(citations.add(tips), 600);
    const brief = (e: CheckResult['original']) => ({
      score: e.score,
      grade: e.gradeLabel,
      order: e.order.map((i) => res.stops[i].name),
      totals: e.totals,
      timeline: e.timeline.map((x) => `${x.from}–${x.to} ${x.kind === 'travel' ? `di chuyển ${x.minutes}' (${x.leg?.summary ?? ''})` : x.kind === 'visit' ? `tham quan ${x.name}` : x.name}`),
      issues: e.issues.map((i) => ({ severity: i.severity, title: i.title, detail: i.detail, suggestion: i.suggestion })),
    });
    const payload = {
      date: `${res.weekday} ${res.date}`,
      sunset: res.sunset,
      lich_trinh_cua_nguoi_dung: brief(res.original),
      phuong_an_de_xuat: res.optimized ? { ...brief(res.optimized), changes: res.improvement?.changes ?? [], dropped: res.dropped } : null,
    };
    try {
      const r = await gemini.generate({
        systemInstruction: { parts: [{ text: `${itineraryReviewPrompt()}\n\n## NGỮ CẢNH TRUY XUẤT (RAG)\n${block || '(không có)'}` }] },
        contents: [{ role: 'user', parts: [{ text: `KẾT QUẢ KIỂM TRA:\n${JSON.stringify(payload)}` }] }],
        tools: [REVIEW_TOOL],
        toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['write_review'] } },
      });
      const a = (r.parts.find((p) => p.functionCall)?.functionCall?.args ?? {}) as Record<string, any>;
      const summary = typeof a.summary === 'string' ? citations.clean(a.summary.trim()) : '';
      if (!summary) return basic();
      const advice = (Array.isArray(a.advice) ? a.advice : [])
        .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 3)
        .slice(0, 5)
        .map((x: string) => citations.clean(x.trim()));
      return { summary, advice, mode: 'ai', model: r.model, sources: citations.cited([summary, ...advice].join(' ')) };
    } catch (e: any) {
      console.warn(`[AI] Nhan xet lich trinh: ${e?.errorCode ?? e?.message} -> nhan xet co ban`);
      return basic();
    }
  },
};
