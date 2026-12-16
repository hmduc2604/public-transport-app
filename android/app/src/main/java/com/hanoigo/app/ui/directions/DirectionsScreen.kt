@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.directions

import android.app.TimePickerDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.BookmarkAdd
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material.icons.filled.TravelExplore
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import com.hanoigo.app.data.ApiClient
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.RouteResult
import com.hanoigo.app.data.RoutingResult
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.BuyTicketRoute
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.components.EmptyView
import com.hanoigo.app.ui.components.ErrorView
import com.hanoigo.app.ui.components.Load
import com.hanoigo.app.ui.components.LoadingView
import com.hanoigo.app.ui.components.OsmMap
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.VSpace
import com.hanoigo.app.util.DeviceLocation
import com.hanoigo.app.util.distance
import com.hanoigo.app.util.minutes
import com.hanoigo.app.util.money
import com.hanoigo.app.util.nowHHmm
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.time.LocalTime

/** Man hinh khac mo trang Chi duong voi diem di / den chon san (vd. "Chi duong toi day", 1 chang cua lich trinh) */
object DirectionsPreset {
    data class Preset(val origin: PlaceChoice?, val destination: PlaceChoice?, val search: Boolean, val departure: String?)

    private var pending: Preset? = null

    /** departure: gio khoi hanh "HH:mm" (null = di ngay) */
    fun set(origin: PlaceChoice? = null, destination: PlaceChoice? = null, search: Boolean = false, departure: String? = null) {
        pending = Preset(origin, destination, search, departure)
    }

    fun consume(): Preset? = pending.also { pending = null }
}

/** Trang thai tim duong (giu nguyen khi chuyen tab qua lai) */
class DirectionsViewModel : ViewModel() {
    var origin by mutableStateOf<PlaceChoice?>(null)
    var destination by mutableStateOf<PlaceChoice?>(null)
    var preference by mutableStateOf("FASTEST")
    /** null = di ngay */
    var departure by mutableStateOf<String?>(null)
    var result by mutableStateOf<Load<RoutingResult>?>(null)
    var selected by mutableStateOf<Int?>(null)
    var usedDeparture by mutableStateOf("")
    /** Khach bam Tim duong -> hien loi moi dang nhap (API /routing/search bat buoc dang nhap) */
    var needLogin by mutableStateOf(false)
    private var job: Job? = null

    fun clearResult() {
        job?.cancel()
        result = null
        selected = null
    }

    fun swap() {
        val o = origin
        origin = destination
        destination = o
        clearResult()
    }

    fun search() {
        val o = origin ?: return
        val d = destination ?: return
        job?.cancel()
        if (!Session.isLoggedIn) {
            // Tim lo trinh chi danh cho thanh vien: khach van xem ban do, tram, tuyen va chon diem
            selected = null
            result = null
            needLogin = true
            return
        }
        needLogin = false
        selected = null
        result = Load.Loading
        val dep = departure ?: nowHHmm()
        usedDeparture = dep
        job = viewModelScope.launch {
            result = try {
                Load.Ok(HanoiGoApi.searchRoutes(o.input, d.input, preference, dep))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Load.Error(e.userMessage())
            }
        }
    }
}

