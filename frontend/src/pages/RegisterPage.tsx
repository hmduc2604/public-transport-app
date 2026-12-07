/**
 * Dang ky 2 buoc, xac minh qua EMAIL:
 *   1. Nhap thong tin (ho ten, email, so dien thoai, mat khau)
 *   2. Xac minh email, co 2 cach tuy cau hinh backend:
 *      - local:    backend gui ma 6 so qua SMTP -> nhap ma
 *      - Firebase: Firebase gui email co link xac minh -> trang tu hoi backend den khi email duoc xac minh
 *   Xac minh xong backend moi tao tai khoan trong database va dang nhap luon.
 *   So dien thoai van duoc luu (dang nhap bang SDT, lien he) nhung khong xac minh qua SMS.
 */
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/authApi';
import { errorMessage } from '../services/api';
import { AuthShell } from '../components/AuthShell';
import { AuthResponse, VerificationChannels, VerificationInfo } from '../types';

const PHONE_RE = /^(0|\+84|84)?[35789]\d{8}$/;
/** Hoi trang thai email Firebase moi 5 giay */
const EMAIL_POLL_MS = 5000;

function useCountdown(seconds: number, key: unknown) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds <= 0) return;
    const t = setInterval(() => setLeft((s) => (s <= 1 ? (clearInterval(t), 0) : s - 1)), 1000);
    return () => clearInterval(t);
  }, [seconds, key]);
  return left;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function RegisterPage() {
  const { register, verifyRegistration, acceptSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  /** Trang nguoi dung dinh xem truoc khi bi yeu cau dang nhap */
  const from = (location.state as { from?: string } | null)?.from;
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '' });
  const [channels, setChannels] = useState<VerificationChannels | null>(null);
  const [info, setInfo] = useState<VerificationInfo | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const checking = useRef(false);

  const resendLeft = useCountdown(info?.resendInSeconds ?? 0, sentAt);
  const expireLeft = useCountdown(info?.expiresInSeconds ?? 0, sentAt);

  /** Phien nay xac minh bang link Firebase (khong nhap ma) */
  const firebaseEmail = info?.provider === 'firebase';
  const emailByFirebase = channels?.emailProvider === 'firebase';
  const emailReady = channels === null || channels.email;

  useEffect(() => {
    authApi
      .channels()
      .then(setChannels)
      .catch(() => setChannels({ email: true, ttlMinutes: 5, resendSeconds: 60 }));
  }, []);

  useEffect(() => {
    if (info && !firebaseEmail) codeRef.current?.focus();
  }, [info, firebaseEmail]);

  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  /** Firebase: email da xac minh -> luu phien dang nhap, ve trang truoc do */
  const finish = useCallback(
    (r: AuthResponse) => {
      acceptSession(r);
      navigate(from || '/', { replace: true });
    },
    [acceptSession, from, navigate],
  );

  /* Buoc 1: luu thong tin + gui ma / email xac minh */
  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (form.password !== form.confirm) return setError('Mật khẩu nhập lại không khớp');
    if (!PHONE_RE.test(form.phone.replace(/[\s.\-()]/g, ''))) return setError('Số điện thoại không hợp lệ (vd: 0912345678)');
    setBusy(true);
    try {
      const r = await register({ fullName: form.fullName, email: form.email, phone: form.phone, password: form.password });
      setSentAt(Date.now());
      setInfo(r);
      setCode('');
      if (r.alreadyVerified) setNotice('Email này đã được xác minh trước đó, đang tạo tài khoản...');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /* Buoc 2 (nhap ma 6 so do backend gui qua email) */
  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setBusy(true);
    setError(null);
    try {
      await verifyRegistration(info.verificationId, code);
      navigate(from || '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setCode('');
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  /* Buoc 2 (Firebase): hoi backend xem nguoi dung da bam link trong email chua */
  const checkEmail = useCallback(
    async (manual: boolean) => {
      if (!info || checking.current) return;
      checking.current = true;
      if (manual) {
        setBusy(true);
        setError(null);
        setNotice(null);
      }
      try {
        const r = await authApi.firebaseEmailStatus(info.verificationId);
        if (r.verified) finish(r);
        else if (manual) setNotice('Email chưa được xác minh. Hãy mở email từ Firebase và bấm vào link xác minh.');
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        checking.current = false;
        if (manual) setBusy(false);
      }
    },
    [info, finish],
  );

  useEffect(() => {
    if (!firebaseEmail) return;
    if (info?.alreadyVerified) checkEmail(false);
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') checkEmail(false);
    }, EMAIL_POLL_MS);
    // Quay lai tab sau khi bam link trong email -> kiem tra ngay
    const onVisible = () => document.visibilityState === 'visible' && checkEmail(false);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [firebaseEmail, info, checkEmail]);

  const resend = async () => {
    if (!info) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await authApi.resendCode(info.verificationId);
      setInfo({ ...info, ...r });
      setSentAt(Date.now());
      setNotice(firebaseEmail ? `Đã gửi lại email xác minh tới ${r.destination}` : `Đã gửi lại mã mới tới ${r.destination}`);
      setCode('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const backToForm = () => {
    setInfo(null);
    setError(null);
    setNotice(null);
  };

  /* ---------------- Buoc 2: Firebase (bam link trong email) ---------------- */
  if (info && firebaseEmail) {
    return (
      <AuthShell>
        <div className="card auth-card">
          <div className="steps">
            <span className="step done">1. Thông tin</span>
            <span className="step active">2. Xác nhận</span>
          </div>
          <h1>Kiểm tra hộp thư của bạn</h1>
          <p className="muted">
            Firebase đã gửi email xác minh tới <strong>{info.destination}</strong>. Mở email và bấm vào link xác minh, trang này sẽ
            tự tạo tài khoản ngay sau đó.
          </p>
          {error && <div className="alert alert-error">{error}</div>}
          {notice && !error && <div className="alert alert-info">{notice}</div>}
          <div className="waiting-box" role="status">
            <span className="spinner" aria-hidden />
            <div>
              <strong>Đang chờ bạn xác minh email</strong>
              <div className="muted small">
                {expireLeft > 0 ? `Phiên hết hạn sau ${fmt(expireLeft)}.` : 'Phiên đã hết hạn, vui lòng gửi lại email.'} Không thấy email?
                Hãy xem cả mục Spam / Quảng cáo.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-block mt" onClick={() => checkEmail(true)} disabled={busy}>
            {busy ? 'Đang kiểm tra...' : 'Tôi đã bấm link xác minh'}
          </button>
          <div className="row space-between small otp-actions">
            <button type="button" className="link-btn" onClick={backToForm}>
              Sửa thông tin
            </button>
            <button type="button" className="link-btn" onClick={resend} disabled={busy || resendLeft > 0}>
              {resendLeft > 0 ? `Gửi lại email (${resendLeft}s)` : 'Gửi lại email'}
            </button>
          </div>
        </div>
      </AuthShell>
    );
  }

  /* ---------------- Buoc 2: nhap ma 6 so ---------------- */
  if (info) {
    return (
      <AuthShell>
        <form className="card auth-card" onSubmit={verify}>
          <div className="steps">
            <span className="step done">1. Thông tin</span>
            <span className="step active">2. Xác nhận</span>
          </div>
          <h1>Nhập mã xác nhận</h1>
          <p className="muted">
            Mã gồm 6 chữ số đã được gửi tới email <strong>{info.destination}</strong>. Nếu không thấy, hãy kiểm tra cả hộp thư
            Spam/Quảng cáo.
          </p>
          {error && <div className="alert alert-error">{error}</div>}
          {notice && !error && <div className="alert alert-success">{notice}</div>}
          <input
            ref={codeRef}
            className="input otp-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="••••••"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-label="Mã xác nhận"
          />
          <p className="small muted center">{expireLeft > 0 ? `Mã hết hạn sau ${fmt(expireLeft)}` : 'Mã đã hết hạn, vui lòng gửi lại mã'}</p>
          <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
            {busy ? 'Đang xác nhận...' : 'Xác nhận và tạo tài khoản'}
          </button>
          <div className="row space-between small otp-actions">
            <button type="button" className="link-btn" onClick={backToForm}>
              Sửa thông tin
            </button>
            <button type="button" className="link-btn" onClick={resend} disabled={busy || resendLeft > 0}>
              {resendLeft > 0 ? `Gửi lại mã (${resendLeft}s)` : 'Gửi lại mã'}
            </button>
          </div>
        </form>
      </AuthShell>
    );
  }

  /* ---------------- Buoc 1 ---------------- */
  return (
    <AuthShell>
      <form className="card auth-card" onSubmit={sendCode}>
        <div className="steps">
          <span className="step active">1. Thông tin</span>
          <span className="step">2. Xác nhận</span>
        </div>
        <h1>Tạo tài khoản</h1>
        {error && <div className="alert alert-error">{error}</div>}
        <label className="field">
          <span>Họ tên</span>
          <input className="input" value={form.fullName} onChange={set('fullName')} required minLength={2} autoComplete="name" />
        </label>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        </label>
        <label className="field">
          <span>Số điện thoại</span>
          <input
            className="input"
            type="tel"
            value={form.phone}
            onChange={set('phone')}
            placeholder="vd: 0912345678"
            required
            autoComplete="tel"
          />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Mật khẩu</span>
            <input className="input" type="password" value={form.password} onChange={set('password')} required minLength={6} autoComplete="new-password" />
          </label>
          <label className="field">
            <span>Nhập lại</span>
            <input className="input" type="password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
          </label>
        </div>
        <p className="small muted">
          {emailByFirebase ? 'Chúng tôi sẽ gửi link xác minh tới email của bạn.' : 'Chúng tôi sẽ gửi mã xác nhận 6 số tới email của bạn.'}{' '}
          Tài khoản chỉ được tạo sau khi email được xác minh.
        </p>
        <button className="btn btn-primary btn-block" disabled={busy || !emailReady}>
          {busy ? 'Đang gửi...' : emailByFirebase ? 'Gửi email xác minh' : 'Gửi mã xác nhận'}
        </button>
        {!emailReady && <p className="small muted center">Hệ thống chưa cấu hình gửi email, tạm thời chưa thể đăng ký.</p>}
        <p className="small center">
          Đã có tài khoản?{' '}
          <Link to="/login" state={from ? { from } : undefined}>
            Đăng nhập
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
