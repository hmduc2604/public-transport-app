@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.tickets

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.Ticket
import com.hanoigo.app.ui.BuyTicketRoute
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.OrdersRoute
import com.hanoigo.app.ui.TicketDetailRoute
import com.hanoigo.app.ui.components.EmptyView
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.LoginRequired
import com.hanoigo.app.ui.components.RefreshBox
import com.hanoigo.app.ui.components.StatusPill
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.components.modeIcon
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.util.dateTime
import com.hanoigo.app.util.remaining

private val FILTERS = listOf("ACTIVE" to "Còn hiệu lực", "ALL" to "Tất cả", "USED" to "Đã dùng", "EXPIRED" to "Hết hạn")

/** Ve cua toi: ve con hieu luc truoc, bam vao de hien ma QR khi len xe */
@Composable
fun TicketsScreen(nav: NavHostController) {
    val user by Session.user.collectAsStateWithLifecycle()
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Vé của tôi") },
                actions = {
                    if (user != null) IconButton(onClick = { nav.navigate(OrdersRoute) }) { Icon(Icons.AutoMirrored.Filled.ReceiptLong, "Đơn hàng") }
                },
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { nav.navigate(BuyTicketRoute()) },
                icon = { Icon(Icons.Filled.Add, null) },
                text = { Text("Mua vé") },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            if (user == null) {
                LoginRequired("Đăng nhập để xem vé đã mua và mã QR soát vé.", onLogin = { nav.navigate(LoginRoute) })
            } else {
                TicketList(nav, user?.userId ?: 0)
            }
        }
    }
}

@Composable
private fun TicketList(nav: NavHostController, userId: Int) {
    var filter by rememberSaveable { mutableStateOf("ACTIVE") }
    val tickets = rememberLoader(userId) { HanoiGoApi.myTickets() }
    Column(Modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(FILTERS, key = { it.first }) { (key, label) ->
                FilterChip(selected = filter == key, onClick = { filter = key }, label = { Text(label) })
            }
            item {
                IconButton(onClick = { tickets.reload() }) { Icon(Icons.Filled.Refresh, "Tải lại") }
            }
        }
        RefreshBox(tickets, Modifier.fillMaxSize()) {
        LoadContent(tickets) { all ->
            val shown = all
                .filter { filter == "ALL" || it.status == filter }
                .sortedWith(compareBy<Ticket> { if (it.status == "ACTIVE") 0 else 1 }.thenByDescending { it.ticketId })
            if (shown.isEmpty()) {
                EmptyView(
                    if (filter == "ACTIVE") "Bạn chưa có vé còn hiệu lực." else "Không có vé nào.",
                    Icons.Filled.ConfirmationNumber,
                ) {
                    Button(onClick = { nav.navigate(BuyTicketRoute()) }) { Text("Mua vé ngay") }
                }
            } else {
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(shown, key = { it.ticketId }) { t ->
                        TicketCard(t) { nav.navigate(TicketDetailRoute(t.ticketId)) }
                    }
                }
            }
        }
        }
    }
}

@Composable
fun TicketCard(t: Ticket, onClick: () -> Unit) {
    val active = t.status == "ACTIVE"
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(1.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .background(if (active) modeColor(t.mode) else MaterialTheme.colorScheme.outline)
                    .padding(horizontal = 14.dp, vertical = 26.dp),
                contentAlignment = Alignment.Center,
            ) {
                Icon(modeIcon(t.mode), null, tint = Color.White)
            }
            Column(Modifier.weight(1f).padding(12.dp)) {
                Text(t.ticketTypeName, fontWeight = FontWeight.Bold)
                Text(t.ticketCode, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    if (active) "Còn ${remaining(t.remainingMinutes)} · đến ${dateTime(t.validTo)}" else "Hạn: ${dateTime(t.validTo)}",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            Column(Modifier.padding(end = 12.dp), horizontalAlignment = Alignment.End) {
                StatusPill(t.status)
                if (active) Icon(Icons.Filled.QrCode2, "Mã QR", modifier = Modifier.padding(top = 6.dp))
            }
        }
    }
}
