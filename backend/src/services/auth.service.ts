/** Service: Dang ky / Dang nhap / Ho so (Nguoi 2 - Module Authentication) */
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { userRepository, UserRow } from '../repositories/user.repository';
import { verificationRepository } from '../repositories/verification.repository';
import { notificationService } from './notification.service';
import { AppError } from '../utils/AppError';
import { signToken } from '../middleware/auth.middleware';
import { env } from '../config/env';
import { maskEmail, normalizeVnPhone } from '../utils/phone';
import { firebaseAuth, firebaseEmailEnabled } from './firebaseAuth.service';

/** Ai gui xac minh email: 'local' = backend tu gui ma 6 so qua SMTP, 'firebase' = Firebase gui link xac minh */
export type VerifyProvider = 'local' | 'firebase';

interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  provider?: VerifyProvider;
  /** Firebase: ID token cua tai khoan Firebase tam de hoi trang thai emailVerified */
  fbIdToken?: string;
}

/** Email xac minh do Firebase hay backend tu gui? (null = chua cau hinh) */
function emailProvider(): VerifyProvider | null {
  return firebaseEmailEnabled() ? 'firebase' : notificationService.emailConfigured() ? 'local' : null;
}

const NOT_FOUND_MSG = 'Phiên xác nhận không tồn tại hoặc đã hoàn tất, vui lòng đăng ký lại';

/** Ma 6 so ngau nhien (crypto, khong dung Math.random) */
const newCode = () => String(crypto.randomInt(0, 10 ** env.otp.length)).padStart(env.otp.length, '0');

/** Chi luu hash cua ma trong DB: sha256(id|ma|secret) */
const hashCode = (verificationId: string, code: string) =>
  crypto.createHash('sha256').update(`${verificationId}|${code}|${env.jwt.secret}`).digest('hex');

const sameHash = (a: string, b: string) =>
  a.length === b.length && crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

const SALT_ROUNDS = 10;

function toPublicUser(u: UserRow) {
  return {
    id: u.userId,
    userId: u.userId,
    name: u.fullName,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    emailVerified: Boolean(u.emailVerifiedAt),
    phoneVerified: Boolean(u.phoneVerifiedAt),
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
  };
}

