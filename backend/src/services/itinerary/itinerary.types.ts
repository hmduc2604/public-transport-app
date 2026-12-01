/** Kieu du lieu cho chuc nang KIEM TRA & TOI UU LICH TRINH */
import { ResolvedLocation, RoutePreference } from '../../types/routing.types';
import { Citation } from '../ai/rag/citations';

export type Goal = 'SUNSET' | 'SUNRISE' | 'MEAL';
export type Severity = 'high' | 'medium' | 'low' | 'info';

export interface StopInput {
  /** ref "attraction:ID" | "station:ID" | "geo:lat,lng" hoac ten dia diem */
  place: string;
  /** Gio muon co mat (HH:mm) */
  time?: string | null;
  stayMinutes?: number | null;
  goal?: Goal | null;
  /** Giu nguyen vi tri khi toi uu */
  fixed?: boolean;
}

export interface CheckInput {
  date?: string | null;
  startTime?: string | null;
  start?: string | null;
  stops: StopInput[];
  preference?: RoutePreference;
  returnToStart?: boolean;
  optimize?: boolean;
  explain?: boolean;
}

export interface ResolvedStop {
  index: number;
  ref: string;
  name: string;
  location: ResolvedLocation;
  attractionId: number | null;
  category: string | null;
  imageUrl: string | null;
  hoursSummary: string | null;
  openingHours: string | null;
  visitDuration: string | null;
  recommendedStay: number;
  stay: number;
  stayGiven: boolean;
  time: number | null;
  goal: Goal | null;
  fixed: boolean;
}

export interface LegStep {
  mode: string;
  routeCode?: string;
  instruction: string;
  minutes: number;
  waitMinutes?: number;
  fare: number;
  distance: number;
}

export interface Leg {
  fromName: string;
  toName: string;
  fromRef: string;
  toRef: string;
  minutes: number;
  fare: number;
  walking: number;
  transfers: number;
  summary: string;
  modes: string[];
  steps: LegStep[];
  /** Khong tim duoc lo trinh -> uoc luong di bo */
  noRoute?: boolean;
  /** Tuyen trong chang da het chuyen sau gio nay */
  lastService?: string | null;
}

export interface Issue {
  code: string;
  severity: Severity;
  stopIndex: number | null;
  title: string;
  detail: string;
  suggestion?: string;
}

export interface TimelineItem {
  kind: 'start' | 'travel' | 'wait' | 'visit' | 'end';
  from: string;
  to: string;
  minutes: number;
  name: string;
  stopIndex?: number;
  ref?: string;
  leg?: Leg;
  note?: string;
  issues?: string[];
}

export interface Evaluation {
  order: number[];
  score: number;
  grade: 'excellent' | 'good' | 'fair' | 'poor';
  gradeLabel: string;
  issues: Issue[];
  timeline: TimelineItem[];
  totals: {
    start: string;
    end: string;
    dayMinutes: number;
    travelMinutes: number;
    visitMinutes: number;
    waitMinutes: number;
    walkingMeters: number;
    fare: number;
    transfers: number;
  };
}

export interface CheckResult {
  date: string;
  weekday: string;
  sunrise: string;
  sunset: string;
  preference: RoutePreference;
  start: { ref: string; name: string } | null;
  stops: Omit<ResolvedStop, 'location'>[];
  original: Evaluation;
  optimized: Evaluation | null;
  dropped: { stopIndex: number; name: string; reason: string }[];
  improvement: { scoreGain: number; minutesSaved: number; changes: string[] } | null;
  optimizer: { method: string; candidates: number; exploredNodes: number; matrixLegs: number; tookMs: number } | null;
  review: { summary: string; advice: string[]; mode: 'ai' | 'basic'; model?: string | null; sources: Citation[] } | null;
  warnings: string[];
  tookMs: number;
}
