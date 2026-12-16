/**
 * Chi tiet tung buoc cua lo trinh (timeline).
 * Re chuot vao 1 buoc -> ban do lam noi doan do; bam -> ban do bay toi doan do.
 */
import { KeyboardEvent } from 'react';
import { RouteResult } from '../types';
import { formatDistance, formatMoney } from '../utils/format';
import { MODE_META } from '../utils/modes';
import { stepCode } from './MapView';

interface Props {
  route: RouteResult;
  originName: string;
  destinationName: string;
  /** buoc dang duoc chon tren ban do */
  active?: number | null;
  onHover?: (index: number | null) => void;
  onSelect?: (index: number) => void;
}

export function RouteSteps({ route, originName, destinationName, active = null, onHover, onSelect }: Props) {
  const interactive = Boolean(onSelect);
  return (
    <ol className="timeline" onMouseLeave={() => onHover?.(null)}>
      <li className="tl-point">
        <span className="loc-marker loc-marker-A">A</span>
        <strong>{originName}</strong>
      </li>
      {route.steps.map((s, i) => {
        const m = MODE_META[s.mode];
        const code = stepCode(s);
        const onKey = (e: KeyboardEvent<HTMLLIElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect?.(i);
          }
        };
        return (
          <li
            key={i}
            className={`tl-step${interactive ? ' tl-step-interactive' : ''}${active === i ? ' active' : ''}`}
            style={{ ['--c' as any]: m.color }}
            onMouseEnter={() => onHover?.(i)}
            onFocus={() => onHover?.(i)}
            onClick={() => onSelect?.(i)}
            onKeyDown={interactive ? onKey : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-current={active === i ? 'step' : undefined}
            title={interactive ? 'Xem đoạn này trên bản đồ' : undefined}
          >
            <div className="tl-line" data-walk={s.mode === 'WALK'} />
            <div className="tl-body">
              <div className="tl-title">
                <span className="tl-icon" style={{ background: m.color }}>
                  {m.icon}
                </span>
                <span>
                  {code && (
                    <span className="tl-code" style={{ ['--c' as any]: m.color }}>
                      {code}
                    </span>
                  )}
                  {s.instruction}
                </span>
              </div>
              <div className="tl-meta muted small">
                <span>{s.duration} phút</span>
                <span>{formatDistance(s.distance)}</span>
                {s.waitTime ? <span>chờ ~{s.waitTime} phút</span> : null}
                {s.mode !== 'WALK' && <span>{s.coveredByPass ? '🎫 Vé tháng' : formatMoney(s.fare)}</span>}
              </div>
              {s.serviceEnded && (
                <div className="tl-ended small">⚠ Theo lịch chạy, tuyến này đã hết chuyến sau giờ bạn tới {s.from.name}.</div>
              )}
              {s.nextDepartures && s.nextDepartures.length > 0 && (
                <div className="tl-departures small">
                  Chuyến tới tại {s.from.name}:{' '}
                  {s.nextDepartures.map((t) => (
                    <span key={t} className="time-chip">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {s.stops && s.stops.length > 2 && (
                <details className="tl-stops small" onClick={(e) => e.stopPropagation()}>
                  <summary>{s.stops.length - 2} trạm dừng giữa</summary>
                  <ul>
                    {s.stops.slice(1, -1).map((p, j) => (
                      <li key={j}>{p.name}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </li>
        );
      })}
      <li className="tl-point">
        <span className="loc-marker loc-marker-B">B</span>
        <strong>{destinationName}</strong>
      </li>
    </ol>
  );
}
