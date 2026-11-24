/** Service: Dang ky / Dang nhap / Ho so (Nguoi 2 - Module Authentication) */
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { userRepository, UserRow } from '../repositories/user.repository';
import { verificationRepository } from '../repositories/verification.repository';
import { notificationService } from './notification.service';
import { AppError } from '../utils/AppError';
import { signToken } from '../middleware/auth.middleware';
import { env } from '../config/env';
import { maskEmail, maskPhone, normalizeVnPhone, toE164 } from '../utils/phone';
import { firebaseAuth, firebaseEmailEnabled, firebaseSmsEnabled, firebaseWebConfig } from './firebaseAuth.service';

export type VerifyChannel = 'EMAIL' | 'SMS';

/** Ai gui ma: 'local' = backend tu gui (SMTP / nha mang SMS), 'firebase' = Firebase Authentication */
export type VerifyProvider = 'local' | 'firebase';

interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  provider?: VerifyProvider;
  /** Firebase + EMAIL: ID token cua tai khoan Firebase tam de hoi trang thai emailVerified */
  fbIdToken?: string;
  /** Firebase + SMS: so dien thoai dang E.164 (+84...) ma Firebase phai xac minh */
  target?: string;
}

/** Kenh nay dung Firebase hay backend tu gui? (null = chua cau hinh) */
function providerOf(channel: VerifyChannel): VerifyProvider | null {
  if (channel === 'EMAIL') return firebaseEmailEnabled() ? 'firebase' : notificationService.emailConfigured() ? 'local' : null;
  return firebaseSmsEnabled() ? 'firebase' : notificationService.smsConfigured() ? 'local' : null;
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
  /** Cac kenh nhan ma dang dung duoc (frontend an/hien lua chon) */
  verificationChannels() {
    const emailProvider = providerOf('EMAIL');
    const smsProvider = providerOf('SMS');
    return {
      email: emailProvider !== null,
      sms: smsProvider !== null,
      emailProvider,
      smsProvider,
      /** Trinh duyet can web config de goi Firebase SDK gui SMS */
      firebase: smsProvider === 'firebase' ? firebaseWebConfig() : null,
      ttlMinutes: env.otp.ttlMinutes,
      resendSeconds: env.otp.resendSeconds,
    };
  },

  /**
   * Dang ky - buoc 1: kiem tra thong tin, luu tam (chua tao tai khoan) roi gui ma / link xac nhan:
   *   - local + EMAIL/SMS: backend gui ma 6 so (SMTP / nha mang SMS)
   *   - firebase + EMAIL: Firebase gui email co link xac minh
   *   - firebase + SMS:   trinh duyet goi Firebase SDK gui ma SMS (backend chi luu phien cho)
   */
  async startRegistration(input: { fullName: string; email: string; phone: string; password: string; channel: VerifyChannel }) {
    const phone = normalizeVnPhone(input.phone);
    if (!phone) throw AppError.badRequest('Số điện thoại không hợp lệ (vd: 0912345678)', 'INVALID_PHONE');
    const email = input.email.trim().toLowerCase();
    if (await userRepository.findByEmail(email)) throw AppError.conflict('Email đã được sử dụng', 'EMAIL_EXISTS');
    if (await userRepository.findByPhone(phone)) throw AppError.conflict('Số điện thoại đã được sử dụng', 'PHONE_EXISTS');

    const provider = providerOf(input.channel);
    if (!provider) {
      throw new AppError(503, `Hệ thống chưa cấu hình gửi ${input.channel === 'EMAIL' ? 'email' : 'SMS'}`, 'NOTIFY_NOT_CONFIGURED');
    }

    const destination = input.channel === 'EMAIL' ? email : phone;
    if ((await verificationRepository.sendsLastHour(destination)) >= env.otp.maxSendsPerHour) {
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
      let alreadyVerified = false;
      if (input.channel === 'EMAIL') {
        const fb = await firebaseAuth.startEmailVerification(email);
        payload.fbIdToken = fb.idToken;
        alreadyVerified = fb.alreadyVerified;
      } else {
        payload.target = toE164(phone);
      }
      await verificationRepository.create({
        verificationId,
        purpose: 'REGISTER',
        channel: input.channel,
        destination,
        // Khong co ma 6 so: luu 1 gia tri ngau nhien de khong ai doan duoc
        codeHash: crypto.randomBytes(32).toString('hex'),
        payload: JSON.stringify(payload),
        ttlMinutes: env.firebase.ttlMinutes,
      });
      verificationRepository.cleanup().catch(() => undefined);
      return {
        ...this.describe(verificationId, input.channel, destination, 'firebase'),
        ...(payload.target ? { target: payload.target } : {}),
        ...(alreadyVerified ? { alreadyVerified } : {}),
      };
    }

    const code = newCode();
    // Gui truoc, luu sau: gui loi thi khong de lai ban ghi rac
    await this.deliver(input.channel, destination, payload.fullName, code);
    await verificationRepository.create({
      verificationId,
      purpose: 'REGISTER',
      channel: input.channel,
      destination,
      codeHash: hashCode(verificationId, code),
      payload: JSON.stringify(payload),
      ttlMinutes: env.otp.ttlMinutes,
    });
    verificationRepository.cleanup().catch(() => undefined);

    return this.describe(verificationId, input.channel, destination, 'local');
  },

  /** Lay phien dang ky dang cho (chua hoan tat) */
  async pending(verificationId: string) {
    const v = await verificationRepository.get(verificationId);
    if (!v || v.purpose !== 'REGISTER' || v.verifiedAt) throw AppError.notFound(NOT_FOUND_MSG, 'VERIFICATION_NOT_FOUND');
    const p: RegisterPayload = JSON.parse(v.payload);
    return { v, p };
  },

  /** Dang ky - gui lai ma / email xac minh (sau resendSeconds giay) */
  async resendRegistrationCode(verificationId: string) {
    const { v, p } = await this.pending(verificationId);
    if (p.provider === 'firebase' && v.channel === 'SMS') {
      throw AppError.badRequest('Mã SMS của Firebase được gửi lại ngay trên trang đăng ký', 'WRONG_VERIFY_METHOD');
    }
    const wait = env.otp.resendSeconds - v.secondsSinceSent;
    if (wait > 0) throw new AppError(429, `Vui lòng đợi ${wait} giây trước khi gửi lại`, 'RESEND_TOO_SOON');
    if ((await verificationRepository.sendsLastHour(v.destination)) >= env.otp.maxSendsPerHour) {
      throw new AppError(429, 'Bạn đã yêu cầu quá nhiều mã, vui lòng thử lại sau 1 giờ', 'TOO_MANY_CODES');
    }

    if (p.provider === 'firebase') {
      p.fbIdToken = await firebaseAuth.resendEmailVerification(p.fbIdToken ?? '', p.email);
      await verificationRepository.renew(verificationId, v.codeHash, env.firebase.ttlMinutes, JSON.stringify(p));
      return this.describe(verificationId, v.channel, v.destination, 'firebase');
    }

    const code = newCode();
    await this.deliver(v.channel, v.destination, p.fullName, code);
    await verificationRepository.renew(verificationId, hashCode(verificationId, code), env.otp.ttlMinutes);
    return this.describe(verificationId, v.channel, v.destination, 'local');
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
    return this.createAccount(verificationId, v.channel, p);
  },

  /**
   * Dang ky qua Firebase + EMAIL: hoi Firebase xem nguoi dung da bam link trong email chua.
   * Da xac minh -> tao tai khoan; chua -> { verified: false } de trang dang ky hoi lai sau vai giay.
   */
  async checkFirebaseEmail(verificationId: string) {
    const { v, p } = await this.pending(verificationId);
    if (p.provider !== 'firebase' || v.channel !== 'EMAIL' || !p.fbIdToken) {
      throw AppError.badRequest('Phiên này không xác minh email bằng Firebase', 'WRONG_VERIFY_METHOD');
    }
    if (v.isExpired) throw AppError.badRequest('Phiên xác nhận đã hết hạn, vui lòng bấm "Gửi lại email"', 'CODE_EXPIRED');
    const r = await firebaseAuth.isEmailVerified(p.fbIdToken, p.email);
    if (!r.verified) return { verified: false as const };
    const result = await this.createAccount(verificationId, 'EMAIL', p);
    firebaseAuth.deleteAccount(r.idToken).catch(() => undefined);
    return { verified: true as const, ...result };
  },

  /** Dang ky qua Firebase + SMS: trinh duyet da nhap dung ma, gui ID token Firebase len de doi chieu so dien thoai */
  async completeFirebaseSms(verificationId: string, idToken: string) {
    const { v, p } = await this.pending(verificationId);
    if (p.provider !== 'firebase' || v.channel !== 'SMS' || !p.target) {
      throw AppError.badRequest('Phiên này không xác minh SMS bằng Firebase', 'WRONG_VERIFY_METHOD');
    }
    if (v.isExpired) throw AppError.badRequest('Phiên xác nhận đã hết hạn, vui lòng đăng ký lại', 'CODE_EXPIRED');
    const phone = await firebaseAuth.verifiedPhone(idToken);
    if (phone !== p.target) {
      throw AppError.badRequest('Số điện thoại vừa xác minh không khớp với số đã nhập khi đăng ký', 'PHONE_MISMATCH');
    }
    const result = await this.createAccount(verificationId, 'SMS', p);
    firebaseAuth.deleteAccount(idToken).catch(() => undefined);
    return result;
  },

  /** Tao tai khoan sau khi da xac minh email / SMS, danh dau phien da xong, tra token dang nhap */
  async createAccount(verificationId: string, channel: VerifyChannel, p: RegisterPayload) {
    // Kiem tra lai (co the da co nguoi dang ky trong luc cho xac nhan)
    if (await userRepository.findByEmail(p.email)) throw AppError.conflict('Email đã được sử dụng', 'EMAIL_EXISTS');
    if (await userRepository.findByPhone(p.phone)) throw AppError.conflict('Số điện thoại đã được sử dụng', 'PHONE_EXISTS');

    const now = new Date();
    const userId = await userRepository.create({
      fullName: p.fullName,
      email: p.email,
      phone: p.phone,
      passwordHash: p.passwordHash,
      emailVerifiedAt: channel === 'EMAIL' ? now : null,
      phoneVerifiedAt: channel === 'SMS' ? now : null,
    });
    await verificationRepository.markVerified(verificationId);

    const user = (await userRepository.findById(userId))!;
    const token = signToken({ userId, email: user.email, role: user.role, fullName: user.fullName });
    return { token, user: toPublicUser(user) };
  },

  async deliver(channel: VerifyChannel, destination: string, fullName: string, code: string) {
    if (channel === 'EMAIL') await notificationService.sendVerificationEmail(destination, fullName, code, env.otp.ttlMinutes);
    else await notificationService.sendVerificationSms(destination, code, env.otp.ttlMinutes);
  },

  describe(verificationId: string, channel: VerifyChannel, destination: string, provider: VerifyProvider) {
    const ttl = provider === 'firebase' ? env.firebase.ttlMinutes : env.otp.ttlMinutes;
    return {
      verificationId,
      channel,
      provider,
      destination: channel === 'EMAIL' ? maskEmail(destination) : maskPhone(destination),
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
    if (!user || !(await bcrypt.compare(password, user.passwordHash).catch(() => false))) {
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
