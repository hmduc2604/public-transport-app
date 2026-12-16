package com.hanoigo.app.data

import com.hanoigo.app.util.searchByText
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Danh sach dia diem + tram (it thay doi) tai 1 lan, giu trong bo nho
 * de o chon diem di / diem den loc ngay khi go (khong goi API moi phim).
 */
object Catalog {
    private val lock = Mutex()
    private var attractions: List<Attraction>? = null
    private var stations: List<Station>? = null

    suspend fun attractions(): List<Attraction> = lock.withLock {
        attractions ?: HanoiGoApi.attractions(sort = "popular").also { attractions = it }
    }

    suspend fun stations(): List<Station> = lock.withLock {
        stations ?: HanoiGoApi.stations().also { stations = it }
    }

    fun clear() {
        attractions = null
        stations = null
    }

    /** Tim khong dau: "ho guom" khop "Hồ Gươm"; uu tien ten bat dau bang tu khoa */
    fun <T> filter(items: List<T>, query: String, limit: Int, text: (T) -> String): List<T> =
        searchByText(items, query, limit, text)
}
