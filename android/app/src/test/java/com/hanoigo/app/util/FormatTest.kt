package com.hanoigo.app.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Dinh dang tien, thoi gian, khoang cach, gio di / den - hien tren moi man hinh */
class FormatTest {

    @Test
    fun money_vietnameseThousandsSeparator() {
        assertEquals("19.000đ", money(19000.0))
        assertEquals("1.234.567đ", money(1234567.4))
        assertEquals("0đ", money(0.0))
        assertEquals("—", money(null))
    }

    @Test
    fun minutes_hoursAndMinutes() {
        assertEquals("45 phút", minutes(45.0))
        assertEquals("1 giờ 15 phút", minutes(75.0))
        assertEquals("2 giờ", minutes(120.0))
        assertEquals("1 giờ", minutes(59.6))
    }

    @Test
    fun distance_metersAndKilometers() {
        assertEquals("958 m", distance(958.0))
        assertEquals("4,3 km", distance(4300.0))
        assertEquals("1,0 km", distance(1000.0))
    }

    @Test
    fun addMinutes_wrapsAroundMidnight() {
        assertEquals("08:45", addMinutes("08:30", 15.0))
        assertEquals("00:10", addMinutes("23:50", 20.0))
        assertEquals("07:30", addMinutes("08:00", -30.0))
        assertEquals("", addMinutes("bad", 5.0))
    }

    @Test
    fun stepTimes_includeWaitingBeforeBoarding() {
        // Di bo 5' -> cho 4' roi di bus 20' -> di bo 3'
        val (starts, arrival) = stepTimes("08:00", listOf(5.0 to 0.0, 20.0 to 4.0, 3.0 to 0.0))
        assertEquals(listOf("08:00", "08:09", "08:29"), starts)
        assertEquals("08:32", arrival)
    }

    @Test
    fun stepTimes_arrivalMatchesTotalDuration() {
        // Cong don so thuc roi moi lam tron: gio den = gio di + tong thoi gian (giong the phuong an)
        val steps = listOf(0.4 to 0.0, 0.4 to 0.0, 0.4 to 0.0)
        val (_, arrival) = stepTimes("08:00", steps)
        assertEquals(addMinutes("08:00", steps.sumOf { it.first + it.second }), arrival)
    }

    @Test
    fun stepTimes_withoutDeparture() {
        val (starts, arrival) = stepTimes("", listOf(5.0 to 0.0, 3.0 to 1.0))
        assertEquals(listOf("", ""), starts)
        assertEquals("", arrival)
    }

    @Test
    fun timeToMinutes_validatesClock() {
        assertEquals(510, timeToMinutes("08:30"))
        assertEquals(485, timeToMinutes("8:05"))
        assertNull(timeToMinutes("24:00"))
        assertNull(timeToMinutes("12:60"))
        assertNull(timeToMinutes("9h"))
    }

    @Test
    fun minutesToTime_normalizesDay() {
        assertEquals("08:30", minutesToTime(510))
        assertEquals("00:05", minutesToTime(1445))
        assertEquals("23:50", minutesToTime(-10))
    }

    @Test
    fun hhmm_fromBackendTimes() {
        assertEquals("08:00", hhmm("1970-01-01T08:00:00.000Z"))
        assertEquals("08:00", hhmm("08:00:00"))
        assertEquals("", hhmm(null))
    }

    @Test
    fun dateTime_inHanoiTime() {
        assertEquals("08:30 06/12/2026", dateTime("2026-12-06T01:30:00.000Z"))
        assertEquals("08:30 06/12/2026", dateTime("2026-12-06T08:30:00"))
        assertEquals("06/12/2026", date("2026-12-05T17:30:00Z"))
        assertEquals("—", dateTime(null))
        assertEquals("—", dateTime("garbage"))
    }

    @Test
    fun durationAndRemaining() {
        assertEquals("45 phút", durationLabel(45))
        assertEquals("1 giờ", durationLabel(60))
        assertEquals("1 ngày", durationLabel(1440))
        assertEquals("30 ngày", durationLabel(43200))
        assertEquals("", durationLabel(null))
        assertEquals("Hết hạn", remaining(0.0))
        assertEquals("2 ngày", remaining(3000.0))
        assertEquals("2 giờ 5 phút", remaining(125.0))
    }

    @Test
    fun normalizeVi_removesAccents() {
        assertEquals("ho guom", normalizeVi("  Hồ   Gươm  "))
        assertEquals("duong thuy khue", normalizeVi("Đường Thụy Khuê"))
    }

    @Test
    fun toCardHolder_upperCaseWithoutAccents() {
        assertEquals("NGUYEN VAN AN", toCardHolder("nguyễn văn  an"))
        assertEquals("DO CHI THANH", toCardHolder("Đỗ Chí Thành"))
        // Giu dau cach cuoi de go tiep duoc ten
        assertEquals("AN ", toCardHolder("an "))
        assertEquals("A B", toCardHolder("a1 b!"))
    }

    @Test
    fun digitsOnly_stripsSeparators() {
        assertEquals("0912345678", digitsOnly("091 234.5678"))
    }
}