@Composable
fun DirectionsScreen(nav: NavHostController) {
    val vm: DirectionsViewModel = viewModel { DirectionsViewModel() }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    var picking by remember { mutableStateOf<String?>(null) } // "origin" | "destination"

    // Nhan diem chon san tu man hinh khac; chua co diem di -> thu dung vi tri hien tai (neu da cho phep)
    LaunchedEffect(Unit) {
        val preset = DirectionsPreset.consume() ?: return@LaunchedEffect
        val (o, d, doSearch, departure) = preset
        if (o != null) vm.origin = o
        if (d != null) vm.destination = d
        vm.departure = departure
        vm.clearResult()
        if (vm.origin == null && DeviceLocation.hasPermission(context)) {
            DeviceLocation.current(context)?.let { loc ->
                if (DeviceLocation.inHanoi(loc.latitude, loc.longitude)) vm.origin = locationChoice(loc.latitude, loc.longitude)
            }
        }
        if (doSearch || (vm.origin != null && vm.destination != null)) vm.search()
    }

    val selectedRoute: RouteResult? = vm.selected?.let { i -> (vm.result as? Load.Ok<RoutingResult>)?.value?.routes?.getOrNull(i) }
    BackHandler(enabled = selectedRoute != null) { vm.selected = null }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = { Text(if (selectedRoute != null) "Chi tiết lộ trình" else "Chỉ đường") },
                navigationIcon = {
                    if (selectedRoute != null) {
                        IconButton(onClick = { vm.selected = null }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") }
                    }
                },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            if (selectedRoute != null) {
                RouteDetail(
                    route = selectedRoute,
                    departure = vm.usedDeparture,
                    onSave = {
                        if (!Session.isLoggedIn) {
                            nav.navigate(LoginRoute)
                        } else {
                            scope.launch {
                                val msg = try {
                                    val data = buildJsonObject {
                                        put("preference", selectedRoute.preference)
                                        put("route", selectedRoute.summary)
                                        put("transfers", selectedRoute.transfers)
                                        put("duration", selectedRoute.totalDuration)
                                        put("fare", selectedRoute.totalFare)
                                        putJsonArray("modes") { selectedRoute.modes.forEach { add(JsonPrimitive(it)) } }
                                    }
                                    HanoiGoApi.saveTrip(vm.origin?.label ?: "Điểm đi", vm.destination?.label ?: "Điểm đến", data)
                                    "Đã lưu vào lịch sử chuyến đi"
                                } catch (e: Exception) {
                                    e.userMessage()
                                }
                                snackbar.showSnackbar(msg)
                            }
                        }
                    },
                    onBuy = {
                        val modes = selectedRoute.modes.filter { it != "WALK" }.distinct().joinToString(",")
                        nav.navigate(BuyTicketRoute(modes = modes))
                    },
                )
            } else {
                SearchPanel(vm, onPick = { picking = it }, onTime = {
                    val now = LocalTime.now()
                    TimePickerDialog(context, { _, h, m ->
                        vm.departure = String.format("%02d:%02d", h, m)
                        vm.clearResult()
                    }, now.hour, now.minute, true).show()
                }, onLogin = { nav.navigate(LoginRoute) })
            }
        }
    }

    picking?.let { which ->
        PlacePickerDialog(
            title = if (which == "origin") "Chọn điểm đi" else "Chọn điểm đến",
            onDismiss = { picking = null },
            onPick = { p ->
                if (which == "origin") vm.origin = p else vm.destination = p
                picking = null
                vm.clearResult()
                if (vm.origin != null && vm.destination != null) vm.search()
            },
        )
    }
}

