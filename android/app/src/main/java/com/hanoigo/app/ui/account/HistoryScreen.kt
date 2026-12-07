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
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.History
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.TripHistory
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.components.EmptyView
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.LoginRequired
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.components.RefreshBox
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.util.dateTime
import com.hanoigo.app.util.minutes
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull

/** Lich su chuyen di da luu (tu trang Chi duong, dung chung voi web) */
@Composable
fun HistoryScreen(nav: NavHostController) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Lịch sử chuyến đi") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            if (!Session.isLoggedIn) {
                LoginRequired("Đăng nhập để xem lịch sử chuyến đi.", onLogin = { nav.navigate(LoginRoute) })
            } else {
                HistoryList()
            }
        }
    }
}

@Composable
private fun HistoryList() {
    val scope = rememberCoroutineScope()
    val trips = rememberLoader { HanoiGoApi.tripHistories() }
    var deleting by remember { mutableStateOf<TripHistory?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    RefreshBox(trips, Modifier.fillMaxSize()) {
        LoadContent(trips) { list ->
            if (list.isEmpty()) {
                EmptyView("Chưa có chuyến đi nào. Lưu lộ trình ở trang Chỉ đường để xem lại tại đây.", Icons.Filled.History)
            } else {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    message?.let { item { Notice(it, NoticeKind.Error) } }
                    items(list, key = { it.tripHistoryId }) { t ->
                        Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                            Row(Modifier.padding(start = 14.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${t.origin} → ${t.destination}", fontWeight = FontWeight.Bold)
                                    Text(summary(t), style = MaterialTheme.typography.bodySmall)
                                    Text(
                                        dateTime(t.startedAt ?: t.createdAt),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                IconButton(onClick = { deleting = t }) { Icon(Icons.Filled.Delete, "Xóa chuyến đi") }
                            }
                        }
                    }
                }
            }
        }
    }
    deleting?.let { t ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Xóa chuyến đi?") },
            text = { Text("Xóa \"${t.origin} → ${t.destination}\" khỏi lịch sử. Không thể hoàn tác.") },
            confirmButton = {
                TextButton(onClick = {
                    deleting = null
                    scope.launch {
                        message = try {
                            HanoiGoApi.deleteTrip(t.tripHistoryId)
                            null
                        } catch (e: Exception) {
                            e.userMessage()
                        }
                        trips.reload(silent = true)
                    }
                }) { Text("Xóa", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Hủy") } },
        )
    }
}

/** routeData do web / app luu: { route, duration, transfers, fare, ... } */
private fun summary(t: TripHistory): String {
    val data = t.routeData as? JsonObject ?: return ""
    val parts = mutableListOf<String>()
    (data["route"] as? JsonPrimitive)?.contentOrNull?.let { parts.add(it) }
    (data["duration"] as? JsonPrimitive)?.doubleOrNull?.let { parts.add(minutes(it)) }
    (data["transfers"] as? JsonPrimitive)?.doubleOrNull?.let { parts.add("${it.toInt()} lần chuyển") }
    return parts.joinToString(" · ")
}
