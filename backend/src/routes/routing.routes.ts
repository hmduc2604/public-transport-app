/**
 * Tim duong - BAT BUOC dang nhap (use case "Tim lo trinh" chi danh cho nguoi dung da dang nhap).
 * Co token -> biet userId de tinh ve thang con han va luu lich su chuyen di.
 * Khach (chua dang nhap) van xem duoc ban do mang luoi, tram, tuyen qua /stations, /routes.
 */
import { Router } from 'express';
import { routingController as c } from '../controllers/routing.controller';
import { authenticate } from '../middleware/auth.middleware';
import { asyncHandler as h } from '../utils/asyncHandler';

const router = Router();

router.post('/routing/search', authenticate, h(c.search));
router.post('/routing/find', authenticate, h(c.search)); // ten cu trong tai lieu v2
router.get('/routing/network', h(c.networkInfo));

export default router;
