/**
 * Gui va xac nhan ma SMS bang Firebase Authentication (Firebase JS SDK chay tren trinh duyet).
 * Lam theo tai lieu https://firebase.google.com/docs/auth/web/phone-auth :
 *   1. RecaptchaVerifier (dang an) de Firebase chong spam
 *   2. signInWithPhoneNumber -> Firebase gui SMS chua ma 6 so
 *   3. confirmationResult.confirm(ma) -> co ID token, gui len backend de tao tai khoan
 * Thu vien firebase chi duoc tai khi nguoi dung chon nhan ma qua SMS (import dong) nen khong lam nang trang.
 */
import type { Auth, ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { FirebaseWebConfig } from '../types';

let authPromise: Promise<Auth> | null = null;
let verifier: RecaptchaVerifier | null = null;

function getFirebaseAuth(config: FirebaseWebConfig): Promise<Auth> {
  if (!authPromise) {
    authPromise = (async () => {
      const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
      const app = getApps()[0] ?? initializeApp(config);
      const auth = getAuth(app);
      auth.languageCode = 'vi'; // SMS va reCAPTCHA bang tieng Viet
      return auth;
    })();
    authPromise.catch(() => {
      authPromise = null;
    });
  }
  return authPromise;
}

/** Firebase khong gui SMS khi trang mo bang "localhost" (xem muc Authorized domains trong tai lieu) */
export const isLocalhostHost = () => window.location.hostname === 'localhost';
export const localIpUrl = () => window.location.href.replace('//localhost', '//127.0.0.1');

/** Thong bao tieng Viet cho cac ma loi Firebase hay gap */
export function firebaseErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Số điện thoại không hợp lệ.';
    case 'auth/invalid-verification-code':
    case 'auth/missing-verification-code':
      return 'Mã xác nhận không đúng.';
    case 'auth/code-expired':
      return 'Mã xác nhận đã hết hạn, vui lòng bấm "Gửi lại mã".';
    case 'auth/too-many-requests':
      return 'Bạn đã yêu cầu quá nhiều lần, Firebase tạm chặn. Vui lòng thử lại sau ít phút.';
    case 'auth/quota-exceeded':
      return 'Firebase đã hết hạn mức gửi SMS, vui lòng thử lại sau.';
    case 'auth/billing-not-enabled':
      return 'Dự án Firebase chưa liên kết tài khoản thanh toán (gói Blaze) nên chưa gửi được SMS thật. Có thể dùng số điện thoại thử nghiệm khai báo trong Firebase Console.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Firebase chưa bật đăng nhập bằng số điện thoại, hoặc chưa cho phép gửi SMS tới Việt Nam (SMS region policy).';
    case 'auth/unauthorized-domain':
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
      return isLocalhostHost()
        ? 'Firebase không gửi SMS khi mở trang bằng localhost. Hãy mở trang bằng địa chỉ 127.0.0.1.'
        : `Tên miền ${window.location.hostname} chưa có trong Authorized domains của Firebase.`;
    case 'auth/network-request-failed':
      return 'Không kết nối được tới Firebase, vui lòng kiểm tra mạng.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Cấu hình Firebase (API key) không đúng, vui lòng báo quản trị viên.';
    default:
      return code ? `Firebase báo lỗi (${code}).` : e instanceof Error ? e.message : 'Không gửi được mã qua Firebase.';
  }
}

/** Buoc 2: Firebase gui SMS toi so dang +84... Moi lan gui tao reCAPTCHA moi (Firebase yeu cau sau moi loi). */
export async function sendSmsCode(config: FirebaseWebConfig, phoneE164: string): Promise<ConfirmationResult> {
  try {
    const auth = await getFirebaseAuth(config);
    const { RecaptchaVerifier, signInWithPhoneNumber } = await import('firebase/auth');
    verifier?.clear();
    let host = document.getElementById('firebase-recaptcha');
    if (!host) {
      host = document.createElement('div');
      host.id = 'firebase-recaptcha';
      document.body.appendChild(host);
    }
    host.replaceChildren();
    const box = document.createElement('div');
    host.appendChild(box);
    verifier = new RecaptchaVerifier(auth, box, { size: 'invisible' });
    return await signInWithPhoneNumber(auth, phoneE164, verifier);
  } catch (e) {
    verifier?.clear();
    verifier = null;
    throw new Error(firebaseErrorMessage(e));
  }
}

/** Buoc 3: nguoi dung nhap ma -> ID token cua Firebase (backend dung de doi chieu so dien thoai) */
export async function confirmSmsCode(confirmation: ConfirmationResult, code: string): Promise<string> {
  try {
    const cred = await confirmation.confirm(code);
    return await cred.user.getIdToken();
  } catch (e) {
    throw new Error(firebaseErrorMessage(e));
  }
}

/** Da tao tai khoan HanoiGo -> thoat phien Firebase tren trinh duyet (HanoiGo dung JWT rieng) */
export async function signOutFirebase(config: FirebaseWebConfig) {
  try {
    const auth = await getFirebaseAuth(config);
    const { signOut } = await import('firebase/auth');
    await signOut(auth);
  } catch {
    /* bo qua */
  }
  verifier?.clear();
  verifier = null;
}
