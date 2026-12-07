/**
 * O nhap diem di / diem den:
 *   - goi y tu danh sach diem tham quan + tram
 *   - dia chi that co so nha ("20 Thụy Khuê", "33 Trích Sài"): goi y ngay khi dang go (chi muc so nha OpenStreetMap
 *     cua backend), Enter / "Tìm trên bản đồ" de tim them ten pho, ten dia diem tren OpenStreetMap
 *   - vi tri hien tai (GPS) hoac chon tren ban do (o MapPage)
 */
import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AddressResult, Attraction, LocationInput, Place, Station } from '../types';
import { MODE_META } from '../utils/modes';
import { categoryIcon } from './AttractionCard';
import { addressPick, geocodeApi } from '../services/geocodeApi';
import { errorMessage } from '../services/api';

export interface PickedLocation {
  input: LocationInput;
  place: Place;
}

interface Option {
  key: string;
  label: string;
  sub: string;
  icon: string;
  note?: string;
  value: PickedLocation;
}

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

/** "20 Thụy Khuê", "số 33 Trích Sài": bat dau bang so nha */
const looksLikeAddress = (s: string) => /^\s*(s[oố]\s*(nh[aà]\s*)?)?\d/i.test(s);

const addressOption = (r: AddressResult, i: number): Option => ({
  key: `g${i}-${r.latitude}-${r.longitude}`,
  label: r.name,
  sub: r.detail || 'Hà Nội',
  icon: '📍',
  note: r.precision === 'interpolated' || r.precision === 'street' ? r.note : undefined,
  value: addressPick(r),
});

