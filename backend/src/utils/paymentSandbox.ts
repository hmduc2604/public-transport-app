/**
 * CHE DO THU NGHIEM THANH TOAN (sandbox)
 *
 * Cong the va ngan hang deu la MO PHONG (khong ket noi ngan hang that). Bang duoi day la "tai khoan test":
 * moi so the / so tai khoan cho ra 1 trang thai thanh toan co dinh -> demo va kiem thu du moi tinh huong:
 *
 *   THE   : thanh cong ngay | can OTP (3-D Secure) | cho ngan hang xu ly roi thanh cong / that bai
 *           | bi tu choi (so du, the het han, sai CVV, mat cap, loi cong, vuot han muc, chua dang ky online)
 *   CHUYEN KHOAN QR: chuyen du | chuyen thieu | sai noi dung | so du khong du | chuyen tre sau khi het han
 *           | ngan hang bao trung 2 lan | de ma het han
 *
 * Giao dich mo phong di qua DUNG luong xu ly that (khoa don, sinh ve, webhook doi soat) -> ket qua tin cay.
 */

export type CardOutcome = 'SUCCESS' | 'OTP' | 'PROCESSING' | 'DECLINED';

/** Kich ban luu tren Payment PENDING (cot SandboxScenario) de biet buoc tiep theo */
export type PendingCardScenario = 'OTP_OK' | 'OTP_DECLINE' | 'PROCESSING_OK' | 'PROCESSING_FAIL';

export interface CardDecision {
  outcome: CardOutcome;
  /** Ma loi kieu cong thanh toan (card_declined, insufficient_funds...) */
  code?: string;
  reason?: string;
  scenario?: PendingCardScenario;
  /** PROCESSING: so giay cho ngan hang tra ket qua; OTP: han nhap OTP */
  seconds?: number;
}

export interface TestCard {
  number: string;
  kind: 'INTERNATIONAL' | 'DOMESTIC';
  brand: string;
  outcome: CardOutcome;
  label: string;
  detail: string;
}

/** Ma OTP cua moi the test can xac thuc */
export const SANDBOX_OTP = '123456';
export const OTP_MAX_ATTEMPTS = 3;
export const OTP_SECONDS = 300;
export const PROCESSING_SECONDS = 15;

const DECLINES: Record<string, { code: string; reason: string }> = {
  GENERIC: { code: 'card_declined', reason: 'Ngân hàng từ chối giao dịch. Vui lòng dùng thẻ khác.' },
  FUNDS: { code: 'insufficient_funds', reason: 'Số dư tài khoản không đủ để thanh toán.' },
  EXPIRED: { code: 'expired_card', reason: 'Ngân hàng báo thẻ đã hết hạn sử dụng.' },
  CVV: { code: 'incorrect_cvc', reason: 'Mã bảo mật CVV không đúng.' },
  STOLEN: { code: 'stolen_card', reason: 'Thẻ đã bị báo mất cắp, giao dịch bị chặn. Vui lòng liên hệ ngân hàng phát hành.' },
  GATEWAY: { code: 'processing_error', reason: 'Cổng thanh toán gặp lỗi khi xử lý. Bạn chưa bị trừ tiền, vui lòng thử lại sau ít phút.' },
  ONLINE: { code: 'not_enrolled', reason: 'Thẻ chưa đăng ký dịch vụ thanh toán trực tuyến (Internet Banking). Hãy đăng ký với ngân hàng rồi thử lại.' },
  LIMIT: { code: 'limit_exceeded', reason: 'Giao dịch vượt hạn mức thanh toán trong ngày của thẻ.' },
  TIMEOUT: { code: 'issuer_timeout', reason: 'Ngân hàng phát hành không phản hồi kịp, giao dịch đã bị hủy. Bạn chưa bị trừ tiền.' },
};

/** Ket qua cuoi cua giao dich dang cho (sau OTP / sau khi ngan hang xu ly) */
export const PENDING_RESULT: Record<PendingCardScenario, { approved: boolean; reason?: string }> = {
  OTP_OK: { approved: true },
  OTP_DECLINE: { approved: false, reason: DECLINES.FUNDS.reason },
  PROCESSING_OK: { approved: true },
  PROCESSING_FAIL: { approved: false, reason: DECLINES.TIMEOUT.reason },
};

