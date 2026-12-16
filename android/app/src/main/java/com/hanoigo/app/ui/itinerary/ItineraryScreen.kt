@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.itinerary

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.HourglassBottom
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.RestartAlt
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.TripOrigin
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.Session
import com.hanoigo.app.ui.components.ListRow
import com.hanoigo.app.ui.components.LoginGateScreen
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.directions.PREFERENCES
import com.hanoigo.app.ui.directions.PlacePickerDialog
import com.hanoigo.app.ui.directions.preferenceLabel
import com.hanoigo.app.util.GOALS
import com.hanoigo.app.util.MAX_ITINERARY_STOPS
import com.hanoigo.app.util.STAY_OPTIONS
import com.hanoigo.app.util.goalLabel
import com.hanoigo.app.util.parseItineraryQuery
import com.hanoigo.app.util.timeToMinutes
import com.hanoigo.app.util.viDate
import com.hanoigo.app.util.weekdayVi
import java.time.LocalDate

private val EXAMPLES = listOf(
    "Sáng mai 8h đi Văn Miếu, rồi Lăng Bác, trưa ăn ở phố cổ, chiều Hoàng thành Thăng Long, 17h ra Hồ Tây ngắm hoàng hôn",
    "Thứ bảy này mình ở Nhà hát Lớn, đi Hồ Gươm, Nhà tù Hỏa Lò, Bảo tàng Lịch sử Quốc gia, Cầu Long Biên rồi về lại khách sạn, ít đi bộ thôi",
)

/** Dang chon diem cho: noi xuat phat hoac 1 dong trong danh sach */
private sealed interface PickTarget {
    data object Start : PickTarget
    data class Stop(val id: Long) : PickTarget
}

/**
 * KIEM TRA & TOI UU LICH TRINH (giong trang /itinerary ben web):
 * nhap lich trinh (viet tu do -> AI doc, hoac chon tung diem) -> backend mo phong ca ngay voi lo trinh that,
 * cham diem 0-100, tim thu tu tot hon (TSP co khung gio) va AI nhan xet.
 * query: tham so tro ly AI tra ve (dien san cac diem); auto = kiem tra ngay.
 */
@Composable
fun ItineraryScreen(nav: NavHostController, query: String = "", auto: Boolean = false) {
    // Moi chang trong lich trinh la 1 lan tim lo trinh that -> chi danh cho thanh vien (API bat buoc dang nhap)
    if (!Session.isLoggedIn) {
        LoginGateScreen(nav, "Kiểm tra lịch trình", "Đăng nhập để kiểm tra và tối ưu lịch trình: mỗi chặng được tìm lộ trình thật và tính cả vé tháng còn hạn.")
        return
    }
    val vm = itineraryViewModel()
    var presetDone by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(query) {
        if (presetDone || query.isBlank()) return@LaunchedEffect
        presetDone = true
        parseItineraryQuery(query)?.let { vm.applyPreset(it, auto) }
    }

    BackHandler(enabled = vm.showResult) { vm.showResult = false }

    val r = vm.result
    if (vm.showResult && r != null) {
        ItineraryResultView(vm, r, nav, onEdit = { vm.showResult = false })
    } else {
        ItineraryForm(vm, nav)
    }
}

