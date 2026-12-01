/**
 * Service: Thanh toan bang THE NGAN HANG va CHUYEN KHOAN QR (VietQR / Napas 247)
 *
 *  THE : POST /payments/card  -> cong thanh toan MO PHONG (utils/paymentSandbox.ts):
 *        duyet ngay -> SUCCESS + sinh ve | tu choi -> FAILED
 *        | can OTP (3-D Secure) -> PENDING, POST /payments/:id/otp | ngan hang xu ly cham -> PENDING, tu ket thuc khi toi han
 *  QR  : POST /payments/bank-transfer -> Payment PENDING + ma VietQR (so tien + noi dung CK co dinh)
 *        Khach quet QR bang app ngan hang -> bam "Toi da chuyen khoan" -> VAN PENDING
 *        Chi khi tien THUC SU ve tai khoan moi sinh ve:
 *          - admin doi soat sao ke va bam "Xac nhan da nhan tien", hoac
 *          - webhook SePay bao co giao dich tien vao dung noi dung + du so tien
 */
import crypto from 'crypto';
import { paymentRepository, TicketToIssue, TicketBuilder } from '../repositories/payment.repository';
import { orderRepository } from '../repositories/order.repository';
import { AppError } from '../utils/AppError';
import { AuthUser } from '../types/express';
import { buildQrPayload, generateTicketCode, qrToDataUrl } from '../utils/qr';
import { CardInput, validateCard } from '../utils/card';
import {
  cardDecision,
  OTP_MAX_ATTEMPTS,
  PENDING_RESULT,
  PendingCardScenario,
  SANDBOX_OTP,
  SANDBOX_RECEIVER,
  TEST_BANK_ACCOUNTS,
  TEST_CARDS,
  testBankAccount,
} from '../utils/paymentSandbox';
import { BANKS, bankByBin, buildVietQrPayload } from '../utils/vietqr';
import { env } from '../config/env';

const buildTickets: TicketBuilder = (details) => {
  const out: TicketToIssue[] = [];
  for (const d of details) {
    for (let i = 0; i < d.quantity; i++) {
      const ticketCode = generateTicketCode();
      out.push({ ticketTypeId: d.ticketTypeId, ticketCode, qrCode: buildQrPayload(ticketCode), durationMinutes: d.durationMinutes });
    }
  }
  return out;
};

