/**
 * Dang ky 2 buoc:
 *   1. Nhap thong tin + chon nhan ma qua Email hoac SMS
 *   2. Xac minh, co 3 cach tuy cau hinh backend:
 *      - local:            backend gui ma 6 so (SMTP / nha mang SMS) -> nhap ma
 *      - Firebase + SMS:   trinh duyet goi Firebase SDK gui ma SMS -> nhap ma -> gui ID token len backend
 *      - Firebase + EMAIL: Firebase gui email co link xac minh -> trang tu hoi backend den khi email duoc xac minh
 *   Xac minh xong backend moi tao tai khoan trong database va dang nhap luon.
 */
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { ConfirmationResult } from 'firebase/auth';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/authApi';
import { errorMessage } from '../services/api';
import { AuthShell } from '../components/AuthShell';
import { confirmSmsCode, isLocalhostHost, localIpUrl, sendSmsCode, signOutFirebase } from '../services/firebasePhone';
import { VerificationChannels, VerificationInfo, VerifyChannel } from '../types';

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
  const [channel, setChannel] = useState<VerifyChannel>('EMAIL');
  const [channels, setChannels] = useState<VerificationChannels | null>(null);
  const [info, setInfo] = useState<VerificationInfo | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  /** Firebase + SMS: ket qua signInWithPhoneNumber, dung de xac nhan ma */
  const confirmation = useRef<ConfirmationResult | null>(null);
  const checking = useRef(false);

  const resendLeft = useCountdown(info?.resendInSeconds ?? 0, sentAt);
  const expireLeft = useCountdown(info?.expiresInSeconds ?? 0, sentAt);

  const viaFirebase = info?.provider === 'firebase';
  const firebaseEmail = viaFirebase && info?.channel === 'EMAIL';
  const firebaseSms = viaFirebase && info?.channel === 'SMS';
  const smsByFirebase = channels?.smsProvider === 'firebase';

  useEffect(() => {
    authApi
      .channels()
      .then((c) => {
        setChannels(c);
        if (!c.email && c.sms) setChannel('SMS');
      })
      .catch(() => setChannels({ email: true, sms: true, ttlMinutes: 5, resendSeconds: 60 }));
  }, []);

  useEffect(() => {
    if (info && !firebaseEmail) codeRef.current?.focus();
  }, [info, firebaseEmail]);

  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  /** Dang ky xong (moi cach): luu phien dang nhap, thoat Firebase, ve trang truoc do */
  const finish = useCallback(
    (r: Parameters<typeof acceptSession>[0]) => {
      acceptSession(r);
      if (channels?.firebase) signOutFirebase(channels.firebase);
      navigate(from || '/', { replace: true });
    },
    [acceptSession, channels, from, navigate],
  );

  /** Firebase + SMS: nho Firebase gui ma toi so +84... */
  const sendFirebaseSms = async (target: string) => {
    if (!channels?.firebase) throw new Error('Thiếu cấu hình Firebase, vui lòng tải lại trang.');
    confirmation.current = await sendSmsCode(channels.firebase, target);
    setSentAt(Date.now());
  };

  /* Buoc 1: luu thong tin + gui ma / email */
  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (form.password !== form.confirm) return setError('Mật khẩu nhập lại không khớp');
    if (!PHONE_RE.test(form.phone.replace(/[\s.\-()]/g, ''))) return setError('Số điện thoại không hợp lệ (vd: 0912345678)');
    setBusy(true);
    try {
      const r = await register({ fullName: form.fullName, email: form.email, phone: form.phone, password: form.password, channel });
      if (r.provider === 'firebase' && r.channel === 'SMS') await sendFirebaseSms(r.target ?? '');
      else setSentAt(Date.now());
      setInfo(r);
      setCode('');
      if (r.alreadyVerified) setNotice('Email này đã được xác minh trước đó, đang tạo tài khoản...');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /* Buoc 2 (nhap ma): ma do backend gui, hoac ma SMS cua Firebase */
  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setBusy(true);
    setError(null);
    try {
      if (firebaseSms) {
        if (!confirmation.current) throw new Error('Vui lòng bấm "Gửi lại mã" để nhận mã mới');
        const idToken = await confirmSmsCode(confirmation.current, code);
        finish(await authApi.firebaseSms(info.verificationId, idToken));
      } else {
        await verifyRegistration(info.verificationId, code);
        navigate(from || '/', { replace: true });
      }
    } catch (err) {
      setError(errorMessage(err));
      setCode('');
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  /* Buoc 2 (Firebase + EMAIL): hoi backend xem nguoi dung da bam link chua */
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
      if (firebaseSms) {
        await sendFirebaseSms(info.target ?? '');
        setNotice(`Đã gửi lại mã mới tới ${info.destination}`);
      } else {
        const r = await authApi.resendCode(info.verificationId);
        setInfo({ ...info, ...r });
        setSentAt(Date.now());
        setNotice(firebaseEmail ? `Đã gửi lại email xác minh tới ${r.destination}` : `Đã gửi lại mã mới tới ${r.destination}`);
      }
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
    confirmation.current = null;
  };

  /* ---------------- Buoc 2: Firebase + EMAIL (bam link trong email) ---------------- */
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
              Sửa thông tin hoặc đổi cách nhận mã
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
            Mã gồm 6 chữ số đã được gửi tới {info.channel === 'EMAIL' ? 'email' : 'số điện thoại'} <strong>{info.destination}</strong>
            {firebaseSms ? ' qua tin nhắn SMS của Firebase.' : '.'}
            {info.channel === 'EMAIL' && ' Nếu không thấy, hãy kiểm tra cả hộp thư Spam/Quảng cáo.'}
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
          {!firebaseSms && (
            <p className="small muted center">
              {expireLeft > 0 ? `Mã hết hạn sau ${fmt(expireLeft)}` : 'Mã đã hết hạn, vui lòng gửi lại mã'}
            </p>
          )}
          <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
            {busy ? 'Đang xác nhận...' : 'Xác nhận và tạo tài khoản'}
          </button>
          <div className="row space-between small otp-actions">
            <button type="button" className="link-btn" onClick={backToForm}>
              Sửa thông tin hoặc đổi cách nhận mã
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
  const opt = (c: VerifyChannel, icon: string, title: string, dest: string, enabled: boolean) => (
    <label className={`channel-option${channel === c ? ' active' : ''}${enabled ? '' : ' disabled'}`}>
      <input type="radio" name="channel" value={c} checked={channel === c} disabled={!enabled} onChange={() => setChannel(c)} />
      <span className="channel-icon">{icon}</span>
      <span className="channel-text">
        <strong>{title}</strong>
        <span className="muted small">{enabled ? dest || 'Nhập ở trên' : 'Chưa được cấu hình trên hệ thống'}</span>
      </span>
    </label>
  );
  const emailByFirebase = channels?.emailProvider === 'firebase';
  const smsBlockedOnLocalhost = channel === 'SMS' && smsByFirebase && isLocalhostHost();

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
        <div className="field">
          <span>Xác minh tài khoản qua</span>
          <div className="channel-options">
            {opt('EMAIL', '✉️', emailByFirebase ? 'Link qua email' : 'Mã qua email', form.email, channels?.email ?? true)}
            {opt('SMS', '💬', 'Mã qua SMS', form.phone, channels?.sms ?? true)}
          </div>
        </div>
        {smsBlockedOnLocalhost && (
          <div className="alert alert-warn small">
            <span>Firebase không gửi SMS khi trang được mở bằng localhost.</span>
            <a href={localIpUrl()}>Mở bằng 127.0.0.1</a>
          </div>
        )}
        <button className="btn btn-primary btn-block" disabled={busy || (channels !== null && !channels.email && !channels.sms)}>
          {busy ? 'Đang gửi...' : channel === 'EMAIL' && emailByFirebase ? 'Gửi email xác minh' : 'Gửi mã xác nhận'}
        </button>
        {channels !== null && !channels.email && !channels.sms && (
          <p className="small muted center">Hệ thống chưa cấu hình gửi email/SMS, tạm thời chưa thể đăng ký.</p>
        )}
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
