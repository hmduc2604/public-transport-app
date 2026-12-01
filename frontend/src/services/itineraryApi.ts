import { api } from './api';
import { ItineraryCheckInput, ItineraryCheckResult, ParsedItinerary } from '../types';

export const itineraryApi = {
  /** AI doc lich trinh viet tu do -> danh sach diem co cau truc */
  parse: (text: string) => api.post<ParsedItinerary>('/itinerary/parse', { text }),
  /** Cham diem, phat hien van de, toi uu thu tu, nhan xet AI */
  check: (input: ItineraryCheckInput) => api.post<ItineraryCheckResult>('/itinerary/check', input),
};
