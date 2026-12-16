@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.account

import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Dns
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.hanoigo.app.BuildConfig
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.User
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.AssistantRoute
import com.hanoigo.app.ui.HistoryRoute
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.OrdersRoute
import com.hanoigo.app.ui.AboutRoute
import com.hanoigo.app.ui.ItineraryRoute
import com.hanoigo.app.ui.RegisterRoute
import com.hanoigo.app.ui.ServerSettingsRoute
import com.hanoigo.app.ui.components.ListRow
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.ThemeDialog
import com.hanoigo.app.ui.components.themeIcon
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.theme.Brand
import com.hanoigo.app.ui.theme.Ochre
import com.hanoigo.app.ui.theme.ThemeSettings
import com.hanoigo.app.util.Validators
import com.hanoigo.app.util.date
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.launch

@Composable
fun AccountScreen(nav: NavHostController) {
    val user by Session.user.collectAsStateWithLifecycle()
    val server by Session.server.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var editing by remember { mutableStateOf(false) }
    var changingPassword by remember { mutableStateOf(false) }
    var loggingOut by remember { mutableStateOf(false) }
    var theming by remember { mutableStateOf(false) }
    val themeMode by ThemeSettings.mode.collectAsStateWithLifecycle()

    // Lam moi ho so (vd. doi ten tren web)
    LaunchedEffect(user?.userId) {
        if (Session.isLoggedIn) runCatching { HanoiGoApi.me() }.getOrNull()?.let { Session.updateUser(it) }
    }

    Scaffold(topBar = { TopAppBar(title = { Text("Tài khoản") }) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val u = user
            if (u == null) {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Bạn chưa đăng nhập", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("Đăng nhập để mua vé, xem vé QR, lưu chuyến đi và hỏi trợ lý AI.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(onClick = { nav.navigate(LoginRoute) }, modifier = Modifier.weight(1f)) { Text("Đăng nhập") }
                            OutlinedButton(onClick = { nav.navigate(RegisterRoute) }, modifier = Modifier.weight(1f)) { Text("Đăng ký") }
                        }
                    }
                }
            } else {
                ProfileCard(u)
                MenuCard {
                    MenuItem(Icons.AutoMirrored.Filled.ReceiptLong, "Đơn hàng của tôi") { nav.navigate(OrdersRoute) }
                    HorizontalDivider()
                    MenuItem(Icons.Filled.History, "Lịch sử chuyến đi") { nav.navigate(HistoryRoute) }
                    HorizontalDivider()
                    MenuItem(Icons.Filled.SmartToy, "Trợ lý AI lập lộ trình") { nav.navigate(AssistantRoute) }
                }
                MenuCard {
                    MenuItem(Icons.Filled.Edit, "Sửa thông tin cá nhân") { editing = true }
                    HorizontalDivider()
                    MenuItem(Icons.Filled.Key, "Đổi mật khẩu") { changingPassword = true }
                }
            }
            MenuCard {
                MenuItem(Icons.Filled.Event, "Kiểm tra lịch trình", "Chấm điểm, tối ưu thứ tự tham quan") { nav.navigate(ItineraryRoute()) }
            }
            MenuCard {
                MenuItem(themeIcon(themeMode), "Giao diện", themeMode.label) { theming = true }
                HorizontalDivider()
                MenuItem(Icons.Filled.Dns, "Máy chủ", server) { nav.navigate(ServerSettingsRoute) }
                HorizontalDivider()
                MenuItem(Icons.Filled.Info, "Giới thiệu HanoiGo", "Phiên bản ${BuildConfig.VERSION_NAME} · nhóm thực hiện") { nav.navigate(AboutRoute) }
            }
            if (u != null) {
                OutlinedButton(
                    onClick = {
                        loggingOut = true
                        scope.launch {
                            // Bao backend (khong cho qua 3 giay neu may chu khong tra loi) roi xoa phien tren may
                            withTimeoutOrNull(3000) { HanoiGoApi.logout() }
                            Session.signOut()
                            loggingOut = false
                        }
                    },
                    enabled = !loggingOut,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (loggingOut) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.AutoMirrored.Filled.Logout, null)
                    }
                    Spacer(Modifier.size(8.dp))
                    Text("Đăng xuất")
                }
            }
        }
    }

    val u = user
    if (editing && u != null) EditProfileDialog(u) { editing = false }
    if (changingPassword) ChangePasswordDialog { changingPassword = false }
    if (theming) ThemeDialog { theming = false }
}

