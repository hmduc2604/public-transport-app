/** Kiem tra & toi uu lich trinh - khong bat buoc dang nhap (dang nhap -> tinh ca ve thang khi tinh gia) */
import { Router } from 'express';
import { itineraryController as c } from '../controllers/itinerary.controller';
import { optionalAuth } from '../middleware/auth.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { asyncHandler as h } from '../utils/asyncHandler';

const router = Router();

/** Moi lan kiem tra goi tim duong nhieu lan + Gemini -> gioi han 30 lan / 10 phut */
const limit = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'Bạn kiểm tra lịch trình quá nhiều lần.',
  errorCode: 'ITINERARY_TOO_MANY_REQUESTS',
  key: (req) => `itin:${req.user?.userId ?? req.ip}`,
});

router.post('/itinerary/parse', optionalAuth, limit, h(c.parse));
router.post('/itinerary/check', optionalAuth, limit, h(c.check));

export default router;
