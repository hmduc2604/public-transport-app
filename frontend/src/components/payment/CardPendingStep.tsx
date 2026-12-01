/**
 * Giao dich the DANG CHO (cong thanh toan mo phong):
 *  - OTP  : ngan hang yeu cau xac thuc 3-D Secure -> nhap ma OTP (sai toi da 3 lan, het han sau 5 phut)
 *  - WAIT : ngan hang chua tra ket qua -> tu hoi trang thai moi 3 giay cho toi khi duyet / tu choi
 */
import { FormEvent, useEffect, useRef, useState } from 'react';
import { paymentApi } from '../../services/paymentApi';
import { errorMessage } from '../../services/api';
import { formatMoney } from '../../utils/format';
import { PaymentView } from '../../types';

export interface PendingCard {
  paymentId: number;
  amount: number;
  cardBrand: string | null;
  cardLast4: string | null;
  nextAction?: 'OTP' | 'WAIT' | null;
  otpAttemptsLeft?: number | null;
  otpHint?: string | null;
  secondsLeft?: number | null;
  message?: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ENDED_MESSAGE: Record<string, string> = {
  EXPIRED: 'Hết thời gian xác thực, giao dịch đã hủy. Bạn chưa bị trừ tiền.',
  CANCELLED: 'Giao dịch đã hủy.',
  FAILED: 'Ngân hàng từ chối giao dịch.',
};

export function CardPendingStep({
  payment,
  onSuccess,
  onEnded,
}: {
  payment: PendingCard;
  onSuccess: (v: PaymentView) => void;
  /** Giao dich ket thuc khong thanh cong -> quay lai form the, hien ly do */
  onEnded: (message: string) => void;
}) {
  const otpMode = payment.nextAction === 'OTP';
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState(payment.otpAttemptsLeft ?? 3);
  const [deadline] = useState(() => Date.now() + Math.max(0, payment.secondsLeft ?? 60) * 1000);
  const [now, setNow] = useState(Date.now());
  const done = useRef(false);

  const finish = (v: PaymentView, fallback?: string | null) => {
    if (done.current) return;
    if (v.status === 'SUCCESS') {
      done.current = true;
      onSuccess(v);
    } else if (v.status !== 'PENDING') {
      done.current = true;
      onEnded(v.note || fallback || ENDED_MESSAGE[v.status] || 'Giao dịch không thành công.');
    }
  };

  // Dong ho dem nguoc + hoi trang thai (WAIT: moi 3 giay; OTP: khi het gio)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((deadline - now) / 1000));
  useEffect(() => {
    if (otpMode && left > 0) return;
    if (!otpMode && left % 3 !== 0 && left > 0) return;
    paymentApi
      .get(payment.paymentId)
      .then((v) => finish(v))
      .catch(() => undefined);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setError('Mã OTP gồm 6 chữ số');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await paymentApi.verifyOtp(payment.paymentId, otp);
      if (r.status === 'PENDING') {
        setAttemptsLeft(r.otpAttemptsLeft ?? attemptsLeft - 1);
        setError(r.message ?? 'Mã OTP không đúng');
        setOtp('');
      } else finish(r, r.message);
    } catch (ex) {
      setError(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      finish(await paymentApi.cancel(payment.paymentId), 'Bạn đã hủy giao dịch.');
    } catch (ex) {
      setError(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  const card = `${payment.cardBrand ?? 'Thẻ'} •••• ${payment.cardLast4 ?? ''}`;

  if (!otpMode) {
    return (
      <div className="card card-pending" aria-live="polite">
        <div className="pending-head">
          <span className="spinner spinner-lg" aria-hidden />
          <div>
            <h3>Ngân hàng đang xử lý giao dịch</h3>
            <p className="muted small">
              {card} · {formatMoney(payment.amount)}. Giao dịch ở trạng thái <b>chờ xử lý</b>, vé chỉ phát hành khi ngân hàng xác nhận. Vui lòng không
              đóng trang.
            </p>
          </div>
        </div>
        <div className="pending-meter" role="progressbar" aria-label="Thời gian chờ ngân hàng">
          <span style={{ width: `${Math.min(100, 100 - (left / Math.max(1, payment.secondsLeft ?? 15)) * 100)}%` }} />
        </div>
        <div className="row space-between small muted">
          <span>Mã giao dịch #{payment.paymentId}</span>
          <span>{left > 0 ? `Dự kiến có kết quả sau ${left} giây` : 'Đang lấy kết quả...'}</span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={cancel} disabled={busy}>
          Hủy giao dịch
        </button>
      </div>
    );
  }

  return (
    <form className="card card-pending otp-box" onSubmit={submit} noValidate>
      <div className="otp-bank small">Xác thực giao dịch · 3-D Secure</div>
      <h3>Nhập mã OTP</h3>
      <p className="muted small">
        Ngân hàng phát hành đã gửi mã OTP tới số điện thoại đăng ký {card} để xác nhận thanh toán <b>{formatMoney(payment.amount)}</b> cho HanoiGo.
      </p>
      {payment.otpHint && <div className="alert alert-info small"><span>{payment.otpHint}</span></div>}
      <label className="field">
        <span>Mã OTP (6 số)</span>
        <input
          className={`input mono otp-input${error ? ' invalid' : ''}`}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          aria-describedby="otp-meta"
        />
      </label>
      {error && (
        <div className="alert alert-error small" role="alert">
          <span>{error}</span>
        </div>
      )}
      <div id="otp-meta" className="row space-between small muted">
        <span>Còn {attemptsLeft} lần thử</span>
        <span className={left < 60 ? 'text-danger' : ''}>
          Hết hạn sau {pad(Math.floor(left / 60))}:{pad(left % 60)}
        </span>
      </div>
      <button className="btn btn-primary btn-block btn-lg" disabled={busy || left === 0}>
        {busy ? 'Đang xác thực...' : 'Xác nhận thanh toán'}
      </button>
      <button type="button" className="btn btn-ghost btn-block" onClick={cancel} disabled={busy}>
        Hủy giao dịch
      </button>
    </form>
  );
}
