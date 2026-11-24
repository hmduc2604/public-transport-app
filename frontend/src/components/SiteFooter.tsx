/** Footer chung cua trang nguoi dung: gioi thieu HanoiGo, lien ket nhanh, nhom thuc hien */
import { Link } from 'react-router-dom';
import { MODE_META } from '../utils/modes';
import { PROJECT, TEAM } from '../data/team';

// Dai 4 mau o mep tren = 4 loai phuong tien, cung mau voi ban do
const MODES = [MODE_META.BUS, MODE_META.METRO, MODE_META.BICYCLE, MODE_META.ELECTRIC_VEHICLE];
const STRIPE = `linear-gradient(90deg, ${MODES.map((m, i) => `${m.color} ${i * 25}% ${(i + 1) * 25}%`).join(', ')})`;

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span className="footer-stripe" style={{ background: STRIPE }} aria-hidden />
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" className="brand brand-light" aria-label="HanoiGo – trang chủ">
            <img src="/favicon.svg" alt="" width={30} height={30} />
            <span>
              Hanoi<b>Go</b>
            </span>
          </Link>
          <p>
            Tìm lộ trình kết hợp xe buýt, Metro, xe đạp và xe điện công cộng ở Hà Nội, khám phá điểm tham quan và mua vé điện tử
            ở cùng một nơi.
          </p>
          <ul className="footer-modes" aria-label="Phương tiện trong hệ thống">
            {MODES.map((m) => (
              <li key={m.label}>
                <i style={{ background: m.color }} aria-hidden />
                {m.short}
              </li>
            ))}
          </ul>
        </div>

        <nav className="footer-col" aria-label="Chức năng">
          <h2>Sử dụng</h2>
          <ul>
            <li><Link to="/">Khám phá địa điểm</Link></li>
            <li><Link to="/map">Tìm đường</Link></li>
            <li><Link to="/assistant">Trợ lý AI</Link></li>
            <li><Link to="/tickets/buy">Mua vé</Link></li>
          </ul>
        </nav>

        <nav className="footer-col" aria-label="Về HanoiGo">
          <h2>Về HanoiGo</h2>
          <ul>
            <li><Link to="/about">Về chúng tôi</Link></li>
            <li><Link to="/about#team">Nhóm thực hiện</Link></li>
            <li><Link to="/about#data">Dữ liệu và giới hạn</Link></li>
          </ul>
        </nav>

        <div className="footer-col">
          <h2>Nhóm thực hiện</h2>
          <ul>
            {TEAM.map((m) => (
              <li key={m.name}>{m.name}</li>
            ))}
            <li className="footer-supervisor">Giảng viên hướng dẫn: {PROJECT.supervisor}</li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <p>
          © {PROJECT.year} Nhóm {PROJECT.name}. Đồ án tốt nghiệp, {PROJECT.faculty}, {PROJECT.school}.
        </p>
        <p>
          Dữ liệu bản đồ ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>{' '}
          contributors
        </p>
      </div>
    </footer>
  );
}
