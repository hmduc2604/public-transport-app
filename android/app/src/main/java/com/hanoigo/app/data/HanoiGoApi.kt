package com.hanoigo.app.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/**
 * Cac API cua backend ma app khach hang dung (cung API voi ban web, xem docs/API.md).
 */
object HanoiGoApi {

    /* ---------------- Auth & nguoi dung ---------------- */
    suspend fun login(identifier: String, password: String): AuthResponse =
        ApiClient.post("/auth/login", buildJsonObject {
            put("identifier", identifier.trim())
            put("password", password)
        })

    suspend fun verificationChannels(): VerificationChannels = ApiClient.get("/auth/verification-channels")

    /** Dang ky buoc 1: gui ma / link xac minh toi email (chua tao tai khoan) */
    suspend fun register(fullName: String, email: String, phone: String, password: String): VerificationInfo =
        ApiClient.post("/auth/register", buildJsonObject {
            put("fullName", fullName.trim())
            put("email", email.trim())
            put("phone", phone.trim())
            put("password", password)
        })

    /** Dang ky buoc 2 (ma 6 so qua email) */
    suspend fun verifyRegistration(verificationId: String, code: String): AuthResponse =
        ApiClient.post("/auth/register/verify", buildJsonObject {
            put("verificationId", verificationId)
            put("code", code.trim())
        })

    suspend fun resendCode(verificationId: String): VerificationInfo =
        ApiClient.post("/auth/register/resend", buildJsonObject { put("verificationId", verificationId) })

    /** Dang ky buoc 2 (Firebase): email da duoc xac minh chua -> co thi tra token */
    suspend fun firebaseEmailStatus(verificationId: String): FirebaseEmailStatus =
        ApiClient.post("/auth/register/firebase/email", buildJsonObject { put("verificationId", verificationId) })

    suspend fun logout() = runCatching { ApiClient.send("POST", "/auth/logout") }

    suspend fun me(): User = ApiClient.get("/users/me")

    suspend fun updateMe(fullName: String, phone: String): User =
        ApiClient.put("/users/me", buildJsonObject {
            put("fullName", fullName.trim())
            put("phone", phone.trim())
        })

    suspend fun changePassword(currentPassword: String, newPassword: String) =
        ApiClient.send("PUT", "/users/me/password", buildJsonObject {
            put("currentPassword", currentPassword)
            put("newPassword", newPassword)
        })

    /* ---------------- Giao thong ---------------- */
    suspend fun stations(search: String? = null): List<Station> = ApiClient.get("/stations", mapOf("search" to search))

    suspend fun nearbyStations(lat: Double, lng: Double, radiusKm: Double = 1.0, limit: Int = 10): List<Station> =
        ApiClient.get("/stations/nearby", mapOf("lat" to lat, "lng" to lng, "radius" to radiusKm, "limit" to limit))

    suspend fun station(id: Int): StationDetail = ApiClient.get("/stations/$id")

    suspend fun transitRoute(id: Int): TransitRouteDetail = ApiClient.get("/routes/$id")

    suspend fun routeTrips(id: Int, upcoming: Boolean = true): List<Trip> =
        ApiClient.get("/routes/$id/trips", mapOf("upcoming" to upcoming))

    /* ---------------- Dia diem ---------------- */
    suspend fun attractions(category: String? = null, search: String? = null, sort: String? = null): List<Attraction> =
        ApiClient.get("/attractions", mapOf("category" to category, "search" to search, "sort" to sort))

    suspend fun featuredAttractions(limit: Int = 8): List<Attraction> =
        ApiClient.get("/attractions/featured", mapOf("limit" to limit))

    suspend fun categories(): List<CategoryCount> = ApiClient.get("/attractions/categories")

    suspend fun attraction(id: Int): AttractionDetail = ApiClient.get("/attractions/$id")

