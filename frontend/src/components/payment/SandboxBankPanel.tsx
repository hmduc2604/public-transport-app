/**
 * MO PHONG NGAN HANG (che do thu nghiem) - trang chuyen khoan QR
 * Chon 1 tai khoan test de "chuyen tien": backend sinh thong bao bien dong so du gia lap va xu ly
 * bang dung ham doi soat cua webhook ngan hang (khop noi dung, du tien, chong trung).
 */
import { useState } from 'react';
import { paymentApi } from '../../services/paymentApi';
import { errorMessage } from '../../services/api';
import { PaymentView, SandboxBankResult, TestBankAccount } from '../../types';

export function SandboxBankPanel({
  payment,
  accounts,
  onUpdate,
}: {
  payment: PaymentView;
  accounts: TestBankAccount[];
  onUpdate: (v: PaymentView) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<SandboxBankResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = payment.status === 'PENDING' || payment.status === 'EXPIRED';

  const run = async (account: string) => {
    setBusy(account);
    setError(null);
    try {
      const r = await paymentApi.sandboxBank(payment.paymentId, account);
      setLast(r);
      onUpdate(r.payment);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card sandbox-panel" aria-labelledby="sandbox-bank-title">
      <h3 id="sandbox-bank-title">Mô phỏng ngân hàng</h3>
      <p className="small muted">
        Chế độ thử nghiệm: chọn tài khoản người gửi để giả lập một giao dịch chuyển khoản. Hệ thống xử lý bằng đúng luồng đối soát của webhook ngân
        hàng thật.
      </p>
      <ul className="sandbox-accounts">
        {accounts.map((a) => (
          <li key={a.accountNo}>
            <div>
              <b>{a.label}</b>
              <div className="small muted">
                <span className="mono">{a.accountNo}</span> · {a.holder}
              </div>
              <div className="small">{a.detail}</div>
            </div>
            <button type="button" className="btn btn-xs" onClick={() => run(a.accountNo)} disabled={!open || busy !== null}>
              {busy === a.accountNo ? 'Đang chuyển...' : 'Chuyển'}
            </button>
          </li>
        ))}
        <li>
          <div>
            <b>Không chuyển, để mã hết hạn</b>
            <div className="small">Mã QR hết hạn ngay, giao dịch chuyển sang trạng thái hết hạn.</div>
          </div>
          <button type="button" className="btn btn-xs" onClick={() => run('EXPIRE')} disabled={payment.status !== 'PENDING' || busy !== null}>
            {busy === 'EXPIRE' ? 'Đang xử lý...' : 'Cho hết hạn'}
          </button>
        </li>
      </ul>
      {error && (
        <div className="alert alert-error small" role="alert">
          <span>{error}</span>
        </div>
      )}
      {last && (
        <div className="sandbox-result" role="status">
          <div className="small">
            <b>Kết quả:</b> {last.message}
          </div>
          {last.events.length > 0 && (
            <ol className="small muted">
              {last.events.map((ev, i) => (
                <li key={i}>
                  {ev.step} → <span className="mono">{JSON.stringify(ev.result)}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="small">
            Trạng thái giao dịch: <span className={`badge badge-${last.payment.status.toLowerCase()}`}>{last.payment.status}</span>
          </div>
        </div>
      )}
    </section>
  );
}
