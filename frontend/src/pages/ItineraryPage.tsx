/**
 * KIEM TRA & TOI UU LICH TRINH
 *   Nhap lich trinh (viet tu do -> AI doc, hoac chon tung diem) -> backend mo phong ca ngay voi lo trinh that,
 *   bo luat cham diem 0-100, thuat toan TSP co khung gio tim thu tu tot hon, Gemini viet nhan xet (co nguon RAG).
 */
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { itineraryApi } from '../services/itineraryApi';
import { attractionApi } from '../services/attractionApi';
import { errorMessage } from '../services/api';
import { useAsync } from '../utils/useAsync';
import { ErrorBox } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { RichText, SourceList } from '../components/RichText';
import { ItineraryTimeline, IssueList } from '../components/itinerary/ItineraryTimeline';
import { PREFERENCE_META } from '../utils/modes';
import { formatDistance, formatMoney } from '../utils/format';
import { ItineraryCheckResult, ItineraryGoal, ParsedItinerary, RoutePreference } from '../types';

interface Row {
  id: number;
  place: string;
  ref?: string;
  time: string;
  stay: string;
  goal: '' | ItineraryGoal;
  fixed: boolean;
}

const GOALS: { value: '' | ItineraryGoal; label: string }[] = [
  { value: '', label: 'Tham quan' },
  { value: 'MEAL', label: 'Ăn uống' },
  { value: 'SUNSET', label: 'Ngắm hoàng hôn' },
  { value: 'SUNRISE', label: 'Ngắm bình minh' },
];

const EXAMPLES = [
  'Sáng mai 8h đi Văn Miếu, rồi Lăng Bác, trưa ăn ở phố cổ, chiều Hoàng thành Thăng Long, 17h ra Hồ Tây ngắm hoàng hôn',
  'Thứ bảy này mình ở Nhà hát Lớn, đi Hồ Gươm, Nhà tù Hỏa Lò, Bảo tàng Lịch sử Quốc gia, Cầu Long Biên rồi về lại khách sạn, ít đi bộ thôi',
];

