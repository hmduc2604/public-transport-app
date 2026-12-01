/**
 * KIEM TRA & TOI UU LICH TRINH
 *   POST /itinerary/parse { text }   -> AI doc lich trinh viet tu do -> danh sach diem co cau truc
 *   POST /itinerary/check { date?, startTime?, start?, stops: [{ place, time?, stayMinutes?, goal?, fixed? }],
 *                           preference?, returnToStart?, optimize?, explain? }
 *        -> cham diem, van de, dong thoi gian, phuong an toi uu, nhan xet AI
 */
import { Request, Response } from 'express';
import { checkItinerary, MAX_STOPS } from '../services/itinerary/itinerary.service';
import { itineraryAi } from '../services/ai/itineraryAi';
import { ok } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { CheckInput, StopInput } from '../services/itinerary/itinerary.types';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

export const itineraryController = {
  async parse(req: Request, res: Response) {
    const text = str(req.body?.text, 1500) ?? '';
    if (text.length < 3) throw AppError.badRequest('Hãy mô tả lịch trình của bạn', 'VALIDATION_ERROR');
    return ok(res, await itineraryAi.parse(text));
  },

  async check(req: Request, res: Response) {
    const b = req.body ?? {};
    if (!Array.isArray(b.stops) || b.stops.length === 0) throw AppError.badRequest('Lịch trình cần ít nhất 1 điểm', 'VALIDATION_ERROR');
    if (b.stops.length > MAX_STOPS) throw AppError.badRequest(`Tối đa ${MAX_STOPS} điểm`, 'VALIDATION_ERROR');
    const stops: StopInput[] = b.stops.map((s: any) => ({
      place: str(s?.place, 200) ?? '',
      time: str(s?.time, 5) || null,
      stayMinutes: s?.stayMinutes === undefined || s?.stayMinutes === null || s?.stayMinutes === '' ? null : Number(s.stayMinutes),
      goal: ['SUNSET', 'SUNRISE', 'MEAL'].includes(s?.goal) ? s.goal : null,
      fixed: Boolean(s?.fixed),
    }));
    const input: CheckInput = {
      date: str(b.date, 10) || null,
      startTime: str(b.startTime, 5) || null,
      start: str(b.start, 200) || null,
      stops,
      preference: b.preference,
      returnToStart: Boolean(b.returnToStart),
      optimize: b.optimize !== false,
      explain: b.explain !== false,
    };
    const result = await checkItinerary(input, req.user?.userId);
    const review = input.explain ? await itineraryAi.review(result) : null;
    return ok(res, { ...result, review });
  },
};
