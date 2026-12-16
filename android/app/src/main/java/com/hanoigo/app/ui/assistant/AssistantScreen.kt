@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.assistant

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import com.hanoigo.app.data.AssistantItineraryCard
import com.hanoigo.app.data.AssistantRouteSet
import com.hanoigo.app.data.ChatTurn
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.AttractionRoute
import com.hanoigo.app.ui.BuyTicketRoute
import com.hanoigo.app.ui.DirectionsRoute
import com.hanoigo.app.ui.components.LoginRequired
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.NetworkImage
import com.hanoigo.app.ui.components.OneLine
import com.hanoigo.app.ui.components.SourceList
import com.hanoigo.app.ui.components.richText
import com.hanoigo.app.ui.directions.DirectionsPreset
import com.hanoigo.app.ui.directions.choiceFromRef
import com.hanoigo.app.ui.directions.preferenceLabel
import com.hanoigo.app.ui.directions.stepTitle
import com.hanoigo.app.ui.ItineraryRoute
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.openSource
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.util.DeviceLocation
import com.hanoigo.app.util.timeToMinutes
import com.hanoigo.app.util.minutes
import com.hanoigo.app.util.money
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private val EXAMPLES = listOf(
    "Lên lịch nửa ngày: Văn Miếu → Hoàng thành → Hồ Tây ngắm hoàng hôn",
    "Từ Hồ Gươm đi Lăng Bác bằng xe buýt thế nào?",
    "Đi buýt 2 lượt mỗi ngày, có nên mua vé tháng?",
    "Gợi ý vài bảo tàng cho trẻ em",
)

/** Hoi thoai voi tro ly (giu nguyen khi mo dia diem roi quay lai) */
class AssistantViewModel : ViewModel() {
    val turns = mutableStateListOf<ChatTurn>()
    var busy by mutableStateOf(false)
        private set
    var lat: Double? = null
    var lng: Double? = null

    fun send(text: String) {
        val q = text.trim()
        if (q.isEmpty() || busy) return
        val history = turns.filter { !it.error }.toList()
        turns.add(ChatTurn(fromUser = true, text = q))
        busy = true
        viewModelScope.launch {
            try {
                val r = HanoiGoApi.chat(q, history, lat, lng)
                turns.add(ChatTurn(false, r.reply, r.routes, r.places, r.ticketAdvice, r.itinerary, r.sources))
            } catch (e: Exception) {
                turns.add(ChatTurn(false, e.userMessage(), error = true))
            } finally {
                busy = false
            }
        }
    }

    fun clear() {
        if (!busy) turns.clear()
    }
}

@Composable
fun AssistantScreen(nav: NavHostController) {
    val vm: AssistantViewModel = viewModel { AssistantViewModel() }
    val context = LocalContext.current
    var input by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    // Vi tri hien tai (neu da cho phep) de tro ly hieu "tu day", "gan toi"
    LaunchedEffect(Unit) {
        if (DeviceLocation.hasPermission(context)) {
            DeviceLocation.current(context)?.takeIf { DeviceLocation.inHanoi(it.latitude, it.longitude) }?.let {
                vm.lat = it.latitude
                vm.lng = it.longitude
            }
        }
    }
    LaunchedEffect(vm.turns.size, vm.busy) {
        val count = vm.turns.size + if (vm.busy) 1 else 0
        if (count > 0) listState.animateScrollToItem(count - 1)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Trợ lý AI") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
                actions = {
                    if (vm.turns.isNotEmpty()) IconButton(onClick = { vm.clear() }) { Icon(Icons.Filled.DeleteSweep, "Xóa hội thoại") }
                },
            )
        },
    ) { padding ->
        if (!Session.isLoggedIn) {
            Box(Modifier.padding(padding).fillMaxSize()) {
                LoginRequired("Đăng nhập để dùng trợ lý AI lập lộ trình.", onLogin = { nav.navigate(LoginRoute) })
            }
            return@Scaffold
        }
        Column(Modifier.padding(padding).fillMaxSize().imePadding()) {
            LazyColumn(
                state = listState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (vm.turns.isEmpty()) {
                    item { Intro { vm.send(it) } }
                }
                itemsIndexed(vm.turns) { _, t ->
                    if (t.fromUser) UserBubble(t.text) else AssistantBubble(t, nav)
                }
                if (vm.busy) {
                    item {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                            Text("Trợ lý đang tìm đường, tra dữ liệu...", modifier = Modifier.padding(start = 10.dp), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            Surface(tonalElevation = 3.dp) {
                Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = input,
                        onValueChange = { input = it.take(1000) },
                        modifier = Modifier.weight(1f),
                        placeholder = { Text("Hỏi về lộ trình, địa điểm, giá vé...") },
                        maxLines = 4,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                        keyboardActions = KeyboardActions(onSend = {
                            vm.send(input)
                            input = ""
                        }),
                    )
                    FilledIconButton(
                        onClick = {
                            vm.send(input)
                            input = ""
                        },
                        enabled = input.isNotBlank() && !vm.busy,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { Icon(Icons.AutoMirrored.Filled.Send, "Gửi") }
                }
            }
        }
    }
}

@Composable
private fun Intro(onExample: (String) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.SmartToy, null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(32.dp))
            Text("Xin chào! Mình giúp bạn lên lịch trình, tìm đường và chọn vé ở Hà Nội.", modifier = Modifier.padding(start = 10.dp), fontWeight = FontWeight.SemiBold)
        }
        Text(
            "Mọi lộ trình, giờ chạy và giá vé đều do hệ thống HanoiGo tính, AI chỉ hiểu câu hỏi và giải thích kết quả.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            EXAMPLES.forEach { e -> AssistChip(onClick = { onExample(e) }, label = { Text(e) }) }
        }
    }
}

