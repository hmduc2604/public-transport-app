/** /api/v1/geocode/*: tim dia chi that tren ban do OpenStreetMap */
import { Router } from 'express';
import { geocodeController as c } from '../controllers/geocode.controller';
import { asyncHandler as h } from '../utils/asyncHandler';
import { rateLimit } from '../middleware/rateLimit.middleware';

const MIN = 60 * 1000;
/** Moi lan tim co the goi Nominatim + Overpass (dich vu mien phi): 30 lan / 5 phut / IP */
const searchLimit = rateLimit({ windowMs: 5 * MIN, max: 30, message: 'Bạn đã tìm địa chỉ quá nhiều lần.' });
/** Goi y khi dang go chi doc RAM: rong tay hon */
const suggestLimit = rateLimit({ windowMs: 5 * MIN, max: 600, message: 'Bạn đã gõ tìm địa chỉ quá nhiều lần.' });
const reverseLimit = rateLimit({ windowMs: 5 * MIN, max: 60, message: 'Bạn đã chọn điểm trên bản đồ quá nhiều lần.' });

const router = Router();
router.get('/geocode/suggest', suggestLimit, h(c.suggest));
router.get('/geocode/search', searchLimit, h(c.search));
router.get('/geocode/stats', h(c.stats));
router.get('/geocode/reverse', reverseLimit, h(c.reverse));

export default router;
