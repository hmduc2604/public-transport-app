@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.BuildConfig
import com.hanoigo.app.data.ApiClient
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import kotlinx.coroutines.launch

/**
 * Dia chi backend:
 *  - May ao Android (emulator): http://10.0.2.2:5000 (10.0.2.2 = may tinh dang chay emulator)
 *  - Dien thoai that cung Wi-Fi: http://<IP may tinh>:5000 (xem bang ipconfig), mo cong 5000 tren tuong lua Windows
 */
@Composable
fun ServerSettingsScreen(nav: NavHostController) {
    val scope = rememberCoroutineScope()
    var url by remember { mutableStateOf(Session.serverUrl) }
    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf<Pair<String, NoticeKind>?>(null) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Máy chủ") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Địa chỉ backend HanoiGo (Node.js, cổng 5000)", fontWeight = FontWeight.Bold)
            OutlinedTextField(
                value = url,
                onValueChange = { url = it.trim() },
                label = { Text("Địa chỉ máy chủ") },
                placeholder = { Text("http://10.0.2.2:5000") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AssistChip(onClick = { url = BuildConfig.DEFAULT_SERVER }, label = { Text("Máy ảo: 10.0.2.2") })
                AssistChip(onClick = { url = "http://192.168." }, label = { Text("Điện thoại thật: IP Wi-Fi") })
            }
            Text(
                "• Máy ảo Android Studio: dùng http://10.0.2.2:5000 (máy ảo hiểu 10.0.2.2 là máy tính đang chạy backend).\n" +
                    "• Điện thoại thật: điện thoại và máy tính cùng mạng Wi-Fi, nhập http://<IP máy tính>:5000 (xem IP bằng lệnh ipconfig) " +
                    "và cho phép cổng 5000 qua Windows Firewall.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            result?.let { (text, kind) -> Notice(text, kind) }
            OutlinedButton(
                onClick = {
                    busy = true
                    result = null
                    scope.launch {
                        result = try {
                            ApiClient.ping(url) to NoticeKind.Success
                        } catch (e: Exception) {
                            e.userMessage() to NoticeKind.Error
                        } finally {
                            busy = false
                        }
                    }
                },
                enabled = !busy && url.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp) else Text("Kiểm tra kết nối")
            }
            Button(
                onClick = {
                    Session.setServer(url)
                    nav.popBackStack()
                },
                enabled = url.isNotBlank(),
                modifier = Modifier.fillMaxWidth().height(50.dp),
            ) { Text("Lưu") }
        }
    }
}
