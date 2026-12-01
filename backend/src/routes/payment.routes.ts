/**
 * Thanh toan: THE NGAN HANG (mo phong) + CHUYEN KHOAN QR (VietQR)
 *   GET  /payments/methods
 *   POST /payments/card            { orderId, cardKind, cardNumber, cardHolder, expiry, cvv?, bankBin? }
 *   POST /payments/bank-transfer   { orderId }      -> Payment PENDING + QR
 *   GET  /payments/:id                              -> trang thai (frontend hoi dinh ky)
 *   POST /payments/:id/transferred                  -> khach bao da chuyen (van PENDING)
 *   POST /payments/webhooks/sepay                   -> SePay bao tien ve (Authorization: Apikey ...)
 *   POST /payments/:id/otp       { otp }            -> xac thuc OTP (3-D Secure) cho the dang cho
 *   POST /payments/:id/cancel                       -> huy giao dich the dang cho
 *   POST /payments/:id/sandbox/bank { account }     -> (che do thu nghiem) mo phong chuyen khoan tu tai khoan test
 */
import { Router } from 'express';
import { paymentController as c } from '../controllers/payment.controller';
import { authenticate } from '../middleware/auth.middleware';
import { asyncHandler as h } from '../utils/asyncHandler';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

/** Chong do OTP: toi da 20 lan nhap / 10 phut / tai khoan */
const otpLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: 'Bạn nhập OTP quá nhiều lần.',
  errorCode: 'OTP_TOO_MANY_REQUESTS',
  key: (req) => `otp:${req.user?.userId ?? req.ip}`,
});

router.get('/payments/methods', h(c.methods));
router.post('/payments/webhooks/sepay', h(c.sepayWebhook));
router.post('/payments/card', authenticate, h(c.payByCard));
router.post('/payments/bank-transfer', authenticate, h(c.createTransfer));
router.get('/payments/:id', authenticate, h(c.getPayment));
router.post('/payments/:id/transferred', authenticate, h(c.notifyTransferred));
router.post('/payments/:id/otp', authenticate, otpLimit, h(c.verifyOtp));
router.post('/payments/:id/cancel', authenticate, h(c.cancel));
router.post('/payments/:id/sandbox/bank', authenticate, h(c.sandboxBank));

export default router;
