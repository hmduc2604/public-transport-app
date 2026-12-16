@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.payment

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.data.Order
import com.hanoigo.app.ui.BuyTicketRoute
import com.hanoigo.app.ui.CardPaymentRoute
import com.hanoigo.app.ui.TicketsRoute
import com.hanoigo.app.ui.TransferPaymentRoute
import com.hanoigo.app.ui.components.InfoRow
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.components.StatusPill
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.ui.theme.LocalStatusColors
import com.hanoigo.app.util.CardRules
import com.hanoigo.app.util.dateTime
import com.hanoigo.app.util.money
import kotlinx.coroutines.launch

/** Chon phuong thuc thanh toan cho don hang: the ngan hang hoac chuyen khoan QR */
@Composable
fun PaymentScreen(nav: NavHostController, orderId: Int) {
    val scope = rememberCoroutineScope()
    var askCancel by remember { mutableStateOf(false) }
    var cancelError by remember { mutableStateOf<String?>(null) }
    val data = rememberLoader(orderId) { HanoiGoApi.order(orderId) to runCatching { HanoiGoApi.paymentMethods() }.getOrNull() }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Thanh toán đơn #$orderId") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(data) { (order, methods) ->
                if (order.status == "PAID") {
                    PaymentSuccess(
                        amount = order.totalAmount,
                        ticketCount = order.tickets.size,
                        detail = "Đơn #${order.orderId} đã được thanh toán.",
                        onTickets = { nav.openTab(TicketsRoute) },
                    )
                    return@LoadContent
                }
                Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OrderSummary(order)
                    if (order.status == "CANCELLED") {
                        Notice("Đơn hàng đã bị hủy.", NoticeKind.Error)
                        Button(onClick = { nav.navigate(BuyTicketRoute()) }, modifier = Modifier.fillMaxWidth()) { Text("Mua vé mới") }
                    } else {
                        val pendingTransfer = order.payments.firstOrNull { it.paymentMethod == "BANK_TRANSFER" && it.status == "PENDING" }
                        val lastFailedCard = order.payments.firstOrNull()?.takeIf { it.paymentMethod == "CARD" && it.status == "FAILED" }
                        pendingTransfer?.let {
                            Notice("Bạn có mã chuyển khoản ${it.transferContent ?: ""} đang chờ (hạn ${dateTime(it.expiresAt)}).", NoticeKind.Warn)
                        }
                        lastFailedCard?.let { Notice(CardRules.declinedNotice(it.cardLast4, it.note), NoticeKind.Error) }
                        Text("Chọn phương thức thanh toán", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        MethodCard(
                            icon = Icons.Filled.CreditCard,
                            title = "Thẻ ngân hàng",
                            subtitle = "Visa, Mastercard, JCB, AMEX hoặc thẻ ATM nội địa (NAPAS) · vé phát hành ngay",
                            enabled = methods?.card?.enabled != false,
                        ) { nav.navigate(CardPaymentRoute(order.orderId)) }
                        val transfer = methods?.bankTransfer
                        val transferOn = transfer?.enabled ?: false
                        val bankNote = transfer?.bankName?.let { " · nhận tại $it" }.orEmpty()
                        MethodCard(
                            icon = Icons.Filled.AccountBalance,
                            title = if (pendingTransfer != null) "Tiếp tục chuyển khoản QR" else "Chuyển khoản QR",
                            subtitle = if (transferOn) {
                                "Quét VietQR bằng app ngân hàng bất kỳ$bankNote · vé phát hành khi tiền về"
                            } else {
                                "Tạm chưa mở: quản trị viên chưa cài tài khoản nhận tiền"
                            },
                            enabled = transferOn,
                        ) { nav.navigate(TransferPaymentRoute(order.orderId)) }
                        Spacer(Modifier.height(4.dp))
                        TextButton(
                            onClick = { askCancel = true },
                            modifier = Modifier.fillMaxWidth(),
                        ) { Text("Hủy đơn hàng", color = MaterialTheme.colorScheme.error) }
                        cancelError?.let { Notice(it, NoticeKind.Error) }
                        if (askCancel) {
                            AlertDialog(
                                onDismissRequest = { askCancel = false },
                                title = { Text("Hủy đơn #${order.orderId}?") },
                                text = { Text("Đơn hàng và mã chuyển khoản đang chờ (nếu có) sẽ bị hủy. Bạn có thể mua vé lại bất cứ lúc nào.") },
                                confirmButton = {
                                    TextButton(onClick = {
                                        askCancel = false
                                        scope.launch {
                                            try {
                                                HanoiGoApi.cancelOrder(order.orderId)
                                                nav.popBackStack()
                                            } catch (e: Exception) {
                                                cancelError = e.userMessage()
                                            }
                                        }
                                    }) { Text("Hủy đơn", color = MaterialTheme.colorScheme.error) }
                                },
                                dismissButton = { TextButton(onClick = { askCancel = false }) { Text("Không") } },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun OrderSummary(order: Order) {
    Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Đơn hàng #${order.orderId}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                StatusPill(order.status)
            }
            Text(dateTime(order.createdAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            order.items.forEach { item ->
                InfoRow("${item.ticketTypeName} × ${item.quantity}", money(item.subtotal))
            }
            if (order.items.isEmpty() && order.itemsSummary != null) Text(order.itemsSummary, style = MaterialTheme.typography.bodyMedium)
            HorizontalDivider(Modifier.padding(vertical = 8.dp))
            InfoRow("Tổng cộng", money(order.totalAmount), bold = true)
        }
    }
}

@Composable
private fun MethodCard(icon: ImageVector, title: String, subtitle: String, enabled: Boolean, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(1.dp),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = if (enabled) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline, modifier = Modifier.size(32.dp))
            Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
                Text(title, fontWeight = FontWeight.Bold)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null)
        }
    }
}

/** Thanh toan xong: ve da phat hanh */
@Composable
fun PaymentSuccess(amount: Double, ticketCount: Int, detail: String, onTickets: () -> Unit) {
    val status = LocalStatusColors.current
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
    ) {
        Icon(Icons.Filled.CheckCircle, null, tint = status.success, modifier = Modifier.size(72.dp))
        Text("Thanh toán thành công", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Text(money(amount), style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
        Text(detail, textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (ticketCount > 0) Text("Đã phát hành $ticketCount vé.", textAlign = TextAlign.Center)
        Button(onClick = onTickets, modifier = Modifier.fillMaxWidth().height(50.dp)) { Text("Xem vé của tôi") }
        OutlinedButton(onClick = onTickets, modifier = Modifier.fillMaxWidth()) { Text("Xong") }
    }
}
