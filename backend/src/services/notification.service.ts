/**
 * Service: Gui email that (dung cho ma xac nhan dang ky).
 *
 * Email : SMTP qua thu vien nodemailer (Gmail, Outlook, Zoho, SendGrid SMTP...)
 *
 * Cau hinh trong backend/.env.local (xem backend/.env.local.example).
 * Chua cau hinh -> bao loi 503 NOTIFY_NOT_CONFIGURED de nguoi dung biet, KHONG gia vo gui.
 */
import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

const notConfigured = (what: string) =>
  new AppError(503, `Hệ thống chưa cấu hình gửi ${what}. Vui lòng liên hệ quản trị viên.`, 'NOTIFY_NOT_CONFIGURED');

const sendFailed = (what: string, detail: string) => {
  console.error(`[Notify] Gui ${what} that bai: ${detail}`);
  return new AppError(502, `Không gửi được ${what}, vui lòng thử lại sau.`, 'SEND_FAILED');
};

/* ------------------------------- EMAIL ------------------------------- */
let transporter: Transporter | null = null;

function mailer(): Transporter {
  const m = env.mail;
  if (!m.user || !m.pass) throw notConfigured('email');
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: m.host,
      port: m.port,
      secure: m.secure,
      auth: { user: m.user, pass: m.pass },
    });
  }
  return transporter;
}

export function emailConfigured() {
  return env.mail.provider === 'console' || Boolean(env.mail.user && env.mail.pass);
}

async function sendEmail(to: string, subject: string, html: string, text: string) {
  if (env.mail.provider === 'console') {
    console.log(`[Notify][EMAIL->${to}] ${subject}\n${text}`);
    return;
  }
  try {
    await mailer().sendMail({ from: `"HanoiGo" <${env.mail.from}>`, to, subject, html, text });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw sendFailed('email', (err as Error).message);
  }
}

/* ----------------------------- MA XAC NHAN ----------------------------- */
export const notificationService = {
  emailConfigured,

  async sendVerificationEmail(to: string, fullName: string, code: string, ttlMinutes: number) {
    const subject = `Mã xác nhận đăng ký HanoiGo: ${code}`;
    const text =
      `Xin chào ${fullName},\n\nMã xác nhận đăng ký tài khoản HanoiGo của bạn là: ${code}\n` +
      `Mã có hiệu lực trong ${ttlMinutes} phút. Không chia sẻ mã này cho bất kỳ ai.\n\n` +
      `Nếu bạn không yêu cầu đăng ký, hãy bỏ qua email này.`;
    const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e6e1d6;border-radius:12px">
  <h2 style="color:#13294b;margin:0 0 12px">HanoiGo</h2>
  <p>Xin chào <b>${escapeHtml(fullName)}</b>,</p>
  <p>Mã xác nhận đăng ký tài khoản của bạn là:</p>
  <p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#13294b;background:#faf8f3;padding:12px 16px;border-radius:8px;text-align:center">${code}</p>
  <p>Mã có hiệu lực trong <b>${ttlMinutes} phút</b>. Không chia sẻ mã này cho bất kỳ ai.</p>
  <p style="color:#6b7280;font-size:13px">Nếu bạn không yêu cầu đăng ký, hãy bỏ qua email này.</p>
</div>`;
    await sendEmail(to, subject, html, text);
  },
};

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