@Composable
private fun ProfileCard(u: User) {
    Card(colors = CardDefaults.cardColors(containerColor = Brand)) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(56.dp).background(Ochre, CircleShape), contentAlignment = Alignment.Center) {
                Text(
                    u.fullName.split(' ').filter { it.isNotBlank() }.takeLast(2).joinToString("") { it.take(1) }.uppercase(),
                    color = Brand,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleLarge,
                )
            }
            Column(Modifier.padding(start = 14.dp)) {
                Text(u.fullName, color = Color.White, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text(u.email, color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.bodySmall)
                u.phone?.let { Text(it, color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.bodySmall) }
                u.createdAt?.let { Text("Thành viên từ ${date(it)}", color = Color.White.copy(alpha = 0.7f), style = MaterialTheme.typography.labelSmall) }
            }
        }
    }
}

@Composable
private fun MenuCard(content: @Composable () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column { content() }
    }
}

@Composable
private fun MenuItem(icon: ImageVector, title: String, subtitle: String? = null, onClick: () -> Unit) {
    ListRow(
        title = title,
        subtitle = subtitle,
        leading = { Icon(icon, null, tint = MaterialTheme.colorScheme.primary) },
        trailing = { Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null) },
        onClick = onClick,
    )
}

@Composable
private fun EditProfileDialog(u: User, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf(u.fullName) }
    var phone by remember { mutableStateOf(u.phone ?: "") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Thông tin cá nhân") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Họ và tên") }, singleLine = true)
                OutlinedTextField(
                    value = phone, onValueChange = { phone = it }, label = { Text("Số điện thoại") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                )
                error?.let { Notice(it, NoticeKind.Error) }
            }
        },
        confirmButton = {
            TextButton(enabled = !busy, onClick = {
                if (name.trim().length < 2) {
                    error = "Họ tên tối thiểu 2 ký tự"
                    return@TextButton
                }
                if (phone.isNotBlank() && !Validators.isVnPhone(phone)) {
                    error = "Số điện thoại không hợp lệ (vd: 0912345678)"
                    return@TextButton
                }
                busy = true
                error = null
                scope.launch {
                    try {
                        Session.updateUser(HanoiGoApi.updateMe(name, Validators.cleanPhone(phone)))
                        onClose()
                    } catch (e: Exception) {
                        error = e.userMessage()
                    } finally {
                        busy = false
                    }
                }
            }) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onClose) { Text("Hủy") } },
    )
}

@Composable
private fun ChangePasswordDialog(onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var done by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Đổi mật khẩu") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (done) {
                    Notice("Đã đổi mật khẩu.", NoticeKind.Success)
                } else {
                    listOf(
                        Triple("Mật khẩu hiện tại", current) { v: String -> current = v },
                        Triple("Mật khẩu mới (tối thiểu 6 ký tự)", next) { v: String -> next = v },
                        Triple("Nhập lại mật khẩu mới", confirm) { v: String -> confirm = v },
                    ).forEach { (label, value, set) ->
                        OutlinedTextField(
                            value = value, onValueChange = set, label = { Text(label) }, singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        )
                    }
                    error?.let { Notice(it, NoticeKind.Error) }
                }
            }
        },
        confirmButton = {
            if (done) {
                TextButton(onClick = onClose) { Text("Đóng") }
            } else {
                TextButton(enabled = !busy, onClick = {
                    when {
                        current.isEmpty() -> error = "Nhập mật khẩu hiện tại"
                        next.length < 6 -> error = "Mật khẩu mới tối thiểu 6 ký tự"
                        next != confirm -> error = "Mật khẩu nhập lại không khớp"
                        next == current -> error = "Mật khẩu mới phải khác mật khẩu hiện tại"
                        else -> {
                            busy = true
                            error = null
                            scope.launch {
                                try {
                                    HanoiGoApi.changePassword(current, next)
                                    done = true
                                } catch (e: Exception) {
                                    error = e.userMessage()
                                } finally {
                                    busy = false
                                }
                            }
                        }
                    }
                }) { Text("Đổi mật khẩu") }
            }
        },
        dismissButton = { if (!done) TextButton(onClick = onClose) { Text("Hủy") } },
    )
}

/** Khoang trong nho (dung chung) */
@Composable
fun Gap(h: Int = 8) = Spacer(Modifier.height(h.dp))
