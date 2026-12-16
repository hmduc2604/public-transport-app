/** Kieu du lieu khop voi response cua backend (/api/v1) */

export type TransportMode = 'WALK' | 'BUS' | 'METRO' | 'BICYCLE' | 'ELECTRIC_VEHICLE';
export type RoutePreference = 'FASTEST' | 'CHEAPEST' | 'LEAST_WALKING' | 'FEWEST_TRANSFERS';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  errorCode?: string;
  details?: Record<string, string>;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/* ---------- User ---------- */
export interface User {
  id: number;
  userId: number;
  name: string;
  fullName: string;
  email: string;
  phone: string | null;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'LOCKED' | 'DELETED';
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

/** Ai gui xac minh: 'local' = backend tu gui ma 6 so qua SMTP, 'firebase' = Firebase gui link xac minh */
export type VerifyProvider = 'local' | 'firebase';

/** Ket qua buoc 1 dang ky: da gui ma / link xac minh toi email, cho nguoi dung xac nhan */
export interface VerificationInfo {
  verificationId: string;
  channel: 'EMAIL';
  provider?: VerifyProvider;
  /** email da che bot (vd: ng****@gmail.com) */
  destination: string;
  expiresInSeconds: number;
  resendInSeconds: number;
  /** Firebase: email nay da duoc xac minh tu truoc */
  alreadyVerified?: boolean;
}

/** Backend gui duoc email xac minh chua, bang cach nao */
export interface VerificationChannels {
  email: boolean;
  emailProvider?: VerifyProvider | null;
  ttlMinutes: number;
  resendSeconds: number;
}

/** Ket qua hoi trang thai email (Firebase): verified = true kem token dang nhap */
export type FirebaseEmailStatus = { verified: false } | ({ verified: true } & AuthResponse);

export interface RegisterInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

/* ---------- Transport ---------- */
export interface TransportType {
  transportTypeId: number;
  name: string;
  description: string | null;
  status: string;
  mode: TransportMode;
  stationCount?: number;
  routeCount?: number;
  vehicleCount?: number;
}

export interface Station {
  stationId: number;
  stationCode: string;
  stationName: string;
  latitude: number;
  longitude: number;
  address: string | null;
  transportTypeId: number;
  transportTypeName: string;
  mode: TransportMode;
  status: string;
  distanceMeters?: number;
}

export interface StationDetail extends Station {
  routes: { routeId: number; routeCode: string; routeName: string; mode: TransportMode; stopOrder: number }[];
  attractions: { attractionId: number; name: string; category: string; walkingDistance: number; walkingDuration: number }[];
}

export interface TransitRoute {
  routeId: number;
  routeCode: string;
  routeName: string;
  transportTypeId: number;
  transportTypeName: string;
  mode: TransportMode;
  description: string | null;
  startStationName: string | null;
  endStationName: string | null;
  stopCount: number;
  tripCount: number;
  status: string;
}

export interface RouteStationItem {
  routeStationId: number;
  stopOrder: number;
  distanceFromStart: number | null;
  stationId: number;
  stationCode: string;
  stationName: string;
  latitude: number;
  longitude: number;
}

export interface Trip {
  tripId: number;
  routeId: number;
  routeCode: string;
  routeName: string;
  vehicleId: number;
  vehicleCode: string;
  tripCode: string;
  departureTime: string;
  arrivalTime: string;
  status: string;
}

/* ---------- Attractions ---------- */
export interface Attraction {
  attractionId: number;
  name: string;
  description: string | null;
  history: string | null;
  highlights: string[];
  address: string | null;
  latitude: number;
  longitude: number;
  category: string | null;
  openingHours: string | null;
  ticketPrice: string | null;
  imageUrl: string | null;
  /** Tac gia / giay phep anh (bat buoc ghi nguon voi anh CC BY, CC BY-SA) */
  imageCredit?: string | null;
  imageSourceUrl?: string | null;
  /** Gio mo cua rut gon, gia ve tu..., thoi gian tham quan goi y (hien tren the) */
  hoursSummary?: string | null;
  priceFrom?: string | null;
  visitDuration?: string | null;
  bestTime?: string | null;
  tips?: string[];
  /** So anh trong bo suu tap */
  imageCount?: number;
  popularityScore: number;
  status: string;
  distanceMeters?: number;
  score?: number;
}

export interface AttractionImage {
  imageId: number;
  imageUrl: string;
  caption: string | null;
  credit: string | null;
  sourceUrl: string | null;
}

export interface AttractionDetail extends Attraction {
  images: AttractionImage[];
  /** Du kien nhanh: nam xay dung, xep hang, ... */
  facts: { label: string; value: string }[];
  /** Moc lich su theo thu tu thoi gian */
  timeline: { year: string; event: string }[];
  nearbyStations: (Station & {
    walkingDistance: number;
    walkingDuration: number;
    routes: { routeId: number; routeCode: string; routeName: string }[];
  })[];
  nearbyAttractions: NearbyAttraction[];
}

export interface NearbyAttraction {
  attractionId: number;
  name: string;
  category: string | null;
  imageUrl: string | null;
  hoursSummary: string | null;
  priceFrom: string | null;
  imageCount: number;
  distanceMeters: number;
  walkingMinutes: number;
}

/* ---------- Routing ---------- */
export interface Place {
  name: string;
  latitude: number;
  longitude: number;
  stationId?: number;
}

/** Dia chi that tren ban do OpenStreetMap (GET /geocode/...) */
export interface AddressResult {
  /** "20 Đường Thụy Khuê", "Phố Trích Sài" */
  name: string;
  /** "VIB · Phường Tây Hồ" */
  detail: string;
  latitude: number;
  longitude: number;
  /** exact: dung so nha · interpolated: uoc tinh giua 2 so nha · street: mot diem tren pho · place: dia diem */
  precision: 'exact' | 'interpolated' | 'street' | 'place';
  note?: string;
}

export interface LocationInput {
  latitude?: number;
  longitude?: number;
  stationId?: number;
  attractionId?: number;
  name?: string;
}

export interface RouteStep {
  mode: TransportMode;
  from: Place;
  to: Place;
  routeId?: number;
  routeCode?: string;
  routeName?: string;
  transportTypeId?: number;
  stops?: Place[];
  numStops?: number;
  duration: number;
  waitTime?: number;
  distance: number;
  fare: number;
  coveredByPass?: boolean;
  nextDepartures?: string[];
  /** Theo lich chay, tuyen da het chuyen sau gio toi tram len */
  serviceEnded?: boolean;
  path: [number, number][];
  instruction: string;
}

export interface RouteResult {
  id: string;
  preference: RoutePreference;
  labels: RoutePreference[];
  totalDuration: number;
  totalDistance: number;
  totalFare: number;
  fareToPay: number;
  walkingDistance: number;
  walkingDuration: number;
  waitingTime: number;
  transfers: number;
  modes: TransportMode[];
  steps: RouteStep[];
  summary: string;
}

export interface RoutingSearchResult {
  origin: Place & { attractionId?: number };
  destination: Place & { attractionId?: number };
  preference: RoutePreference;
  departureTime: string;
  routes: RouteResult[];
  stats: { graphNodes: number; graphEdges: number; computeTimeMs: number; roadGeometry?: boolean };
}

/* ---------- Tickets / Orders ---------- */
export interface TicketType {
  ticketTypeId: number;
  name: string;
  transportTypeId: number;
  transportTypeName: string;
  mode: TransportMode;
  type: 'SINGLE' | 'MONTHLY';
  price: number;
  durationMinutes: number | null;
  description: string | null;
  status: string;
}

export type TicketStatus = 'ACTIVE' | 'USED' | 'EXPIRED' | 'CANCELLED';

export interface Ticket {
  ticketId: number;
  orderId: number;
  ticketCode: string;
  validFrom: string;
  validTo: string;
  status: TicketStatus;
  ticketTypeId: number;
  ticketTypeName: string;
  type: 'SINGLE' | 'MONTHLY';
  price: number;
  transportTypeId: number;
  transportTypeName: string;
  mode: TransportMode;
  userName?: string;
  userEmail?: string;
  qrPayload: string;
  isValidNow: boolean;
  remainingMinutes: number;
}

export interface OrderItem {
  orderDetailId: number;
  ticketTypeId: number;
  ticketTypeName: string;
  type: 'SINGLE' | 'MONTHLY';
  durationMinutes: number | null;
  transportTypeName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Order {
  orderId: number;
  userId: number;
  userName: string;
  userEmail: string;
  totalAmount: number;
  status: 'PENDING' | 'PAID' | 'CANCELLED';
  createdAt: string;
  paymentStatus: string | null;
  ticketCount: number;
  itemsSummary?: string;
  items?: OrderItem[];
  payments?: {
    paymentId: number;
    amount: number;
    paymentMethod: PaymentMethod;
    status: PaymentStatus;
    transactionCode: string | null;
    paidAt: string | null;
    cardBrand: string | null;
    cardLast4: string | null;
    transferContent: string | null;
    expiresAt: string | null;
    customerNotifiedAt: string | null;
    note: string | null;
  }[];
  tickets?: { ticketId: number; ticketCode: string; status: TicketStatus; validFrom: string; validTo: string }[];
}

export type PaymentMethod = 'CARD' | 'BANK_TRANSFER' | 'MOCK';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'CANCELLED';
export type CardKind = 'INTERNATIONAL' | 'DOMESTIC';

export interface Bank {
  bin: string;
  code: string;
  name: string;
}

/** The test cua cong thanh toan mo phong (che do thu nghiem) */
export type TestCardOutcome = 'SUCCESS' | 'OTP' | 'PROCESSING' | 'DECLINED';
export interface TestCard {
  number: string;
  kind: CardKind;
  brand: string;
  outcome: TestCardOutcome;
  label: string;
  detail: string;
}
export type BankScenario = 'PAY_FULL' | 'PAY_SHORT' | 'WRONG_CONTENT' | 'INSUFFICIENT' | 'PAY_LATE' | 'DUPLICATE' | 'LET_EXPIRE';
export interface TestBankAccount {
  accountNo: string;
  holder: string;
  scenario: BankScenario;
  label: string;
  detail: string;
}

export interface PaymentMethods {
  card: { enabled: boolean; simulated: boolean };
  bankTransfer: { enabled: boolean; bankName: string | null; expiryMinutes: number; autoConfirm: boolean; sandboxReceiver?: boolean };
  banks: Bank[];
  sandbox?: { enabled: boolean; otp: string | null; otpMaxAttempts: number; testCards: TestCard[]; testAccounts: TestBankAccount[] };
}

export interface CardPaymentInput {
  orderId: number;
  cardKind: CardKind;
  cardNumber: string;
  cardHolder: string;
  expiry: string;
  cvv?: string;
  bankBin?: string;
}

export interface CardPaymentResult {
  paymentId: number;
  orderId: number;
  amount: number;
  /** PENDING: can OTP (nextAction = 'OTP') hoac dang cho ngan hang xu ly (nextAction = 'WAIT') */
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  message: string | null;
  declineCode?: string | null;
  nextAction?: 'OTP' | 'WAIT' | null;
  otpAttemptsLeft?: number | null;
  otpHint?: string | null;
  expiresAt?: string | null;
  secondsLeft?: number | null;
  cardBrand: string;
  cardLast4: string;
  ticketIds: number[];
  order: Order;
}

/** Giao dich chuyen khoan QR (va trang thai chung cua 1 payment) */
export interface PaymentView {
  paymentId: number;
  orderId: number;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  transferContent: string | null;
  expiresAt: string | null;
  secondsLeft: number | null;
  customerNotifiedAt: string | null;
  paidAt: string | null;
  confirmedBy: string | null;
  note: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
  bank: { bin: string; code: string | null; name: string; accountNo: string; accountName: string } | null;
  qrPayload: string | null;
  qrImage: string | null;
  ticketIds: number[];
  /** Che do thu nghiem dang bat */
  sandbox?: boolean;
  /** Tai khoan nhan gia lap (chua cau hinh tai khoan that) - QR khong quet duoc bang app that */
  sandboxReceiver?: boolean;
  nextAction?: 'OTP' | 'WAIT' | null;
  otpAttemptsLeft?: number | null;
  otpHint?: string | null;
}

export interface OtpResult extends PaymentView {
  message: string | null;
  otpCorrect: boolean;
}

export interface SandboxBankResult {
  scenario: BankScenario;
  account: TestBankAccount | null;
  message: string;
  events: { step: string; result: Record<string, unknown> }[];
  payment: PaymentView;
}

export interface PaymentSettings {
  bankBin: string | null;
  bankName: string | null;
  accountNo: string | null;
  accountName: string | null;
  transferExpiryMinutes: number;
  updatedAt: string | null;
  banks: Bank[];
}

export interface AdminPayment {
  paymentId: number;
  orderId: number;
  userId: number;
  userName: string;
  userEmail: string;
  amount: number;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  transactionCode: string | null;
  paidAt: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
  transferContent: string | null;
  expiresAt: string | null;
  customerNotifiedAt: string | null;
  confirmedBy: string | null;
  bankReference: string | null;
  note: string | null;
  createdAt: string;
  orderStatus: string;
}

export interface TripHistory {
  tripHistoryId: number;
  origin: string;
  destination: string;
  routeData: any;
  startedAt: string | null;
  completedAt: string | null;
}

/* ---------- Admin ---------- */
export interface Statistics {
  overview: Record<string, number>;
  revenueByDay: { date: string; revenue: number; payments: number }[];
  ticketsByType: { ticketTypeId: number; name: string; type: string; transportTypeName: string; ticketsSold: number; revenue: number }[];
  ticketsByStatus: { status: string; total: number }[];
  transportSummary: { transportTypeId: number; name: string; stations: number; routes: number; vehicles: number }[];
  topDestinations: { destination: string; total: number }[];
  recentOrders: { orderId: number; userName: string; totalAmount: number; status: string; createdAt: string }[];
}

/* ---------- AI: Tro ly lap lo trinh + Goi y dia diem ---------- */
export interface AssistantRouteSet {
  id: number;
  fromRef: string;
  toRef: string;
  from: string;
  to: string;
  preference: RoutePreference;
  departureTime: string;
  routes: RouteResult[];
}

export interface AssistantPlaceCard {
  attractionId: number;
  name: string;
  category: string | null;
  imageUrl: string | null;
  hoursSummary: string | null;
  priceFrom: string | null;
  reason?: string;
}

/** Nguon tri thuc (RAG) duoc AI trich dan: [K1], [K2]... */
export interface Citation {
  id: string;
  key: string;
  title: string;
  sourceType: 'ATTRACTION' | 'ROUTE' | 'TICKET' | 'GUIDE' | string;
  sourceId: number | null;
  url: string | null;
}

export interface AssistantReply {
  reply: string;
  routes: AssistantRouteSet[];
  places: AssistantPlaceCard[];
  ticketAdvice: TicketAdvice | null;
  sources?: Citation[];
  itinerary?: AssistantItineraryCard | null;
  toolCalls: { name: string; ok: boolean }[];
  model: string | null;
  elapsedMs: number;
}

export interface AssistantHistoryItem {
  role: 'user' | 'assistant';
  text: string;
  routes?: { from: string; to: string; fromRef?: string; toRef?: string; preference?: string }[];
}

export interface Suggestion {
  attractionId: number;
  name: string;
  category: string | null;
  imageUrl: string | null;
  address: string | null;
  hoursSummary: string | null;
  priceFrom: string | null;
  visitDuration: string | null;
  latitude: number;
  longitude: number;
  highlights: string[];
  imageCount: number;
  score: number;
  reason: string;
  reasons: string[];
  distanceMeters?: number;
  seen: boolean;
  scoreDetail: Record<string, number>;
}

export interface SuggestionResult {
  mode: 'ai' | 'basic';
  basedOn: string[];
  query: string | null;
  items: Suggestion[];
  notice?: string;
}

/* ---------- AI: Tu van chon ve + Hoi dap tren trang dia diem ---------- */
export type RideMode = Exclude<TransportMode, 'WALK'>;

export interface TicketTypeRef {
  ticketTypeId: number;
  name: string;
  price: number;
}

export interface TicketAdviceItem {
  mode: RideMode;
  label: string;
  ridesPerMonth: number;
  farePerRide: number;
  singleCost: number;
  single: TicketTypeRef | null;
  pass: TicketTypeRef | null;
  breakEvenRides: number | null;
  saving: number | null;
  verdict: 'BUY_PASS' | 'KEEP_SINGLE' | 'HAS_PASS' | 'SINGLE_ONLY';
  activePass?: { name: string; daysLeft: number };
}

export interface TicketAdvice {
  basis: 'habit' | 'history' | 'none';
  understood: string[];
  commute?: {
    from: string;
    to: string;
    minutes: number;
    farePerTrip: number;
    tripsPerMonth: number;
    summary: string;
    monthlyCost: number;
    fastest?: { minutes: number; summary: string; monthlyCost: number };
    error?: string;
  };
  items: TicketAdviceItem[];
  totals: { singleOnly: number; best: number; saving: number };
  buy: TicketTypeRef[];
  summary: string;
  explanation: string;
  question?: string | null;
  history: { days: number; singleTickets: number; spent: number; trips: number };
  mode: 'ai' | 'basic';
  notice?: string;
  model?: string | null;
}

export interface PlaceAnswer {
  answer: string;
  followUps: string[];
  mode: 'ai' | 'basic';
  notice?: string;
  model?: string | null;
  cached?: boolean;
  sources?: Citation[];
}

/* ============================== Kiem tra & toi uu lich trinh ============================== */
export type ItineraryGoal = 'SUNSET' | 'SUNRISE' | 'MEAL';
export type IssueSeverity = 'high' | 'medium' | 'low' | 'info';

export interface ItineraryStopInput {
  place: string;
  time?: string | null;
  stayMinutes?: number | null;
  goal?: ItineraryGoal | null;
  fixed?: boolean;
}

export interface ItineraryCheckInput {
  date?: string | null;
  startTime?: string | null;
  start?: string | null;
  stops: ItineraryStopInput[];
  preference?: RoutePreference;
  returnToStart?: boolean;
  optimize?: boolean;
  explain?: boolean;
}

export interface ItineraryLeg {
  fromName: string;
  toName: string;
  fromRef: string;
  toRef: string;
  minutes: number;
  fare: number;
  walking: number;
  transfers: number;
  summary: string;
  modes: TransportMode[];
  steps: { mode: TransportMode; routeCode?: string; instruction: string; minutes: number; waitMinutes?: number; fare: number; distance: number }[];
  noRoute?: boolean;
  lastService?: string | null;
}

export interface ItineraryIssue {
  code: string;
  severity: IssueSeverity;
  stopIndex: number | null;
  title: string;
  detail: string;
  suggestion?: string;
}

export interface ItineraryTimelineItem {
  kind: 'start' | 'travel' | 'wait' | 'visit' | 'end';
  from: string;
  to: string;
  minutes: number;
  name: string;
  stopIndex?: number;
  ref?: string;
  leg?: ItineraryLeg;
  note?: string;
  issues?: string[];
}

export interface ItineraryEvaluation {
  order: number[];
  score: number;
  grade: 'excellent' | 'good' | 'fair' | 'poor';
  gradeLabel: string;
  issues: ItineraryIssue[];
  timeline: ItineraryTimelineItem[];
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

export interface ItineraryStopInfo {
  index: number;
  ref: string;
  name: string;
  attractionId: number | null;
  category: string | null;
  imageUrl: string | null;
  hoursSummary: string | null;
  visitDuration: string | null;
  recommendedStay: number;
  stay: number;
  stayGiven: boolean;
  time: number | null;
  goal: ItineraryGoal | null;
  fixed: boolean;
  latitude: number;
  longitude: number;
}

export interface ItineraryCheckResult {
  date: string;
  weekday: string;
  sunrise: string;
  sunset: string;
  preference: RoutePreference;
  start: { ref: string; name: string } | null;
  stops: ItineraryStopInfo[];
  original: ItineraryEvaluation;
  optimized: ItineraryEvaluation | null;
  dropped: { stopIndex: number; name: string; reason: string }[];
  improvement: { scoreGain: number; minutesSaved: number; changes: string[] } | null;
  optimizer: { method: string; candidates: number; exploredNodes: number; matrixLegs: number; tookMs: number } | null;
  review: { summary: string; advice: string[]; mode: 'ai' | 'basic'; model?: string | null; sources: Citation[] } | null;
  warnings: string[];
  tookMs: number;
}

export interface ParsedItinerary {
  date: string | null;
  startTime: string | null;
  start: { ref: string; name: string; query: string } | null;
  returnToStart: boolean;
  preference: RoutePreference | null;
  stops: { ref: string; name: string; query: string; time: string | null; stayMinutes: number | null; goal: ItineraryGoal | null }[];
  unresolved: string[];
  mode: 'ai' | 'basic';
  model?: string | null;
}

/** The "kiem tra lich trinh" trong tro ly AI */
export interface AssistantItineraryCard {
  score: number;
  gradeLabel: string;
  optimizedScore: number | null;
  end: string;
  optimizedEnd: string | null;
  issues: string[];
  query: string;
}
