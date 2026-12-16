package com.hanoigo.app.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/*
 * Kieu du lieu khop voi response cua backend /api/v1 (xem docs/API.md, frontend/src/types/index.ts).
 * Truong nao co the thieu / null deu co gia tri mac dinh (Json: ignoreUnknownKeys + coerceInputValues).
 */

/* ---------------- Nguoi dung ---------------- */
@Serializable
data class User(
    val userId: Int = 0,
    val fullName: String = "",
    val email: String = "",
    val phone: String? = null,
    val role: String = "USER",
    val status: String = "ACTIVE",
    val createdAt: String? = null,
)

@Serializable
data class AuthResponse(val token: String, val user: User)

@Serializable
data class VerificationChannels(
    val email: Boolean = true,
    val emailProvider: String? = null,
    val ttlMinutes: Int = 5,
    val resendSeconds: Int = 60,
)

@Serializable
data class VerificationInfo(
    val verificationId: String,
    val channel: String = "EMAIL",
    val provider: String? = null,
    val destination: String = "",
    val expiresInSeconds: Int = 300,
    val resendInSeconds: Int = 60,
    val alreadyVerified: Boolean = false,
)

@Serializable
data class FirebaseEmailStatus(val verified: Boolean = false, val token: String? = null, val user: User? = null)

/* ---------------- Giao thong ---------------- */
@Serializable
data class Station(
    val stationId: Int,
    val stationCode: String = "",
    val stationName: String = "",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val address: String? = null,
    val transportTypeName: String = "",
    val mode: String = "BUS",
    val status: String = "",
    val distanceMeters: Double? = null,
)

@Serializable
data class StationRouteRef(
    val routeId: Int,
    val routeCode: String = "",
    val routeName: String = "",
    val mode: String = "BUS",
    val stopOrder: Int = 0,
)

@Serializable
data class StationAttractionRef(
    val attractionId: Int,
    val name: String = "",
    val category: String? = null,
    val walkingDistance: Double = 0.0,
    val walkingDuration: Double = 0.0,
)

@Serializable
data class StationDetail(
    val stationId: Int,
    val stationCode: String = "",
    val stationName: String = "",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val address: String? = null,
    val transportTypeName: String = "",
    val mode: String = "BUS",
    val routes: List<StationRouteRef> = emptyList(),
    val attractions: List<StationAttractionRef> = emptyList(),
)

@Serializable
data class RouteStationItem(
    val stopOrder: Int = 0,
    val distanceFromStart: Double? = null,
    val stationId: Int,
    val stationCode: String = "",
    val stationName: String = "",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
)

@Serializable
data class TransitRouteDetail(
    val routeId: Int,
    val routeCode: String = "",
    val routeName: String = "",
    val transportTypeName: String = "",
    val mode: String = "BUS",
    val description: String? = null,
    val startStationName: String? = null,
    val endStationName: String? = null,
    val stopCount: Int = 0,
    val tripCount: Int = 0,
    val stations: List<RouteStationItem> = emptyList(),
)

@Serializable
data class Trip(
    val tripId: Int,
    val tripCode: String = "",
    val vehicleCode: String = "",
    val departureTime: String = "",
    val arrivalTime: String = "",
    val status: String = "",
)

/* ---------------- Dia diem tham quan ---------------- */
@Serializable
data class Attraction(
    val attractionId: Int,
    val name: String = "",
    val description: String? = null,
    val address: String? = null,
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val category: String? = null,
    val openingHours: String? = null,
    val ticketPrice: String? = null,
    val imageUrl: String? = null,
    val hoursSummary: String? = null,
    val priceFrom: String? = null,
    val visitDuration: String? = null,
    val imageCount: Int = 0,
    val popularityScore: Double = 0.0,
    val distanceMeters: Double? = null,
)

@Serializable
data class AttractionImage(val imageUrl: String = "", val caption: String? = null, val credit: String? = null)

@Serializable
data class Fact(val label: String = "", val value: String = "")

@Serializable
data class TimelineItem(val year: String = "", val event: String = "")

@Serializable
data class RouteRef(val routeId: Int, val routeCode: String = "", val routeName: String = "")

@Serializable
data class NearbyStation(
    val stationId: Int,
    val stationName: String = "",
    val mode: String = "BUS",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val walkingDistance: Double = 0.0,
    val walkingDuration: Double = 0.0,
    val routes: List<RouteRef> = emptyList(),
)

