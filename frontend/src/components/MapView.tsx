/**
 * Ban do Leaflet + OpenStreetMap
 *  - Marker tram theo loai phuong tien (Bus / Metro / Xe dap / Xe dien)
 *  - Tram xe dap + xe dien CUNG VI TRI -> gop thanh 1 marker (popup liet ke ca 2)
 *  - Marker diem tham quan
 *  - Ve lo trinh (polyline) theo tung buoc, moi phuong tien 1 mau, di bo net cham
 *  - Khi dang xem 1 lo trinh: an cac tram / dia diem khac (che do tap trung), duong co vien de noi
 *    tren nen ban do, nhan "🚌 38" tai tram len xe, lam noi buoc dang chon va lam mo cac buoc khac
 */
import { Fragment, ReactNode, useEffect, useMemo } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { Attraction, Place, RouteResult, RouteStep, Station, TransportMode } from '../types';
import { MODE_META } from '../utils/modes';
import { categoryIcon } from './AttractionCard';
import { useTheme } from '../context/ThemeContext';

export const HANOI_CENTER: [number, number] = [21.0315, 105.8455];

const iconCache = new Map<string, L.DivIcon>();
function pinIcon(key: string, emoji: string, color: string, size = 30, extraClass = '') {
  const k = `${key}-${size}-${extraClass}`;
  if (!iconCache.has(k)) {
    iconCache.set(
      k,
      L.divIcon({
        className: 'pin-wrap',
        html: `<div class="pin ${extraClass}" style="background:${color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.52)}px">${emoji}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
      }),
    );
  }
  return iconCache.get(k)!;
}

/** Marker gop nhieu phuong tien tai cung 1 diem (vd. tram xe dap + xe dien) */
function comboIcon(modes: TransportMode[], size = 30) {
  const key = `combo-${modes.join('+')}-${size}`;
  if (!iconCache.has(key)) {
    const colors = modes.map((m) => MODE_META[m].color);
    const step = 100 / colors.length;
    const bg = `linear-gradient(135deg, ${colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
    const icons = modes.map((m) => MODE_META[m].icon).join('');
    iconCache.set(
      key,
      L.divIcon({
        className: 'pin-wrap',
        html: `<div class="pin pin-combo" style="background:${bg};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px">${icons}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
      }),
    );
  }
  return iconCache.get(key)!;
}

/** Kich thuoc marker: diem dung bus rat day -> nho hon */
const PIN_SIZE: Record<TransportMode, number> = { WALK: 20, BUS: 20, METRO: 28, BICYCLE: 26, ELECTRIC_VEHICLE: 26 };

/** Gom cac tram trung toa do (lam tron ~1m) thanh 1 nhom */
function groupByPosition(stations: Station[]) {
  const groups = new Map<string, Station[]>();
  for (const s of stations) {
    const k = `${s.latitude.toFixed(5)},${s.longitude.toFixed(5)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(s);
  }
  return [...groups.values()];
}

const originIcon = () => pinIcon('origin', 'A', '#13294B', 36, 'pin-endpoint');
const destIcon = () => pinIcon('dest', 'B', '#E0A526', 36, 'pin-endpoint');

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) });
  return null;
}

/** Chua cho cac nut loc phuong tien o tren cung ban do */
const FIT_PADDING = { paddingTopLeft: [40, 72] as L.PointTuple, paddingBottomRight: [40, 40] as L.PointTuple };

function FitTo({
  points,
  focus,
  stepPoints,
}: {
  points: [number, number][];
  focus?: [number, number] | null;
  stepPoints?: [number, number][] | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (points.length >= 2) map.fitBounds(L.latLngBounds(points), { ...FIT_PADDING, maxZoom: 16 });
  }, [map, points]);
  useEffect(() => {
    if (focus) map.flyTo(focus, Math.max(map.getZoom(), 16), { duration: 0.6 });
  }, [map, focus]);
  useEffect(() => {
    if (stepPoints && stepPoints.length >= 2) map.flyToBounds(L.latLngBounds(stepPoints), { ...FIT_PADDING, maxZoom: 17, duration: 0.6 });
    else if (stepPoints?.length === 1) map.flyTo(stepPoints[0], 17, { duration: 0.6 });
  }, [map, stepPoints]);
  return null;
}

/** Ma tuyen ngan hien tren ban do: 38, 2A (METRO2A), khong co voi xe dap / xe dien */
export function stepCode(step: RouteStep): string {
  if (step.mode === 'BICYCLE' || step.mode === 'ELECTRIC_VEHICLE' || step.mode === 'WALK') return '';
  return (step.routeCode ?? '').replace(/^METRO/, '');
}

/** Nhan tai tram len xe: "🚌 38", "🚇 2A", "🚲 Lấy xe" */
function boardIcon(step: RouteStep, dim: boolean) {
  const m = MODE_META[step.mode];
  const code = stepCode(step) || 'Lấy xe';
  return L.divIcon({
    className: 'route-badge-wrap',
    html: `<div class="route-badge${dim ? ' dim' : ''}" style="--c:${m.color}"><span>${m.icon}</span>${code}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export interface MapViewProps {
  stations?: Station[];
  attractions?: Attraction[];
  visibleModes?: Set<TransportMode>;
  showAttractions?: boolean;
  route?: RouteResult | null;
  origin?: Place | null;
  destination?: Place | null;
  focus?: [number, number] | null;
  onMapClick?: (lat: number, lng: number) => void;
  stationPopup?: (s: Station) => ReactNode;
  attractionPopup?: (a: Attraction) => ReactNode;
  className?: string;
  /** false: an tram / dia diem khac, chi de lai lo trinh (mac dinh true) */
  showNetwork?: boolean;
  /** buoc dang duoc chon / re chuot: lam noi, cac buoc khac mo di */
  activeStep?: number | null;
  /** doi gia tri -> ban do bay toi buoc nay */
  fitStep?: { index: number; nonce: number } | null;
  onStepClick?: (index: number) => void;
}

export function MapView({
  stations = [],
  attractions = [],
  visibleModes,
  showAttractions = true,
  route,
  origin,
  destination,
  focus,
  onMapClick,
  stationPopup,
  attractionPopup,
  className,
  showNetwork = true,
  activeStep = null,
  fitStep = null,
  onStepClick,
}: MapViewProps) {
  const { theme } = useTheme();
  // Vien quanh duong di: tach duong khoi nen ban do (sang: trang, toi: xanh muc dam)
  const casing = theme === 'dark' ? '#0b1322' : '#ffffff';
  const stepPoints = useMemo(
    () => (fitStep && route?.steps[fitStep.index] ? [...route.steps[fitStep.index].path] : null),
    // nonce: bam lai cung 1 buoc van bay toi
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fitStep?.index, fitStep?.nonce, route],
  );
  const routePoints = useMemo<[number, number][]>(() => {
    if (!route) {
      const pts: [number, number][] = [];
      if (origin) pts.push([origin.latitude, origin.longitude]);
      if (destination) pts.push([destination.latitude, destination.longitude]);
      return pts;
    }
    return route.steps.flatMap((s) => s.path);
  }, [route, origin, destination]);

  const stationGroups = useMemo(
    () => (showNetwork ? groupByPosition(visibleModes ? stations.filter((s) => visibleModes.has(s.mode)) : stations) : []),
    [stations, visibleModes, showNetwork],
  );

  return (
    <MapContainer center={HANOI_CENTER} zoom={14} className={className ?? 'map'} scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {onMapClick && <ClickHandler onClick={onMapClick} />}
      <FitTo points={routePoints} focus={focus} stepPoints={stepPoints} />

      {stationGroups.map((group) => {
        const first = group[0];
        if (group.length === 1) {
          const m = MODE_META[first.mode];
          return (
            <Marker
              key={`s-${first.stationId}`}
              position={[first.latitude, first.longitude]}
              icon={pinIcon(first.mode, m.icon, m.color, PIN_SIZE[first.mode])}
            >
              <Popup>
                <div className="popup">
                  <div className="popup-kicker" style={{ color: m.color }}>
                    {m.icon} {m.label} · {first.stationCode}
                  </div>
                  <strong>{first.stationName}</strong>
                  {first.address && <div className="muted">{first.address}</div>}
                  {stationPopup?.(first)}
                </div>
              </Popup>
            </Marker>
          );
        }
        // Nhieu phuong tien chung 1 vi tri (tram xe dap + xe dien)
        const modes = [...new Set(group.map((x) => x.mode))];
        return (
          <Marker
            key={`g-${group.map((x) => x.stationId).join('-')}`}
            position={[first.latitude, first.longitude]}
            icon={comboIcon(modes)}
          >
            <Popup>
              <div className="popup">
                <div className="popup-kicker">{modes.map((m) => MODE_META[m].label).join(' + ')} · cùng vị trí</div>
                {first.address && <div className="muted">{first.address}</div>}
                {group.map((x) => (
                  <div key={x.stationId} className="popup-sub">
                    <div className="popup-kicker" style={{ color: MODE_META[x.mode].color }}>
                      {MODE_META[x.mode].icon} {MODE_META[x.mode].label} · {x.stationCode}
                    </div>
                    <strong>{x.stationName}</strong>
                    {stationPopup?.(x)}
                  </div>
                ))}
              </div>
            </Popup>
          </Marker>
        );
      })}

      {showNetwork &&
        showAttractions &&
        attractions.map((a) => (
          <Marker
            key={`a-${a.attractionId}`}
            position={[a.latitude, a.longitude]}
            icon={pinIcon(`attr-${categoryIcon(a.category, a.name)}`, categoryIcon(a.category, a.name), '#ffffff', 30, 'pin-attraction')}
          >
            <Popup>
              <div className="popup">
                <div className="popup-kicker">📍 {a.category}</div>
                <strong>{a.name}</strong>
                {a.description && <div className="muted clamp-2">{a.description}</div>}
                {attractionPopup?.(a)}
              </div>
            </Popup>
          </Marker>
        ))}

      {/* Duong di: vien + net mau, buoc dang chon noi len, cac buoc khac mo di */}
      {route?.steps.map((step, i) => {
        const m = MODE_META[step.mode];
        const walk = step.mode === 'WALK';
        const on = activeStep === i;
        const dim = activeStep !== null && !on;
        const weight = (walk ? 5 : 7) + (on ? 2 : 0);
        const code = stepCode(step);
        return (
          <Fragment key={`${route.id}-${i}`}>
            <Polyline
              positions={step.path}
              interactive={false}
              pathOptions={{ color: casing, weight: weight + 5, opacity: dim ? 0.3 : 0.95, lineCap: 'round', lineJoin: 'round' }}
            />
            <Polyline
              positions={step.path}
              eventHandlers={{ click: () => onStepClick?.(i) }}
              pathOptions={{
                color: m.color,
                weight,
                opacity: dim ? 0.3 : 1,
                dashArray: walk ? '1 11' : undefined,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            >
              <Tooltip sticky>
                <strong>
                  {m.icon} {walk ? 'Đi bộ' : `${m.label}${code ? ` ${code}` : ''}`}
                </strong>
                {' '}
                {step.duration} phút
                <br />
                {step.from.name} → {step.to.name}
              </Tooltip>
            </Polyline>
          </Fragment>
        );
      })}

      {/* Tram dung giua: cham nho cung mau tuyen */}
      {route?.steps.flatMap((s, i) =>
        s.mode === 'WALK'
          ? []
          : (s.stops ?? []).slice(1, -1).map((p, j) => (
              <Marker
                key={`stop-${i}-${p.stationId ?? j}-${j}`}
                position={[p.latitude, p.longitude]}
                icon={pinIcon(`stop-${s.mode}`, '', MODE_META[s.mode].color, 12, 'pin-stop')}
                opacity={activeStep !== null && activeStep !== i ? 0.35 : 1}
              >
                <Popup>
                  <strong>{p.name}</strong>
                  <div className="muted">
                    {MODE_META[s.mode].icon} {MODE_META[s.mode].label} {stepCode(s)}
                  </div>
                </Popup>
              </Marker>
            )),
      )}

      {/* Tram len / xuong xe: vong tron to hon; tram len co nhan ma tuyen */}
      {route?.steps.flatMap((s, i) => {
        if (s.mode === 'WALK') return [];
        const color = MODE_META[s.mode].color;
        const dim = activeStep !== null && activeStep !== i;
        return [
          <Marker
            key={`alight-${i}`}
            position={[s.to.latitude, s.to.longitude]}
            icon={pinIcon(`end-${s.mode}`, '', color, 18, 'pin-board')}
            opacity={dim ? 0.35 : 1}
            zIndexOffset={400}
          >
            <Popup>
              <strong>Xuống: {s.to.name}</strong>
            </Popup>
          </Marker>,
          <Marker
            key={`board-${i}`}
            position={[s.from.latitude, s.from.longitude]}
            icon={pinIcon(`end-${s.mode}`, '', color, 18, 'pin-board')}
            opacity={dim ? 0.35 : 1}
            zIndexOffset={500}
          >
            <Popup>
              <strong>Lên: {s.from.name}</strong>
            </Popup>
          </Marker>,
          <Marker
            key={`badge-${i}`}
            position={[s.from.latitude, s.from.longitude]}
            icon={boardIcon(s, dim)}
            zIndexOffset={600}
            eventHandlers={{ click: () => onStepClick?.(i) }}
          />,
        ];
      })}

      {origin && (
        <Marker position={[origin.latitude, origin.longitude]} icon={originIcon()} zIndexOffset={1000}>
          <Popup>
            <strong>Điểm đi:</strong> {origin.name}
          </Popup>
        </Marker>
      )}
      {destination && (
        <Marker position={[destination.latitude, destination.longitude]} icon={destIcon()} zIndexOffset={1000}>
          <Popup>
            <strong>Điểm đến:</strong> {destination.name}
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
