import { Request, Response } from 'express';
import { paymentService } from '../services/payment.service';
import { ok, created } from '../utils/apiResponse';
import { parseId, validate } from '../utils/validators';
import { schemas } from '../validations/schemas';
import { CardInput } from '../utils/card';
import { AppError } from '../utils/AppError';

export const paymentController = {
  methods: async (_req: Request, res: Response) => ok(res, await paymentService.methods()),

  async payByCard(req: Request, res: Response) {
    const { orderId, ...card } = validate<CardInput & { orderId: number }>(req.body, schemas.cardPayment);
    const result = await paymentService.payByCard(req.user!, orderId, card);
    if (result.status === 'SUCCESS') return created(res, result, 'Thanh toán thẻ thành công');
    return ok(res, result, result.message || (result.status === 'PENDING' ? 'Giao dịch đang chờ xử lý' : 'Giao dịch thẻ bị từ chối'));
  },

  /** POST /payments/:id/otp { otp } - xac thuc 3-D Secure cho giao dich the dang cho */
  async verifyOtp(req: Request, res: Response) {
    const otp = String(req.body?.otp ?? '').trim();
    if (!/^\d{4,8}$/.test(otp)) throw AppError.badRequest('Mã OTP gồm 6 chữ số', 'VALIDATION_ERROR', { otp: 'Mã OTP gồm 6 chữ số' });
    const r = await paymentService.verifyCardOtp(req.user!, parseId(req.params.id), otp);
    return ok(res, r, r.message ?? undefined);
  },

  /** POST /payments/:id/cancel - khach huy giao dich the dang cho (OTP / cho ngan hang) */
  cancel: async (req: Request, res: Response) => ok(res, await paymentService.cancelCard(req.user!, parseId(req.params.id)), 'Đã hủy giao dịch'),

  /** POST /payments/:id/sandbox/bank { account } - mo phong chuyen khoan tu tai khoan test (chi khi PAYMENT_SANDBOX bat) */
  async sandboxBank(req: Request, res: Response) {
    const account = String(req.body?.account ?? '').trim();
    if (!account) throw AppError.badRequest('Chọn tài khoản thử nghiệm', 'VALIDATION_ERROR');
    const r = await paymentService.sandboxBankTransfer(req.user!, parseId(req.params.id), account);
    return ok(res, r, r.message);
  },

  async createTransfer(req: Request, res: Response) {
    const { orderId } = validate<{ orderId: number }>(req.body, schemas.bankTransfer);
    return created(res, await paymentService.createTransfer(req.user!, orderId), 'Đã tạo mã QR chuyển khoản');
  },

  getPayment: async (req: Request, res: Response) => ok(res, await paymentService.getPayment(req.user!, parseId(req.params.id))),

  notifyTransferred: async (req: Request, res: Response) =>
    ok(
      res,
      await paymentService.notifyTransferred(req.user!, parseId(req.params.id)),
      'Đã ghi nhận. Vé sẽ được phát hành ngay khi hệ thống xác nhận tiền đã về tài khoản.',
    ),

  /** SePay luon can HTTP 200 + {success:true} khi da nhan */
  async sepayWebhook(req: Request, res: Response) {
    const result = await paymentService.sepayWebhook(req.headers.authorization, req.body);
    return res.status(200).json({ success: true, data: result, message: 'OK' });
  },
};
