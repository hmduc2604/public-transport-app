@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.payment

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Science
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.PaymentMethods
import com.hanoigo.app.data.PaymentView
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.TicketsRoute
import com.hanoigo.app.ui.components.DataUrlImage
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.util.money
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Chuyen khoan VietQR: giao dich PENDING cho toi khi tien ve tai khoan
 * (webhook SePay tu xac nhan hoac quan tri vien doi soat). App hoi trang thai moi 4 giay.
 */
@Composable
fun TransferPaymentScreen(nav: NavHostController, orderId: Int) {
    val start = rememberLoader(orderId) {
        HanoiGoApi.createTransfer(orderId) to runCatching { HanoiGoApi.paymentMethods() }.getOrNull()
    }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Chuyển khoản QR") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(start) { (first, methods) ->
                TransferBody(first, methods, onTickets = { nav.openTab(TicketsRoute) })
            }
        }
    }
}

@Composable
private fun TransferBody(first: PaymentView, methods: PaymentMethods?, onTickets: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var payment by remember(first.paymentId) { mutableStateOf(first) }
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf<Pair<String, NoticeKind>?>(null) }
    val deadline = remember(first.paymentId) { System.currentTimeMillis() + ((first.secondsLeft ?: 0.0) * 1000).toLong() }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val left = ((deadline - now) / 1000).toInt().coerceAtLeast(0)

    // Hoi trang thai moi 4 giay den khi ket thuc (thanh cong / het han / huy)
    LaunchedEffect(first.paymentId) {
        var tick = 0
        while (payment.status == "PENDING") {
            delay(1000)
            now = System.currentTimeMillis()
            if (++tick % 4 == 0) runCatching { HanoiGoApi.payment(first.paymentId) }.getOrNull()?.let { payment = it }
        }
    }

    if (payment.status == "SUCCESS") {
        PaymentSuccess(payment.amount, payment.ticketIds.size, "Đã nhận được tiền chuyển khoản. Vé đã được phát hành.", onTickets)
        return
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        when (payment.status) {
            "EXPIRED" -> Notice("Mã chuyển khoản đã hết hạn. Quay lại để tạo mã mới.", NoticeKind.Error)
            "CANCELLED", "FAILED" -> Notice(payment.note ?: "Giao dịch đã bị hủy / từ chối.", NoticeKind.Error)
            else -> Text(
                if (left > 0) "Mã hết hạn sau ${left / 60}:${String.format("%02d", left % 60)}" else "Đang chờ xác nhận...",
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.primary,
            )
        }
        Box(
            Modifier.clip(RoundedCornerShape(16.dp)).background(Color.White).padding(14.dp),
            contentAlignment = Alignment.Center,
        ) {
            DataUrlImage(payment.qrImage, "Mã VietQR", Modifier.size(250.dp))
        }
        Text("Quét mã bằng app ngân hàng bất kỳ", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (payment.sandboxReceiver) {
            Notice("Tài khoản nhận đang là tài khoản giả lập (chưa cài tài khoản thật) – mã QR chỉ để thử nghiệm.", NoticeKind.Warn)
        }

        Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.padding(16.dp)) {
                payment.bank?.let { b ->
                    CopyRow(context, "Ngân hàng", b.name)
                    CopyRow(context, "Số tài khoản", b.accountNo, copy = true)
                    CopyRow(context, "Chủ tài khoản", b.accountName)
                }
                CopyRow(context, "Số tiền", money(payment.amount), copyValue = payment.amount.toLong().toString(), copy = true)
                CopyRow(context, "Nội dung", payment.transferContent ?: "", copy = true, mono = true)
            }
        }
        Notice("Nhập đúng nội dung chuyển khoản để hệ thống tự nhận ra đơn của bạn.", NoticeKind.Info)
        note?.let { (text, kind) -> Notice(text, kind) }

        if (payment.status == "PENDING") {
            Button(
                onClick = {
                    busy = true
                    scope.launch {
                        try {
                            payment = HanoiGoApi.notifyTransferred(payment.paymentId)
                            note = "Đã ghi nhận. Vé sẽ được phát hành ngay khi tiền về tài khoản." to NoticeKind.Success
                        } catch (e: Exception) {
                            note = e.userMessage() to NoticeKind.Error
                        } finally {
                            busy = false
                        }
                    }
                },
                enabled = !busy && payment.customerNotifiedAt == null,
                modifier = Modifier.fillMaxWidth().height(50.dp),
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
                else Text(if (payment.customerNotifiedAt == null) "Tôi đã chuyển khoản" else "Đã báo chuyển khoản – đang chờ tiền về")
            }
        }

        // Che do thu nghiem: mo phong chuyen khoan tu tai khoan test (khong can chuyen tien that)
        val sandbox = methods?.sandbox
        if (payment.status == "PENDING" && sandbox != null && sandbox.enabled && sandbox.testAccounts.isNotEmpty()) {
            Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Science, null, tint = MaterialTheme.colorScheme.secondary)
                        Text("Mô phỏng chuyển khoản (sandbox)", fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 8.dp))
                    }
                    sandbox.testAccounts.forEachIndexed { i, acc ->
                        if (i > 0) HorizontalDivider()
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 4.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text(acc.label, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
                                Text(acc.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            OutlinedButton(
                                enabled = !busy,
                                onClick = {
                                    busy = true
                                    scope.launch {
                                        try {
                                            val r = HanoiGoApi.sandboxBank(payment.paymentId, acc.accountNo)
                                            r.payment?.let { payment = it }
                                            note = r.message to NoticeKind.Info
                                        } catch (e: Exception) {
                                            note = e.userMessage() to NoticeKind.Error
                                        } finally {
                                            busy = false
                                        }
                                    }
                                },
                            ) { Text("Thử") }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CopyRow(context: Context, label: String, value: String, copyValue: String = value, copy: Boolean = false, mono: Boolean = false) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(
            value,
            fontWeight = FontWeight.Bold,
            fontFamily = if (mono) FontFamily.Monospace else null,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(1.6f),
        )
        if (copy) {
            IconButton(onClick = {
                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText(label, copyValue))
                Toast.makeText(context, "Đã sao chép $label", Toast.LENGTH_SHORT).show()
            }) { Icon(Icons.Filled.ContentCopy, "Sao chép", modifier = Modifier.size(18.dp)) }
        }
    }
}
