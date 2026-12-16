@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.tickets

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.TicketAdvice
import com.hanoigo.app.data.TicketType
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.PaymentRoute
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.components.modeIcon
import com.hanoigo.app.ui.components.modeShort
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.components.richText
import com.hanoigo.app.util.durationLabel
import com.hanoigo.app.util.money
import kotlinx.coroutines.launch

/**
 * Mua ve: chon so luong ve luot / ve thang -> tao don hang -> trang thanh toan.
 * modes: chon san 1 ve luot cho moi phuong tien cua lo trinh vua tim; select: id loai ve chon san.
 */
@Composable
fun BuyTicketScreen(nav: NavHostController, modes: String, select: String) {
    val scope = rememberCoroutineScope()
    val types = rememberLoader { HanoiGoApi.ticketTypes() }
    val qty = remember { mutableStateMapOf<Int, Int>() }
    var initialized by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(types.value) {
        val list = types.value ?: return@LaunchedEffect
        if (initialized) return@LaunchedEffect
        initialized = true
        modes.split(',').filter { it.isNotBlank() }.forEach { m ->
            list.firstOrNull { it.mode == m && it.type == "SINGLE" }?.let { qty[it.ticketTypeId] = 1 }
        }
        select.split(',').mapNotNull { it.trim().toIntOrNull() }.forEach { id ->
            if (list.any { it.ticketTypeId == id }) qty[id] = 1
        }
    }

    val total = types.value.orEmpty().sumOf { (qty[it.ticketTypeId] ?: 0) * it.price }
    val count = qty.values.sum()

    val checkout: () -> Unit = {
        if (!Session.isLoggedIn) {
            nav.navigate(LoginRoute)
        } else {
            busy = true
            error = null
            scope.launch {
                try {
                    val order = HanoiGoApi.createOrder(qty.toMap())
                    nav.navigate(PaymentRoute(order.orderId))
                } catch (e: Exception) {
                    error = e.userMessage()
                } finally {
                    busy = false
                }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Mua vé") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
        bottomBar = {
            Surface(tonalElevation = 3.dp, shadowElevation = 8.dp) {
                Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    error?.let { Notice(it, NoticeKind.Error) }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("$count vé", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(money(total), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        }
                        Button(onClick = checkout, enabled = count > 0 && !busy, modifier = Modifier.height(50.dp)) {
                            if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp) else Text("Thanh toán")
                        }
                    }
                }
            }
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(types) { list ->
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (modes.isNotBlank()) {
                        item { Notice("Đã chọn sẵn vé lượt cho các phương tiện trong lộ trình của bạn.", NoticeKind.Info) }
                    }
                    item {
                        TicketAdvisor { picks -> picks.forEach { id -> if (list.any { it.ticketTypeId == id }) qty[id] = maxOf(1, qty[id] ?: 0) } }
                    }
                    val groups = listOf(
                        Triple("SINGLE", "Vé lượt", "Dùng cho một chuyến đi, hiệu lực trong thời gian quy định"),
                        Triple("MONTHLY", "Vé tháng", "Đi không giới hạn 30 ngày · tự miễn phí khi tìm đường"),
                    )
                    groups.forEach { (type, title, desc) ->
                        item {
                            Column(Modifier.padding(top = 8.dp)) {
                                SectionTitle(title)
                                Text(desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        items(list.filter { it.type == type }, key = { it.ticketTypeId }) { t ->
                            TicketTypeRow(t, qty[t.ticketTypeId] ?: 0) { delta ->
                                val max = if (t.type == "MONTHLY") 1 else 10
                                qty[t.ticketTypeId] = ((qty[t.ticketTypeId] ?: 0) + delta).coerceIn(0, max)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TicketTypeRow(t: TicketType, quantity: Int, onChange: (Int) -> Unit) {
    Card(
        Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = if (quantity > 0) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
        ),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(42.dp).clip(CircleShape).background(modeColor(t.mode)), contentAlignment = Alignment.Center) {
                Icon(modeIcon(t.mode), null, tint = Color.White)
            }
            Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                Text(t.name, fontWeight = FontWeight.Bold)
                Text(
                    listOfNotNull(modeShort(t.mode), durationLabel(t.durationMinutes).ifBlank { null }).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(money(t.price), color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
            }
            FilledTonalIconButton(onClick = { onChange(-1) }, enabled = quantity > 0) { Icon(Icons.Filled.Remove, "Bớt") }
            Text("$quantity", fontWeight = FontWeight.Bold, modifier = Modifier.width(28.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            FilledTonalIconButton(onClick = { onChange(1) }) { Icon(Icons.Filled.Add, "Thêm") }
        }
    }
}

/** Tu van nen mua ve thang hay ve luot (AI doc thoi quen di lai; bo trong = dua tren ve da mua) */
@Composable
private fun TicketAdvisor(onPick: (List<Int>) -> Unit) {
    val scope = rememberCoroutineScope()
    var habit by remember { mutableStateOf("") }
    var advice by remember { mutableStateOf<TicketAdvice?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf(false) }

    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.6f))) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.AutoAwesome, null, tint = MaterialTheme.colorScheme.secondary)
                Text("Tư vấn chọn vé", fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 8.dp).weight(1f))
                if (!open) OutlinedButton(onClick = { open = true }) { Text("Mở") }
            }
            if (open) {
                Text("Mô tả thói quen đi lại, hoặc để trống để tư vấn theo vé bạn đã mua 30 ngày qua.", style = MaterialTheme.typography.bodySmall)
                OutlinedTextField(
                    value = habit,
                    onValueChange = { habit = it.take(500) },
                    placeholder = { Text("vd: Đi làm từ Cầu Giấy đến Hồ Gươm, thứ 2 – thứ 6") },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 2,
                )
                Button(
                    onClick = {
                        if (!Session.isLoggedIn) {
                            error = "Đăng nhập để dùng tư vấn chọn vé"
                            return@Button
                        }
                        busy = true
                        error = null
                        scope.launch {
                            try {
                                advice = HanoiGoApi.ticketAdvice(habit)
                            } catch (e: Exception) {
                                error = e.userMessage()
                            } finally {
                                busy = false
                            }
                        }
                    },
                    enabled = !busy,
                ) {
                    if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    else Text("Tư vấn")
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                advice?.let { a ->
                    a.question?.let { Notice(it, NoticeKind.Warn) }
                    if (a.summary.isNotBlank()) Text(a.summary, fontWeight = FontWeight.Bold)
                    a.understood.forEach { Text("• $it", style = MaterialTheme.typography.bodySmall) }
                    if (a.explanation.isNotBlank()) Text(richText(a.explanation), style = MaterialTheme.typography.bodyMedium)
                    a.totals?.takeIf { it.saving > 0 }?.let {
                        Text("Tiết kiệm khoảng ${money(it.saving)}/tháng", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                    }
                    if (a.buy.isNotEmpty()) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            a.buy.forEach { b ->
                                AssistChip(onClick = { onPick(listOf(b.ticketTypeId)) }, label = { Text("Chọn ${b.name}") })
                            }
                        }
                    }
                    a.notice?.let { Text(it, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                }
            }
            Spacer(Modifier.height(2.dp))
        }
    }
}
