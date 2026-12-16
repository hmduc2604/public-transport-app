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

/**
 * 3 module cua do an (Bang phan cong trong bao cao). Moi thanh vien lam tron 1 module:
 * co so du lieu, API, giao dien nguoi dung va trang quan tri cua phan do.
 */
export const PARTS = [
  {
    id: 1,
    title: 'Bản đồ, mạng lưới và tìm đường',
    desc: 'Dữ liệu trạm, tuyến, lịch chạy; thuật toán tìm lộ trình đa phương thức theo 4 tiêu chí; đường phố và đường ray thật; tìm địa chỉ có số nhà; quản trị mạng lưới.',
    color: MODE_META.BUS.color,
  },
  {
    id: 2,
    title: 'Người dùng, vé và thanh toán',
    desc: 'Đăng ký xác minh email, đăng nhập; vé lượt, vé tháng và bảng giá; thanh toán thẻ và VietQR có chế độ thử nghiệm; vé QR, soát vé, lịch sử chuyến đi.',
    color: MODE_META.METRO.color,
  },
  {
    id: 3,
    title: 'Khám phá, AI và nền tảng hệ thống',
    desc: 'Điểm tham quan và gợi ý theo sở thích; trợ lý AI, kho tri thức RAG, kiểm tra và tối ưu lịch trình; kiến trúc, cơ sở dữ liệu, bảo mật, trang quản trị và thống kê.',
    color: MODE_META.BICYCLE.color,
  },
] as const;

export type PartId = (typeof PARTS)[number]['id'];

export interface TeamMember {
  name: string;
  /** Truong nhom */
  leader?: boolean;
  /** Ma so sinh vien, bo trong thi khong hien */
  studentId?: string;
  /** Phan he phu trach (1, 2, 3), bo trong thi chua gan */
  part?: PartId;
}

export const TEAM: TeamMember[] = [
  { name: 'Hoàng Minh Đức', studentId: 'B22DCCN225', part: 3 },
  { name: 'Đỗ Chí Thành', studentId: 'B22DCVT512', part: 2, leader: true },
  { name: 'Trịnh Quang Bách', studentId: 'B22DCVT045', part: 1 },
];

/** Chu cai dai dien: chu dau cua ten (tu cuoi cung) */
export function initials(name: string): string {
  const last = name.trim().split(/\s+/).pop() ?? '';
  return last.charAt(0).toUpperCase();
}

export function partOf(id?: PartId) {
  return PARTS.find((p) => p.id === id);
}