type Row = [string, TestCard['kind'], string, CardDecision, string, string];

const ROWS: Row[] = [
  ['4242424242424242', 'INTERNATIONAL', 'VISA', { outcome: 'SUCCESS' }, 'Thành công ngay', 'Ngân hàng duyệt ngay, vé phát hành.'],
  ['5555555555554444', 'INTERNATIONAL', 'MASTERCARD', { outcome: 'SUCCESS' }, 'Thành công ngay', 'Mastercard được duyệt ngay.'],
  ['4000000000003220', 'INTERNATIONAL', 'VISA', { outcome: 'OTP', scenario: 'OTP_OK', seconds: OTP_SECONDS }, 'Cần OTP → thành công', `Xác thực 3-D Secure: nhập OTP ${SANDBOX_OTP} để hoàn tất, sai 3 lần bị hủy.`],
  ['4000002760003184', 'INTERNATIONAL', 'VISA', { outcome: 'OTP', scenario: 'OTP_DECLINE', seconds: OTP_SECONDS }, 'Cần OTP → bị từ chối', 'Nhập đúng OTP nhưng ngân hàng báo số dư không đủ.'],
  ['4000000000000077', 'INTERNATIONAL', 'VISA', { outcome: 'PROCESSING', scenario: 'PROCESSING_OK', seconds: PROCESSING_SECONDS }, 'Chờ xử lý → thành công', `Giao dịch ở trạng thái chờ ~${PROCESSING_SECONDS} giây rồi được duyệt.`],
  ['4000000000000341', 'INTERNATIONAL', 'VISA', { outcome: 'PROCESSING', scenario: 'PROCESSING_FAIL', seconds: PROCESSING_SECONDS }, 'Chờ xử lý → thất bại', `Chờ ~${PROCESSING_SECONDS} giây, ngân hàng không phản hồi nên giao dịch bị hủy.`],
  ['4000000000000002', 'INTERNATIONAL', 'VISA', { outcome: 'DECLINED', ...DECLINES.GENERIC }, 'Bị từ chối', 'Ngân hàng từ chối không nêu lý do.'],
  ['4000000000009995', 'INTERNATIONAL', 'VISA', { outcome: 'DECLINED', ...DECLINES.FUNDS }, 'Không đủ số dư', 'Tài khoản không đủ tiền.'],
  ['4000000000000069', 'INTERNATIONAL', 'VISA', { outcome: 'DECLINED', ...DECLINES.EXPIRED }, 'Thẻ hết hạn', 'Ngân hàng báo thẻ hết hạn (dù ngày nhập còn hạn).'],
  ['4000000000000127', 'INTERNATIONAL', 'VISA', { outcome: 'DECLINED', ...DECLINES.CVV }, 'Sai CVV', 'Ngân hàng báo sai mã CVV.'],
  ['4000000000009979', 'INTERNATIONAL', 'VISA', { outcome: 'DECLINED', ...DECLINES.STOLEN }, 'Thẻ bị báo mất', 'Giao dịch bị chặn vì thẻ bị báo mất cắp.'],
  ['4000000000000119', 'INTERNATIONAL', 'VISA', { outcome: 'DECLINED', ...DECLINES.GATEWAY }, 'Lỗi cổng thanh toán', 'Lỗi tạm thời, có thể thử lại.'],
  ['9704000000000018', 'DOMESTIC', 'NAPAS', { outcome: 'SUCCESS' }, 'Thành công ngay', 'Thẻ ATM nội địa được duyệt ngay.'],
  ['9704000000000026', 'DOMESTIC', 'NAPAS', { outcome: 'OTP', scenario: 'OTP_OK', seconds: OTP_SECONDS }, 'Cần OTP SMS → thành công', `OTP gửi qua SMS (thử nghiệm: ${SANDBOX_OTP}).`],
  ['9704000000000002', 'DOMESTIC', 'NAPAS', { outcome: 'DECLINED', ...DECLINES.GENERIC }, 'Bị từ chối', 'Ngân hàng từ chối giao dịch.'],
  ['9704000000000034', 'DOMESTIC', 'NAPAS', { outcome: 'DECLINED', ...DECLINES.ONLINE }, 'Chưa đăng ký online', 'Thẻ chưa bật thanh toán trực tuyến.'],
  ['9704000000000042', 'DOMESTIC', 'NAPAS', { outcome: 'DECLINED', ...DECLINES.LIMIT }, 'Vượt hạn mức', 'Vượt hạn mức giao dịch trong ngày.'],
];

