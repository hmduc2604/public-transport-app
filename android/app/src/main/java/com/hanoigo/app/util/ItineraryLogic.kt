package com.hanoigo.app.util

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.net.URLDecoder
import java.time.DayOfWeek
import java.time.LocalDate
import java.util.Locale

/* ======================= Tham chieu dia diem ======================= */

/** Tham chieu dia diem dung chung voi backend: attraction:ID | station:ID | geo:lat,lng[|Ten] */
sealed interface PlaceRef {
    data class Attraction(val id: Int) : PlaceRef
    data class Station(val id: Int) : PlaceRef
    data class Geo(val lat: Double, val lng: Double, val name: String?) : PlaceRef
}

private val GEO_REF = Regex("^geo:\\s*(-?\\d+(?:\\.\\d+)?)\\s*,\\s*(-?\\d+(?:\\.\\d+)?)(?:\\s*\\|\\s*(.+))?$")

fun parsePlaceRef(ref: String?): PlaceRef? {
    val r = ref?.trim().orEmpty()
    return when {
        r.startsWith("attraction:") -> r.substringAfter(':').trim().toIntOrNull()?.let { PlaceRef.Attraction(it) }
        r.startsWith("station:") -> r.substringAfter(':').trim().toIntOrNull()?.let { PlaceRef.Station(it) }
        else -> GEO_REF.find(r)?.let { m ->
            PlaceRef.Geo(m.groupValues[1].toDouble(), m.groupValues[2].toDouble(), m.groupValues[3].trim().ifBlank { null })
        }
    }
}

/** Diem theo toa do kem ten: "geo:21.028700,105.852200|Khách sạn Phố Cổ" (backend giu ten nay) */
fun geoRef(lat: Double, lng: Double, name: String? = null): String {
    val base = "geo:" + String.format(Locale.US, "%.6f,%.6f", lat, lng)
    val clean = name.orEmpty().replace('|', ' ').replace(Regex("\\s+"), " ").trim().take(120)
    return if (clean.isEmpty()) base else "$base|$clean"
}

/* ======================= Mo tu tro ly AI ======================= */

/** Lich trinh tro ly AI vua kiem tra -> dien san vao man Lich trinh */
data class ItineraryPreset(
    val date: String?,
    val time: String?,
    val preference: String?,
    val stops: List<String>,
    /** Gio hen tung diem (cung do dai voi stops, "" = khong hen) */
    val times: List<String>,
    val start: String?,
)

val ITINERARY_PREFERENCES = listOf("FASTEST", "CHEAPEST", "LEAST_WALKING", "FEWEST_TRANSFERS")

private fun decode(s: String) = runCatching { URLDecoder.decode(s, "UTF-8") }.getOrDefault(s)

/** "attraction:1,geo:21.03,105.85|Nhà,station:4" -> 3 tham chieu (dau phay trong toa do geo khong tach) */
fun splitRefs(value: String): List<String> {
    val parts = value.split(',').map { it.trim() }
    val out = mutableListOf<String>()
    var i = 0
    while (i < parts.size) {
        val p = parts[i]
        if (Regex("^geo:\\s*-?\\d+(\\.\\d+)?$").matches(p) && i + 1 < parts.size && Regex("^-?\\d+(\\.\\d+)?(\\|.*)?$").matches(parts[i + 1])) {
            out += "$p,${parts[i + 1]}"
            i += 2
        } else {
            if (p.isNotEmpty()) out += p
            i++
        }
    }
    return out
}

/**
 * Tham so tro ly AI tra ve (giong link /itinerary?... ben web):
 * date=2026-12-12&time=08:00&pref=FASTEST&stops=attraction%3A1%2Cattraction%3A2&times=08%3A00%2C&start=attraction%3A3
 */
fun parseItineraryQuery(query: String): ItineraryPreset? {
    val params = query.trim().removePrefix("?").split('&').filter { it.isNotBlank() }.associate { kv ->
        decode(kv.substringBefore('=')) to decode(kv.substringAfter('=', ""))
    }
    val stops = splitRefs(params["stops"].orEmpty())
    if (stops.isEmpty()) return null
    val times = params["times"].orEmpty().split(',').map { it.trim() }
    return ItineraryPreset(
        date = params["date"]?.takeIf { Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(it) },
        time = params["time"]?.takeIf { timeToMinutes(it) != null },
        preference = params["pref"]?.takeIf { it in ITINERARY_PREFERENCES },
        stops = stops,
        times = stops.indices.map { i -> times.getOrNull(i)?.takeIf { timeToMinutes(it) != null }.orEmpty() },
        start = params["start"]?.takeIf { it.isNotBlank() },
    )
}

