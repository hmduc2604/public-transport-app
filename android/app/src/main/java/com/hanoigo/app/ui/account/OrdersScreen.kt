@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.PaymentRoute
import com.hanoigo.app.ui.TicketsRoute
import com.hanoigo.app.ui.components.EmptyView
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.LoginRequired
import com.hanoigo.app.ui.components.RefreshBox
import com.hanoigo.app.ui.components.StatusPill
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.util.dateTime
import com.hanoigo.app.util.money

/** Don hang cua toi: don cho thanh toan -> tiep tuc thanh toan; da thanh toan -> xem ve */
@Composable
fun OrdersScreen(nav: NavHostController) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Đơn hàng của tôi") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            if (!Session.isLoggedIn) {
                LoginRequired("Đăng nhập để xem đơn hàng.", onLogin = { nav.navigate(LoginRoute) })
            } else {
                OrderList(nav)
            }
        }
    }
}

@Composable
private fun OrderList(nav: NavHostController) {
    val orders = rememberLoader { HanoiGoApi.myOrders() }
    RefreshBox(orders, Modifier.fillMaxSize()) {
    LoadContent(orders) { list ->
        if (list.isEmpty()) {
            EmptyView("Bạn chưa có đơn hàng nào.", Icons.AutoMirrored.Filled.ReceiptLong)
        } else {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.orderId }) { o ->
                    Card(
                        onClick = {
                            if (o.status == "PENDING") nav.navigate(PaymentRoute(o.orderId))
                            else if (o.status == "PAID") nav.openTab(TicketsRoute)
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Column(Modifier.padding(14.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Đơn #${o.orderId}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                StatusPill(o.status)
                            }
                            o.itemsSummary?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                            Row {
                                Text(dateTime(o.createdAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                                Text(money(o.totalAmount), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                            }
                            if (o.status == "PENDING") {
                                Text("Chạm để tiếp tục thanh toán", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                            }
                        }
                    }
                }
            }
        }
    }
    }
}