export const authService = {
  /** Backend gui duoc email xac minh khong, bang cach nao (frontend doi chu tren nut / an form) */
  verificationChannels() {
    const provider = emailProvider();
    return {
      email: provider !== null,
      emailProvider: provider,
      ttlMinutes: env.otp.ttlMinutes,
      resendSeconds: env.otp.resendSeconds,
    };
  },

  /**
   * Dang ky - buoc 1: kiem tra thong tin, luu tam (chua tao tai khoan) roi gui xac minh toi EMAIL:
   *   - local:    backend gui ma 6 so qua SMTP
   *   - firebase: Firebase gui email co link xac minh
   * So dien thoai chi duoc kiem tra dinh dang va trung lap, khong xac minh qua SMS.
   */
  async startRegistration(input: { fullName: string; email: string; phone: string; password: string }) {
    const phone = normalizeVnPhone(input.phone);
    if (!phone) throw AppError.badRequest('Số điện thoại không hợp lệ (vd: 0912345678)', 'INVALID_PHONE');
    const email = input.email.trim().toLowerCase();
    if (await userRepository.findByEmail(email)) throw AppError.conflict('Email đã được sử dụng', 'EMAIL_EXISTS');
    if (await userRepository.findByPhone(phone)) throw AppError.conflict('Số điện thoại đã được sử dụng', 'PHONE_EXISTS');

    const provider = emailProvider();
    if (!provider) throw new AppError(503, 'Hệ thống chưa cấu hình gửi email xác minh', 'NOTIFY_NOT_CONFIGURED');

    if ((await verificationRepository.sendsLastHour(email)) >= env.otp.maxSendsPerHour) {
      throw new AppError(429, 'Bạn đã yêu cầu quá nhiều mã, vui lòng thử lại sau 1 giờ', 'TOO_MANY_CODES');
    }

    const payload: RegisterPayload = {
      fullName: input.fullName,
      email,
      phone,
      passwordHash: await bcrypt.hash(input.password, SALT_ROUNDS),
      provider,
    };
    const verificationId = crypto.randomUUID();

    if (provider === 'firebase') {
      const fb = await firebaseAuth.startEmailVerification(email);
      payload.fbIdToken = fb.idToken;
      await verificationRepository.create({
        verificationId,
        purpose: 'REGISTER',
        channel: 'EMAIL',
        destination: email,
        // Khong co ma 6 so: luu 1 gia tri ngau nhien de khong ai doan duoc
        codeHash: crypto.randomBytes(32).toString('hex'),
        payload: JSON.stringify(payload),
        ttlMinutes: env.firebase.ttlMinutes,
      });
      verificationRepository.cleanup().catch(() => undefined);
      return {
        ...this.describe(verificationId, email, 'firebase'),
        ...(fb.alreadyVerified ? { alreadyVerified: true } : {}),
      };
    }

    const code = newCode();
    // Gui truoc, luu sau: gui loi thi khong de lai ban ghi rac
    await notificationService.sendVerificationEmail(email, payload.fullName, code, env.otp.ttlMinutes);
    await verificationRepository.create({
      verificationId,
      purpose: 'REGISTER',
      channel: 'EMAIL',
      destination: email,
      codeHash: hashCode(verificationId, code),
      payload: JSON.stringify(payload),
      ttlMinutes: env.otp.ttlMinutes,
    });
    verificationRepository.cleanup().catch(() => undefined);

    return this.describe(verificationId, email, 'local');
  },

  /** Lay phien dang ky dang cho (chua hoan tat). Phien SMS cu (truoc khi bo SMS) coi nhu khong con. */
  async pending(verificationId: string) {
    const v = await verificationRepository.get(verificationId);
    if (!v || v.purpose !== 'REGISTER' || v.verifiedAt || v.channel !== 'EMAIL') throw AppError.notFound(NOT_FOUND_MSG, 'VERIFICATION_NOT_FOUND');
    const p: RegisterPayload = JSON.parse(v.payload);
    return { v, p };
  },

  /** Dang ky - gui lai ma / email xac minh (sau resendSeconds giay) */
  async resendRegistrationCode(verificationId: string) {
    const { v, p } = await this.pending(verificationId);
    const wait = env.otp.resendSeconds - v.secondsSinceSent;
    if (wait > 0) throw new AppError(429, `Vui lòng đợi ${wait} giây trước khi gửi lại`, 'RESEND_TOO_SOON');
    if ((await verificationRepository.sendsLastHour(v.destination)) >= env.otp.maxSendsPerHour) {
      throw new AppError(429, 'Bạn đã yêu cầu quá nhiều mã, vui lòng thử lại sau 1 giờ', 'TOO_MANY_CODES');
    }

    if (p.provider === 'firebase') {
      p.fbIdToken = await firebaseAuth.resendEmailVerification(p.fbIdToken ?? '', p.email);
      await verificationRepository.renew(verificationId, v.codeHash, env.firebase.ttlMinutes, JSON.stringify(p));
      return this.describe(verificationId, v.destination, 'firebase');
    }

    const code = newCode();
    await notificationService.sendVerificationEmail(v.destination, p.fullName, code, env.otp.ttlMinutes);
    await verificationRepository.renew(verificationId, hashCode(verificationId, code), env.otp.ttlMinutes);
    return this.describe(verificationId, v.destination, 'local');
  },

  /** Dang ky - buoc 2 (ma 6 so do backend gui): nhap ma dung -> TAO TAI KHOAN va dang nhap luon */
  async verifyRegistration(verificationId: string, code: string) {
    const { v, p } = await this.pending(verificationId);
    if (p.provider === 'firebase') {
      throw AppError.badRequest('Phiên này được xác minh bằng Firebase, vui lòng làm theo hướng dẫn trên trang đăng ký', 'WRONG_VERIFY_METHOD');
    }
    if (v.isExpired) throw AppError.badRequest('Mã xác nhận đã hết hạn, vui lòng bấm "Gửi lại mã"', 'CODE_EXPIRED');
    if (v.attempts >= env.otp.maxAttempts) {
      throw new AppError(429, 'Bạn đã nhập sai quá nhiều lần, vui lòng bấm "Gửi lại mã" để nhận mã mới', 'TOO_MANY_ATTEMPTS');
    }
    if (!sameHash(hashCode(verificationId, code.trim()), v.codeHash)) {
      await verificationRepository.incrementAttempts(verificationId);
      const left = env.otp.maxAttempts - v.attempts - 1;
      throw AppError.badRequest(`Mã xác nhận không đúng${left > 0 ? `, còn ${left} lần thử` : ''}`, 'INVALID_CODE');
    }
    return this.createAccount(verificationId, p);
  },

  /**
   * Dang ky qua Firebase: hoi Firebase xem nguoi dung da bam link trong email chua.
   * Da xac minh -> tao tai khoan; chua -> { verified: false } de trang dang ky hoi lai sau vai giay.
   */
  async checkFirebaseEmail(verificationId: string) {
    const { v, p } = await this.pending(verificationId);
    if (p.provider !== 'firebase' || !p.fbIdToken) {
      throw AppError.badRequest('Phiên này không xác minh email bằng Firebase', 'WRONG_VERIFY_METHOD');
    }
    if (v.isExpired) throw AppError.badRequest('Phiên xác nhận đã hết hạn, vui lòng bấm "Gửi lại email"', 'CODE_EXPIRED');
    const r = await firebaseAuth.isEmailVerified(p.fbIdToken, p.email);
    if (!r.verified) return { verified: false as const };
    const result = await this.createAccount(verificationId, p);
    firebaseAuth.deleteAccount(r.idToken).catch(() => undefined);
    return { verified: true as const, ...result };
  },

  /** Tao tai khoan sau khi da xac minh email, danh dau phien da xong, tra token dang nhap */
  async createAccount(verificationId: string, p: RegisterPayload) {
    // Kiem tra lai (co the da co nguoi dang ky trong luc cho xac nhan)
    if (await userRepository.findByEmail(p.email)) throw AppError.conflict('Email đã được sử dụng', 'EMAIL_EXISTS');
    if (await userRepository.findByPhone(p.phone)) throw AppError.conflict('Số điện thoại đã được sử dụng', 'PHONE_EXISTS');

    const now = new Date();
    const userId = await userRepository.create({
      fullName: p.fullName,
      email: p.email,
      phone: p.phone,
      passwordHash: p.passwordHash,
      emailVerifiedAt: now,
      phoneVerifiedAt: null,
    });
    await verificationRepository.markVerified(verificationId);

    const user = (await userRepository.findById(userId))!;
    const token = signToken({ userId, email: user.email, role: user.role, fullName: user.fullName });
    return { token, user: toPublicUser(user) };
  },

  describe(verificationId: string, email: string, provider: VerifyProvider) {
    const ttl = provider === 'firebase' ? env.firebase.ttlMinutes : env.otp.ttlMinutes;
    return {
      verificationId,
      channel: 'EMAIL' as const,
      provider,
      destination: maskEmail(email),
      expiresInSeconds: ttl * 60,
      resendInSeconds: env.otp.resendSeconds,
    };
  },

  /** Dang nhap bang email HOAC so dien thoai */
  async login(identifier: string, password: string) {
    const id = identifier.trim();
    const phone = id.includes('@') ? null : normalizeVnPhone(id);
    const user = id.includes('@') ? await userRepository.findByEmail(id.toLowerCase()) : phone ? await userRepository.findByPhone(phone) : null;
    // Thong bao chung chung de khong lo tai khoan nao ton tai
    // Tai khoan da xoa (an danh hoa): email / SDT da bi xoa nen thuc te khong tim thay; chan them cho chac
    if (!user || user.status === 'DELETED' || !(await bcrypt.compare(password, user.passwordHash).catch(() => false))) {
      throw AppError.unauthorized('Email/số điện thoại hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
    }
    if (user.status === 'LOCKED') {
      throw AppError.forbidden('Tài khoản đã bị khóa, vui lòng liên hệ quản trị viên', 'ACCOUNT_LOCKED');
    }
    const token = signToken({ userId: user.userId, email: user.email, role: user.role, fullName: user.fullName });
    return { token, user: toPublicUser((await userRepository.findById(user.userId))!) };
  },

  async me(userId: number) {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound('Không tìm thấy người dùng', 'USER_NOT_FOUND');
    return toPublicUser(user);
  },

  async updateProfile(userId: number, data: { fullName?: string; phone?: string | null }) {
    if (data.phone) {
      const phone = normalizeVnPhone(data.phone);
      if (!phone) throw AppError.badRequest('Số điện thoại không hợp lệ (vd: 0912345678)', 'INVALID_PHONE');
      const other = await userRepository.findByPhone(phone);
      if (other && other.userId !== userId) throw AppError.conflict('Số điện thoại đã được sử dụng', 'PHONE_EXISTS');
      const current = await userRepository.findById(userId);
      // Doi so khac -> so moi chua duoc xac nhan
      data = { ...data, phone, ...(current?.phone !== phone ? { phoneVerifiedAt: null } : {}) } as any;
    }
    await userRepository.update(userId, data);
    return this.me(userId);
  },

  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const hash = await userRepository.getPasswordHash(userId);
    if (!hash || !(await bcrypt.compare(currentPassword, hash).catch(() => false))) {
      throw AppError.badRequest('Mật khẩu hiện tại không đúng', 'WRONG_PASSWORD');
    }
    await userRepository.update(userId, { passwordHash: await bcrypt.hash(newPassword, SALT_ROUNDS) });
  },

  toPublicUser,
};
