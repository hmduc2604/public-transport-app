package com.hanoigo.app.util

import org.junit.Assert.assertEquals
import org.junit.Test

/** Tim dia diem / tram khong dau (o chon diem, trang Kham pha) */
class TextSearchTest {
    private val places = listOf("Hồ Gươm", "Văn Miếu – Quốc Tử Giám", "Lăng Chủ tịch Hồ Chí Minh", "Hồ Tây", "Nhà hát Lớn")

    private fun find(q: String, limit: Int = 10) = searchByText(places, q, limit) { it }

    @Test
    fun withoutAccents_prefixFirst() {
        assertEquals(listOf("Hồ Gươm", "Hồ Tây", "Lăng Chủ tịch Hồ Chí Minh"), find("ho"))
        assertEquals(listOf("Văn Miếu – Quốc Tử Giám"), find("van mieu"))
        assertEquals(listOf("Hồ Gươm"), find("GUOM"))
    }

    @Test
    fun everyWordMustMatch_anyOrder() {
        assertEquals(listOf("Hồ Tây"), find("tay ho"))
        assertEquals(emptyList<String>(), find("ho xyz"))
    }

    @Test
    fun blankQuery_returnsFirstItems() {
        assertEquals(places.take(2), find("   ", limit = 2))
    }

    @Test
    fun limitIsApplied() {
        assertEquals(2, find("o", limit = 2).size)
    }
}
