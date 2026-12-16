/**
 * BAN DO + TIM DUONG (UC02 View Transport Map + UC03 Find Route)
 *
 *   Chon diem di (A) + diem den (B)  ->  chon tieu chi  ->  POST /routing/search
 *   ->  hien Top 3 phuong an  ->  chon 1 phuong an  ->  ve tren ban do + chi tiet tung buoc
 *   ->  Luu lich su / Mua ve
 *
 * Phan quyen: khach (chua dang nhap) xem duoc ban do mang luoi, tram, tuyen va tim dia chi;
 * TIM LO TRINH bat buoc dang nhap (API /routing/search dung authenticate) -> bam "Tim duong"
 * khi chua dang nhap thi hien loi moi dang nhap, dang nhap xong quay lai dung cac diem da chon.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { MapView, stepCode } from '../components/MapView';
import { LocationPicker, PickedLocation } from '../components/LocationPicker';
import { RouteCard } from '../components/RouteCard';
import { RouteSteps } from '../components/RouteSteps';
import { ErrorBox } from '../components/Feedback';
import { transportApi } from '../services/transportApi';
import { attractionApi } from '../services/attractionApi';
import { routeApi } from '../services/routeApi';
import { geocodeApi } from '../services/geocodeApi';
import { ticketApi } from '../services/ticketApi';
import { errorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Attraction, RoutePreference, RoutingSearchResult, Station, TransportMode } from '../types';
import { MODE_META, PREFERENCE_META } from '../utils/modes';
import { formatDistance, formatMinutes, formatMoney, nowHHmm } from '../utils/format';

const MODES: TransportMode[] = ['BUS', 'METRO', 'BICYCLE', 'ELECTRIC_VEHICLE'];
const PREFS: RoutePreference[] = ['FASTEST', 'CHEAPEST', 'LEAST_WALKING', 'FEWEST_TRANSFERS'];

const fromStation = (s: Station): PickedLocation => ({
  input: { stationId: s.stationId, name: s.stationName },
  place: { name: s.stationName, latitude: s.latitude, longitude: s.longitude, stationId: s.stationId },
});
const fromAttraction = (a: Attraction): PickedLocation => ({
  input: { attractionId: a.attractionId, name: a.name },
  place: { name: a.name, latitude: a.latitude, longitude: a.longitude },
});

export default function MapPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [stations, setStations] = useState<Station[]>([]);
  const [attractions, setAttractions] = useState<Attraction[]>([]);
  const [visibleModes, setVisibleModes] = useState<Set<TransportMode>>(new Set(MODES));
  const [showAttractions, setShowAttractions] = useState(true);

  const [origin, setOrigin] = useState<PickedLocation | null>(null);
  const [destination, setDestination] = useState<PickedLocation | null>(null);
  const [picking, setPicking] = useState<'origin' | 'destination' | null>(null);
  const [preference, setPreference] = useState<RoutePreference>('FASTEST');
  const [departure, setDeparture] = useState(nowHHmm());

  const [result, setResult] = useState<RoutingSearchResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  // Khach bam "Tim duong" -> hien loi moi dang nhap thay vi goi API
  const [needLogin, setNeedLogin] = useState(false);
  // Xem lo trinh: mac dinh an tram / dia diem khac cho de nhin; buoc dang re chuot / dang chon
  const [showNetwork, setShowNetwork] = useState(false);
  const [hoverStep, setHoverStep] = useState<number | null>(null);
  const [pinnedStep, setPinnedStep] = useState<number | null>(null);
  const [fitStep, setFitStep] = useState<{ index: number; nonce: number } | null>(null);

  // 1. Tai du lieu ban do
  useEffect(() => {
    Promise.all([transportApi.stations(), attractionApi.list()])
      .then(([s, a]) => {
        setStations(s);
        setAttractions(a);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  // 2. Doc tham so URL: ?to=attraction:11  ?from=station:1  ?focus=attraction:3
  //    Tu Tro ly AI: ?from=geo:21.03,105.85&fromName=...&pref=LEAST_WALKING&time=08:30&auto=1 (tu tim luon)
  const autoSearch = useRef(params.get('auto') === '1');
  useEffect(() => {
    if (stations.length === 0 && attractions.length === 0) return;
    const resolve = (v: string | null, name?: string | null): PickedLocation | null => {
      if (!v) return null;
      const geo = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(v);
      if (geo) {
        const lat = Number(geo[1]);
        const lng = Number(geo[2]);
        const label = name || `Điểm đã chọn (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        return { input: { latitude: lat, longitude: lng, name: label }, place: { name: label, latitude: lat, longitude: lng } };
      }
      const [kind, idStr] = v.split(':');
      const id = Number(idStr);
      if (kind === 'attraction') {
        const a = attractions.find((x) => x.attractionId === id);
        return a ? fromAttraction(a) : null;
      }
      if (kind === 'station') {
        const s = stations.find((x) => x.stationId === id);
        return s ? fromStation(s) : null;
      }
      return null;
    };
    const to = resolve(params.get('to'), params.get('toName'));
    const from = resolve(params.get('from'), params.get('fromName'));
    const f = resolve(params.get('focus'));
    if (to) setDestination(to);
    if (from) setOrigin(from);
    if (f) setFocus([f.place.latitude, f.place.longitude]);
    const pref = params.get('pref') as RoutePreference | null;
    if (pref && PREFS.includes(pref)) setPreference(pref);
    const time = params.get('time');
    if (time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) setDeparture(time);
    if (!(from && to)) autoSearch.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations, attractions]);

  const selected = useMemo(
    () => result?.routes.find((r) => r.id === selectedId) ?? result?.routes[0] ?? null,
    [result, selectedId],
  );
  // Doi phuong an -> bo chon buoc cu
  useEffect(() => {
    setHoverStep(null);
    setPinnedStep(null);
    setFitStep(null);
  }, [selected?.id]);
  const activeStep = hoverStep ?? pinnedStep;
  const selectStep = (i: number) => {
    const same = pinnedStep === i;
    setPinnedStep(same ? null : i);
    setFitStep(same ? null : { index: i, nonce: Date.now() });
    // Dien thoai: ban do nam tren danh sach -> cuon len de thay doan vua chon
    if (!same && window.matchMedia('(max-width: 960px)').matches) {
      document.querySelector('.map-area')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  const networkVisible = !selected || showNetwork;

  // 3. Tim duong
  const search = useCallback(
    async (pref: RoutePreference = preference) => {
      if (!origin || !destination) return setError('Hãy chọn điểm đi và điểm đến');
      if (!user) {
        setResult(null);
        setError(null);
        setNeedLogin(true);
        return;
      }
      setNeedLogin(false);
      setSearching(true);
      setError(null);
      setSavedMsg(null);
      try {
        const r = await routeApi.search(origin.input, destination.input, pref, departure);
        setResult(r);
        setSelectedId(r.routes[0]?.id ?? null);
      } catch (e) {
        setResult(null);
        setError(errorMessage(e));
      } finally {
        setSearching(false);
      }
    },
    [origin, destination, preference, departure, user],
  );

  // Dang nhap / dang ky xong quay lai trang nay voi dung diem di, diem den, tieu chi, gio da chon va tim ngay
  const returnTo = useMemo(() => {
    const q = new URLSearchParams();
    const put = (key: 'from' | 'to', p: PickedLocation | null) => {
      if (!p) return;
      const i = p.input as { stationId?: number; attractionId?: number };
      if (i.stationId) q.set(key, `station:${i.stationId}`);
      else if (i.attractionId) q.set(key, `attraction:${i.attractionId}`);
      else {
        q.set(key, `geo:${p.place.latitude.toFixed(6)},${p.place.longitude.toFixed(6)}`);
        q.set(`${key}Name`, p.place.name);
      }
    };
    put('from', origin);
    put('to', destination);
    q.set('pref', preference);
    q.set('time', departure);
    if (origin && destination) q.set('auto', '1');
    return `/map?${q.toString()}`;
  }, [origin, destination, preference, departure]);

  // Mo tu Tro ly AI (auto=1): du diem di + diem den thi tim ngay 1 lan
  useEffect(() => {
    if (!autoSearch.current || !origin || !destination) return;
    autoSearch.current = false;
    search(preference);
  }, [origin, destination, preference, search]);

  // Tu dong tim lai khi doi tieu chi (neu da co ket qua)
  const changePreference = (p: RoutePreference) => {
    setPreference(p);
    if (result) search(p);
  };

  const onMapClick = (lat: number, lng: number) => {
    if (!picking) return;
    const v: PickedLocation = {
      input: { latitude: lat, longitude: lng, name: 'Điểm đã chọn' },
      place: { name: `Điểm đã chọn (${lat.toFixed(4)}, ${lng.toFixed(4)})`, latitude: lat, longitude: lng },
    };
    const set = picking === 'origin' ? setOrigin : setDestination;
    set(v);
    setPicking(null);
    // Doi ten diem vua bam thanh dia chi that gan nhat (OpenStreetMap), vd "20 Đường Thụy Khuê"
    geocodeApi
      .reverse(lat, lng)
      .then((r) => {
        if (!r?.name) return;
        const name = `Gần ${r.name}`;
        set((cur) =>
          cur && cur.place.latitude === lat && cur.place.longitude === lng
            ? { input: { ...cur.input, name }, place: { ...cur.place, name } }
            : cur,
        );
      })
      .catch(() => undefined);
  };

  const swap = () => {
    setOrigin(destination);
    setDestination(origin);
    setResult(null);
  };

  const saveTrip = async () => {
    if (!user) return navigate('/login', { state: { from: '/map' } });
    if (!selected || !result) return;
    try {
      await ticketApi.saveTrip({
        origin: result.origin.name,
        destination: result.destination.name,
        routeData: {
          preference: selected.preference,
          route: selected.summary,
          transfers: selected.transfers,
          duration: selected.totalDuration,
          fare: selected.totalFare,
          modes: selected.modes,
        },
      });
      setSavedMsg('Đã lưu vào lịch sử chuyến đi');
    } catch (e) {
      setSavedMsg(errorMessage(e));
    }
  };

  const buyTickets = () => {
    if (!selected) return;
    const modes = selected.modes.filter((m) => m !== 'WALK').join(',');
    navigate(`/tickets/buy?modes=${modes}`);
  };

  const toggleMode = (m: TransportMode) =>
    setVisibleModes((prev) => {
      const next = new Set(prev);
      next.has(m) ? next.delete(m) : next.add(m);
      return next;
    });

  return (
    <div className="map-page">
      <aside className="planner">
        <div className="planner-card">
          <h2 className="planner-title">Tìm lộ trình</h2>
          <LocationPicker
            label="Điểm đi"
            marker="A"
            value={origin}
            onChange={(v) => {
              setOrigin(v);
              setResult(null);
            }}
            stations={stations}
            attractions={attractions}
            onPickOnMap={() => setPicking('origin')}
            picking={picking === 'origin'}
          />
          <button className="swap-btn" onClick={swap} title="Đổi chiều" aria-label="Đổi chiều">
            ⇅
          </button>
          <LocationPicker
            label="Điểm đến"
            marker="B"
            value={destination}
            onChange={(v) => {
              setDestination(v);
              setResult(null);
            }}
            stations={stations}
            attractions={attractions}
            onPickOnMap={() => setPicking('destination')}
            picking={picking === 'destination'}
          />

          <div className="pref-tabs" role="tablist">
            {PREFS.map((p) => (
              <button
                key={p}
                role="tab"
                className={`pref-tab${preference === p ? ' active' : ''}`}
                onClick={() => changePreference(p)}
                title={PREFERENCE_META[p].hint}
              >
                <span>{PREFERENCE_META[p].icon}</span> {PREFERENCE_META[p].label}
              </button>
            ))}
          </div>

          <div className="row gap align-end">
            <label className="field grow">
              <span>Giờ xuất phát</span>
              <input className="input" type="time" value={departure} onChange={(e) => setDeparture(e.target.value)} />
            </label>
            <button className="btn btn-primary" onClick={() => search()} disabled={searching || !origin || !destination}>
              {searching ? 'Đang tìm...' : 'Tìm đường'}
            </button>
          </div>
          {error && <ErrorBox message={error} />}
          {needLogin && !user && (
            <div className="card" role="alert" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
              <strong>Đăng nhập để tìm lộ trình</strong>
              <p className="muted small" style={{ margin: '0.35rem 0 0.75rem' }}>
                Tìm lộ trình đa phương thức dành cho thành viên HanoiGo: hệ thống tính cả vé tháng còn hạn của bạn và cho
                phép lưu chuyến đi. Khi chưa đăng nhập, bạn vẫn xem được bản đồ mạng lưới, trạm, tuyến và tìm địa chỉ.
              </p>
              <div className="row gap">
                <Link to="/login" state={{ from: returnTo }} className="btn btn-primary">
                  Đăng nhập
                </Link>
                <Link to="/register" state={{ from: returnTo }} className="btn btn-ghost">
                  Đăng ký tài khoản mới
                </Link>
              </div>
            </div>
          )}
        </div>

        {result && (
          <div className="planner-results">
            <div className="results-head small muted">
              {result.routes.length} phương án · sắp xếp theo tiêu chí <strong>{PREFERENCE_META[result.preference].label}</strong> · tính
              trong {result.stats.computeTimeMs} ms
            </div>
            {result.stats.roadGeometry === false ? (
              <div className="alert alert-warn small">
                Không kết nối được máy chủ chỉ đường – lộ trình đang vẽ theo đường thẳng ước lượng.
              </div>
            ) : (
              <div className="results-note small muted">🛣️ Đường đi vẽ theo đường phố thật, Metro theo đường ray thật (OpenStreetMap, OSRM)</div>
            )}
            {result.routes.map((r) => (
              <RouteCard key={r.id} route={r} selected={selected?.id === r.id} onSelect={() => setSelectedId(r.id)} />
            ))}
          </div>
        )}

        {selected && result && (
          <div className="planner-card">
            <div className="row space-between">
              <h3>Chi tiết lộ trình</h3>
              <span className="muted small">Khởi hành {result.departureTime}</span>
            </div>
            <div className="summary-grid">
              <div>
                <div className="muted small">Thời gian</div>
                <strong>{formatMinutes(selected.totalDuration)}</strong>
              </div>
              <div>
                <div className="muted small">Chi phí</div>
                <strong>{formatMoney(selected.fareToPay)}</strong>
              </div>
              <div>
                <div className="muted small">Đi bộ</div>
                <strong>{formatDistance(selected.walkingDistance)}</strong>
              </div>
              <div>
                <div className="muted small">Chuyển tuyến</div>
                <strong>{selected.transfers}</strong>
              </div>
            </div>
            <p className="muted small route-hint">Rê chuột vào từng bước để làm nổi đoạn đó trên bản đồ, bấm để phóng to tới đoạn đó.</p>
            <RouteSteps
              route={selected}
              originName={result.origin.name}
              destinationName={result.destination.name}
              active={activeStep}
              onHover={setHoverStep}
              onSelect={selectStep}
            />
            <div className="row gap wrap">
              {selected.modes.some((m) => m !== 'WALK') && (
                <button className="btn btn-accent" onClick={buyTickets}>
                  <Icon name="ticket" size={18} /> Mua vé cho lộ trình
                </button>
              )}
              <button className="btn btn-ghost" onClick={saveTrip}>
                <Icon name="history" size={18} /> Lưu chuyến đi
              </button>
            </div>
            {savedMsg && (
              <div className="alert alert-info small">
                {savedMsg} {user && <Link to="/history">Xem lịch sử</Link>}
              </div>
            )}
          </div>
        )}
      </aside>

      <section className="map-area">
        <div className="map-legend">
          {selected && !showNetwork ? (
            <>
              {/* Che do tap trung: chu thich cac chang cua lo trinh, bam de bay toi chang do */}
              {selected.steps.map((st, i) =>
                st.mode === 'WALK' ? null : (
                  <button
                    key={i}
                    className={`legend-btn on route-key${activeStep === i ? ' active' : ''}`}
                    style={{ ['--c' as any]: MODE_META[st.mode].color }}
                    onClick={() => selectStep(i)}
                    onMouseEnter={() => setHoverStep(i)}
                    onMouseLeave={() => setHoverStep(null)}
                    title={`${st.from.name} → ${st.to.name}`}
                  >
                    {MODE_META[st.mode].icon} {stepCode(st) || MODE_META[st.mode].short}
                  </button>
                ),
              )}
              {selected.steps.some((st) => st.mode === 'WALK') && <span className="legend-walk">Đi bộ</span>}
              <button className="legend-btn legend-toggle" onClick={() => setShowNetwork(true)}>
                Hiện các trạm khác
              </button>
            </>
          ) : (
            <>
              {MODES.map((m) => (
                <button
                  key={m}
                  className={`legend-btn${visibleModes.has(m) ? ' on' : ''}`}
                  style={{ ['--c' as any]: MODE_META[m].color }}
                  onClick={() => toggleMode(m)}
                >
                  {MODE_META[m].icon} {MODE_META[m].short}
                </button>
              ))}
              <button className={`legend-btn${showAttractions ? ' on' : ''}`} onClick={() => setShowAttractions((v) => !v)}>
                📍 Địa điểm
              </button>
              {selected && (
                <button className="legend-btn legend-toggle" onClick={() => setShowNetwork(false)}>
                  Chỉ hiện lộ trình
                </button>
              )}
            </>
          )}
        </div>
        {picking && <div className="map-picking-banner">Bấm lên bản đồ để chọn {picking === 'origin' ? 'điểm đi' : 'điểm đến'} · <button className="link-btn" onClick={() => setPicking(null)}>Hủy</button></div>}
        <MapView
          className={`map map-full${picking ? ' map-picking' : ''}`}
          stations={stations}
          attractions={attractions}
          visibleModes={visibleModes}
          showAttractions={showAttractions}
          route={selected}
          showNetwork={networkVisible}
          activeStep={activeStep}
          fitStep={fitStep}
          onStepClick={selectStep}
          origin={origin?.place}
          destination={destination?.place}
          focus={focus}
          onMapClick={onMapClick}
          stationPopup={(s) => (
            <div className="popup-actions">
              <button className="btn btn-xs" onClick={() => setOrigin(fromStation(s))}>Đi từ đây</button>
              <button className="btn btn-xs btn-primary" onClick={() => setDestination(fromStation(s))}>Đến đây</button>
            </div>
          )}
          attractionPopup={(a) => (
            <div className="popup-actions">
              <button className="btn btn-xs" onClick={() => setOrigin(fromAttraction(a))}>Đi từ đây</button>
              <button className="btn btn-xs btn-primary" onClick={() => setDestination(fromAttraction(a))}>Đến đây</button>
              <Link to={`/attractions/${a.attractionId}`} className="btn btn-xs btn-ghost">Chi tiết</Link>
            </div>
          )}
        />
      </section>
    </div>
  );
}
