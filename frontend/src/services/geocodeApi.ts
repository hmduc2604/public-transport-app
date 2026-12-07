import { api } from './api';
import { AddressResult } from '../types';

/** Tim dia chi that tren ban do OpenStreetMap (so nha, ten pho, ten dia diem) */
export const geocodeApi = {
  /** Goi y khi dang go "20 Thụy Kh" (chi muc so nha trong backend, rat nhanh) */
  suggest: (q: string) => api.get<AddressResult[]>('/geocode/suggest', { q }),
  /** Nguoi dung bam tim: them ten pho / dia diem tu OpenStreetMap Nominatim */
  search: (q: string) => api.get<AddressResult[]>('/geocode/search', { q }),
  /** Bam len ban do -> dia chi gan nhat */
  reverse: (lat: number, lng: number) => api.get<AddressResult | null>('/geocode/reverse', { lat, lng }),
};

/** Diem don / diem den tu 1 dia chi */
export const addressPick = (r: AddressResult) => ({
  input: { latitude: r.latitude, longitude: r.longitude, name: r.name },
  place: { name: r.name, latitude: r.latitude, longitude: r.longitude },
});
