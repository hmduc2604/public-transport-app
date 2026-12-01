/**
 * Dong thoi gian lich trinh ve nhu 1 tuyen giao thong: moi diem tham quan la 1 "ga",
 * chang di chuyen la doan tuyen to mau theo phuong tien (do dai ti le so phut), cho doi la net dut.
 */
import { Link } from 'react-router-dom';
import { MODE_META } from '../../utils/modes';
import { formatDistance, formatMoney } from '../../utils/format';
import { IssueSeverity, ItineraryEvaluation, ItineraryIssue, ItineraryTimelineItem, RoutePreference } from '../../types';

const SEV_RANK: Record<IssueSeverity, number> = { high: 0, medium: 1, low: 2, info: 3 };

function worst(issues: ItineraryIssue[]): IssueSeverity | null {
  return issues.length ? issues.reduce((a, b) => (SEV_RANK[b.severity] < SEV_RANK[a.severity] ? b : a)).severity : null;
}

function mapHref(leg: NonNullable<ItineraryTimelineItem['leg']>, time: string, pref: RoutePreference) {
  const p = new URLSearchParams({ from: leg.fromRef, to: leg.toRef, pref, time, auto: '1' });
  if (leg.fromRef.startsWith('geo:')) p.set('fromName', leg.fromName);
  if (leg.toRef.startsWith('geo:')) p.set('toName', leg.toName);
  return `/map?${p.toString()}`;
}

function TravelRail({ item }: { item: ItineraryTimelineItem }) {
  const steps = item.leg?.steps.length ? item.leg.steps : [{ mode: 'WALK' as const, minutes: item.minutes }];
  const total = steps.reduce((s, x) => s + Math.max(1, x.minutes + (('waitMinutes' in x && x.waitMinutes) || 0)), 0);
  return (
    <div className="itl-rail-seg" style={{ minHeight: Math.min(150, 46 + item.minutes * 0.6) }}>
      {steps.map((s, i) => (
        <span
          key={i}
          className={`itl-piece${s.mode === 'WALK' ? ' walk' : ''}`}
          style={{ flexGrow: Math.max(1, s.minutes) / total, borderColor: MODE_META[s.mode].color, background: s.mode === 'WALK' ? undefined : MODE_META[s.mode].color }}
        />
      ))}
    </div>
  );
}

export function ItineraryTimeline({ evaluation, preference, stopNames }: { evaluation: ItineraryEvaluation; preference: RoutePreference; stopNames: string[] }) {
  const issuesOf = (stopIndex?: number) => (stopIndex === undefined ? [] : evaluation.issues.filter((i) => i.stopIndex === stopIndex));
  let visitNo = 0;
  return (
    <ol className="itl" aria-label="Dòng thời gian lịch trình">
      {evaluation.timeline.map((it, k) => {
        if (it.kind === 'travel' && it.leg) {
          const leg = it.leg;
          const legIssues = evaluation.issues.filter((i) => it.issues?.includes(i.code) && (i.stopIndex === it.stopIndex || i.stopIndex === null));
          return (
            <li key={k} className="itl-row itl-travel">
              <span className="itl-time muted">{it.from}</span>
              <TravelRail item={it} />
              <div className="itl-body">
                <div className="route-chain">
                  {leg.steps.map((s, j) => (
                    <span key={j} className="route-chain-item">
                      {j > 0 && <span className="chev">›</span>}
                      <span className="chain-pill" style={{ borderColor: MODE_META[s.mode].color, color: MODE_META[s.mode].color }}>
                        {MODE_META[s.mode].icon} {s.mode === 'WALK' ? `${s.minutes}'` : s.routeCode}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="small muted">
                  {it.minutes} phút · {leg.fare ? formatMoney(leg.fare) : '0đ'} · đi bộ {formatDistance(leg.walking)}
                  {leg.transfers > 0 ? ` · ${leg.transfers} lần chuyển` : ''} ·{' '}
                  <Link to={mapHref(leg, it.from, preference)}>Xem trên bản đồ</Link>
                </div>
                {legIssues.map((i) => (
                  <div key={i.code} className={`itl-flag sev-${i.severity}`}>
                    {i.title}
                  </div>
                ))}
              </div>
            </li>
          );
        }
        if (it.kind === 'wait') {
          return (
            <li key={k} className="itl-row itl-wait">
              <span className="itl-time muted">{it.from}</span>
              <div className="itl-rail-seg wait" />
              <div className="itl-body small muted">
                ⏳ {it.name} · {it.minutes} phút
              </div>
            </li>
          );
        }
        if (it.kind === 'visit') {
          visitNo++;
          const iss = issuesOf(it.stopIndex).filter((i) => it.issues?.includes(i.code) || i.code === 'HOURS_UNCERTAIN');
          const sev = worst(iss);
          return (
            <li key={k} className="itl-row itl-visit">
              <span className="itl-time">
                <b>{it.from}</b>
              </span>
              <span className={`itl-node${sev ? ` sev-${sev}` : ''}`} aria-hidden>
                {visitNo}
              </span>
              <div className="itl-body">
                <div className="itl-title">
                  <b>{it.name}</b>
                  <span className="small muted">
                    {' '}
                    {it.from} – {it.to} · {it.minutes} phút
                  </span>
                </div>
                {it.note && <div className="small text-danger">{it.note}</div>}
                {iss.map((i) => (
                  <div key={i.code} className={`itl-flag sev-${i.severity}`}>
                    {i.title}
                  </div>
                ))}
              </div>
            </li>
          );
        }
        return (
          <li key={k} className={`itl-row itl-${it.kind}`}>
            <span className="itl-time">
              <b>{it.from}</b>
            </span>
            <span className="itl-node itl-terminal" aria-hidden />
            <div className="itl-body">
              <b>{it.kind === 'start' ? `Xuất phát: ${it.name}` : it.name}</b>
              {it.kind === 'end' && (
                <span className="small muted">
                  {' '}
                  · {stopNames.length} điểm
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function IssueList({ issues }: { issues: ItineraryIssue[] }) {
  if (!issues.length) return <p className="small muted">Không phát hiện vấn đề nào. 🎉</p>;
  return (
    <ul className="issue-list">
      {issues.map((i, k) => (
        <li key={k} className={`issue sev-${i.severity}`}>
          <span className="issue-sev">{{ high: 'Nghiêm trọng', medium: 'Cần lưu ý', low: 'Gợi ý', info: 'Thông tin' }[i.severity]}</span>
          <div>
            <b>{i.title}</b>
            <div className="small">{i.detail}</div>
            {i.suggestion && <div className="small muted">→ {i.suggestion}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}
