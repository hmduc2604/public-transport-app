/** Tim dia chi that tren ban do (OpenStreetMap): go "20 Thụy Khuê" / bam len ban do -> ten dia chi */
import { Request, Response } from 'express';
import { geocodingService } from '../services/geocoding.service';
import { ok } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { optionalNumber, optionalString } from '../utils/validators';
import { isValidLatLng } from '../utils/geo';

export const geocodeController = {
  /** GET /geocode/search?q=20 Thụy Khuê */
  async search(req: Request, res: Response) {
    const q = (optionalString(req.query.q) ?? '').trim();
    if (q.length < 2 || q.length > 200) throw AppError.badRequest('Nhập địa chỉ từ 2 đến 200 ký tự', 'VALIDATION_ERROR');
    if (!geocodingService.enabled()) throw new AppError(503, 'Tìm địa chỉ đang tắt (GEOCODER=off)', 'GEOCODER_DISABLED');
    const list = await geocodingService.searchAddress(q, 5);
    return ok(res, list, list.length ? `Tìm thấy ${list.length} địa chỉ` : 'Không tìm thấy địa chỉ này trên bản đồ');
  },

  /** GET /geocode/suggest?q=20 Thụy Kh: goi y so nha khi dang go (chi muc trong RAM, khong goi dich vu ngoai) */
  async suggest(req: Request, res: Response) {
    const q = (optionalString(req.query.q) ?? '').trim();
    return ok(res, q.length >= 3 ? geocodingService.suggest(q, 6) : []);
  },

  /** GET /geocode/stats: so so nha OSM dang nap, ngay tai du lieu */
  async stats(_req: Request, res: Response) {
    return ok(res, geocodingService.stats());
  },

  /** GET /geocode/reverse?lat=21.0411&lng=105.8281 */
  async reverse(req: Request, res: Response) {
    const lat = optionalNumber(req.query.lat);
    const lng = optionalNumber(req.query.lng);
    if (!isValidLatLng(lat, lng)) throw AppError.badRequest('Cần lat và lng hợp lệ', 'INVALID_LOCATION');
    return ok(res, await geocodingService.reverse(lat!, lng!));
  },
};