@Composable
private fun ItineraryForm(vm: ItineraryViewModel, nav: NavHostController) {
    var picking by remember { mutableStateOf<PickTarget?>(null) }
    var confirmReset by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Kiểm tra lịch trình") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
                actions = {
                    if (vm.result != null) TextButton(onClick = { vm.showResult = true }) { Text("Kết quả") }
                    IconButton(onClick = { confirmReset = true }, enabled = vm.busy == null) { Icon(Icons.Filled.RestartAlt, "Làm lại từ đầu") }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            Modifier.padding(padding).fillMaxSize().imePadding(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(
                    "Viết lịch trình tham quan trong ngày. HanoiGo tính lộ trình thật giữa các điểm, kiểm tra giờ mở cửa theo đúng ngày đi, " +
                        "giờ hẹn, giờ ăn, hoàng hôn, quãng đi bộ, rồi chấm điểm và tìm thứ tự đi tốt hơn.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            item {
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                    SegmentedButton(
                        selected = vm.input == ItineraryInput.TEXT,
                        onClick = { vm.input = ItineraryInput.TEXT },
                        shape = SegmentedButtonDefaults.itemShape(0, 2),
                        label = { Text("Viết tự do") },
                    )
                    SegmentedButton(
                        selected = vm.input == ItineraryInput.LIST,
                        onClick = { vm.input = ItineraryInput.LIST },
                        shape = SegmentedButtonDefaults.itemShape(1, 2),
                        label = { Text("Chọn từng điểm (${vm.filledCount})") },
                    )
                }
            }
            if (vm.input == ItineraryInput.TEXT) {
                item {
                    OutlinedTextField(
                        value = vm.text,
                        onValueChange = { vm.text = it.take(1500) },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 5,
                        label = { Text("Lịch trình của bạn") },
                        placeholder = { Text("Vd: Thứ bảy, 8h xuất phát từ khách sạn ở phố cổ, đi Văn Miếu, rồi Lăng Bác, trưa ăn bún chả, chiều Hồ Tây ngắm hoàng hôn") },
                        supportingText = { Text("AI đọc giúp thành danh sách điểm · ${vm.text.length}/1500") },
                    )
                }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Ví dụ", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        EXAMPLES.forEach { ex ->
                            AssistChip(
                                onClick = { vm.text = ex },
                                label = { Text(ex, maxLines = 2, overflow = TextOverflow.Ellipsis) },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                        TextButton(onClick = { vm.parse() }, enabled = vm.busy == null && vm.text.trim().length >= 3) {
                            Icon(Icons.Filled.AutoAwesome, null, modifier = Modifier.size(18.dp))
                            Text(if (vm.busy == "parse") "  AI đang đọc..." else "  Chỉ đọc thành danh sách điểm")
                        }
                    }
                }
            } else {
                itemsIndexed(vm.rows, key = { _, r -> r.id }) { i, row ->
                    StopRowCard(
                        row = row,
                        index = i,
                        count = vm.rows.size,
                        onPick = { picking = PickTarget.Stop(row.id) },
                        onChange = { change -> vm.update(row.id, change) },
                        onMove = { d -> vm.move(i, d) },
                        onRemove = { vm.remove(row.id) },
                    )
                }
                item {
                    OutlinedButton(onClick = { vm.addEmptyRow() }, enabled = vm.rows.size < MAX_ITINERARY_STOPS, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Filled.Add, null)
                        Text(if (vm.rows.size < MAX_ITINERARY_STOPS) "  Thêm điểm" else "  Tối đa $MAX_ITINERARY_STOPS điểm")
                    }
                }
            }
            vm.parseInfo?.takeIf { it.unresolved.isNotEmpty() || it.mode == "basic" }?.let { p ->
                item {
                    Notice(
                        buildString {
                            if (p.mode == "basic") append("AI đang bận nên hệ thống tự đọc theo từ khóa. ")
                            if (p.unresolved.isNotEmpty()) append("Chưa tìm thấy: ${p.unresolved.joinToString(", ")}.")
                        }.trim(),
                        NoticeKind.Warn,
                    )
                }
            }
            item { SettingsCard(vm, onPickStart = { picking = PickTarget.Start }) }
            vm.error?.let { item { Notice(it, NoticeKind.Error) } }
            item {
                Button(
                    onClick = { vm.submit() },
                    enabled = vm.busy == null,
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) {
                    if (vm.busy != null) {
                        CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                        Text(if (vm.busy == "parse") "  AI đang đọc lịch trình..." else "  Đang tính lộ trình và kiểm tra...")
                    } else {
                        Text("Kiểm tra lịch trình")
                    }
                }
            }
            if (vm.result == null) item { WhatWeCheck() }
        }
    }

    picking?.let { target ->
        PlacePickerDialog(
            title = if (target == PickTarget.Start) "Nơi xuất phát" else "Chọn địa điểm",
            onDismiss = { picking = null },
            onPick = { p ->
                when (target) {
                    PickTarget.Start -> vm.start = p
                    is PickTarget.Stop -> vm.update(target.id) { it.copy(place = p) }
                }
                picking = null
            },
        )
    }
    if (confirmReset) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmReset = false },
            title = { Text("Làm lại từ đầu?") },
            text = { Text("Xóa các điểm, cài đặt và kết quả kiểm tra hiện tại.") },
            confirmButton = {
                TextButton(onClick = {
                    vm.reset()
                    confirmReset = false
                }) { Text("Làm lại") }
            },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text("Hủy") } },
        )
    }
}