export const TEST_CARDS: TestCard[] = ROWS.map(([number, kind, brand, d, label, detail]) => ({ number, kind, brand, outcome: d.outcome, label, detail }));
const BY_NUMBER = new Map(ROWS.map(([n, , , d]) => [n, d]));

/**
 * Quyet dinh cua cong the mo phong cho 1 so the (da chuan hoa chi con chu so).
 * The khong nam trong bang test -> duyet (giu cach hoat dong cu cua cong mo phong).
 * The NAPAS bat ky ket thuc 0002 -> tu choi (tuong thich du lieu cu).
 */
export function cardDecision(num: string): CardDecision {
  const hit = BY_NUMBER.get(num);
  if (hit) return hit;
  if (num.startsWith('9704') && num.endsWith('0002')) return { outcome: 'DECLINED', ...DECLINES.GENERIC };
  return { outcome: 'SUCCESS' };
}

/* ============================== CHUYEN KHOAN ============================== */
export type BankScenario = 'PAY_FULL' | 'PAY_SHORT' | 'WRONG_CONTENT' | 'INSUFFICIENT' | 'PAY_LATE' | 'DUPLICATE' | 'LET_EXPIRE';

export interface TestBankAccount {
  accountNo: string;
  holder: string;
  scenario: BankScenario;
  label: string;
  detail: string;
}

export const TEST_BANK_ACCOUNTS: TestBankAccount[] = [
  { accountNo: '000100010001', holder: 'NGUYEN VAN AN', scenario: 'PAY_FULL', label: 'Chuyển đúng và đủ', detail: 'Đúng số tiền, đúng nội dung → hệ thống tự xác nhận, vé phát hành.' },
  { accountNo: '000100010002', holder: 'TRAN THI BINH', scenario: 'PAY_SHORT', label: 'Chuyển thiếu tiền', detail: 'Chỉ chuyển một nửa → đơn vẫn chờ, ghi chú số tiền thiếu để đối soát.' },
  { accountNo: '000100010003', holder: 'LE VAN CUONG', scenario: 'WRONG_CONTENT', label: 'Ghi sai nội dung', detail: 'Không có mã đơn trong nội dung → hệ thống không khớp được, admin đối soát tay.' },
  { accountNo: '000100010004', holder: 'PHAM THI DUNG', scenario: 'INSUFFICIENT', label: 'Không đủ số dư', detail: 'Ngân hàng người gửi từ chối, chưa có tiền chuyển đi → đơn vẫn chờ.' },
  { accountNo: '000100010005', holder: 'HOANG VAN EM', scenario: 'PAY_LATE', label: 'Chuyển sau khi mã hết hạn', detail: 'Mã QR hết hạn rồi tiền mới về → vẫn ghi nhận vì đơn còn chờ thanh toán.' },
  { accountNo: '000100010006', holder: 'VU THI GIANG', scenario: 'DUPLICATE', label: 'Ngân hàng báo trùng 2 lần', detail: 'Cùng 1 giao dịch được báo 2 lần → vé chỉ phát hành 1 lần (chống trùng).' },
];

/** Tai khoan nhan tien gia lap khi chua cau hinh tai khoan that (chi dung trong sandbox) */
export const SANDBOX_RECEIVER = {
  bin: '000000',
  code: 'SANDBOX',
  name: 'Ngân hàng thử nghiệm HanoiGo (Sandbox)',
  accountNo: '000123456789',
  accountName: 'HANOIGO SANDBOX',
};

export const testBankAccount = (accountNo: string) => TEST_BANK_ACCOUNTS.find((a) => a.accountNo === String(accountNo ?? '').replace(/\s/g, ''));