@Composable
private fun SearchPanel(vm: DirectionsViewModel, onPick: (String) -> Unit, onTime: () -> Unit, onLogin: () -> Unit) {
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), elevation = CardDefaults.cardElevation(1.dp)) {
                Row(Modifier.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        PlaceField("Điểm đi", vm.origin, Color(0xFF1E8E5A)) { onPick("origin") }
                        HorizontalDivider(Modifier.padding(start = 44.dp))
                        PlaceField("Điểm đến", vm.destination, Color(0xFFC0392B)) { onPick("destination") }
                    }
                    IconButton(onClick = { vm.swap() }) { Icon(Icons.Filled.SwapVert, "Đổi chiều") }
                }
            }
        }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PREFERENCES.forEach { p ->
                    FilterChip(
                        selected = vm.preference == p,
                        onClick = {
                            vm.preference = p
                            if (vm.result != null) vm.search()
                        },
                        label = { Text(preferenceLabel(p)) },
                    )
                }
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Schedule, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    if (vm.departure == null) "Đi ngay" else "Khởi hành lúc ${vm.departure}",
                    modifier = Modifier.padding(start = 8.dp).weight(1f),
                )
                TextButton(onClick = onTime) { Text("Đổi giờ") }
                if (vm.departure != null) TextButton(onClick = { vm.departure = null; vm.clearResult() }) { Text("Đi ngay") }
            }
        }
        item {
            Button(
                onClick = { vm.search() },
                enabled = vm.origin != null && vm.destination != null && vm.result !is Load.Loading,
                modifier = Modifier.fillMaxWidth().height(50.dp),
            ) {
                Icon(Icons.Filled.Search, null)
                Spacer(Modifier.width(8.dp))
                Text("Tìm đường")
            }
        }
        when (val r = vm.result) {
            null -> item {
                if (vm.needLogin && !Session.isLoggedIn) {
                    EmptyView(
                        "Đăng nhập để tìm lộ trình. Tìm đường dành cho thành viên HanoiGo: hệ thống tính cả vé tháng còn hạn và cho phép lưu chuyến đi.",
                        Icons.Filled.Lock,
                    ) {
                        Button(onClick = onLogin) { Text("Đăng nhập") }
                    }
                } else {
                    EmptyView(
                        "Chọn điểm đi và điểm đến. HanoiGo kết hợp xe buýt, Metro, xe đạp và xe điện công cộng để tìm lộ trình phù hợp.",
                        Icons.Filled.TravelExplore,
                    )
                }
            }
            is Load.Loading -> item { LoadingView() }
            is Load.Error -> item { ErrorView(r.message) { vm.search() } }
            is Load.Ok -> {
                if (r.value.routes.isEmpty()) {
                    item { EmptyView("Không tìm thấy lộ trình phù hợp.", Icons.Filled.TravelExplore) }
                } else {
                    item { SectionTitle("${r.value.routes.size} phương án · ${preferenceLabel(r.value.preference)}") }
                    itemsIndexed(r.value.routes, key = { i, it -> it.id.ifBlank { "r$i" } }) { i, route ->
                        RouteCard(route, vm.usedDeparture, selected = false) { vm.selected = i }
                    }
                }
            }
        }
    }
}

@Composable
private fun PlaceField(label: String, value: PlaceChoice?, dot: Color, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(14.dp).clip(CircleShape).background(dot))
        Column(Modifier.padding(start = 16.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                value?.label ?: "Chạm để chọn",
                fontWeight = if (value != null) FontWeight.SemiBold else FontWeight.Normal,
                color = if (value != null) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun RouteDetail(route: RouteResult, departure: String, onSave: () -> Unit, onBuy: () -> Unit) {
    val (lines, markers) = remember(route) { routeMapData(route) }
    Column(Modifier.fillMaxSize()) {
        OsmMap(Modifier.fillMaxWidth().height(260.dp), lines = lines, markers = markers)
        LazyColumn(Modifier.fillMaxWidth().weight(1f)) {
            item {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(minutes(route.totalDuration), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Text(
                            if (route.fareToPay <= 0) "Miễn phí" else money(route.fareToPay),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                    Text(
                        "Đi bộ ${distance(route.walkingDistance)} · tổng ${distance(route.totalDistance)} · ${route.transfers} lần chuyển",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    VSpace(4)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(onClick = onSave, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Filled.BookmarkAdd, null)
                            Spacer(Modifier.width(6.dp))
                            Text("Lưu chuyến")
                        }
                        if (route.modes.any { it != "WALK" }) {
                            Button(onClick = onBuy, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Filled.ConfirmationNumber, null)
                                Spacer(Modifier.width(6.dp))
                                Text("Mua vé")
                            }
                        }
                    }
                }
                HorizontalDivider()
            }
            item {
                Column(Modifier.padding(16.dp)) {
                    RouteSteps(route, departure)
                }
            }
        }
    }
}

/** Chuoi ma ve cho trang mua ve (de man hinh khac dung lai) */
fun ticketModes(route: RouteResult): String = route.modes.filter { it != "WALK" }.distinct().joinToString(",")

/** Anh dai dien (dung cho the chi duong) */
fun imageOf(path: String?) = ApiClient.imageUrl(path)
