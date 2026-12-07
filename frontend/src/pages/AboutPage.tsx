/** Trang "Ve chung toi": gioi thieu HanoiGo, nhom thuc hien, nguon du lieu va gioi han */
import { CSSProperties, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon, IconName } from '../components/Icon';
import { TransitLines } from '../components/TransitLines';
import { MODE_META } from '../utils/modes';
import { PARTS, PROJECT, TEAM, initials, partOf } from '../data/team';

/** Mang luoi hien co trong he thong, ve nhu mot tuyen tau voi cac ga */
const NETWORK: { value: string; label: string; color: string }[] = [
  { value: '453', label: 'điểm dừng xe buýt trên 20 tuyến', color: MODE_META.BUS.color },
  { value: '20', label: 'ga Metro trên tuyến 2A và tuyến 3', color: MODE_META.METRO.color },
  { value: '49', label: 'trạm xe đạp công cộng', color: MODE_META.BICYCLE.color },
  { value: '49', label: 'trạm xe điện công cộng', color: MODE_META.ELECTRIC_VEHICLE.color },
  { value: '50', label: 'điểm tham quan có giờ mở cửa, giá vé và trạm gần nhất', color: 'var(--ochre)' },
];

const FEATURES: { to: string; icon: IconName; title: string; desc: string }[] = [
  {
    to: '/map',
    icon: 'route',
    title: 'Tìm lộ trình đa phương thức',
    desc: 'Ba phương án theo 4 tiêu chí: nhanh nhất, rẻ nhất, ít đi bộ, ít chuyển tuyến. Đường vẽ theo phố và đường ray thật.',
  },
  {
    to: '/',
    icon: 'compass',
    title: 'Khám phá Hà Nội',
    desc: 'Điểm tham quan kèm giới thiệu, giờ mở cửa, giá vé, ảnh và nút tìm đường đến tận nơi.',
  },
  {
    to: '/tickets/buy',
    icon: 'ticket',
    title: 'Vé điện tử',
    desc: 'Vé lượt và vé tháng cho 4 loại phương tiện, trả bằng thẻ hoặc VietQR, nhận vé có mã QR.',
  },
  {
    to: '/assistant',
    icon: 'sparkles',
    title: 'Trợ lý AI',
    desc: 'Hỏi bằng tiếng Việt, trợ lý lên lịch tham quan nhiều điểm và tính sẵn lộ trình từng chặng.',
  },
];

const SOURCES = [
  'Bản đồ nền, điểm dừng xe buýt, đường ray Metro: OpenStreetMap',
  'Vị trí các ga Metro: metrohanoi.vn',
  'Đường đi bộ, xe đạp, xe buýt: OSRM chạy trên dữ liệu OpenStreetMap',
  'Giá vé xe buýt 7.000đ theo bảng giá phổ biến',
];

const LIMITS = [
  'Lịch chạy từng chuyến và giá Metro theo quãng là dữ liệu mô phỏng.',
  'Chưa có vị trí xe theo thời gian thực.',
  'Thanh toán thẻ là cổng thử nghiệm, không trừ tiền thật.',
];

const TECH = ['React', 'Vite', 'TypeScript', 'Node.js', 'Express', 'SQL Server', 'Leaflet', 'OSRM', 'Google Gemini'];

