package com.hanoigo.app.ui.itinerary

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.hanoigo.app.data.Catalog
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.ItineraryResult
import com.hanoigo.app.data.ParsedItinerary
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.directions.PlaceChoice
import com.hanoigo.app.ui.directions.attractionChoice
import com.hanoigo.app.ui.directions.choiceFromRef
import com.hanoigo.app.ui.directions.stationChoice
import com.hanoigo.app.util.ITINERARY_PREFERENCES
import com.hanoigo.app.util.ItineraryPreset
import com.hanoigo.app.util.MAX_ITINERARY_STOPS
import com.hanoigo.app.util.StopInput
import com.hanoigo.app.util.hanoiToday
import com.hanoigo.app.util.itineraryRequest
import com.hanoigo.app.util.parsePlaceRef
import com.hanoigo.app.util.reorder
import com.hanoigo.app.util.timeToMinutes
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import java.time.LocalDate
import kotlin.math.roundToInt

/** 1 diem trong lich trinh dang soan */
data class StopRow(
    val id: Long,
    val place: PlaceChoice? = null,
    /** Gio muon co mat "HH:mm" ("" = khong hen) */
    val time: String = "",
    /** So phut o lai (null = theo thoi gian tham quan goi y) */
    val stay: Int? = null,
    /** "" | MEAL | SUNSET | SUNRISE */
    val goal: String = "",
    /** Giu nguyen vi tri khi toi uu */
    val fixed: Boolean = false,
)

enum class ItineraryInput { TEXT, LIST }

/** Ten dia diem ma backend se tu tim (khi AI doc duoc ten nhung chua khop dia diem nao) */
fun textChoice(name: String) = PlaceChoice(name, "Tìm theo tên", buildJsonObject { }, ref = name)

/**
 * Trang thai man Kiem tra lich trinh. Gan voi Activity (khong mat khi chuyen sang Chi duong roi quay lai,
 * va de trang dia diem "Them vao lich trinh" duoc).
 */
class ItineraryViewModel : ViewModel() {
    private var seq = 0L
    private fun newRow(place: PlaceChoice? = null, time: String = "", stay: Int? = null, goal: String = "") =
        StopRow(++seq, place, time, stay, goal)

    var input by mutableStateOf(ItineraryInput.TEXT)
    var text by mutableStateOf("")
    val rows = mutableStateListOf(newRow(), newRow())
    var date by mutableStateOf(hanoiToday())
    var startTime by mutableStateOf("08:00")
    var start by mutableStateOf<PlaceChoice?>(null)
    var returnToStart by mutableStateOf(false)
    var preference by mutableStateOf("FASTEST")

    /** "parse" | "check" | null */
    var busy by mutableStateOf<String?>(null)
        private set
    var error by mutableStateOf<String?>(null)
    var parseInfo by mutableStateOf<ParsedItinerary?>(null)
        private set
    var result by mutableStateOf<ItineraryResult?>(null)
        private set
    var showResult by mutableStateOf(false)
    var showOptimized by mutableStateOf(false)

    /** Cac diem da gui o lan kiem tra gan nhat (dung thu tu voi result.stops) */
    private var checkedRows: List<StopRow> = emptyList()
    private var job: Job? = null

    val filledCount: Int get() = rows.count { it.place != null }

    /* ---------------- Soan danh sach diem ---------------- */

    fun update(id: Long, change: (StopRow) -> StopRow) {
        val i = rows.indexOfFirst { it.id == id }
        if (i >= 0) rows[i] = change(rows[i])
    }

    fun move(index: Int, delta: Int) {
        val j = index + delta
        if (index !in rows.indices || j !in rows.indices) return
        val a = rows[index]
        rows[index] = rows[j]
        rows[j] = a
    }

    fun remove(id: Long) {
        if (rows.size > 1) rows.removeAll { it.id == id } else rows[0] = newRow()
    }

    fun addEmptyRow(): Boolean {
        if (rows.size >= MAX_ITINERARY_STOPS) return false
        rows.add(newRow())
        return true
    }

    /** Them 1 dia diem (tu trang dia diem): dien vao o trong dau tien, het o thi them dong moi */
    fun addPlace(place: PlaceChoice): String {
        if (rows.any { it.place?.ref == place.ref && place.ref.isNotBlank() }) return "${place.label} đã có trong lịch trình"
        val empty = rows.indexOfFirst { it.place == null }
        when {
            empty >= 0 -> rows[empty] = rows[empty].copy(place = place)
            rows.size >= MAX_ITINERARY_STOPS -> return "Lịch trình đã đủ $MAX_ITINERARY_STOPS điểm"
            else -> rows.add(newRow(place))
        }
        input = ItineraryInput.LIST
        showResult = false
        return "Đã thêm ${place.label} vào lịch trình"
    }

    fun reset() {
        job?.cancel()
        busy = null
        text = ""
        rows.clear()
        rows.addAll(listOf(newRow(), newRow()))
        date = hanoiToday()
        startTime = "08:00"
        start = null
        returnToStart = false
        preference = "FASTEST"
        error = null
        parseInfo = null
        result = null
        showResult = false
        input = ItineraryInput.TEXT
    }

    /* ---------------- AI doc lich trinh viet tu do ---------------- */