    /** Goi y theo so thich (AI). Dang nhap -> ca nhan hoa theo lich su xem / tim duong */
    suspend fun suggestions(q: String? = null, limit: Int = 8, lat: Double? = null, lng: Double? = null): SuggestionResult =
        ApiClient.get("/attractions/suggestions", mapOf("q" to q, "limit" to limit, "lat" to lat, "lng" to lng))

    /** Hoi dap ve 1 dia diem (chi tra loi tu du lieu cua dia diem) */
    suspend fun askPlace(attractionId: Int, question: String, history: List<Pair<String, String>>): PlaceAnswer =
        ApiClient.post("/attractions/$attractionId/ask", buildJsonObject {
            put("question", question.trim())
            putJsonArray("history") {
                history.takeLast(3).forEach { (q, a) ->
                    addJsonObject {
                        put("question", q)
                        put("answer", a)
                    }
                }
            }
        })

    /* ---------------- Tim duong ---------------- */
    suspend fun searchRoutes(origin: JsonObject, destination: JsonObject, preference: String, departureTime: String?): RoutingResult =
        ApiClient.post("/routing/search", buildJsonObject {
            put("origin", origin)
            put("destination", destination)
            put("preference", preference)
            if (departureTime != null) put("departureTime", departureTime)
        })

    suspend fun geocodeSuggest(q: String): List<AddressResult> = ApiClient.get("/geocode/suggest", mapOf("q" to q))

    suspend fun geocodeSearch(q: String): List<AddressResult> = ApiClient.get("/geocode/search", mapOf("q" to q))

    /** Dia chi gan toa do nhat (chon diem tren ban do); null neu khong tim thay / ngoai Ha Noi */
    suspend fun geocodeReverse(lat: Double, lng: Double): AddressResult? =
        ApiClient.get("/geocode/reverse", mapOf("lat" to "%.6f".format(java.util.Locale.US, lat), "lng" to "%.6f".format(java.util.Locale.US, lng)))

    /* ---------------- Kiem tra & toi uu lich trinh ---------------- */

    /** AI doc lich trinh viet tu do -> danh sach diem co cau truc */
    suspend fun parseItinerary(text: String): ParsedItinerary =
        ApiClient.post("/itinerary/parse", buildJsonObject { put("text", text.trim().take(1500)) })

    /** Cham diem, phat hien van de, toi uu thu tu, nhan xet AI (body: util.itineraryRequest) */
    suspend fun checkItinerary(body: JsonObject): ItineraryResult = ApiClient.post("/itinerary/check", body)

    /* ---------------- Ve & don hang ---------------- */
    suspend fun ticketTypes(): List<TicketType> = ApiClient.get("/ticket-types")

    suspend fun createOrder(items: Map<Int, Int>): Order =
        ApiClient.post("/orders", buildJsonObject {
            putJsonArray("items") {
                items.filterValues { it > 0 }.forEach { (id, qty) ->
                    addJsonObject {
                        put("ticketTypeId", id)
                        put("quantity", qty)
                    }
                }
            }
        })

    suspend fun myOrders(): List<Order> = ApiClient.get("/orders/me")

    suspend fun order(id: Int): Order = ApiClient.get("/orders/$id")

    suspend fun cancelOrder(id: Int) = ApiClient.send("POST", "/orders/$id/cancel")

    suspend fun myTickets(): List<Ticket> = ApiClient.get("/tickets/me")

    suspend fun ticket(id: Int): Ticket = ApiClient.get("/tickets/$id")

    suspend fun ticketQr(id: Int): TicketQr = ApiClient.get("/tickets/$id/qr")

    /** Tu van ve thang / ve luot. habit rong = dua tren ve luot da mua 30 ngay qua */
    suspend fun ticketAdvice(habit: String?): TicketAdvice =
        ApiClient.post("/tickets/advice", buildJsonObject { if (!habit.isNullOrBlank()) put("habit", habit.trim()) })

    /* ---------------- Thanh toan ---------------- */
    suspend fun paymentMethods(): PaymentMethods = ApiClient.get("/payments/methods")