@Serializable
data class NearbyAttraction(
    val attractionId: Int,
    val name: String = "",
    val category: String? = null,
    val imageUrl: String? = null,
    val hoursSummary: String? = null,
    val priceFrom: String? = null,
    val distanceMeters: Double = 0.0,
    val walkingMinutes: Double = 0.0,
)

@Serializable
data class AttractionDetail(
    val attractionId: Int,
    val name: String = "",
    val description: String? = null,
    val history: String? = null,
    val highlights: List<String> = emptyList(),
    val tips: List<String> = emptyList(),
    val address: String? = null,
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val category: String? = null,
    val openingHours: String? = null,
    val ticketPrice: String? = null,
    val imageUrl: String? = null,
    val imageCredit: String? = null,
    val hoursSummary: String? = null,
    val priceFrom: String? = null,
    val visitDuration: String? = null,
    val bestTime: String? = null,
    val images: List<AttractionImage> = emptyList(),
    val facts: List<Fact> = emptyList(),
    val timeline: List<TimelineItem> = emptyList(),
    val nearbyStations: List<NearbyStation> = emptyList(),
    val nearbyAttractions: List<NearbyAttraction> = emptyList(),
)

@Serializable
data class CategoryCount(val category: String = "", val total: Int = 0)

@Serializable
data class Suggestion(
    val attractionId: Int,
    val name: String = "",
    val category: String? = null,
    val imageUrl: String? = null,
    val hoursSummary: String? = null,
    val priceFrom: String? = null,
    val reason: String = "",
    val seen: Boolean = false,
    val distanceMeters: Double? = null,
)

@Serializable
data class SuggestionResult(
    val mode: String = "basic",
    val basedOn: List<String> = emptyList(),
    val query: String? = null,
    val items: List<Suggestion> = emptyList(),
    val notice: String? = null,
)

/** Nguon tri thuc (RAG) ma AI da trich trong cau tra loi - nhan [K1] trong van ban */
@Serializable
data class Citation(
    val id: String = "",
    val title: String = "",
    val sourceType: String = "",
    val sourceId: Int? = null,
    val url: String? = null,
)

@Serializable
data class PlaceAnswer(
    val answer: String = "",
    val followUps: List<String> = emptyList(),
    val mode: String = "basic",
    val notice: String? = null,
    val sources: List<Citation> = emptyList(),
)

/* ---------------- Tim duong ---------------- */
@Serializable
data class Place(
    val name: String = "",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val stationId: Int? = null,
    val attractionId: Int? = null,
)

@Serializable
data class RouteStep(
    val mode: String = "WALK",
    val from: Place = Place(),
    val to: Place = Place(),
    val routeId: Int? = null,
    val routeCode: String? = null,
    val routeName: String? = null,
    val stops: List<Place> = emptyList(),
    val numStops: Int? = null,
    val duration: Double = 0.0,
    val waitTime: Double? = null,
    val distance: Double = 0.0,
    val fare: Double = 0.0,
    val coveredByPass: Boolean = false,
    val nextDepartures: List<String> = emptyList(),
    /** Theo lich chay, tuyen da het chuyen sau gio toi tram len */
    val serviceEnded: Boolean = false,
    val path: List<List<Double>> = emptyList(),
    val instruction: String = "",
)

@Serializable
data class RouteResult(
    val id: String = "",
    val preference: String = "",
    val labels: List<String> = emptyList(),
    val totalDuration: Double = 0.0,
    val totalDistance: Double = 0.0,
    val totalFare: Double = 0.0,
    val fareToPay: Double = 0.0,
    val walkingDistance: Double = 0.0,
    val walkingDuration: Double = 0.0,
    val waitingTime: Double = 0.0,
    val transfers: Int = 0,
    val modes: List<String> = emptyList(),
    val steps: List<RouteStep> = emptyList(),
    val summary: String = "",
)

@Serializable
data class RoutingResult(
    val origin: Place = Place(),
    val destination: Place = Place(),
    val preference: String = "",
    val departureTime: String = "",
    val routes: List<RouteResult> = emptyList(),
)

@Serializable
data class AddressResult(
    val name: String = "",
    val detail: String = "",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val precision: String = "",
    val note: String? = null,
)