    fun parse(thenCheck: Boolean = false) {
        val t = text.trim()
        if (t.length < 3) {
            error = "Hãy viết lịch trình của bạn hoặc chuyển sang \"Chọn từng điểm\"."
            return
        }
        job?.cancel()
        busy = "parse"
        error = null
        job = viewModelScope.launch {
            try {
                val p = HanoiGoApi.parseItinerary(t)
                applyParsed(p)
                if (p.stops.isEmpty()) {
                    error = "Chưa đọc được địa điểm nào. Hãy ghi rõ tên địa điểm, cách nhau bằng dấu phẩy."
                } else {
                    input = ItineraryInput.LIST
                    if (thenCheck) runCheck()
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.userMessage()
            } finally {
                if (busy == "parse") busy = null
            }
        }
    }

    private fun applyParsed(p: ParsedItinerary) {
        parseInfo = p
        if (p.stops.isNotEmpty()) {
            rows.clear()
            p.stops.take(MAX_ITINERARY_STOPS).forEach { s ->
                rows.add(
                    newRow(
                        place = choiceFromRef(s.ref, s.name) ?: textChoice(s.name.ifBlank { s.query }),
                        time = s.time?.takeIf { timeToMinutes(it) != null }.orEmpty(),
                        stay = s.stayMinutes?.roundToInt()?.takeIf { it > 0 },
                        goal = s.goal?.takeIf { it in listOf("MEAL", "SUNSET", "SUNRISE") }.orEmpty(),
                    ),
                )
            }
        }
        p.date?.let { runCatching { LocalDate.parse(it) }.getOrNull() }?.let { date = it }
        p.startTime?.takeIf { timeToMinutes(it) != null }?.let { startTime = it }
        p.start?.let { s -> start = choiceFromRef(s.ref, s.name) ?: textChoice(s.name.ifBlank { s.query }) }
        returnToStart = p.returnToStart && start != null
        p.preference?.takeIf { it in ITINERARY_PREFERENCES }?.let { preference = it }
    }

    /* ---------------- Kiem tra ---------------- */

    /** Nut "Kiem tra lich trinh": dang o tab viet tu do -> AI doc truoc roi kiem tra */
    fun submit() {
        if (input == ItineraryInput.TEXT) parse(thenCheck = true) else check()
    }

    fun check() {
        job?.cancel()
        job = viewModelScope.launch { runCheck() }
    }

    private suspend fun runCheck() {
        val list = rows.filter { it.place != null }
        if (list.isEmpty()) {
            error = "Thêm ít nhất 1 điểm."
            return
        }
        busy = "check"
        error = null
        val body = itineraryRequest(
            date = date.toString(),
            startTime = startTime,
            start = start?.let { it.ref.ifBlank { it.label } },
            returnToStart = returnToStart,
            preference = preference,
            stops = list.mapNotNull { r ->
                r.place?.let { p -> StopInput(p.ref.ifBlank { p.label }, r.time.ifBlank { null }, r.stay, r.goal.ifBlank { null }, r.fixed) }
            },
        )
        try {
            val r = HanoiGoApi.checkItinerary(body)
            checkedRows = list
            result = r
            showOptimized = false
            showResult = true
            // Diem chi co ten (AI chua khop) -> thay bang dia diem backend da tim duoc de lan sau gui dung tham chieu
            list.forEachIndexed { i, row ->
                val stop = r.stops.getOrNull(i) ?: return@forEachIndexed
                val place = row.place ?: return@forEachIndexed
                if (parsePlaceRef(place.ref) == null) {
                    choiceFromRef(stop.ref, stop.name, stop.latitude, stop.longitude)?.let { c -> update(row.id) { it.copy(place = c) } }
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.userMessage()
        } finally {
            if (busy == "check") busy = null
        }
    }

    /** Ap dung phuong an de xuat: sap lai danh sach theo thu tu moi (bo diem nghi) roi kiem tra lai */
    fun applyOptimized() {
        val opt = result?.optimized ?: return
        val next = reorder(checkedRows, opt.order)
        if (next.isEmpty()) return
        rows.clear()
        rows.addAll(next)
        input = ItineraryInput.LIST
        check()
    }

    /** Mo tu tro ly AI: dien san cac diem (ten lay tu danh muc dia diem / tram), auto = kiem tra ngay */
    fun applyPreset(p: ItineraryPreset, auto: Boolean) {
        job?.cancel()
        job = viewModelScope.launch {
            val attractions = runCatching { Catalog.attractions() }.getOrDefault(emptyList()).associateBy { "attraction:${it.attractionId}" }
            val stations = runCatching { Catalog.stations() }.getOrDefault(emptyList()).associateBy { "station:${it.stationId}" }
            fun choice(ref: String): PlaceChoice =
                attractions[ref]?.let { attractionChoice(it) }
                    ?: stations[ref]?.let { stationChoice(it) }
                    ?: choiceFromRef(ref, "Điểm trên bản đồ")
                    ?: textChoice(ref)
            rows.clear()
            p.stops.take(MAX_ITINERARY_STOPS).forEachIndexed { i, ref -> rows.add(newRow(choice(ref), p.times.getOrElse(i) { "" })) }
            p.date?.let { runCatching { LocalDate.parse(it) }.getOrNull() }?.let { date = it }
            p.time?.let { startTime = it }
            p.preference?.let { preference = it }
            start = p.start?.let { choice(it) }
            returnToStart = false
            parseInfo = null
            result = null
            showResult = false
            error = null
            input = ItineraryInput.LIST
            if (auto) runCheck()
        }
    }
}

/** ViewModel lich trinh dung chung trong ca app (gan voi Activity) */
@Composable
fun itineraryViewModel(): ItineraryViewModel {
    val owner: ViewModelStoreOwner = (LocalActivity.current as? ViewModelStoreOwner)
        ?: checkNotNull(LocalViewModelStoreOwner.current) { "Không có ViewModelStoreOwner" }
    return viewModel(viewModelStoreOwner = owner) { ItineraryViewModel() }
}