    suspend fun payByCard(
        orderId: Int,
        cardKind: String,
        cardNumber: String,
        cardHolder: String,
        expiry: String,
        cvv: String?,
        bankBin: String?,
    ): CardPaymentResult = ApiClient.post("/payments/card", buildJsonObject {
        put("orderId", orderId)
        put("cardKind", cardKind)
        put("cardNumber", cardNumber)
        put("cardHolder", cardHolder.trim())
        put("expiry", expiry)
        if (cvv != null) put("cvv", cvv)
        if (bankBin != null) put("bankBin", bankBin)
    })

    /** Tao (hoac dung lai) ma QR chuyen khoan cho don hang - trang thai PENDING */
    suspend fun createTransfer(orderId: Int): PaymentView =
        ApiClient.post("/payments/bank-transfer", buildJsonObject { put("orderId", orderId) })

    suspend fun payment(id: Int): PaymentView = ApiClient.get("/payments/$id")

    suspend fun notifyTransferred(id: Int): PaymentView = ApiClient.post("/payments/$id/transferred")

    suspend fun verifyOtp(id: Int, otp: String): PaymentView =
        ApiClient.post("/payments/$id/otp", buildJsonObject { put("otp", otp) })

    suspend fun cancelPayment(id: Int): PaymentView = ApiClient.post("/payments/$id/cancel")

    /** Che do thu nghiem: mo phong chuyen khoan tu 1 tai khoan test */
    suspend fun sandboxBank(id: Int, account: String): SandboxBankResult =
        ApiClient.post("/payments/$id/sandbox/bank", buildJsonObject { put("account", account) })

    /* ---------------- Lich su chuyen di ---------------- */
    suspend fun tripHistories(): List<TripHistory> = ApiClient.get("/trip-histories")

    suspend fun saveTrip(origin: String, destination: String, routeData: JsonElement) =
        ApiClient.send("POST", "/trip-histories", buildJsonObject {
            put("origin", origin)
            put("destination", destination)
            put("routeData", routeData)
        })

    suspend fun deleteTrip(id: Int) = ApiClient.send("DELETE", "/trip-histories/$id")

    /* ---------------- Tro ly AI ---------------- */
    suspend fun chat(message: String, history: List<ChatTurn>, lat: Double?, lng: Double?): AssistantReply =
        ApiClient.post("/assistant/chat", buildJsonObject {
            put("message", message.trim())
            put("history", historyJson(history))
            if (lat != null && lng != null) {
                putJsonObject("location") {
                    put("latitude", lat)
                    put("longitude", lng)
                }
            }
        })

    private fun historyJson(history: List<ChatTurn>): JsonArray = buildJsonArray {
        history.takeLast(10).forEach { t ->
            addJsonObject {
                put("role", if (t.fromUser) "user" else "assistant")
                put("text", t.text.take(2000))
                if (t.routes.isNotEmpty()) {
                    putJsonArray("routes") {
                        t.routes.forEach { r ->
                            addJsonObject {
                                put("from", r.from)
                                put("to", r.to)
                                r.fromRef?.let { put("fromRef", it) }
                                r.toRef?.let { put("toRef", it) }
                                put("preference", r.preference)
                            }
                        }
                    }
                }
            }
        }
    }
}

/** 1 luot hoi dap trong tro ly AI */
data class ChatTurn(
    val fromUser: Boolean,
    val text: String,
    val routes: List<AssistantRouteSet> = emptyList(),
    val places: List<AssistantPlace> = emptyList(),
    val advice: TicketAdvice? = null,
    val itinerary: AssistantItineraryCard? = null,
    val sources: List<Citation> = emptyList(),
    val error: Boolean = false,
)

/** Mang JSON tu danh sach chuoi */
fun jsonStrings(values: List<String>): JsonArray = buildJsonArray { values.forEach { add(it) } }