const txnCode = (prefix: string) => `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/** Noi dung CK: HNG<orderId><4 chu cai> - chi chu in hoa + so (moi ngan hang deu giu nguyen) */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // chi chu cai -> tach ro voi ma don
function makeTransferContent(orderId: number) {
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (const b of bytes) suffix += ALPHABET[b % ALPHABET.length];
  return `HNG${orderId}${suffix}`;
}
const CONTENT_RE = /HNG\d+[A-Z]{4}/;

function transferConfigured(s: Awaited<ReturnType<typeof paymentRepository.getSettings>>) {
  return Boolean(s.bankBin && s.accountNo && s.accountName);
}

const sandboxOn = () => env.payment.sandbox;
const fmtVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

/**
 * Giao dich the dang cho da toi han:
 *  - cho ngan hang xu ly (PROCESSING_*) -> co ket qua: duyet (sinh ve) hoac tu choi
 *  - cho OTP ma khach khong nhap -> EXPIRED
 * Chay "luoi" moi khi co nguoi xem trang thai giao dich (giong cach het han ma chuyen khoan).
 */
async function settleDueCards() {
  const due = await paymentRepository.dueCardPayments();
  for (const d of due) {
    const sc = d.scenario as PendingCardScenario | null;
    if (sc === 'PROCESSING_OK' || sc === 'PROCESSING_FAIL') {
      const res = PENDING_RESULT[sc];
      await paymentRepository.finalizeCard({ paymentId: d.paymentId, approved: res.approved, note: res.reason, buildTickets });
    } else {
      await paymentRepository.expireCard(d.paymentId, 'Hết thời gian xác thực OTP, giao dịch đã hủy. Bạn chưa bị trừ tiền.');
    }
  }
}

async function ownPayment(paymentId: number, user: AuthUser) {
  await paymentRepository.expireOverdue();
  await settleDueCards();
  const p = await paymentRepository.getById(paymentId);
  if (!p) throw AppError.notFound('Không tìm thấy giao dịch', 'PAYMENT_NOT_FOUND');
  if (p.userId !== user.userId && user.role !== 'ADMIN') throw AppError.forbidden('Giao dịch không thuộc về bạn', 'PAYMENT_FORBIDDEN');
  return p;
}

/** Du lieu hien thi trang chuyen khoan: thong tin TK nhan + QR + trang thai */
async function transferView(p: any) {
  const settings = await paymentRepository.getSettings();
  const bank = settings.bankBin ? bankByBin(settings.bankBin) : null;
  const view: any = {
    paymentId: p.paymentId,
    orderId: p.orderId,
    paymentMethod: p.paymentMethod,
    status: p.status,
    amount: p.amount,
    transferContent: p.transferContent,
    expiresAt: p.expiresAt,
    secondsLeft: p.secondsLeft,
    customerNotifiedAt: p.customerNotifiedAt,
    paidAt: p.paidAt,
    confirmedBy: p.confirmedBy,
    note: p.note,
    cardBrand: p.cardBrand,
    cardLast4: p.cardLast4,
    bank: null as any,
    qrPayload: null as string | null,
    qrImage: null as string | null,
    ticketIds: [] as number[],
    /** Che do thu nghiem dang bat (hien bang mo phong ngan hang / OTP mau) */
    sandbox: sandboxOn(),
    /** true: tai khoan nhan la tai khoan GIA LAP (chua cau hinh tai khoan that) -> QR khong quet duoc bang app that */
    sandboxReceiver: false,
    /** The dang cho: 'OTP' = can nhap OTP, 'WAIT' = cho ngan hang xu ly */
    nextAction: null as 'OTP' | 'WAIT' | null,
    otpAttemptsLeft: null as number | null,
    otpHint: null as string | null,
  };
  if (p.paymentMethod === 'BANK_TRANSFER' && transferConfigured(settings)) {
    view.bank = {
      bin: settings.bankBin,
      code: bank?.code ?? null,
      name: settings.bankName || bank?.name || settings.bankBin,
      accountNo: settings.accountNo,
      accountName: settings.accountName,
    };
    if (p.status === 'PENDING') {
      view.qrPayload = buildVietQrPayload({
        bin: settings.bankBin!,
        accountNo: settings.accountNo!,
        amount: p.amount,
        content: p.transferContent,
      });
      view.qrImage = await qrToDataUrl(view.qrPayload);
    }
  } else if (p.paymentMethod === 'BANK_TRANSFER' && sandboxOn()) {
    // Chua cau hinh tai khoan that: dung tai khoan gia lap. QR chi chua chuoi thu nghiem (KHONG phai VietQR)
    // -> lo tay quet bang app ngan hang that cung khong chuyen nham tien cho ai.
    view.bank = { ...SANDBOX_RECEIVER };
    view.sandboxReceiver = true;
    if (p.status === 'PENDING') {
      view.qrPayload = `HANOIGO-SANDBOX|${p.transferContent}|${Math.round(p.amount)}`;
      view.qrImage = await qrToDataUrl(view.qrPayload);
    }
  }
  if (p.paymentMethod === 'CARD' && p.status === 'PENDING') {
    const otp = String(p.sandboxScenario ?? '').startsWith('OTP');
    view.nextAction = otp ? 'OTP' : 'WAIT';
    if (otp) {
      view.otpAttemptsLeft = Math.max(0, OTP_MAX_ATTEMPTS - Number(p.otpAttempts ?? 0));
      view.otpHint = sandboxOn() ? `Thẻ thử nghiệm: mã OTP là ${SANDBOX_OTP}` : null;
    }
  }
  if (p.status === 'SUCCESS') {
    const order = await orderRepository.getById(p.orderId);
    view.ticketIds = (order?.tickets ?? []).map((t: any) => t.ticketId);
  }
  return view;
}

export const paymentService = {
  /** Phuong thuc dang mo + danh sach ngan hang (cho form the noi dia / admin) */
  async methods() {
    const s = await paymentRepository.getSettings();
    const configured = transferConfigured(s);
    return {
      card: { enabled: true, simulated: true },
      bankTransfer: {
        enabled: configured || sandboxOn(),
        bankName: configured ? s.bankName || bankByBin(s.bankBin!)?.name : sandboxOn() ? SANDBOX_RECEIVER.name : null,
        expiryMinutes: s.transferExpiryMinutes,
        autoConfirm: Boolean(env.payment.sepayApiKey),
        sandboxReceiver: !configured && sandboxOn(),
      },
      banks: BANKS,
      /** Bang "tai khoan test" (chi khi che do thu nghiem bat) */
      sandbox: sandboxOn()
        ? { enabled: true, otp: SANDBOX_OTP, otpMaxAttempts: OTP_MAX_ATTEMPTS, testCards: TEST_CARDS, testAccounts: TEST_BANK_ACCOUNTS }
        : { enabled: false, otp: null, otpMaxAttempts: OTP_MAX_ATTEMPTS, testCards: [], testAccounts: [] },
    };
  },

  /* ---------------- THE ---------------- */
  async payByCard(user: AuthUser, orderId: number, card: CardInput) {
    const check = validateCard(card);
    if (!check.valid) throw AppError.badRequest('Thông tin thẻ chưa hợp lệ', 'CARD_INVALID', check.errors);
    if (card.cardKind === 'DOMESTIC' && !bankByBin(String(card.bankBin))) {
      throw AppError.badRequest('Ngân hàng phát hành không hợp lệ', 'CARD_INVALID', { bankBin: 'Ngân hàng không hợp lệ' });
    }
    const decision = cardDecision(check.number);

    // Can OTP / ngan hang chua tra ket qua -> giao dich CHO, chua sinh ve
    if ((decision.outcome === 'OTP' || decision.outcome === 'PROCESSING') && decision.scenario) {
      const otp = decision.outcome === 'OTP';
      const pending = await paymentRepository.createPendingCard({
        orderId,
        userId: user.userId,
        cardBrand: check.brand,
        cardLast4: check.last4,
        transactionCode: txnCode('CARD'),
        scenario: decision.scenario,
        seconds: decision.seconds ?? 60,
        note: otp ? 'Chờ xác thực OTP (3-D Secure)' : 'Đang chờ ngân hàng phát hành xác nhận',
      });
      const view = await transferView(await paymentRepository.getById(pending.paymentId));
      return {
        ...view,
        status: 'PENDING' as const,
        message: otp
          ? 'Ngân hàng yêu cầu xác thực OTP để hoàn tất giao dịch.'
          : 'Giao dịch đang được ngân hàng xử lý, vui lòng chờ trong giây lát.',
        declineCode: null,
        order: await orderRepository.getById(orderId),
      };
    }

    const approved = decision.outcome === 'SUCCESS';
    const result = await paymentRepository.payByCard({
      orderId,
      userId: user.userId,
      approved,
      failReason: decision.reason,
      cardBrand: check.brand,
      cardLast4: check.last4,
      transactionCode: txnCode('CARD'),
      buildTickets,
    });
    return {
      paymentId: result.paymentId,
      orderId,
      amount: result.amount,
      status: result.status,
      message: decision.reason ?? null,
      declineCode: decision.code ?? null,
      nextAction: null,
      cardBrand: check.brand,
      cardLast4: check.last4,
      ticketIds: result.ticketIds,
      order: await orderRepository.getById(orderId),
    };
  },

  /** Nhap OTP cho giao dich the dang cho (3-D Secure mo phong): sai toi da 3 lan */
  async verifyCardOtp(user: AuthUser, paymentId: number, otp: string) {
    const p = await ownPayment(paymentId, user);
    if (p.paymentMethod !== 'CARD' || !String(p.sandboxScenario ?? '').startsWith('OTP')) {
      throw AppError.badRequest('Giao dịch này không cần OTP', 'OTP_NOT_REQUIRED');
    }
    if (p.status !== 'PENDING') {
      throw AppError.conflict(p.status === 'EXPIRED' ? 'Đã hết thời gian nhập OTP, vui lòng thanh toán lại' : 'Giao dịch không còn chờ xác thực', 'PAYMENT_NOT_PENDING');
    }
    const code = String(otp ?? '').replace(/\D/g, '');
    if (code !== SANDBOX_OTP) {
      const attempts = (await paymentRepository.recordOtpFailure(paymentId)) ?? OTP_MAX_ATTEMPTS;
      if (attempts >= OTP_MAX_ATTEMPTS) {
        await paymentRepository.finalizeCard({ paymentId, approved: false, note: `Nhập sai OTP ${OTP_MAX_ATTEMPTS} lần, giao dịch bị hủy.`, buildTickets });
        const view = await transferView(await paymentRepository.getById(paymentId));
        return { ...view, message: `Nhập sai OTP ${OTP_MAX_ATTEMPTS} lần, giao dịch bị hủy. Bạn chưa bị trừ tiền.`, otpCorrect: false };
      }
      const view = await transferView(await paymentRepository.getById(paymentId));
      return { ...view, message: `Mã OTP không đúng. Bạn còn ${OTP_MAX_ATTEMPTS - attempts} lần thử.`, otpCorrect: false };
    }
    const res = PENDING_RESULT[p.sandboxScenario as PendingCardScenario] ?? { approved: true };
    await paymentRepository.finalizeCard({ paymentId, approved: res.approved, note: res.reason, buildTickets });
    const view = await transferView(await paymentRepository.getById(paymentId));
    return { ...view, message: view.status === 'SUCCESS' ? 'Xác thực thành công, giao dịch hoàn tất.' : view.note, otpCorrect: true };
  },

  /** Khach huy giao dich the dang cho (dang o buoc OTP / cho ngan hang) */
  async cancelCard(user: AuthUser, paymentId: number) {
    const p = await ownPayment(paymentId, user);
    if (p.paymentMethod !== 'CARD' || p.status !== 'PENDING') throw AppError.conflict('Chỉ hủy được giao dịch thẻ đang chờ', 'PAYMENT_NOT_PENDING');
    await paymentRepository.cancelPendingCard(paymentId, 'Khách đã hủy giao dịch');
    return transferView(await paymentRepository.getById(paymentId));
  },

  /* ---------------- CHUYEN KHOAN QR ---------------- */
  async createTransfer(user: AuthUser, orderId: number) {
    const s = await paymentRepository.getSettings();
    if (!transferConfigured(s) && !sandboxOn()) {
      throw new AppError(503, 'Chuyển khoản chưa được cấu hình tài khoản nhận. Vui lòng thanh toán bằng thẻ.', 'TRANSFER_NOT_CONFIGURED');
    }
    const r = await paymentRepository.createOrReuseTransfer({
      orderId,
      userId: user.userId,
      expiryMinutes: s.transferExpiryMinutes,
      makeContent: () => makeTransferContent(orderId),
    });
    return transferView(await paymentRepository.getById(r.paymentId));
  },

  async getPayment(user: AuthUser, paymentId: number) {
    return transferView(await ownPayment(paymentId, user));
  },

  async notifyTransferred(user: AuthUser, paymentId: number) {
    const p = await ownPayment(paymentId, user);
    if (p.paymentMethod !== 'BANK_TRANSFER') throw AppError.badRequest('Không phải giao dịch chuyển khoản', 'PAYMENT_NOT_TRANSFER');
    if (p.status !== 'PENDING') {
      throw AppError.conflict(
        p.status === 'EXPIRED' ? 'Mã chuyển khoản đã hết hạn, vui lòng tạo mã mới' : 'Giao dịch không còn chờ thanh toán',
        'PAYMENT_NOT_PENDING',
      );
    }
    await paymentRepository.markCustomerNotified(paymentId);
    return transferView(await paymentRepository.getById(paymentId));
  },

  /* ---------------- ADMIN ---------------- */
  async confirmTransfer(admin: AuthUser, paymentId: number, bankReference?: string | null) {
    await paymentRepository.confirmTransfer({
      paymentId,
      confirmedBy: `ADMIN #${admin.userId}`,
      bankReference: bankReference || null,
      transactionCode: txnCode('BANK'),
      buildTickets,
    });
    return paymentRepository.getById(paymentId);
  },

  async rejectTransfer(admin: AuthUser, paymentId: number, note?: string | null) {
    const ok = await paymentRepository.rejectTransfer(paymentId, `ADMIN #${admin.userId}`, note || 'Không nhận được tiền chuyển khoản');
    if (!ok) throw AppError.conflict('Chỉ từ chối được giao dịch chuyển khoản đang chờ', 'PAYMENT_NOT_PENDING');
    return paymentRepository.getById(paymentId);
  },

  async listAll(q: { status?: string; method?: string; search?: string; offset: number; pageSize: number }) {
    await paymentRepository.expireOverdue();
    return paymentRepository.listAll(q);
  },

  getSettings: () => paymentRepository.getSettings(),
  clearSettings: () => paymentRepository.clearSettings(),

  async updateSettings(input: { bankBin: string; accountNo: string; accountName: string; transferExpiryMinutes?: number }) {
    const bank = bankByBin(input.bankBin);
    if (!bank) throw AppError.badRequest('Ngân hàng không hợp lệ', 'VALIDATION_ERROR', { bankBin: 'Chọn ngân hàng trong danh sách' });
    const accountNo = input.accountNo.replace(/\s/g, '');
    if (!/^[0-9A-Za-z]{4,30}$/.test(accountNo)) {
      throw AppError.badRequest('Số tài khoản không hợp lệ', 'VALIDATION_ERROR', { accountNo: 'Chỉ gồm chữ số (4 - 30 ký tự)' });
    }
    return paymentRepository.updateSettings({
      bankBin: bank.bin,
      bankName: bank.name,
      accountNo,
      accountName: input.accountName
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toUpperCase()
        .trim(),
      transferExpiryMinutes: input.transferExpiryMinutes ?? 30,
    });
  },

  /* ---------------- WEBHOOK SePay ---------------- */
  /**
   * SePay goi POST moi khi tai khoan co bien dong. Header: Authorization: Apikey <SEPAY_API_KEY>
   * Khop: tien VAO + noi dung chua HNG... + so tien >= so tien don. Phai tra 200 {success:true}.
   */
  async sepayWebhook(authHeader: string | undefined, body: any) {
    const key = env.payment.sepayApiKey;
    if (!key) throw AppError.forbidden('Webhook SePay chưa được bật (thiếu SEPAY_API_KEY)', 'WEBHOOK_DISABLED');
    const expected = Buffer.from(`Apikey ${key}`);
    const got = Buffer.from(String(authHeader ?? ''));
    if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) {
      throw AppError.unauthorized('Sai API key webhook', 'WEBHOOK_UNAUTHORIZED');
    }
    return applyBankCredit(body, 'SEPAY');
  },

  /* ---------------- MO PHONG NGAN HANG (sandbox) ---------------- */
  /**
   * Khach "chuyen khoan" tu 1 tai khoan test -> sinh thong bao bien dong so du gia lap
   * roi xu ly bang DUNG ham doi soat cua webhook SePay (khop noi dung, so tien, chong trung).
   */
  async sandboxBankTransfer(user: AuthUser, paymentId: number, accountNo: string) {
    if (!sandboxOn()) throw AppError.forbidden('Chế độ thử nghiệm thanh toán đang tắt', 'SANDBOX_DISABLED');
    const p = await ownPayment(paymentId, user);
    if (p.paymentMethod !== 'BANK_TRANSFER') throw AppError.badRequest('Không phải giao dịch chuyển khoản', 'PAYMENT_NOT_TRANSFER');
    const acc = accountNo === 'EXPIRE' ? null : testBankAccount(accountNo);
    if (accountNo !== 'EXPIRE' && !acc) throw AppError.badRequest('Tài khoản thử nghiệm không hợp lệ', 'SANDBOX_ACCOUNT_INVALID');
    if (p.status === 'SUCCESS') throw AppError.conflict('Giao dịch đã được xác nhận', 'PAYMENT_ALREADY_CONFIRMED');
    if (!['PENDING', 'EXPIRED'].includes(p.status)) throw AppError.conflict('Giao dịch không còn chờ thanh toán', 'PAYMENT_NOT_PENDING');

    const events: { step: string; result: unknown }[] = [];
    const credit = async (amount: number, content: string, id: string) => {
      const body = {
        id,
        gateway: 'HanoiGo Sandbox Bank',
        transactionDate: new Date().toISOString(),
        accountNumber: SANDBOX_RECEIVER.accountNo,
        content,
        transferType: 'in',
        transferAmount: amount,
        referenceCode: id,
        description: `${acc?.holder ?? ''} chuyen tien`,
      };
      const result = await applyBankCredit(body, 'SANDBOX');
      events.push({ step: `Ngân hàng báo có ${fmtVnd(amount)}, nội dung "${content}"`, result });
      return result;
    };
    const newId = () => `SBX${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    let message: string;

    switch (acc?.scenario ?? 'LET_EXPIRE') {
      case 'LET_EXPIRE':
        await paymentRepository.forceExpireTransfer(paymentId);
        message = 'Đã cho mã chuyển khoản hết hạn (khách không chuyển tiền). Giao dịch chuyển sang HẾT HẠN, khách cần tạo mã mới.';
        break;
      case 'INSUFFICIENT':
        message = `Ngân hàng của ${acc!.holder} từ chối lệnh chuyển: số dư không đủ. Chưa có tiền chuyển đi nên đơn vẫn chờ thanh toán.`;
        events.push({ step: 'Ngân hàng người gửi từ chối lệnh chuyển (số dư không đủ)', result: { matched: false } });
        break;
      case 'WRONG_CONTENT': {
        const r: any = await credit(p.amount, 'CHUYEN TIEN MUA VE XE', newId());
        message = `Tiền đã về tài khoản nhưng nội dung không có mã đơn nên hệ thống không tự khớp được (${r.reason}). Giao dịch vẫn chờ, quản trị viên cần đối soát sao kê và xác nhận tay.`;
        break;
      }
      case 'PAY_SHORT': {
        const half = Math.max(1000, Math.floor(p.amount / 2 / 1000) * 1000);
        const r: any = await credit(half, p.transferContent, newId());
        message = `Nhận ${fmtVnd(half)} / ${fmtVnd(p.amount)}: ${r.reason}. Vé CHƯA phát hành, giao dịch được ghi chú để đối soát.`;
        break;
      }
      case 'PAY_LATE': {
        await paymentRepository.forceExpireTransfer(paymentId);
        events.push({ step: 'Mã chuyển khoản hết hạn', result: { status: 'EXPIRED' } });
        const r: any = await credit(p.amount, p.transferContent, newId());
        message = r.applied
          ? 'Mã đã hết hạn nhưng tiền về đủ và đúng nội dung khi đơn vẫn chờ thanh toán, nên hệ thống vẫn ghi nhận và phát hành vé.'
          : `Tiền về sau khi mã hết hạn: ${r.reason ?? 'không áp dụng được'}.`;
        break;
      }
      case 'DUPLICATE': {
        const id = newId();
        await credit(p.amount, p.transferContent, id);
        const r2: any = await credit(p.amount, p.transferContent, id);
        message = r2.duplicate
          ? 'Ngân hàng báo cùng 1 giao dịch 2 lần: lần 1 phát hành vé, lần 2 bị nhận diện trùng (cùng mã giao dịch) nên KHÔNG phát hành thêm vé.'
          : 'Đã gửi 2 thông báo.';
        break;
      }
      default: {
        const r: any = await credit(p.amount, p.transferContent, newId());
        message = r.applied ? 'Tiền đã về đủ, đúng nội dung: hệ thống tự xác nhận và phát hành vé.' : `Không áp dụng được: ${r.reason}`;
      }
    }
    const view = await transferView(await paymentRepository.getById(paymentId));
    return { scenario: acc?.scenario ?? 'LET_EXPIRE', account: acc ?? null, message, events, payment: view };
  },
};

/**
 * Doi soat 1 giao dich tien VAO tai khoan nhan (webhook SePay that hoac ngan hang gia lap):
 * khop noi dung HNG..., du so tien, chong xu ly trung (BankReference duy nhat).
 */
async function applyBankCredit(body: any, source: 'SEPAY' | 'SANDBOX') {
  if (body?.transferType !== 'in') return { matched: false, reason: 'Không phải giao dịch tiền vào' };

  const ref = body?.id !== undefined ? `${source}-${body.id}` : null;
  if (ref && (await paymentRepository.findByBankReference(ref))) return { matched: true, duplicate: true };

  const text = `${body?.code ?? ''} ${body?.content ?? ''} ${body?.description ?? ''}`.toUpperCase().replace(/[^A-Z0-9 ]/g, '');
  const m = CONTENT_RE.exec(text);
  if (!m) return { matched: false, reason: 'Không tìm thấy mã đơn trong nội dung' };
  const p = await paymentRepository.findByTransferContent(m[0]);
  if (!p) return { matched: false, reason: 'Không có giao dịch khớp nội dung' };
  if (p.status === 'SUCCESS') return { matched: true, duplicate: true };
  const amount = Number(body?.transferAmount);
  if (!(amount >= p.amount)) {
    // Ghi chu cho admin doi soat (khach co the chuyen bu hoac lien he hoan tien)
    await paymentRepository.addNote(p.paymentId, `Đã nhận ${fmtVnd(amount || 0)} (${source}), còn thiếu ${fmtVnd(p.amount - (amount || 0))}`);
    return { matched: false, reason: 'Số tiền chuyển thiếu' };
  }

  try {
    await paymentRepository.confirmTransfer({
      paymentId: p.paymentId,
      confirmedBy: source,
      bankReference: ref ?? body?.referenceCode ?? null,
      transactionCode: String(body?.referenceCode || txnCode('BANK')),
      buildTickets,
    });
  } catch (err) {
    // Don da huy / da tra bang the: van tra success de SePay khong gui lai; admin xu ly hoan tien
    if (err instanceof AppError && err.statusCode === 409) return { matched: true, applied: false, reason: err.message };
    throw err;
  }
  return { matched: true, applied: true, paymentId: p.paymentId };
}

