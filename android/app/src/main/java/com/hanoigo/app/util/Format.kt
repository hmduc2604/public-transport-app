package com.hanoigo.app.util

import java.text.Normalizer
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToLong

/** Gio Ha Noi (khong phu thuoc mui gio cua may ao) */
val HANOI_ZONE: ZoneId = ZoneId.of("Asia/Ho_Chi_Minh")

/** 19000.0 -> "19.000đ" */
fun money(v: Double?): String =
    if (v == null) "—" else String.format(Locale.US, "%,d", v.roundToLong()).replace(',', '.') + "đ"

/** 75 -> "1 giờ 15 phút" */
fun minutes(m: Double): String {
    val total = m.roundToLong()
    if (total < 60) return "$total phút"
    val h = total / 60
    val r = total % 60
    return if (r == 0L) "$h giờ" else "$h giờ $r phút"
}

/** 958 -> "958 m", 4300 -> "4,3 km" */
fun distance(m: Double): String =
    if (m < 1000) "${m.roundToLong()} m" else String.format(Locale.US, "%.1f km", m / 1000).replace('.', ',')

private val DATE_TIME = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy")
private val DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy")

private fun parseInstant(iso: String): Instant? =
    runCatching { Instant.parse(iso) }.getOrNull()
        ?: runCatching { LocalDateTime.parse(iso.removeSuffix("Z")).atZone(HANOI_ZONE).toInstant() }.getOrNull()

/** ISO tu backend -> "08:30 05/12/2026" (gio Ha Noi) */
fun dateTime(iso: String?): String =
    iso?.let { parseInstant(it) }?.atZone(HANOI_ZONE)?.format(DATE_TIME) ?: "—"

fun date(iso: String?): String = iso?.let { parseInstant(it) }?.atZone(HANOI_ZONE)?.format(DATE) ?: "—"

fun epochMillis(iso: String?): Long? = iso?.let { parseInstant(it) }?.toEpochMilli()

/** Gio "HH:mm" tu "08:00", "08:00:00" hoac "1970-01-01T08:00:00.000Z" */
fun hhmm(s: String?): String {
    if (s.isNullOrBlank()) return ""
    val t = if (s.contains('T')) s.substringAfter('T') else s
    return t.take(5)
}

/** Gio hien tai o Ha Noi "HH:mm" */
fun nowHHmm(): String = LocalDateTime.now(HANOI_ZONE).format(DateTimeFormatter.ofPattern("HH:mm"))

/** Cong them phut vao "HH:mm" (de hien gio den du kien) */
fun addMinutes(hhmm: String, plus: Double): String {
    val parts = hhmm.split(':')
    val h = parts.getOrNull(0)?.toIntOrNull() ?: return ""
    val m = parts.getOrNull(1)?.toIntOrNull() ?: 0
    val total = ((h * 60 + m + plus.roundToLong()) % (24 * 60) + 24 * 60) % (24 * 60)
    return String.format(Locale.US, "%02d:%02d", total / 60, total % 60)
}

/**
 * Gio len xe cua tung chang va gio den noi. Moi chang: (thoi gian di chuyen, thoi gian cho xe truoc chang).
 * Tong = tong (di chuyen + cho) - khop totalDuration cua backend; cong don so thuc roi moi lam tron.
 */
fun stepTimes(departure: String, steps: List<Pair<Double, Double>>): Pair<List<String>, String> {
    if (departure.isBlank()) return steps.map { "" } to ""
    var elapsed = 0.0
    val starts = steps.map { (travel, wait) ->
        val board = addMinutes(departure, elapsed + wait)
        elapsed += wait + travel
        board
    }
    return starts to addMinutes(departure, elapsed)
}

/** "08:30" -> 510 phut; sai dinh dang -> null */
fun timeToMinutes(hhmm: String): Int? {
    val m = Regex("^(\\d{1,2}):(\\d{2})$").find(hhmm.trim()) ?: return null
    val h = m.groupValues[1].toInt()
    val min = m.groupValues[2].toInt()
    return if (h in 0..23 && min in 0..59) h * 60 + min else null
}

/** 510 -> "08:30" */
fun minutesToTime(total: Int): String {
    val t = ((total % 1440) + 1440) % 1440
    return String.format(Locale.US, "%02d:%02d", t / 60, t % 60)
}

/** Thoi han ve: 45 -> "45 phút", 120 -> "2 giờ", 1440 -> "1 ngày", 43200 -> "30 ngày" */
fun durationLabel(minutes: Int?): String = when {
    minutes == null || minutes <= 0 -> ""
    minutes >= 1440 -> "${(minutes / 1440.0).roundToLong()} ngày"
    minutes >= 60 -> "${(minutes / 60.0).roundToLong()} giờ"
    else -> "$minutes phút"
}

/** So phut con lai -> "2 giờ 5 phút", "3 ngày" */
fun remaining(minutesLeft: Double): String = when {
    minutesLeft <= 0 -> "Hết hạn"
    minutesLeft >= 2880 -> "${(minutesLeft / 1440).toLong()} ngày"
    else -> minutes(minutesLeft)
}

/** Bo dau tieng Viet + chu thuong (tim kiem khong dau) */
fun normalizeVi(s: String): String =
    Normalizer.normalize(s, Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "")
        .replace('đ', 'd')
        .replace('Đ', 'D')
        .lowercase(Locale.ROOT)
        .replace(Regex("\\s+"), " ")
        .trim()

/** Ten in tren the: chu in hoa khong dau */
fun toCardHolder(s: String): String =
    Normalizer.normalize(s, Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "")
        .replace('đ', 'd')
        .replace('Đ', 'D')
        .uppercase(Locale.ROOT)
        .replace(Regex("[^A-Z ]"), "")
        .replace(Regex(" {2,}"), " ")
        .trimStart()
        .take(50)

/** Che so: "0912345678" giu nguyen, bo khoang trang / dau cham */
fun digitsOnly(s: String): String = s.filter { it.isDigit() }