export function LocationPicker({
  label,
  marker,
  value,
  onChange,
  stations,
  attractions,
  onPickOnMap,
  picking,
}: {
  label: string;
  marker: 'A' | 'B';
  value: PickedLocation | null;
  onChange: (v: PickedLocation | null) => void;
  stations: Station[];
  attractions: Attraction[];
  onPickOnMap?: () => void;
  picking?: boolean;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [addresses, setAddresses] = useState<AddressResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);
  const blurTimer = useRef<number>();
  /** Bo qua ket qua cua lan go cu (tra ve muon) */
  const reqId = useRef(0);

  // Goi y so nha khi dang go (sau 250 ms khong go nua)
  useEffect(() => {
    const q = text.trim();
    const id = ++reqId.current;
    setSearchMsg(null);
    if (q.length < 3 || !/\d/.test(q)) {
      setAddresses([]);
      return;
    }
    const t = window.setTimeout(() => {
      geocodeApi
        .suggest(q)
        .then((r) => id === reqId.current && setAddresses(r))
        .catch(() => id === reqId.current && setAddresses([]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [text]);

  /** Enter / bam "Tim tren ban do": tim tren OpenStreetMap (ten pho, dia diem, so nha) */
  const searchMap = () => {
    const q = text.trim();
    if (q.length < 2 || searching) return;
    const id = ++reqId.current;
    setSearching(true);
    setSearchMsg(null);
    setOpen(true);
    geocodeApi
      .search(q)
      .then((r) => {
        if (id !== reqId.current) return;
        setAddresses(r);
        if (r.length === 0) setSearchMsg(`Không tìm thấy “${q}” trên bản đồ. Thử ghi rõ hơn (vd: 20 Thụy Khuê) hoặc chọn trên bản đồ.`);
      })
      .catch((e) => id === reqId.current && setSearchMsg(errorMessage(e)))
      .finally(() => id === reqId.current && setSearching(false));
  };

  const options = useMemo<Option[]>(() => {
    const q = normalize(text.trim());
    const attr: Option[] = attractions.map((a) => ({
      key: `a${a.attractionId}`,
      label: a.name,
      sub: a.category ?? 'Địa điểm',
      icon: categoryIcon(a.category, a.name),
      value: {
        input: { attractionId: a.attractionId, name: a.name },
        place: { name: a.name, latitude: a.latitude, longitude: a.longitude },
      },
    }));
    const st: Option[] = stations.map((s) => ({
      key: `s${s.stationId}`,
      label: s.stationName,
      sub: `${MODE_META[s.mode].label} · ${s.stationCode}`,
      icon: MODE_META[s.mode].icon,
      value: {
        input: { stationId: s.stationId, name: s.stationName },
        place: { name: s.stationName, latitude: s.latitude, longitude: s.longitude, stationId: s.stationId },
      },
    }));
    const local = q ? [...attr, ...st].filter((o) => normalize(`${o.label} ${o.sub}`).includes(q)).slice(0, 10) : [...attr, ...st].slice(0, 8);
    const addr = addresses.map(addressOption);
    // Go so nha -> dia chi len truoc; go ten -> diem tham quan / tram truoc
    return looksLikeAddress(text) ? [...addr, ...local] : [...local, ...addr];
  }, [text, stations, attractions, addresses]);

  const pick = (v: PickedLocation) => {
    onChange(v);
    setText('');
    setAddresses([]);
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      // Chi co 1 dia chi khop dung so nha -> chon luon
      if (addresses.length === 1 && looksLikeAddress(text)) return pick(addressPick(addresses[0]));
      searchMap();
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return alert('Trình duyệt không hỗ trợ định vị');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        pick({
          input: { latitude, longitude, name: 'Vị trí của tôi' },
          place: { name: 'Vị trí của tôi', latitude, longitude },
        });
      },
      () => {
        setLocating(false);
        alert('Không lấy được vị trí. Hãy cho phép quyền định vị hoặc chọn trên bản đồ.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const typed = text.trim();

  return (
    <div className="loc-picker">
      <label className="loc-label">
        <span className={`loc-marker loc-marker-${marker}`}>{marker}</span> {label}
      </label>
      {value ? (
        <div className="loc-selected">
          <span className="loc-selected-name">{value.place.name}</span>
          <button className="icon-btn" onClick={() => onChange(null)} aria-label="Bỏ chọn">
            ✕
          </button>
        </div>
      ) : (
        <div className="loc-input-wrap">
          <input
            className="input"
            placeholder="Tên địa điểm, trạm hoặc địa chỉ (vd: 20 Thụy Khuê)"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              blurTimer.current = window.setTimeout(() => setOpen(false), 150);
            }}
          />
          {open && (
            <ul className="loc-options" onMouseDown={() => window.clearTimeout(blurTimer.current)}>
              <li className="loc-option loc-option-action" onMouseDown={useMyLocation}>
                <span>📡</span>
                <div>
                  <div>{locating ? 'Đang định vị...' : 'Dùng vị trí hiện tại'}</div>
                </div>
              </li>
              {onPickOnMap && (
                <li
                  className="loc-option loc-option-action"
                  onMouseDown={() => {
                    setOpen(false);
                    onPickOnMap();
                  }}
                >
                  <span>🗺️</span>
                  <div>Chọn trên bản đồ</div>
                </li>
              )}
              {typed.length >= 2 && (
                <li className="loc-option loc-option-action" onMouseDown={searchMap}>
                  <span>🔎</span>
                  <div>{searching ? 'Đang tìm trên bản đồ...' : `Tìm “${typed}” trên bản đồ`}</div>
                </li>
              )}
              {options.map((o) => (
                <li key={o.key} className="loc-option" onMouseDown={() => pick(o.value)}>
                  <span>{o.icon}</span>
                  <div>
                    <div>{o.label}</div>
                    <div className="muted small">{o.sub}</div>
                    {o.note && <div className="muted small loc-option-note">{o.note}</div>}
                  </div>
                </li>
              ))}
              {searchMsg && <li className="loc-option muted small">{searchMsg}</li>}
              {options.length === 0 && !searchMsg && !searching && (
                <li className="loc-option muted small">Không có gợi ý sẵn. Nhấn Enter để tìm địa chỉ trên bản đồ.</li>
              )}
            </ul>
          )}
        </div>
      )}
      {picking && <div className="hint">👆 Bấm lên bản đồ để chọn {label.toLowerCase()}</div>}
    </div>
  );
}
