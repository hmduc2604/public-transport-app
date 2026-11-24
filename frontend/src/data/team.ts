/**
 * Thong tin do an va nhom thuc hien.
 * Trang "Ve chung toi" (pages/AboutPage.tsx) va footer (components/SiteFooter.tsx) dung chung file nay:
 * sua ten, MSSV, phan he o day la ca 2 noi cap nhat theo.
 */
import { MODE_META } from '../utils/modes';

export const PROJECT = {
  name: 'HanoiGo',
  title: 'Xây dựng hệ thống hỗ trợ tra cứu và lập lộ trình giao thông công cộng đa phương thức',
  school: 'Học viện Công nghệ Bưu chính Viễn thông',
  faculty: 'Khoa Công nghệ Thông tin 1',
  course: 'Khóa 2022 – 2027',
  year: 2026,
  supervisor: 'TS. Kim Ngọc Bách',
};

/** 3 phan he cua do an (Bang 1.2 trong bao cao) */
export const PARTS = [
  {
    id: 1,
    title: 'Bản đồ, khám phá và tìm đường',
    desc: 'Dữ liệu mạng lưới, thuật toán tìm lộ trình đa phương thức, vẽ đường theo phố và đường ray thật, trang khám phá địa điểm.',
    color: MODE_META.BUS.color,
  },
  {
    id: 2,
    title: 'Người dùng, vé và thanh toán',
    desc: 'Đăng ký có mã xác nhận, mua vé lượt và vé tháng, thanh toán bằng thẻ và VietQR, vé điện tử có mã QR.',
    color: MODE_META.METRO.color,
  },
  {
    id: 3,
    title: 'Kiến trúc, quản trị và thống kê',
    desc: 'Kiến trúc máy chủ, cơ sở dữ liệu, bảo mật và phân quyền, trang quản trị và thống kê.',
    color: MODE_META.BICYCLE.color,
  },
] as const;

export type PartId = (typeof PARTS)[number]['id'];

export interface TeamMember {
  name: string;
  /** Ma so sinh vien, bo trong thi khong hien */
  studentId?: string;
  /** Phan he phu trach (1, 2, 3), bo trong thi chua gan */
  part?: PartId;
}

// TODO: dien ho ten day du, MSSV va phan he cua 2 thanh vien con lai
export const TEAM: TeamMember[] = [
  { name: 'Hoàng Minh Đức', studentId: 'B22DCCN225', part: 3 },
  { name: 'Thành' },
  { name: 'Bách' },
];

/** Chu cai dai dien: chu dau cua ten (tu cuoi cung) */
export function initials(name: string): string {
  const last = name.trim().split(/\s+/).pop() ?? '';
  return last.charAt(0).toUpperCase();
}

export function partOf(id?: PartId) {
  return PARTS.find((p) => p.id === id);
}
