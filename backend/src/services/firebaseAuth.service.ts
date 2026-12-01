/**
 * Firebase Authentication qua REST API (Identity Toolkit), chi can Web API key cua du an Firebase.
 *
 *  - EMAIL: backend tao 1 tai khoan Firebase tam cho email do (mat khau do backend tu sinh, nguoi dung khong can biet),
 *    nho Firebase gui EMAIL XAC MINH (mau thu cua Firebase), roi hoi lai truong emailVerified.
 *  - SMS:   trinh duyet dung Firebase JS SDK (reCAPTCHA + signInWithPhoneNumber) de Firebase gui ma SMS.
 *    Nhap dung ma -> trinh duyet co ID token -> backend goi accounts:lookup de lay so dien thoai Firebase da xac minh.
 *
 * Tai lieu: https://firebase.google.com/docs/auth/web/start ; REST: https://firebase.google.com/docs/reference/rest/auth
 */
import crypto from 'crypto';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

const BASE = 'https://identitytoolkit.googleapis.com/v1';
const TIMEOUT_MS = 10_000;

export const firebaseConfigured = () => Boolean(env.firebase.apiKey && env.firebase.projectId);
export const firebaseEmailEnabled = () => firebaseConfigured() && env.firebase.email;
export const firebaseSmsEnabled = () => firebaseConfigured() && env.firebase.sms;

/** Cau hinh web cua Firebase (cong khai - Firebase cho phep de trong ma nguon trinh duyet) */
export function firebaseWebConfig() {
  const { apiKey, projectId, appId, authDomain } = env.firebase;
  return { apiKey, projectId, authDomain: authDomain || `${projectId}.firebaseapp.com`, ...(appId ? { appId } : {}) };
}

/** Loi Firebase tra ve dang "MA_LOI : mo ta" */
class FirebaseRestError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

/** Doi ma loi Firebase -> AppError tieng Viet */
function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const code = e instanceof FirebaseRestError ? e.code : 'UNKNOWN';
  switch (code) {
    case 'OPERATION_NOT_ALLOWED':
    case 'ADMIN_ONLY_OPERATION':
      return new AppError(503, 'Firebase chưa bật phương thức đăng nhập cần dùng (Email/Password hoặc Phone) trong Firebase Console', 'FIREBASE_PROVIDER_DISABLED');
    case 'API_KEY_INVALID':
      return new AppError(503, 'FIREBASE_API_KEY không đúng, vui lòng kiểm tra lại cấu hình backend', 'FIREBASE_NOT_CONFIGURED');
    case 'TOO_MANY_ATTEMPTS_TRY_LATER':
    case 'QUOTA_EXCEEDED':
      return new AppError(429, 'Firebase đang tạm chặn vì có quá nhiều yêu cầu, vui lòng thử lại sau ít phút', 'FIREBASE_RATE_LIMITED');
    case 'INVALID_ID_TOKEN':
    case 'TOKEN_EXPIRED':
    case 'USER_NOT_FOUND':
    case 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN':
      return AppError.badRequest('Phiên xác minh của Firebase không còn hợp lệ, vui lòng gửi lại mã', 'FIREBASE_TOKEN_INVALID');
    case 'USER_DISABLED':
      return AppError.forbidden('Email / số điện thoại này đã bị khóa trên Firebase', 'FIREBASE_USER_DISABLED');
    case 'INVALID_EMAIL':
      return AppError.badRequest('Email không hợp lệ', 'INVALID_EMAIL');
    case 'UNAUTHORIZED_DOMAIN':
      return new AppError(503, 'Tên miền chưa được thêm vào Authorized domains của Firebase', 'FIREBASE_UNAUTHORIZED_DOMAIN');
    default:
      console.error('[Firebase]', e instanceof Error ? e.message : e);
      return new AppError(502, 'Firebase báo lỗi khi xác minh, vui lòng thử lại', 'FIREBASE_ERROR');
  }
}

async function call<T>(method: string, body: object, locale?: string): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${BASE}/accounts:${method}?key=${encodeURIComponent(env.firebase.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(locale ? { 'X-Firebase-Locale': locale } : {}) },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    throw new AppError(503, 'Không kết nối được tới Firebase, vui lòng kiểm tra mạng và thử lại', 'FIREBASE_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = json?.error?.message || `HTTP ${res.status}`;
    const reason: string | undefined = json?.error?.details?.find?.((d: any) => d?.reason)?.reason;
    const code = reason === 'API_KEY_INVALID' || /API key not valid/i.test(msg) ? 'API_KEY_INVALID' : msg.split(/\s*:\s*/)[0].trim();
    throw new FirebaseRestError(code, msg);
  }
  return json as T;
}