/* ---------------- Ve, don hang ---------------- */
@Serializable
data class TicketType(
    val ticketTypeId: Int,
    val name: String = "",
    val transportTypeName: String = "",
    val mode: String = "BUS",
    val type: String = "SINGLE",
    val price: Double = 0.0,
    val durationMinutes: Int? = null,
    val description: String? = null,
    val status: String = "",
)

@Serializable
data class Ticket(
    val ticketId: Int,
    val orderId: Int = 0,
    val ticketCode: String = "",
    val validFrom: String? = null,
    val validTo: String? = null,
    val status: String = "",
    val ticketTypeName: String = "",
    val type: String = "SINGLE",
    val price: Double = 0.0,
    val transportTypeName: String = "",
    val mode: String = "BUS",
    val isValidNow: Boolean = false,
    val remainingMinutes: Double = 0.0,
)

@Serializable
data class TicketQr(
    val ticketId: Int = 0,
    val ticketCode: String = "",
    val payload: String = "",
    val image: String = "",
    val status: String = "",
)

@Serializable
data class OrderItem(
    val ticketTypeId: Int = 0,
    val ticketTypeName: String = "",
    val type: String = "",
    val transportTypeName: String = "",
    val quantity: Int = 0,
    val unitPrice: Double = 0.0,
    val subtotal: Double = 0.0,
)

@Serializable
data class OrderPayment(
    val paymentId: Int,
    val amount: Double = 0.0,
    val paymentMethod: String = "",
    val status: String = "",
    val cardBrand: String? = null,
    val cardLast4: String? = null,
    val transferContent: String? = null,
    val expiresAt: String? = null,
    val paidAt: String? = null,
    val note: String? = null,
)

@Serializable
data class OrderTicketRef(val ticketId: Int, val ticketCode: String = "", val status: String = "")

@Serializable
data class Order(
    val orderId: Int,
    val totalAmount: Double = 0.0,
    val status: String = "",
    val createdAt: String? = null,
    val paymentStatus: String? = null,
    val ticketCount: Int = 0,
    val itemsSummary: String? = null,
    val items: List<OrderItem> = emptyList(),
    val payments: List<OrderPayment> = emptyList(),
    val tickets: List<OrderTicketRef> = emptyList(),
)

@Serializable
data class TicketTypeRef(val ticketTypeId: Int, val name: String = "", val price: Double = 0.0)

@Serializable
data class AdviceTotals(val singleOnly: Double = 0.0, val best: Double = 0.0, val saving: Double = 0.0)

@Serializable
data class TicketAdvice(
    val basis: String = "",
    val understood: List<String> = emptyList(),
    val summary: String = "",
    val explanation: String = "",
    val question: String? = null,
    val buy: List<TicketTypeRef> = emptyList(),
    val totals: AdviceTotals? = null,
    val notice: String? = null,
    val mode: String = "basic",
)

/* ---------------- Thanh toan ---------------- */
@Serializable
data class Bank(val bin: String = "", val code: String? = null, val name: String = "")

@Serializable
data class TestCard(
    val number: String = "",
    val kind: String = "INTERNATIONAL",
    val brand: String = "",
    val outcome: String = "",
    val label: String = "",
    val detail: String = "",
)

@Serializable
data class TestBankAccount(
    val accountNo: String = "",
    val holder: String = "",
    val scenario: String = "",
    val label: String = "",
    val detail: String = "",
)

@Serializable
data class SandboxInfo(
    val enabled: Boolean = false,
    val otp: String? = null,
    val otpMaxAttempts: Int = 3,
    val testCards: List<TestCard> = emptyList(),
    val testAccounts: List<TestBankAccount> = emptyList(),
)

@Serializable
data class CardMethod(val enabled: Boolean = true, val simulated: Boolean = true)

@Serializable
data class TransferMethod(
    val enabled: Boolean = false,
    val bankName: String? = null,
    val expiryMinutes: Int = 15,
    val autoConfirm: Boolean = false,
    val sandboxReceiver: Boolean = false,
)

@Serializable
data class PaymentMethods(
    val card: CardMethod = CardMethod(),
    val bankTransfer: TransferMethod = TransferMethod(),
    val banks: List<Bank> = emptyList(),
    val sandbox: SandboxInfo? = null,
)

