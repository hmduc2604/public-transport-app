/**
 * Thu thap tri thuc cho RAG va chia thanh doan (chunk).
 *   ATTRACTION: moi dia diem -> tong quan | gio mo cua & gia ve | lich su (cat ~900 ky tu) | kinh nghiem | cach di toi
 *   ROUTE     : moi tuyen xe buyt / Metro -> diem dau cuoi, cac tram, gio chuyen dau / cuoi
 *   TICKET    : moi loai ve + khung gia theo quang
 *   GUIDE     : tai lieu huong dan su dung (guides.ts)
 * Moi doan mo dau bang ten nguon ("contextual header") de doan dung rieng van du nghia khi dua vao prompt.
 */
import { attractionService } from '../../attraction.service';
import { attractionRepository } from '../../../repositories/attraction.repository';
import { knowledgeRepository } from '../../../repositories/knowledge.repository';
import { GUIDES } from './guides';
import { splitText } from './textSearch';

export type SourceType = 'ATTRACTION' | 'ROUTE' | 'TICKET' | 'GUIDE';

export interface KnowledgeChunk {
  key: string;
  sourceType: SourceType;
  sourceId: number | null;
  title: string;
  content: string;
  /** Duong dan trang tren HanoiGo de nguoi dung mo nguon */
  url: string | null;
}

const MODE_VI: Record<string, string> = {
  bus: 'xe buýt',
  metro: 'Metro',
  bicycle: 'xe đạp công cộng',
  electric_vehicle: 'xe điện công cộng',
};
const modeName = (raw: string) => MODE_VI[String(raw ?? '').toLowerCase().replace(/\s+/g, '_')] ?? raw;
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' ');
const sentence = (label: string, v: unknown) => (v && String(v).trim() ? `${label}: ${String(v).trim().replace(/\.$/, '')}.` : '');
const money = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;
const duration = (min: number | null) =>
  !min ? 'không giới hạn thời gian' : min >= 1440 ? `${Math.round(min / 1440)} ngày` : min >= 60 && min % 60 === 0 ? `${min / 60} giờ` : `${min} phút`;

async function attractionChunks(): Promise<KnowledgeChunk[]> {
  const list = await attractionService.list({});
  const out: KnowledgeChunk[] = [];
  for (const a of list as any[]) {
    const id = a.attractionId as number;
    const url = `/attractions/${id}`;
    const base = { sourceType: 'ATTRACTION' as const, sourceId: id, url };
    const name = a.name as string;

    out.push({
      ...base,
      key: `attraction:${id}:overview`,
      title: `${name} – Tổng quan`,
      content: join(
        `${name} là ${String(a.category ?? 'địa điểm tham quan').toLowerCase()} ở Hà Nội${a.address ? `, địa chỉ ${a.address}` : ''}.`,
        a.description,
        a.highlights?.length ? `Điểm nổi bật: ${a.highlights.join('; ')}.` : '',
      ),
    });

    const visit = join(
      sentence('Giờ mở cửa', a.openingHours ?? a.hoursSummary),
      sentence('Giá vé tham quan', a.ticketPrice ?? a.priceFrom),
      sentence('Thời gian tham quan gợi ý', a.visitDuration),
      sentence('Thời điểm đẹp nhất', a.bestTime),
    );
    if (visit) out.push({ ...base, key: `attraction:${id}:visit`, title: `${name} – Giờ mở cửa, giá vé`, content: `${name}. ${visit}` });

    const history = [a.history, a.timeline?.length ? `Các mốc lịch sử: ${a.timeline.map((t: any) => `${t.year}: ${t.event}`).join('; ')}.` : '']
      .filter(Boolean)
      .join(' ');
    splitText(history, 900).forEach((part, i, all) =>
      out.push({ ...base, key: `attraction:${id}:history:${i}`, title: `${name} – Lịch sử${all.length > 1 ? ` (phần ${i + 1})` : ''}`, content: `${name}. ${part}` }),
    );

    const tips = join(
      a.tips?.length ? `Kinh nghiệm tham quan: ${a.tips.join('; ')}.` : '',
      a.facts?.length ? `Thông tin nhanh: ${a.facts.map((f: any) => `${f.label}: ${f.value}`).join('; ')}.` : '',
    );
    if (tips) out.push({ ...base, key: `attraction:${id}:tips`, title: `${name} – Kinh nghiệm tham quan`, content: `${name}. ${tips}` });

    const stations = await attractionRepository.nearbyStations(id);
    if (stations.length) {
      const routes = await attractionRepository.routesAtStations(stations.map((s: any) => s.stationId));
      const lines = stations.slice(0, 6).map((s: any) => {
        const codes = [...new Set(routes.filter((r) => r.stationId === s.stationId).map((r) => r.routeCode))].slice(0, 8);
        return `${s.stationName} (${modeName(s.transportTypeName)}), đi bộ khoảng ${s.walkingDuration ?? '?'} phút (${Math.round(Number(s.walkingDistance ?? 0))} m)${codes.length ? `, tuyến dừng: ${codes.join(', ')}` : ''}`;
      });
      out.push({
        ...base,
        key: `attraction:${id}:access`,
        title: `${name} – Đi đến bằng phương tiện công cộng`,
        content: `Các trạm phương tiện công cộng gần ${name}: ${lines.join('; ')}.`,
      });
    }
  }
  return out;
}

