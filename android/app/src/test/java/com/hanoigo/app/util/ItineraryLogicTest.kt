package com.hanoigo.app.util

import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Kiem tra & toi uu lich trinh: tham chieu dia diem, mo tu tro ly AI, body gui backend */
class ItineraryLogicTest {

    @Test
    fun parsePlaceRef_allForms() {
        assertEquals(PlaceRef.Attraction(12), parsePlaceRef("attraction:12"))
        assertEquals(PlaceRef.Station(5), parsePlaceRef("station:5"))
        assertEquals(PlaceRef.Geo(21.0287, 105.8522, null), parsePlaceRef("geo:21.0287,105.8522"))
        assertEquals(PlaceRef.Geo(21.0287, 105.8522, "Khách sạn A"), parsePlaceRef("geo:21.0287,105.8522|Khách sạn A"))
        assertEquals(PlaceRef.Geo(21.1, 105.9, "Nhà"), parsePlaceRef("geo: 21.1 , 105.9 | Nhà "))
        assertNull(parsePlaceRef("Văn Miếu"))
        assertNull(parsePlaceRef("attraction:abc"))
        assertNull(parsePlaceRef(null))
    }

    @Test
    fun geoRef_keepsNameForBackend() {
        assertEquals("geo:21.028700,105.852200", geoRef(21.0287, 105.8522))
        assertEquals("geo:21.028700,105.852200|A B C", geoRef(21.0287, 105.8522, "A|B  C"))
        assertEquals("geo:1.000000,2.000000", geoRef(1.0, 2.0, "   "))
        // Doc lai dung toa do + ten
        assertEquals(PlaceRef.Geo(21.0287, 105.8522, "Nhà bạn Lan"), parsePlaceRef(geoRef(21.0287, 105.8522, "Nhà bạn Lan")))
    }

    @Test
    fun splitRefs_keepsGeoCoordinatesTogether() {
        assertEquals(
            listOf("attraction:1", "geo:21.03,105.85|Nhà", "station:4"),
            splitRefs("attraction:1,geo:21.03,105.85|Nhà,station:4"),
        )
        assertEquals(listOf("attraction:1", "attraction:2"), splitRefs("attraction:1,,attraction:2"))
        assertEquals(emptyList<String>(), splitRefs(""))
    }

    @Test
    fun parseItineraryQuery_fromAssistantCard() {
        // Chuoi URLSearchParams ma backend tao cho the "kiem tra lich trinh" trong tro ly AI
        val q = "date=2026-12-12&time=08%3A00&pref=CHEAPEST&stops=attraction%3A1%2Cattraction%3A2%2Cgeo%3A21.03%2C105.85" +
            "&times=08%3A30%2C%2C&start=attraction%3A3"
        val p = parseItineraryQuery(q)!!
        assertEquals("2026-12-12", p.date)
        assertEquals("08:00", p.time)
        assertEquals("CHEAPEST", p.preference)
        assertEquals(listOf("attraction:1", "attraction:2", "geo:21.03,105.85"), p.stops)
        assertEquals(listOf("08:30", "", ""), p.times)
        assertEquals("attraction:3", p.start)
    }

    @Test
    fun parseItineraryQuery_rejectsBadValues() {
        val p = parseItineraryQuery("date=12-12-2026&time=25%3A00&pref=FOO&stops=attraction%3A1")!!
        assertNull(p.date)
        assertNull(p.time)
        assertNull(p.preference)
        assertEquals(listOf(""), p.times)
        assertNull(p.start)
        assertNull(parseItineraryQuery("date=2026-12-12"))
        // Dau cach ma hoa bang "+"
        assertEquals(listOf("geo:21.03,105.85|Nhà bạn"), parseItineraryQuery("stops=geo%3A21.03%2C105.85%7CNh%C3%A0+b%E1%BA%A1n")!!.stops)
    }

    @Test
    fun itineraryRequest_buildsCleanBody() {
        val body = itineraryRequest(
            date = "2026-12-12",
            startTime = "08:00",
            start = null,
            returnToStart = true,
            preference = "FOO",
            stops = listOf(
                StopInput("attraction:1", "09:00", 90, "MEAL", fixed = true),
                StopInput(""),
                StopInput("station:2", "9h", 0, "XYZ"),
                StopInput("attraction:3", null, 900),
            ),
        )
        assertEquals("2026-12-12", body["date"]!!.jsonPrimitive.content)
        assertEquals("08:00", body["startTime"]!!.jsonPrimitive.content)
        assertFalse(body.containsKey("start"))
        // Khong co noi xuat phat thi khong the "quay ve"
        assertFalse(body["returnToStart"]!!.jsonPrimitive.boolean)
        assertEquals("FASTEST", body["preference"]!!.jsonPrimitive.content)
        assertTrue(body["optimize"]!!.jsonPrimitive.boolean)

        val stops = body["stops"]!!.jsonArray
        assertEquals(3, stops.size)
        val first = stops[0].jsonObject
        assertEquals("attraction:1", first["place"]!!.jsonPrimitive.content)
        assertEquals("09:00", first["time"]!!.jsonPrimitive.content)
        assertEquals(90, first["stayMinutes"]!!.jsonPrimitive.int)
        assertEquals("MEAL", first["goal"]!!.jsonPrimitive.content)
        assertTrue(first["fixed"]!!.jsonPrimitive.boolean)
        // Gio sai dinh dang, so phut 0, muc dich la -> bo qua
        assertEquals(setOf("place"), stops[1].jsonObject.keys)
        // So phut o lai toi da 600
        assertEquals(600, stops[2].jsonObject["stayMinutes"]!!.jsonPrimitive.int)
    }

    @Test
    fun itineraryRequest_atMostTenStops() {
        val body = itineraryRequest("2026-12-12", "08:00", "geo:21.0,105.8|Nhà", true, "LEAST_WALKING", (1..12).map { StopInput("attraction:$it") })
        assertEquals(MAX_ITINERARY_STOPS, body["stops"]!!.jsonArray.size)
        assertEquals("geo:21.0,105.8|Nhà", body["start"]!!.jsonPrimitive.content)
        assertTrue(body["returnToStart"]!!.jsonPrimitive.boolean)
        assertEquals("LEAST_WALKING", body["preference"]!!.jsonPrimitive.content)
    }

    @Test
    fun reorder_appliesOptimizedOrder() {
        assertEquals(listOf("c", "a", "d"), reorder(listOf("a", "b", "c", "d"), listOf(2, 0, 3)))
        assertEquals(listOf("b"), reorder(listOf("a", "b"), listOf(1, 9, 1)))
    }

    @Test
    fun labels() {
        assertEquals("high", worstSeverity(listOf("low", "high", "medium")))
        assertEquals("low", worstSeverity(listOf("info", "low")))
        assertNull(worstSeverity(emptyList()))
        assertEquals("Cần lưu ý", severityLabel("medium"))
        assertEquals("Ngắm hoàng hôn", goalLabel("SUNSET"))
        assertEquals("Tham quan", goalLabel(null))
        assertEquals("06/12/2026", viDate("2026-12-06"))
        assertEquals("bad", viDate("bad"))
        assertEquals("Chủ Nhật", weekdayVi(LocalDate.of(2026, 12, 6)))
        assertEquals("Thứ Hai", weekdayVi(LocalDate.of(2026, 12, 7)))
    }
}