let seq = 1;
const newRow = (p: Partial<Row> = {}): Row => ({ id: seq++, place: '', time: '', stay: '', goal: '', fixed: false, ...p });
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export default function ItineraryPage() {
  const [params] = useSearchParams();
  const { data: attractions } = useAsync(() => attractionApi.list({ sort: 'popular' }), []);
  const [tab, setTab] = useState<'text' | 'list'>(params.get('stops') ? 'list' : 'text');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([newRow(), newRow()]);
  const [date, setDate] = useState(todayIso());
  const [startTime, setStartTime] = useState('08:00');
  const [start, setStart] = useState('');
  const [startRef, setStartRef] = useState<string | undefined>();
  const [returnToStart, setReturnToStart] = useState(false);
  const [pref, setPref] = useState<RoutePreference>('FASTEST');
  const [busy, setBusy] = useState<'' | 'parse' | 'check'>('');
  const [error, setError] = useState<string | null>(null);
  const [parseInfo, setParseInfo] = useState<ParsedItinerary | null>(null);
  const [result, setResult] = useState<ItineraryCheckResult | null>(null);
  const [view, setView] = useState<'original' | 'optimized'>('original');
  const resultRef = useRef<HTMLDivElement>(null);
  const autoRan = useRef(false);

  const byName = useMemo(() => new Map((attractions ?? []).map((a) => [a.name.toLowerCase(), a])), [attractions]);
  const nameOfRef = (ref: string) => {
    const m = /^attraction:(\d+)$/.exec(ref);
    return (m && attractions?.find((a) => a.attractionId === Number(m[1]))?.name) || ref;
  };

  // Mo tu tro ly AI / link chia se: ?stops=attraction:1,attraction:2&times=08:00,&date=...&time=...&pref=...&start=...&auto=1
  useEffect(() => {
    if (autoRan.current || !attractions) return;
    const stops = params.get('stops');
    if (!stops) return;
    autoRan.current = true;
    const times = (params.get('times') ?? '').split(',');
    const next = stops.split(',').filter(Boolean).map((ref, i) => newRow({ place: nameOfRef(ref), ref, time: times[i] ?? '' }));
    setRows(next.length ? next : [newRow()]);
    if (params.get('date')) setDate(params.get('date')!);
    if (params.get('time')) setStartTime(params.get('time')!);
    if (params.get('pref') && params.get('pref')! in PREFERENCE_META) setPref(params.get('pref') as RoutePreference);
    if (params.get('start')) {
      setStartRef(params.get('start')!);
      setStart(nameOfRef(params.get('start')!));
    }
    setTab('list');
    if (params.get('auto') === '1') setTimeout(() => document.getElementById('itinerary-submit')?.click(), 50);
  }, [attractions]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const copy = [...rs];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  const placeOf = (r: Row) => r.ref ?? (byName.get(r.place.trim().toLowerCase()) ? `attraction:${byName.get(r.place.trim().toLowerCase())!.attractionId}` : r.place.trim());

  const applyParsed = (p: ParsedItinerary) => {
    setParseInfo(p);
    if (p.stops.length) setRows(p.stops.map((s) => newRow({ place: s.name, ref: s.ref, time: s.time ?? '', stay: s.stayMinutes ? String(s.stayMinutes) : '', goal: s.goal ?? '' })));
    if (p.date) setDate(p.date);
    if (p.startTime) setStartTime(p.startTime);
    if (p.start) {
      setStart(p.start.name);
      setStartRef(p.start.ref);
    }
    setReturnToStart(p.returnToStart);
    if (p.preference) setPref(p.preference);
    return p;
  };

  const parse = async () => {
    setBusy('parse');
    setError(null);
    try {
      const p = applyParsed(await itineraryApi.parse(text));
      if (!p.stops.length) setError('Chưa đọc được địa điểm nào. Hãy ghi rõ tên địa điểm, cách nhau bằng dấu phẩy.');
      else setTab('list');
      return p;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy('');
    }
  };

  const check = async (e?: FormEvent, override?: { rows?: Row[]; parsed?: ParsedItinerary | null }) => {
    e?.preventDefault();
    setError(null);
    let list = override?.rows ?? rows;
    let p = override?.parsed;
    if (!override && tab === 'text') {
      if (text.trim().length < 3) return setError('Hãy viết lịch trình của bạn hoặc chuyển sang "Chọn từng điểm".');
      p = await parse();
      if (!p?.stops.length) return;
      list = p.stops.map((s) => newRow({ place: s.name, ref: s.ref, time: s.time ?? '', stay: s.stayMinutes ? String(s.stayMinutes) : '', goal: s.goal ?? '' }));
    }
    const stops = list.filter((r) => r.place.trim());
    if (!stops.length) return setError('Thêm ít nhất 1 điểm.');
    setBusy('check');
    try {
      const r = await itineraryApi.check({
        date: p?.date ?? date,
        startTime: p?.startTime ?? startTime,
        start: p?.start?.ref ?? (start.trim() ? startRef ?? (byName.get(start.trim().toLowerCase()) ? `attraction:${byName.get(start.trim().toLowerCase())!.attractionId}` : start.trim()) : null),
        returnToStart: p ? p.returnToStart : returnToStart,
        preference: p?.preference ?? pref,
        stops: stops.map((r) => ({ place: placeOf(r), time: r.time || null, stayMinutes: r.stay ? Number(r.stay) : null, goal: r.goal || null, fixed: r.fixed })),
      });
      setResult(r);
      setView('original');
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (ex) {
      setError(errorMessage(ex));
    } finally {
      setBusy('');
    }
  };

  /** Ap dung phuong an de xuat: sap lai danh sach theo thu tu moi (bo diem nghi) roi kiem tra lai */
  const applyOptimized = () => {
    if (!result?.optimized) return;
    const stops = rows.filter((r) => r.place.trim());
    const next = result.optimized.order.map((i) => stops[i]).filter(Boolean);
    setRows(next);
    setTab('list');
    check(undefined, { rows: next, parsed: null });
  };

  const useMyLocation = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        setStart('Vị trí của tôi');
        setStartRef(`geo:${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`);
      },
      () => setError('Không lấy được vị trí. Hãy cho phép trình duyệt truy cập vị trí.'),
    );

  const ev = result ? (view === 'optimized' && result.optimized ? result.optimized : result.original) : null;
  const stopNames = result?.stops.map((s) => s.name) ?? [];

  return (
    <div className="page itinerary-page">
      <header className="itin-head">
        <h1>Kiểm tra lịch trình</h1>
        <p className="muted">
          Viết lịch trình tham quan trong ngày. HanoiGo tính lộ trình thật giữa các điểm, kiểm tra giờ mở cửa theo đúng ngày đi, giờ hẹn, giờ ăn, hoàng
          hôn, quãng đi bộ, rồi chấm điểm và tìm thứ tự đi tốt hơn.
        </p>
      </header>

      <div className="itin-layout">
        <form className="card itin-form" onSubmit={check} noValidate>
          <div className="seg" role="tablist" aria-label="Cách nhập lịch trình">
            <button type="button" role="tab" aria-selected={tab === 'text'} className={`seg-btn${tab === 'text' ? ' active' : ''}`} onClick={() => setTab('text')}>
              Viết tự do
              <span className="small">AI đọc giúp</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === 'list'} className={`seg-btn${tab === 'list' ? ' active' : ''}`} onClick={() => setTab('list')}>
              Chọn từng điểm
              <span className="small">{rows.filter((r) => r.place.trim()).length} điểm</span>
            </button>
          </div>

          {tab === 'text' ? (
            <>
              <label className="field">
                <span>Lịch trình của bạn</span>
                <textarea
                  className="input itin-text"
                  rows={6}
                  maxLength={1500}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Vd: Thứ bảy, 8h xuất phát từ khách sạn ở phố cổ, đi Văn Miếu, rồi Lăng Bác, trưa ăn bún chả, chiều Hồ Tây ngắm hoàng hôn"
                />
              </label>
              <div className="itin-examples">
                {EXAMPLES.map((x) => (
                  <button key={x} type="button" className="chip chip-btn" onClick={() => setText(x)}>
                    {x.length > 64 ? `${x.slice(0, 62)}…` : x}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={parse} disabled={busy !== '' || text.trim().length < 3}>
                {busy === 'parse' ? 'AI đang đọc...' : 'Chỉ đọc thành danh sách điểm'}
              </button>
            </>
          ) : (
            <>
              <datalist id="itin-places">
                {attractions?.map((a) => <option key={a.attractionId} value={a.name} />)}
              </datalist>
              <ol className="itin-rows">
                {rows.map((r, i) => (
                  <li key={r.id} className="itin-row">
                    <span className="itin-no" aria-hidden>
                      {i + 1}
                    </span>
                    <div className="itin-row-main">
                      <input
                        className="input"
                        list="itin-places"
                        aria-label={`Địa điểm ${i + 1}`}
                        placeholder="Tên địa điểm"
                        value={r.place}
                        onChange={(e) => update(r.id, { place: e.target.value, ref: undefined })}
                      />
                      <div className="itin-row-opts">
                        <label className="sr-only" htmlFor={`t${r.id}`}>Giờ hẹn</label>
                        <input id={`t${r.id}`} className="input" type="time" value={r.time} onChange={(e) => update(r.id, { time: e.target.value })} title="Giờ muốn có mặt (không bắt buộc)" />
                        <input className="input" type="number" min={0} max={600} step={5} placeholder="Phút ở" value={r.stay} onChange={(e) => update(r.id, { stay: e.target.value })} aria-label="Số phút ở lại" title="Để trống: dùng thời gian tham quan gợi ý" />
                        <select className="input" value={r.goal} onChange={(e) => update(r.id, { goal: e.target.value as Row['goal'] })} aria-label="Mục đích">
                          {GOALS.map((g) => (
                            <option key={g.value} value={g.value}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="itin-row-tools">
                      <button type="button" className={`icon-btn itin-pin${r.fixed ? ' on' : ''}`} onClick={() => update(r.id, { fixed: !r.fixed })} title={r.fixed ? 'Đang ghim vị trí khi tối ưu' : 'Ghim vị trí khi tối ưu'} aria-pressed={r.fixed}>
                        📌
                      </button>
                      <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Lên">
                        ↑
                      </button>
                      <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Xuống">
                        ↓
                      </button>
                      <button type="button" className="icon-btn" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.id !== r.id) : [newRow()]))} aria-label="Xóa điểm">
                        ✕
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => [...rs, newRow()])} disabled={rows.length >= 10}>
                <Icon name="plus" size={14} /> Thêm điểm
              </button>
            </>
          )}

          {parseInfo && (parseInfo.unresolved.length > 0 || parseInfo.mode === 'basic') && (
            <div className="alert alert-warn small">
              <span>
                {parseInfo.mode === 'basic' && 'AI đang bận nên hệ thống tự đọc theo từ khóa. '}
                {parseInfo.unresolved.length > 0 && <>Chưa tìm thấy: {parseInfo.unresolved.join(', ')}.</>}
              </span>
            </div>
          )}

          <div className="itin-settings">
            <label className="field">
              <span>Ngày đi</span>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="field">
              <span>Bắt đầu lúc</span>
              <input className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </label>
            <label className="field itin-start">
              <span>Xuất phát từ (không bắt buộc)</span>
              <div className="row gap">
                <input
                  className="input"
                  list="itin-places-start"
                  value={start}
                  placeholder="Khách sạn, nhà, địa điểm..."
                  onChange={(e) => {
                    setStart(e.target.value);
                    setStartRef(undefined);
                  }}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={useMyLocation} title="Dùng vị trí của tôi">
                  <Icon name="locate" size={16} />
                </button>
              </div>
              <datalist id="itin-places-start">
                {attractions?.map((a) => <option key={a.attractionId} value={a.name} />)}
              </datalist>
            </label>
            <label className="field">
              <span>Tiêu chí đi lại</span>
              <select className="input" value={pref} onChange={(e) => setPref(e.target.value as RoutePreference)}>
                {Object.entries(PREFERENCE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="row gap small itin-return">
              <input type="checkbox" checked={returnToStart} onChange={(e) => setReturnToStart(e.target.checked)} disabled={!start.trim()} /> Cuối ngày quay về nơi
              xuất phát
            </label>
          </div>

          {error && <ErrorBox message={error} />}
          <button id="itinerary-submit" className="btn btn-primary btn-block btn-lg" disabled={busy !== ''}>
            {busy === 'parse' ? 'AI đang đọc lịch trình...' : busy === 'check' ? 'Đang tính lộ trình và kiểm tra...' : 'Kiểm tra lịch trình'}
          </button>
        </form>

        <section className="itin-result" ref={resultRef} aria-live="polite">
          {!result && (
            <div className="card itin-empty">
              <h3>Hệ thống kiểm tra những gì?</h3>
              <ul className="itin-checks small">
                <li>Giờ mở cửa và ngày nghỉ của từng địa điểm theo đúng ngày đi (mùa hè, mùa đông, cuối tuần)</li>
                <li>Kịp giờ hẹn không, có phải chờ mở cửa, có đóng cửa giữa chừng</li>
                <li>Thời gian di chuyển thật bằng xe buýt, Metro, xe đạp, xe điện, đi bộ</li>
                <li>Giờ ăn trưa, hoàng hôn, quãng đi bộ, chuyến xe cuối ngày</li>
                <li>Thứ tự đi tốt nhất (thuật toán người du lịch có khung giờ) và nhận xét của AI</li>
              </ul>
            </div>
          )}

          {result && ev && (
            <>
              <div className={`card itin-score grade-${ev.grade}`}>
                <div className="itin-score-main">
                  <div className="itin-score-num">
                    {ev.score}
                    <small>/100</small>
                  </div>
                  <div>
                    <div className="itin-grade">{ev.gradeLabel}</div>
                    <div className="small muted">
                      {result.weekday}, {result.date.split('-').reverse().join('/')} · mặt trời lặn {result.sunset}
                    </div>
                  </div>
                </div>
                <dl className="itin-stats">
                  <div>
                    <dt>Kết thúc</dt>
                    <dd>{ev.totals.end}</dd>
                  </div>
                  <div>
                    <dt>Di chuyển</dt>
                    <dd>{ev.totals.travelMinutes} phút</dd>
                  </div>
                  <div>
                    <dt>Đi bộ</dt>
                    <dd>{formatDistance(ev.totals.walkingMeters)}</dd>
                  </div>
                  <div>
                    <dt>Tiền vé xe</dt>
                    <dd>{formatMoney(ev.totals.fare)}</dd>
                  </div>
                </dl>
              </div>

              {result.optimized && result.improvement && (
                <div className="card itin-better">
                  <div className="row space-between wrap gap">
                    <div>
                      <b>Có cách sắp xếp tốt hơn: {result.optimized.score} điểm</b>
                      <span className="small muted"> ({result.improvement.scoreGain >= 0 ? '+' : ''}{result.improvement.scoreGain} điểm)</span>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={applyOptimized} disabled={busy !== ''}>
                      Áp dụng phương án đề xuất
                    </button>
                  </div>
                  <ul className="small">
                    {result.improvement.changes.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.review && (
                <div className="card itin-review">
                  <div className="itin-review-head small">
                    <Icon name="sparkles" size={14} /> Nhận xét {result.review.mode === 'ai' ? 'của AI' : 'tự động'}
                  </div>
                  <RichText text={result.review.summary} sources={result.review.sources} />
                  {result.review.advice.length > 0 && <RichText text={result.review.advice.map((a) => `- ${a}`).join('\n')} sources={result.review.sources} />}
                  <SourceList sources={result.review.sources} />
                </div>
              )}

              <div className="card">
                {result.optimized && (
                  <div className="seg itin-view" role="tablist" aria-label="Phương án">
                    <button type="button" role="tab" aria-selected={view === 'original'} className={`seg-btn${view === 'original' ? ' active' : ''}`} onClick={() => setView('original')}>
                      Lịch trình của bạn
                      <span className="small">{result.original.score} điểm · xong {result.original.totals.end}</span>
                    </button>
                    <button type="button" role="tab" aria-selected={view === 'optimized'} className={`seg-btn${view === 'optimized' ? ' active' : ''}`} onClick={() => setView('optimized')}>
                      Phương án đề xuất
                      <span className="small">{result.optimized.score} điểm · xong {result.optimized.totals.end}</span>
                    </button>
                  </div>
                )}
                {view === 'optimized' && result.dropped.length > 0 && (
                  <div className="alert alert-warn small">
                    <span>Đã bỏ: {result.dropped.map((d) => `${d.name} (${d.reason.toLowerCase()})`).join(', ')}</span>
                  </div>
                )}
                <ItineraryTimeline evaluation={ev} preference={result.preference} stopNames={stopNames} />
              </div>

              <div className="card">
                <h3>Vấn đề phát hiện ({ev.issues.filter((i) => i.severity !== 'info').length})</h3>
                <IssueList issues={ev.issues} />
              </div>

              {result.optimizer && (
                <p className="small muted itin-tech">
                  Tối ưu: {result.optimizer.method} · đã xét {result.optimizer.exploredNodes.toLocaleString('vi-VN')} nút · ma trận {result.optimizer.matrixLegs}{' '}
                  chặng · {result.tookMs} ms. Lộ trình từng chặng có thể xem chi tiết trên <Link to="/map">bản đồ</Link>.
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