@Serializable
data class PaymentBank(
    val bin: String = "",
    val code: String? = null,
    val name: String = "",
    val accountNo: String = "",
    val accountName: String = "",
)

/** Trang thai 1 giao dich (the hoac chuyen khoan) - GET /payments/:id */
@Serializable
data class PaymentView(
    val paymentId: Int,
    val orderId: Int = 0,
    val paymentMethod: String = "",
    val status: String = "",
    val amount: Double = 0.0,
    val transferContent: String? = null,
    val expiresAt: String? = null,
    val secondsLeft: Double? = null,
    val customerNotifiedAt: String? = null,
    val paidAt: String? = null,
    val note: String? = null,
    val cardBrand: String? = null,
    val cardLast4: String? = null,
    val bank: PaymentBank? = null,
    val qrPayload: String? = null,
    val qrImage: String? = null,
    val ticketIds: List<Int> = emptyList(),
    val sandbox: Boolean = false,
    val sandboxReceiver: Boolean = false,
    val nextAction: String? = null,
    val otpAttemptsLeft: Int? = null,
    val otpHint: String? = null,
    val message: String? = null,
)

@Serializable
data class CardPaymentResult(
    val paymentId: Int,
    val orderId: Int = 0,
    val amount: Double = 0.0,
    val status: String = "",
    val message: String? = null,
    val declineCode: String? = null,
    val nextAction: String? = null,
    val otpAttemptsLeft: Int? = null,
    val otpHint: String? = null,
    val secondsLeft: Double? = null,
    val cardBrand: String? = null,
    val cardLast4: String? = null,
    val ticketIds: List<Int> = emptyList(),
)

@Serializable
data class SandboxBankResult(val message: String = "", val payment: PaymentView? = null)

/* ---------------- Lich su chuyen di ---------------- */
@Serializable
data class TripHistory(
    val tripHistoryId: Int,
    val origin: String = "",
    val destination: String = "",
    val routeData: JsonElement? = null,
    val startedAt: String? = null,
    val completedAt: String? = null,
    val createdAt: String? = null,
)

/* ---------------- Tro ly AI ---------------- */
@Serializable
data class AssistantRouteSet(
    val id: Int = 0,
    val from: String = "",
    val to: String = "",
    val fromRef: String? = null,
    val toRef: String? = null,
    val preference: String = "FASTEST",
    val departureTime: String = "",
    val routes: List<RouteResult> = emptyList(),
)

@Serializable
data class AssistantPlace(
    val attractionId: Int,
    val name: String = "",
    val category: String? = null,
    val imageUrl: String? = null,
    val hoursSummary: String? = null,
    val priceFrom: String? = null,
    val reason: String? = null,
)

/** The "kiem tra lich trinh" trong tro ly AI; query = tham so de mo man Lich trinh (giong link ben web) */
@Serializable
data class AssistantItineraryCard(
    val score: Double = 0.0,
    val gradeLabel: String = "",
    val optimizedScore: Double? = null,
    val end: String = "",
    val optimizedEnd: String? = null,
    val issues: List<String> = emptyList(),
    val query: String = "",
)

@Serializable
data class AssistantReply(
    val reply: String = "",
    val routes: List<AssistantRouteSet> = emptyList(),
    val places: List<AssistantPlace> = emptyList(),
    val ticketAdvice: TicketAdvice? = null,
    val itinerary: AssistantItineraryCard? = null,
    val sources: List<Citation> = emptyList(),
    val model: String? = null,
)

/* ---------------- Kiem tra & toi uu lich trinh (POST /itinerary/check, /itinerary/parse) ---------------- */
@Serializable
data class ItineraryLegStep(
    val mode: String = "WALK",
    val routeCode: String? = null,
    val instruction: String = "",
    val minutes: Double = 0.0,
    val waitMinutes: Double? = null,
    val fare: Double = 0.0,
    val distance: Double = 0.0,
)

@Serializable
data class ItineraryLeg(
    val fromName: String = "",
    val toName: String = "",
    val fromRef: String = "",
    val toRef: String = "",
    val minutes: Double = 0.0,
    val fare: Double = 0.0,
    val walking: Double = 0.0,
    val transfers: Int = 0,
    val summary: String = "",
    val modes: List<String> = emptyList(),
    val steps: List<ItineraryLegStep> = emptyList(),
    val noRoute: Boolean = false,
    val lastService: String? = null,
)