async function routeChunks(): Promise<KnowledgeChunk[]> {
  const routes = await knowledgeRepository.routes();
  return routes.map((r: any) => {
    const st: string[] = r.stations;
    const shown = st.length <= 14 ? st : [...st.slice(0, 7), '...', ...st.slice(-6)];
    return {
      key: `route:${r.routeId}`,
      sourceType: 'ROUTE' as const,
      sourceId: r.routeId,
      url: null,
      title: `Tuyến ${modeName(r.transportName)} ${r.routeCode} – ${r.routeName}`,
      content: join(
        `Tuyến ${modeName(r.transportName)} ${r.routeCode} (${r.routeName})${r.startName && r.endName ? ` chạy từ ${r.startName} đến ${r.endName}` : ''}, gồm ${r.stationCount} trạm/ga.`,
        shown.length ? `Các trạm/ga theo thứ tự: ${shown.join(' → ')}.` : '',
        r.tripCount ? `Chuyến đầu ${r.firstDeparture}, chuyến cuối ${r.lastDeparture}, ${r.tripCount} chuyến mỗi ngày (lịch chạy mô phỏng).` : '',
        r.description,
      ),
    };
  });
}

async function ticketChunks(): Promise<KnowledgeChunk[]> {
  const [types, fares, transports] = await Promise.all([knowledgeRepository.ticketTypes(), knowledgeRepository.fareRanges(), knowledgeRepository.transportTypes()]);
  const out: KnowledgeChunk[] = types.map((t: any) => ({
    key: `ticket:${t.ticketTypeId}`,
    sourceType: 'TICKET' as const,
    sourceId: t.ticketTypeId,
    url: '/tickets/buy',
    title: `${t.name} – giá ${money(t.price)}`,
    content: join(
      `${t.name}: ${t.type === 'MONTHLY' ? 'vé tháng' : 'vé lượt'} ${modeName(t.transportName)}, giá ${money(t.price)}, hiệu lực ${duration(t.durationMinutes)} kể từ khi phát hành.`,
      t.description ? `${String(t.description).replace(/\.$/, '')}.` : '',
      'Mua trong mục Mua vé của HanoiGo, thanh toán bằng thẻ hoặc chuyển khoản QR.',
    ),
  }));
  for (const f of fares) {
    out.push({
      key: `fare:${f.transportTypeId}`,
      sourceType: 'TICKET',
      sourceId: null,
      url: '/tickets/buy',
      title: `Giá ${modeName(f.transportName)} theo quãng đường`,
      content: `Giá một lượt ${modeName(f.transportName)} tính theo quãng đường giữa ga lên và ga xuống, từ ${money(f.minPrice)} đến ${money(f.maxPrice)} (${f.rules} cặp ga, dữ liệu mô phỏng). Khi tìm đường, giá từng chặng được tính tự động.`,
    });
  }
  for (const t of transports) {
    out.push({
      key: `transport:${t.transportTypeId}`,
      sourceType: 'TICKET',
      sourceId: null,
      url: null,
      title: `Phương tiện: ${modeName(t.name)}`,
      content: join(`${modeName(t.name)} trên HanoiGo có ${t.stations} trạm/điểm${t.routes ? ` và ${t.routes} tuyến` : ''}.`, t.description),
    });
  }
  return out;
}

function guideChunks(): KnowledgeChunk[] {
  return GUIDES.flatMap((g) =>
    g.sections.map((s, i) => ({
      key: `guide:${g.slug}:${i}`,
      sourceType: 'GUIDE' as const,
      sourceId: null,
      url: null,
      title: `${g.title} – ${s.heading}`,
      content: `${g.title}. ${s.heading}: ${s.text}`,
    })),
  );
}

export async function collectChunks(): Promise<KnowledgeChunk[]> {
  const [a, r, t] = await Promise.all([attractionChunks(), routeChunks(), ticketChunks()]);
  return [...a, ...r, ...t, ...guideChunks()].filter((c) => c.content.trim().length > 20);
}