/** 1 diem: ten (bam de chon), ghim, len / xuong / xoa; gio hen, so phut o lai, muc dich */
@Composable
private fun StopRowCard(
    row: StopRow,
    index: Int,
    count: Int,
    onPick: () -> Unit,
    onChange: ((StopRow) -> StopRow) -> Unit,
    onMove: (Int) -> Unit,
    onRemove: () -> Unit,
) {
    val context = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    var stayMenu by remember { mutableStateOf(false) }
    var goalMenu by remember { mutableStateOf(false) }
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), elevation = CardDefaults.cardElevation(1.dp)) {
        Column(Modifier.padding(start = 12.dp, end = 4.dp, top = 6.dp, bottom = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(28.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("${index + 1}", color = MaterialTheme.colorScheme.onPrimary, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
                }
                Column(
                    Modifier
                        .weight(1f)
                        .clip(MaterialTheme.shapes.small)
                        .clickable(onClick = onPick)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                ) {
                    val p = row.place
                    Text(
                        p?.label ?: "Chạm để chọn địa điểm",
                        fontWeight = if (p != null) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (p != null) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.primary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (p != null) {
                        Text(p.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                IconButton(onClick = { onChange { it.copy(fixed = !it.fixed) } }) {
                    Icon(
                        if (row.fixed) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                        if (row.fixed) "Đang ghim vị trí khi tối ưu" else "Ghim vị trí khi tối ưu",
                        tint = if (row.fixed) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, "Tùy chọn điểm ${index + 1}") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(
                            text = { Text("Lên trên") },
                            leadingIcon = { Icon(Icons.Filled.ArrowUpward, null) },
                            enabled = index > 0,
                            onClick = { onMove(-1); menu = false },
                        )
                        DropdownMenuItem(
                            text = { Text("Xuống dưới") },
                            leadingIcon = { Icon(Icons.Filled.ArrowDownward, null) },
                            enabled = index < count - 1,
                            onClick = { onMove(1); menu = false },
                        )
                        DropdownMenuItem(
                            text = { Text("Xóa điểm") },
                            leadingIcon = { Icon(Icons.Filled.DeleteOutline, null) },
                            onClick = { onRemove(); menu = false },
                        )
                    }
                }
            }
            FlowRow(
                Modifier.padding(start = 38.dp, end = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                if (row.time.isBlank()) {
                    AssistChip(
                        onClick = { showTimePicker(context, null) { t -> onChange { it.copy(time = t) } } },
                        label = { Text("Giờ hẹn") },
                        leadingIcon = { Icon(Icons.Filled.Schedule, null, Modifier.size(18.dp)) },
                    )
                } else {
                    InputChip(
                        selected = true,
                        onClick = { showTimePicker(context, row.time) { t -> onChange { it.copy(time = t) } } },
                        label = { Text("Có mặt ${row.time}") },
                        leadingIcon = { Icon(Icons.Filled.Schedule, null, Modifier.size(18.dp)) },
                        trailingIcon = {
                            Icon(
                                Icons.Filled.Close,
                                "Bỏ giờ hẹn",
                                Modifier.size(18.dp).clip(CircleShape).clickable { onChange { it.copy(time = "") } },
                            )
                        },
                    )
                }
                Box {
                    AssistChip(
                        onClick = { stayMenu = true },
                        label = { Text(row.stay?.let { "Ở lại $it phút" } ?: "Ở lại: gợi ý") },
                        leadingIcon = { Icon(Icons.Filled.HourglassBottom, null, Modifier.size(18.dp)) },
                    )
                    DropdownMenu(expanded = stayMenu, onDismissRequest = { stayMenu = false }) {
                        DropdownMenuItem(text = { Text("Theo thời gian tham quan gợi ý") }, onClick = { onChange { it.copy(stay = null) }; stayMenu = false })
                        STAY_OPTIONS.forEach { m ->
                            DropdownMenuItem(
                                text = { Text(if (m < 60 || m % 60 != 0) "$m phút" else "${m / 60} giờ") },
                                onClick = { onChange { it.copy(stay = m) }; stayMenu = false },
                            )
                        }
                    }
                }
                Box {
                    AssistChip(
                        onClick = { goalMenu = true },
                        label = { Text(goalLabel(row.goal)) },
                        leadingIcon = { Icon(Icons.Filled.Flag, null, Modifier.size(18.dp)) },
                    )
                    DropdownMenu(expanded = goalMenu, onDismissRequest = { goalMenu = false }) {
                        GOALS.forEach { (value, label) ->
                            DropdownMenuItem(text = { Text(label) }, onClick = { onChange { it.copy(goal = value) }; goalMenu = false })
                        }
                    }
                }
            }
        }
    }
}

/** Ngay di, gio bat dau, noi xuat phat, tieu chi di lai, quay ve cuoi ngay */
@Composable
private fun SettingsCard(vm: ItineraryViewModel, onPickStart: () -> Unit) {
    val context = LocalContext.current
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), elevation = CardDefaults.cardElevation(1.dp)) {
        Column(Modifier.padding(vertical = 4.dp)) {
            ListRow(
                title = "Ngày đi",
                subtitle = "${weekdayVi(vm.date)}, ${viDate(vm.date.toString())}",
                leading = { Icon(Icons.Filled.Event, null, tint = MaterialTheme.colorScheme.primary) },
                trailing = { Text("Đổi", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge) },
                onClick = {
                    val d = vm.date
                    DatePickerDialog(context, { _, y, m, day -> vm.date = LocalDate.of(y, m + 1, day) }, d.year, d.monthValue - 1, d.dayOfMonth).show()
                },
            )
            HorizontalDivider()
            ListRow(
                title = "Bắt đầu lúc",
                subtitle = vm.startTime,
                leading = { Icon(Icons.Filled.Schedule, null, tint = MaterialTheme.colorScheme.primary) },
                trailing = { Text("Đổi", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge) },
                onClick = { showTimePicker(context, vm.startTime) { vm.startTime = it } },
            )
            HorizontalDivider()
            val s = vm.start
            ListRow(
                title = "Xuất phát từ",
                subtitle = s?.label ?: "Không bắt buộc: khách sạn, nhà, vị trí của bạn...",
                leading = { Icon(Icons.Filled.TripOrigin, null, tint = MaterialTheme.colorScheme.primary) },
                trailing = {
                    if (s != null) {
                        IconButton(onClick = {
                            vm.start = null
                            vm.returnToStart = false
                        }) { Icon(Icons.Filled.Close, "Bỏ nơi xuất phát") }
                    } else {
                        Text("Chọn", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
                    }
                },
                onClick = onPickStart,
            )
            HorizontalDivider()
            Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
                Text("Tiêu chí đi lại", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PREFERENCES.forEach { p ->
                        FilterChip(selected = vm.preference == p, onClick = { vm.preference = p }, label = { Text(preferenceLabel(p)) })
                    }
                }
            }
            HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "Cuối ngày quay về nơi xuất phát",
                    modifier = Modifier.weight(1f),
                    color = if (s != null) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Switch(checked = vm.returnToStart && s != null, onCheckedChange = { vm.returnToStart = it }, enabled = s != null)
            }
        }
    }
}

@Composable
private fun WhatWeCheck() {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Hệ thống kiểm tra những gì?", fontWeight = FontWeight.Bold)
            listOf(
                "Giờ mở cửa và ngày nghỉ của từng địa điểm theo đúng ngày đi",
                "Kịp giờ hẹn không, có phải chờ mở cửa, có đóng cửa giữa chừng",
                "Thời gian di chuyển thật bằng xe buýt, Metro, xe đạp, xe điện, đi bộ",
                "Giờ ăn trưa, hoàng hôn, quãng đi bộ, chuyến xe cuối ngày",
                "Thứ tự đi tốt nhất (thuật toán người du lịch có khung giờ) và nhận xét của AI",
            ).forEach { Text("• $it", style = MaterialTheme.typography.bodySmall) }
        }
    }
}

/** Hop chon gio "HH:mm" (24h) */
private fun showTimePicker(context: android.content.Context, current: String?, onPicked: (String) -> Unit) {
    val m = current?.let { timeToMinutes(it) } ?: (8 * 60)
    TimePickerDialog(context, { _, h, min -> onPicked(String.format(java.util.Locale.US, "%02d:%02d", h, min)) }, m / 60, m % 60, true).show()
}

/** Mau chu phu (dung chung trong man ket qua) */
@Composable
internal fun mutedColor(): Color = MaterialTheme.colorScheme.onSurfaceVariant