@Serializable
data class ItineraryIssue(
    val code: String = "",
    /** high | medium | low | info */
    val severity: String = "info",
    val stopIndex: Int? = null,
    val title: String = "",
    val detail: String = "",
    val suggestion: String? = null,
)

@Serializable
data class ItineraryTimelineItem(
    /** start | travel | wait | visit | end */
    val kind: String = "",
    val from: String = "",
    val to: String = "",
    val minutes: Double = 0.0,
    val name: String = "",
    val stopIndex: Int? = null,
    val ref: String? = null,
    val leg: ItineraryLeg? = null,
    val note: String? = null,
    val issues: List<String> = emptyList(),
)

@Serializable
data class ItineraryTotals(
    val start: String = "",
    val end: String = "",
    val dayMinutes: Double = 0.0,
    val travelMinutes: Double = 0.0,
    val visitMinutes: Double = 0.0,
    val waitMinutes: Double = 0.0,
    val walkingMeters: Double = 0.0,
    val fare: Double = 0.0,
    val transfers: Int = 0,
)

@Serializable
data class ItineraryEvaluation(
    /** Thu tu tham quan (chi so trong danh sach stops) */
    val order: List<Int> = emptyList(),
    val score: Double = 0.0,
    /** excellent | good | fair | poor */
    val grade: String = "",
    val gradeLabel: String = "",
    val issues: List<ItineraryIssue> = emptyList(),
    val timeline: List<ItineraryTimelineItem> = emptyList(),
    val totals: ItineraryTotals = ItineraryTotals(),
)

@Serializable
data class ItineraryStopInfo(
    val index: Int = 0,
    val ref: String = "",
    val name: String = "",
    val attractionId: Int? = null,
    val category: String? = null,
    val imageUrl: String? = null,
    val hoursSummary: String? = null,
    val visitDuration: String? = null,
    val recommendedStay: Double = 0.0,
    val stay: Double = 0.0,
    val stayGiven: Boolean = false,
    /** Gio hen (phut tu 0h) */
    val time: Double? = null,
    val goal: String? = null,
    val fixed: Boolean = false,
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
)

@Serializable
data class ItineraryPlaceRef(val ref: String = "", val name: String = "")

@Serializable
data class ItineraryDropped(val stopIndex: Int = 0, val name: String = "", val reason: String = "")

@Serializable
data class ItineraryImprovement(val scoreGain: Double = 0.0, val minutesSaved: Double = 0.0, val changes: List<String> = emptyList())

@Serializable
data class ItineraryOptimizer(
    val method: String = "",
    val candidates: Int = 0,
    val exploredNodes: Int = 0,
    val matrixLegs: Int = 0,
    val tookMs: Double = 0.0,
)

@Serializable
data class ItineraryReview(
    val summary: String = "",
    val advice: List<String> = emptyList(),
    val mode: String = "basic",
    val model: String? = null,
    val sources: List<Citation> = emptyList(),
)

@Serializable
data class ItineraryResult(
    val date: String = "",
    val weekday: String = "",
    val sunrise: String = "",
    val sunset: String = "",
    val preference: String = "FASTEST",
    val start: ItineraryPlaceRef? = null,
    val stops: List<ItineraryStopInfo> = emptyList(),
    val original: ItineraryEvaluation = ItineraryEvaluation(),
    val optimized: ItineraryEvaluation? = null,
    val dropped: List<ItineraryDropped> = emptyList(),
    val improvement: ItineraryImprovement? = null,
    val optimizer: ItineraryOptimizer? = null,
    val review: ItineraryReview? = null,
    val warnings: List<String> = emptyList(),
    val tookMs: Double = 0.0,
)

@Serializable
data class ParsedPlace(val ref: String = "", val name: String = "", val query: String = "")

@Serializable
data class ParsedStop(
    val ref: String = "",
    val name: String = "",
    val query: String = "",
    val time: String? = null,
    val stayMinutes: Double? = null,
    val goal: String? = null,
)

@Serializable
data class ParsedItinerary(
    val date: String? = null,
    val startTime: String? = null,
    val start: ParsedPlace? = null,
    val returnToStart: Boolean = false,
    val preference: String? = null,
    val stops: List<ParsedStop> = emptyList(),
    val unresolved: List<String> = emptyList(),
    val mode: String = "basic",
    val model: String? = null,
)
