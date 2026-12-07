@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.tickets

import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Error
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import com.hanoigo.app.ui.components.DataUrlImage
import com.hanoigo.app.ui.components.InfoRow
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.StatusPill
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.components.modeLabel
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.theme.LocalStatusColors
import com.hanoigo.app.util.dateTime
import com.hanoigo.app.util.money
import com.hanoigo.app.util.remaining

/** Ve + ma QR (do sang man hinh toi da de may soat ve doc de dang) */
@Composable
fun TicketDetailScreen(nav: NavHostController, id: Int) {
    val ticket = rememberLoader(id) { HanoiGoApi.ticket(id) to HanoiGoApi.ticketQr(id) }
    val context = LocalContext.current

    // Tang do sang khi dang hien ma QR, tra lai khi roi man hinh
    DisposableEffect(Unit) {
        val window = (context as? Activity)?.window
        val old = window?.attributes?.screenBrightness
        window?.let {
            it.attributes = it.attributes.apply { screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL }
        }
        onDispose {
            window?.let {
                it.attributes = it.attributes.apply { screenBrightness = old ?: WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Vé #$id") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(ticket) { (t, qr) ->
                val status = LocalStatusColors.current
                Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Card(
                        Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        elevation = CardDefaults.cardElevation(2.dp),
                    ) {
                        Row(
                            Modifier.fillMaxWidth().background(modeColor(t.mode)).padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            ModeBadge(t.mode)
                            Text(
                                t.ticketTypeName,
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(start = 10.dp).weight(1f),
                            )
                            StatusPill(t.status)
                        }
                        Column(Modifier.fillMaxWidth().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            // QR luon nen trang de may quet doc duoc (ke ca che do toi)
                            Box(
                                Modifier.clip(RoundedCornerShape(12.dp)).background(Color.White).padding(12.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                DataUrlImage(qr.image, "Mã QR vé ${t.ticketCode}", Modifier.size(240.dp))
                            }
                            Text(
                                t.ticketCode,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(top = 10.dp),
                            )
                            val valid = t.status == "ACTIVE" && t.isValidNow
                            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    if (valid) Icons.Filled.CheckCircle else Icons.Filled.Error,
                                    null,
                                    tint = if (valid) status.success else status.danger,
                                )
                                Text(
                                    if (valid) "Vé hợp lệ · còn ${remaining(t.remainingMinutes)}"
                                    else if (t.status == "ACTIVE") "Vé chưa tới giờ hiệu lực" else "Vé không còn dùng được",
                                    color = if (valid) status.success else status.danger,
                                    fontWeight = FontWeight.SemiBold,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.padding(start = 6.dp),
                                )
                            }
                        }
                        HorizontalDivider()
                        Column(Modifier.padding(16.dp)) {
                            InfoRow("Phương tiện", modeLabel(t.mode))
                            InfoRow("Loại vé", if (t.type == "MONTHLY") "Vé tháng" else "Vé lượt")
                            InfoRow("Hiệu lực từ", dateTime(t.validFrom))
                            InfoRow("Đến", dateTime(t.validTo))
                            InfoRow("Giá", money(t.price))
                            InfoRow("Đơn hàng", "#${t.orderId}")
                        }
                    }
                    Text(
                        "Đưa mã QR này cho nhân viên / máy soát vé khi lên xe. Vé lượt chỉ dùng được 1 lần.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}