export default function AboutPage() {
  const location = useLocation();

  useEffect(() => {
    const prev = document.title;
    document.title = 'Về chúng tôi – HanoiGo';
    return () => {
      document.title = prev;
    };
  }, []);

  // Link /about#team, /about#data tu footer -> cuon toi dung muc
  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash]);

  return (
    <div className="page about-page">
      <section className="home-hero about-hero">
        <TransitLines />
        <div className="hero-content">
          <p className="hero-greet">Đồ án tốt nghiệp đại học {PROJECT.year}</p>
          <h1>Một hành trình, bốn loại phương tiện</h1>
          <p className="hero-sub">
            HanoiGo giúp người dân và du khách đi lại ở Hà Nội bằng giao thông công cộng: tìm lộ trình kết hợp xe buýt, Metro, xe
            đạp và xe điện, khám phá điểm tham quan và mua vé điện tử ở cùng một nơi.
          </p>
        </div>
        <div className="hero-foot">
          <p className="about-hero-school">
            {PROJECT.faculty}, {PROJECT.school}
            <br />
            Giảng viên hướng dẫn: {PROJECT.supervisor}
          </p>
          <div className="hero-links">
            <a href="#team" className="btn btn-sm btn-ghost-light">
              Nhóm thực hiện
            </a>
            <a href="#data" className="btn btn-sm btn-ghost-light">
              Dữ liệu và giới hạn
            </a>
          </div>
        </div>
      </section>

      <section className="section about-intro" aria-labelledby="why-title">
        <div>
          <h2 id="why-title">Vì sao có HanoiGo</h2>
          <p>
            Thông tin về xe buýt, Metro và xe đạp công cộng ở Hà Nội đang nằm rải rác trên nhiều ứng dụng và trang web. Muốn đi từ
            Hồ Hoàn Kiếm đến Chùa Trấn Quốc, người đi thường phải tự tra tuyến xe buýt, tự tìm trạm xe đạp, tự ước lượng quãng đi bộ
            và tự so sánh chi phí.
          </p>
          <p>
            HanoiGo gom các phương tiện đó vào một bản đồ, tính sẵn lộ trình kết hợp nhiều phương tiện, và nối việc khám phá điểm
            tham quan với tìm đường và mua vé.
          </p>
          <p className="muted small">Tên đề tài: {PROJECT.title}.</p>
        </div>
        <div>
          <h2 className="about-net-title">Mạng lưới trong HanoiGo</h2>
          <ol className="net-line">
            {NETWORK.map((n) => (
              <li key={n.label} style={{ '--c': n.color } as CSSProperties}>
                <strong>{n.value}</strong> {n.label}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="features-title">
        <div className="section-head">
          <h2 id="features-title">HanoiGo làm được gì</h2>
        </div>
        <div className="feature-list">
          {FEATURES.map((f) => (
            <Link key={f.to} to={f.to} className="feature-item">
              <span className="feature-icon">
                <Icon name={f.icon} size={22} />
              </span>
              <span className="feature-text">
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </span>
              <Icon name="chevronRight" size={20} className="feature-go" />
            </Link>
          ))}
        </div>
      </section>

      <section className="section" id="team" aria-labelledby="team-title">
        <div className="section-head">
          <div>
            <h2 id="team-title">Nhóm thực hiện</h2>
            <p className="muted small">
              Sinh viên {PROJECT.faculty}, {PROJECT.school}, {PROJECT.course.toLowerCase()}.
            </p>
          </div>
        </div>
        <ul className="team-grid">
          {TEAM.map((m) => {
            const part = partOf(m.part);
            return (
              <li key={m.name} className="member" style={{ '--c': part?.color ?? 'var(--line-strong)' } as CSSProperties}>
                <span className="member-avatar" aria-hidden>
                  {initials(m.name)}
                </span>
                <span className="member-text">
                  <span className="member-name">{m.name}</span>
                  {(m.studentId || m.leader) && (
                    <span className="member-meta">{[m.studentId, m.leader && 'Trưởng nhóm'].filter(Boolean).join(' · ')}</span>
                  )}
                  {part && <span className="member-part">{part.title}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="supervisor">
          <span className="member-avatar" aria-hidden>
            {initials(PROJECT.supervisor)}
          </span>
          <span className="member-text">
            <span className="member-meta">Giảng viên hướng dẫn</span>
            <span className="member-name">{PROJECT.supervisor}</span>
          </span>
        </div>

        <h3 className="parts-title">Cách nhóm chia việc</h3>
        <p className="muted small parts-sub">Mỗi thành viên làm trọn một phân hệ, từ cơ sở dữ liệu, máy chủ đến giao diện.</p>
        <ol className="parts">
          {PARTS.map((p) => {
            const who = TEAM.filter((m) => m.part === p.id).map((m) => m.name);
            return (
              <li key={p.id} className="part" style={{ '--c': p.color } as CSSProperties}>
                <h4>{p.title}</h4>
                <p>{p.desc}</p>
                {who.length > 0 && <p className="part-who">{who.join(', ')}</p>}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="section about-data" id="data" aria-labelledby="data-title">
        <h2 id="data-title" className="about-data-title">
          Dữ liệu và giới hạn
        </h2>
        <div className="card">
          <h3>Nguồn dữ liệu</h3>
          <ul className="about-list">
            {SOURCES.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h3>Giới hạn hiện tại</h3>
          <ul className="about-list">
            {LIMITS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="card about-tech">
          <h3>Công nghệ</h3>
          <div className="chips">
            {TECH.map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="about-cta" aria-label="Bắt đầu">
        <div>
          <h2>Thử một hành trình</h2>
          <p className="muted">Chọn điểm đến, HanoiGo tìm sẵn 3 phương án để bạn so sánh.</p>
        </div>
        <div className="row gap">
          <Link to="/map" className="btn btn-primary">
            <Icon name="map" size={18} />
            Tìm đường
          </Link>
          <Link to="/" className="btn btn-ghost">
            Khám phá địa điểm
          </Link>
        </div>
      </section>
    </div>
  );
}