interface AuthResult {
  idToken: string;
  localId: string;
}
interface LookupUser {
  localId: string;
  email?: string;
  emailVerified?: boolean;
  phoneNumber?: string;
}

/** Mat khau cua tai khoan Firebase tam: sinh tu email + khoa bi mat cua backend -> lan sau backend dang nhap lai duoc */
function firebasePassword(email: string) {
  const h = crypto.createHmac('sha256', env.jwt.secret).update(`hanoigo-firebase|${email.trim().toLowerCase()}`).digest('base64url');
  return `${h.slice(0, 30)}aA1!`;
}

async function signInEmail(email: string): Promise<AuthResult> {
  try {
    return await call<AuthResult>('signInWithPassword', { email, password: firebasePassword(email), returnSecureToken: true });
  } catch (e) {
    if (e instanceof FirebaseRestError && ['INVALID_LOGIN_CREDENTIALS', 'INVALID_PASSWORD', 'EMAIL_NOT_FOUND'].includes(e.code)) {
      throw AppError.conflict(
        'Email này đã có tài khoản Firebase tạo từ nơi khác nên không gửi được email xác minh. Hãy chọn nhận mã qua SMS.',
        'FIREBASE_EMAIL_TAKEN',
      );
    }
    throw e;
  }
}

async function lookup(idToken: string): Promise<LookupUser> {
  const r = await call<{ users?: LookupUser[] }>('lookup', { idToken });
  const u = r.users?.[0];
  if (!u) throw new FirebaseRestError('USER_NOT_FOUND', 'USER_NOT_FOUND');
  return u;
}

async function sendVerifyEmail(idToken: string) {
  await call('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken }, 'vi');
}

export const firebaseAuth = {
  /**
   * Bat dau xac minh email: tao (hoac dang nhap lai) tai khoan Firebase tam cho email nay
   * va nho Firebase gui email co link xac minh. Email da xac minh tu truoc thi khong gui nua.
   */
  async startEmailVerification(email: string): Promise<{ idToken: string; alreadyVerified: boolean }> {
    try {
      let auth: AuthResult;
      try {
        auth = await call<AuthResult>('signUp', { email, password: firebasePassword(email), returnSecureToken: true });
      } catch (e) {
        if (!(e instanceof FirebaseRestError) || e.code !== 'EMAIL_EXISTS') throw e;
        auth = await signInEmail(email);
      }
      const u = await lookup(auth.idToken);
      if (u.emailVerified) return { idToken: auth.idToken, alreadyVerified: true };
      await sendVerifyEmail(auth.idToken);
      return { idToken: auth.idToken, alreadyVerified: false };
    } catch (e) {
      throw toAppError(e);
    }
  },

  /** Gui lai email xac minh; token cu het han thi dang nhap lai. Tra ve ID token dang dung */
  async resendEmailVerification(idToken: string, email: string): Promise<string> {
    try {
      try {
        await sendVerifyEmail(idToken);
        return idToken;
      } catch (e) {
        if (!(e instanceof FirebaseRestError) || !['INVALID_ID_TOKEN', 'TOKEN_EXPIRED'].includes(e.code)) throw e;
        const auth = await signInEmail(email);
        await sendVerifyEmail(auth.idToken);
        return auth.idToken;
      }
    } catch (e) {
      throw toAppError(e);
    }
  },

  /** Nguoi dung da bam link trong email chua? */
  async isEmailVerified(idToken: string, email: string): Promise<{ verified: boolean; idToken: string }> {
    try {
      let token = idToken;
      let u: LookupUser;
      try {
        u = await lookup(token);
      } catch (e) {
        if (!(e instanceof FirebaseRestError) || !['INVALID_ID_TOKEN', 'TOKEN_EXPIRED'].includes(e.code)) throw e;
        token = (await signInEmail(email)).idToken;
        u = await lookup(token);
      }
      const sameEmail = (u.email || '').toLowerCase() === email.toLowerCase();
      return { verified: Boolean(u.emailVerified) && sameEmail, idToken: token };
    } catch (e) {
      throw toAppError(e);
    }
  },

  /** So dien thoai ma Firebase da xac minh trong ID token (dang E.164, vd +84912345678) */
  async verifiedPhone(idToken: string): Promise<string | null> {
    try {
      return (await lookup(idToken)).phoneNumber ?? null;
    } catch (e) {
      throw toAppError(e);
    }
  },

  /** Xoa tai khoan Firebase tam sau khi da tao tai khoan HanoiGo (loi thi bo qua) */
  async deleteAccount(idToken: string) {
    await call('delete', { idToken }).catch(() => undefined);
  },
};
