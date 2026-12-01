/**
 * Doc bien moi truong tu file .env va gom vao 1 object duy nhat.
 * Moi noi khac trong code chi import `env` tu day, khong goi process.env truc tiep.
 */
import dotenv from 'dotenv';
import path from 'path';

// .env: cau hinh chung (run-all.bat tu ghi lai moi lan chay)
// .env.local: thong tin bi mat do ban tu dien (SMTP, SMS) - KHONG bi ghi de, KHONG day len GitHub
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true });

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

function bool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return ['true', '1', 'yes'].includes(value.toLowerCase());
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  db: {
    server: required('DB_SERVER', 'localhost'),
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    instanceName: process.env.DB_INSTANCE || undefined,
    database: required('DB_DATABASE', 'PublicTransportDBV2'),
    user: required('DB_USER', 'sa'),
    password: process.env.DB_PASSWORD || '',
    encrypt: bool('DB_ENCRYPT', false),
    trustServerCertificate: bool('DB_TRUST_SERVER_CERTIFICATE', true),
  },

  jwt: {
    secret: required('JWT_SECRET', 'dev_jwt_secret_change_me'),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  qrSecret: required('QR_SECRET', 'dev_qr_secret_change_me'),

  /** Ma xac nhan (OTP) khi dang ky */
  otp: {
    length: 6,
    ttlMinutes: Number(process.env.OTP_TTL_MINUTES || 5),
    resendSeconds: Number(process.env.OTP_RESEND_SECONDS || 60),
    maxAttempts: Number(process.env.OTP_MAX_ATTEMPTS || 5),
    /** So lan gui toi da toi 1 email / so dien thoai trong 1 gio (chong spam) */
    maxSendsPerHour: Number(process.env.OTP_MAX_SENDS_PER_HOUR || 5),
  },

  /** Gui email qua SMTP (vd. Gmail: smtp.gmail.com:465 + App Password) */
  mail: {
    provider: (process.env.MAIL_PROVIDER || 'smtp').toLowerCase(), // smtp | console (chi de thu)
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: bool('SMTP_SECURE', true),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || process.env.SMTP_USER || '',
  },

  /**
   * Thanh toan chuyen khoan QR: webhook SePay (https://sepay.vn) tu dong xac nhan khi tien ve tai khoan.
   * De trong -> admin xac nhan thu cong tai Quan tri > Thanh toan.
   */
  payment: {
    sepayApiKey: process.env.SEPAY_API_KEY || '',
    /**
     * Che do THU NGHIEM (sandbox): the test + tai khoan ngan hang test de mo phong moi trang thai thanh toan
     * (thanh cong, tu choi, OTP, cho xu ly, chuyen thieu, het han...). Mac dinh BAT khi chay dev,
     * TAT khi NODE_ENV=production (khong ai dung "tai khoan test" de lay ve mien phi).
     */
    sandbox: bool('PAYMENT_SANDBOX', (process.env.NODE_ENV || 'development') !== 'production'),
  },

  /**
   * AI (Google Gemini): Tro ly lap lo trinh + goi y dia diem theo so thich.
   * Dat khoa trong .env.local:  GEMINI_API_KEY=...   (de trong -> 2 chuc nang AI tat, phan con lai van chay)
   */
  ai: {
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    /**
     * Thu lan luot, dung model dau tien goi duoc (ghi de bang GEMINI_MODEL=ten1,ten2).
     * Do thuc te 11/2026: 3.6-flash ~1-2 giay/luot; 3.8-flash hay qua tai (503) nen de cuoi.
     */
    models: (process.env.GEMINI_MODEL || 'gemini-3-flash-preview,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-flash-latest,gemini-3.8-flash')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    embeddingModel: (process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001').trim(),
    /** So chieu vector embedding (128 - 3072) */
    embeddingDimensions: Number(process.env.GEMINI_EMBED_DIMENSIONS || 768),
    baseUrl: (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, ''),
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 25000),
    /** Muc "suy nghi" cua model Gemini 3+: low = nhanh, du cho goi cong cu (de trong = mac dinh cua model) */
    thinkingLevel: (process.env.GEMINI_THINKING_LEVEL ?? 'low').trim(),
    /** Tim dia chi ngoai danh sach tram / dia diem (OpenStreetMap Nominatim) - dat GEOCODER=off de tat */
    geocoder: (process.env.GEOCODER || 'nominatim').toLowerCase(),
  },

  /** Gui SMS: twilio | esms | speedsms | console (chi de thu) */
  sms: {
    provider: (process.env.SMS_PROVIDER || '').toLowerCase(),
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID || '',
      authToken: process.env.TWILIO_AUTH_TOKEN || '',
      from: process.env.TWILIO_FROM || '',
      messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID || '',
    },
    esms: {
      apiKey: process.env.ESMS_API_KEY || '',
      secretKey: process.env.ESMS_SECRET_KEY || '',
      brandname: process.env.ESMS_BRANDNAME || '',
      sandbox: bool('ESMS_SANDBOX', false),
    },
    speedsms: {
      token: process.env.SPEEDSMS_TOKEN || '',
      sender: process.env.SPEEDSMS_SENDER || '',
      smsType: Number(process.env.SPEEDSMS_TYPE || 2),
    },
  },

  /**
   * Firebase Authentication: Firebase gui email xac minh va ma SMS khi dang ky.
   * Lay o Firebase Console > Project settings > Your apps (Web). Web config la thong tin cong khai.
   * FIREBASE_EMAIL / FIREBASE_SMS = false de tat tung kenh (vd. chua bat Blaze nen chua gui SMS duoc).
   */
  firebase: {
    apiKey: (process.env.FIREBASE_API_KEY || '').trim(),
    projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
    authDomain: (process.env.FIREBASE_AUTH_DOMAIN || '').trim(),
    appId: (process.env.FIREBASE_APP_ID || '').trim(),
    email: bool('FIREBASE_EMAIL', true),
    sms: bool('FIREBASE_SMS', true),
    /** Thoi gian cho nguoi dung bam link trong email / nhap ma SMS (phut) */
    ttlMinutes: Number(process.env.FIREBASE_VERIFY_TTL_MINUTES || 30),
  },
};

/* Chay that (NODE_ENV=production) ma van dung khoa mac dinh cong khai -> ai cung gia mao duoc token admin */
const PUBLIC_SECRETS = ['dev_jwt_secret_change_me', 'hanoigo_dev_jwt_secret_change_me_2026', 'change_this_to_a_long_random_string'];
if (env.nodeEnv === 'production' && (PUBLIC_SECRETS.includes(env.jwt.secret) || env.jwt.secret.length < 32)) {
  throw new Error('JWT_SECRET đang là giá trị mặc định / quá ngắn. Đặt JWT_SECRET ngẫu nhiên (>= 32 ký tự) trước khi chạy production.');
}