/* ======================= Gui di kiem tra ======================= */

/** 1 diem trong lich trinh gui len backend */
data class StopInput(
    val place: String,
    val time: String? = null,
    val stayMinutes: Int? = null,
    /** MEAL | SUNSET | SUNRISE | null (tham quan) */
    val goal: String? = null,
    val fixed: Boolean = false,
)

const val MAX_ITINERARY_STOPS = 10

/** Body cho POST /itinerary/check */
fun itineraryRequest(
    date: String,
    startTime: String,
    start: String?,
    returnToStart: Boolean,
    preference: String,
    stops: List<StopInput>,
    optimize: Boolean = true,
    explain: Boolean = true,
): JsonObject = buildJsonObject {
    put("date", date)
    if (timeToMinutes(startTime) != null) put("startTime", startTime)
    if (!start.isNullOrBlank()) put("start", start)
    put("returnToStart", returnToStart && !start.isNullOrBlank())
    put("preference", if (preference in ITINERARY_PREFERENCES) preference else "FASTEST")
    put("optimize", optimize)
    put("explain", explain)
    putJsonArray("stops") {
        stops.filter { it.place.isNotBlank() }.take(MAX_ITINERARY_STOPS).forEach { s ->
            addJsonObject {
                put("place", s.place)
                if (s.time != null && timeToMinutes(s.time) != null) put("time", s.time)
                if (s.stayMinutes != null && s.stayMinutes > 0) put("stayMinutes", s.stayMinutes.coerceAtMost(600))
                if (s.goal in listOf("MEAL", "SUNSET", "SUNRISE")) put("goal", s.goal)
                if (s.fixed) put("fixed", true)
            }
        }
    }
}

/** Ap dung phuong an de xuat: sap lai theo thu tu moi, diem bi bo (khong co trong order) bi loai */
fun <T> reorder(items: List<T>, order: List<Int>): List<T> = order.distinct().mapNotNull { items.getOrNull(it) }

/* ======================= Hien thi ======================= */

val GOALS = listOf("" to "Tham quan", "MEAL" to "Ăn uống", "SUNSET" to "Ngắm hoàng hôn", "SUNRISE" to "Ngắm bình minh")

fun goalLabel(goal: String?): String = GOALS.firstOrNull { it.first == (goal ?: "") }?.second ?: "Tham quan"

val STAY_OPTIONS = listOf(30, 45, 60, 90, 120, 180, 240)

fun severityLabel(s: String): String = when (s) {
    "high" -> "Nghiêm trọng"
    "medium" -> "Cần lưu ý"
    "low" -> "Gợi ý"
    else -> "Thông tin"
}

private fun severityRank(s: String) = when (s) {
    "high" -> 0
    "medium" -> 1
    "low" -> 2
    else -> 3
}

/** Muc nghiem trong cao nhat trong danh sach (null neu rong) */
fun worstSeverity(severities: List<String>): String? = severities.minByOrNull { severityRank(it) }

/** "2026-12-12" -> "12/12/2026" */
fun viDate(iso: String): String = iso.split('-').takeIf { it.size == 3 }?.reversed()?.joinToString("/") ?: iso

fun weekdayVi(d: LocalDate): String = when (d.dayOfWeek) {
    DayOfWeek.MONDAY -> "Thứ Hai"
    DayOfWeek.TUESDAY -> "Thứ Ba"
    DayOfWeek.WEDNESDAY -> "Thứ Tư"
    DayOfWeek.THURSDAY -> "Thứ Năm"
    DayOfWeek.FRIDAY -> "Thứ Sáu"
    DayOfWeek.SATURDAY -> "Thứ Bảy"
    else -> "Chủ Nhật"
}

/** Ngay hom nay o Ha Noi */
fun hanoiToday(): LocalDate = LocalDate.now(HANOI_ZONE)