@Composable
private fun UserBubble(text: String) {
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
        Text(
            text,
            color = MaterialTheme.colorScheme.onPrimary,
            modifier = Modifier
                .widthIn(max = 320.dp)
                .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(16.dp, 16.dp, 4.dp, 16.dp))
                .padding(horizontal = 14.dp, vertical = 10.dp),
        )
    }
}

@Composable
private fun AssistantBubble(t: ChatTurn, nav: NavHostController) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Surface(
            color = if (t.error) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.surface,
            shape = RoundedCornerShape(16.dp, 16.dp, 16.dp, 4.dp),
            tonalElevation = 1.dp,
        ) {
            Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(richText(t.text, t.sources, MaterialTheme.colorScheme.primary), style = MaterialTheme.typography.bodyMedium)
                SourceList(t.sources, onOpen = { nav.openSource(it) })
            }
        }
        t.routes.forEach { set -> RouteSetCard(set, nav) }
        t.places.forEach { p ->
            Card(
                onClick = { nav.navigate(AttractionRoute(p.attractionId)) },
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    NetworkImage(p.imageUrl, p.name, Modifier.size(76.dp))
                    Column(Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
                        Text(p.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        OneLine(listOfNotNull(p.category, p.hoursSummary).joinToString(" · "))
                        p.reason?.let { Text(it, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                    }
                }
            }
        }
        t.itinerary?.let { card -> ItineraryCard(card, nav) }
        t.advice?.let { a ->
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Tư vấn chọn vé", fontWeight = FontWeight.Bold)
                    if (a.summary.isNotBlank()) Text(a.summary)
                    a.totals?.takeIf { it.saving > 0 }?.let { Text("Tiết kiệm khoảng ${money(it.saving)}/tháng", fontWeight = FontWeight.SemiBold) }
                    if (a.buy.isNotEmpty()) {
                        TextButton(onClick = { nav.navigate(BuyTicketRoute(select = a.buy.joinToString(",") { it.ticketTypeId.toString() })) }) {
                            Icon(Icons.Filled.ConfirmationNumber, null, modifier = Modifier.size(18.dp))
                            Text("  Mua ${a.buy.joinToString(", ") { it.name }}")
                        }
                    }
                }
            }
        }
    }
}

/** Mot chang tro ly da tinh: phuong an tot nhat + nut mo tren trang Chi duong */
@Composable
private fun RouteSetCard(set: AssistantRouteSet, nav: NavHostController) {
    val best = set.routes.firstOrNull() ?: return
    Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("${set.from} → ${set.to}", fontWeight = FontWeight.Bold)
            Text(
                "${minutes(best.totalDuration)} · ${if (best.fareToPay <= 0) "miễn phí" else money(best.fareToPay)} · ${preferenceLabel(set.preference)}" +
                    if (set.departureTime.isNotBlank()) " · đi lúc ${set.departureTime}" else "",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                best.steps.filter { it.mode != "WALK" || it.duration >= 1 }.forEach { s ->
                    ModeBadge(s.mode, if (s.mode == "WALK") "${s.duration.toInt()}'" else stepTitle(s))
                }
            }
            val origin = choiceFromRef(set.fromRef, set.from, best.steps.firstOrNull()?.from?.latitude, best.steps.firstOrNull()?.from?.longitude)
            val destination = choiceFromRef(set.toRef, set.to, best.steps.lastOrNull()?.to?.latitude, best.steps.lastOrNull()?.to?.longitude)
            if (origin != null && destination != null) {
                TextButton(onClick = {
                    // Cung gio khoi hanh tro ly da tinh de ket qua tren trang Chi duong khop voi cau tra loi
                    DirectionsPreset.set(origin, destination, search = true, departure = set.departureTime.takeIf { timeToMinutes(it) != null })
                    nav.openTab(DirectionsRoute)
                }) {
                    Icon(Icons.Filled.Map, null, modifier = Modifier.size(18.dp))
                    Text("  Xem trên bản đồ")
                }
            }
        }
    }
}

/** Tro ly vua kiem tra 1 lich trinh: diem so + nut mo man Kiem tra lich trinh (dien san, kiem tra ngay) */
@Composable
private fun ItineraryCard(card: AssistantItineraryCard, nav: NavHostController) {
    Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Event, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                Text(
                    "Kiểm tra lịch trình: ${card.score.roundToInt()}/100 · ${card.gradeLabel}",
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 8.dp),
                )
            }
            Text(
                "Xong lúc ${card.end}" + (card.optimizedScore?.let { " · phương án đề xuất ${it.roundToInt()}/100, xong lúc ${card.optimizedEnd ?: "?"}" } ?: ""),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            card.issues.forEach { Text("• $it", style = MaterialTheme.typography.bodySmall) }
            if (card.query.isNotBlank()) {
                TextButton(onClick = { nav.navigate(ItineraryRoute(query = card.query, auto = true)) }) {
                    Text("Xem chi tiết, tối ưu lịch trình")
                }
            }
        }
    }
}
