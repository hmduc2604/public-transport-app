@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.auth

import androidx.activity.compose.BackHandler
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
import androidx.compose.material.icons.filled.MarkEmailRead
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
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.AuthResponse
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.VerificationInfo
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.HomeRoute
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.util.Validators
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val EMAIL_POLL_MS = 5000L

/**
 * Dang ky 2 buoc (giong ban web):
 *  1. Nhap ho ten, email, SDT, mat khau -> backend gui ma 6 so (SMTP) hoac link xac minh (Firebase) toi email
 *  2. Nhap ma / bam link trong email -> backend tao tai khoan va dang nhap luon
 */
@Composable
fun RegisterScreen(nav: NavHostController) {
    val scope = rememberCoroutineScope()
    var fullName by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var info by remember { mutableStateOf<VerificationInfo?>(null) }
    var code by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var resendLeft by remember { mutableIntStateOf(0) }
    var sentAt by remember { mutableStateOf(0L) }

    val finish: (AuthResponse) -> Unit = { auth ->
        Session.signIn(auth)
        nav.popBackStack(HomeRoute, inclusive = false)
    }

    // Dem nguoc gui lai ma
    LaunchedEffect(sentAt) {
        resendLeft = info?.resendInSeconds ?: 0
        while (resendLeft > 0) {
            delay(1000)
            resendLeft--
        }
    }
    // Firebase: hoi backend moi 5 giay xem nguoi dung da bam link xac minh chua
    LaunchedEffect(info) {
        val current = info ?: return@LaunchedEffect
        if (current.provider != "firebase") return@LaunchedEffect
        while (true) {
            delay(if (current.alreadyVerified) 500 else EMAIL_POLL_MS)
            val r = runCatching { HanoiGoApi.firebaseEmailStatus(current.verificationId) }.getOrNull()
            if (r?.verified == true && r.token != null && r.user != null) {
                finish(AuthResponse(r.token, r.user))
                break
            }
        }
    }

    val sendCode: () -> Unit = send@{
        error = null
        notice = null
        when {
            fullName.isBlank() || email.isBlank() || phone.isBlank() || password.isBlank() -> {
                error = "Vui lòng nhập đủ thông tin"; return@send
            }
            password.length < 6 -> {
                error = "Mật khẩu tối thiểu 6 ký tự"; return@send
            }
            password != confirm -> {
                error = "Mật khẩu nhập lại không khớp"; return@send
            }
            !Validators.isEmail(email) -> {
                error = "Email không hợp lệ (vd: ten@gmail.com)"; return@send
            }
            !Validators.isVnPhone(phone) -> {
                error = "Số điện thoại không hợp lệ (vd: 0912345678)"; return@send
            }
        }
        busy = true
        scope.launch {
            try {
                val r = HanoiGoApi.register(fullName, email, Validators.cleanPhone(phone), password)
                info = r
                code = ""
                sentAt = System.currentTimeMillis()
                if (r.alreadyVerified) notice = "Email này đã được xác minh trước đó, đang tạo tài khoản..."
            } catch (e: Exception) {
                error = e.userMessage()
            } finally {
                busy = false
            }
        }
    }

    // Buoc 2 (nhap ma): nut Back cua he thong quay ve buoc 1 giong nut tren thanh tieu de
    BackHandler(enabled = info != null) { info = null }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(if (info == null) "Đăng ký" else "Xác minh email") },
                navigationIcon = {
                    IconButton(onClick = { if (info != null) info = null else nav.popBackStack() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val current = info
            if (current == null) {
                Text("Tạo tài khoản HanoiGo. Mã / link xác minh được gửi tới email của bạn.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                Field("Họ và tên", fullName, { fullName = it })
                Field("Email", email, { email = it.trim() }, KeyboardType.Email)
                Field("Số điện thoại", phone, { phone = it }, KeyboardType.Phone)
                Field("Mật khẩu (tối thiểu 6 ký tự)", password, { password = it }, KeyboardType.Password, secret = true)
                Field("Nhập lại mật khẩu", confirm, { confirm = it }, KeyboardType.Password, secret = true, last = true)
                error?.let { Notice(it, NoticeKind.Error) }
                Button(onClick = sendCode, enabled = !busy, modifier = Modifier.fillMaxWidth().height(50.dp)) {
                    if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp) else Text("Gửi mã xác minh")
                }
            } else {
                Icon(Icons.Filled.MarkEmailRead, null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(48.dp).align(Alignment.CenterHorizontally))
                if (current.provider == "firebase") {
                    Text("Mở email gửi tới ${current.destination} và bấm vào link xác minh.", fontWeight = FontWeight.SemiBold)
                    Text(
                        "Sau khi bấm link, app tự tạo tài khoản và đăng nhập (kiểm tra mỗi 5 giây). Không thấy email? Xem thư mục Spam / Quảng cáo.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        Text("Đang chờ xác minh...", modifier = Modifier.padding(start = 10.dp))
                    }
                    OutlinedButton(
                        onClick = {
                            busy = true
                            scope.launch {
                                try {
                                    val r = HanoiGoApi.firebaseEmailStatus(current.verificationId)
                                    if (r.verified && r.token != null && r.user != null) finish(AuthResponse(r.token, r.user))
                                    else notice = "Email chưa được xác minh. Hãy mở email và bấm vào link."
                                } catch (e: Exception) {
                                    error = e.userMessage()
                                } finally {
                                    busy = false
                                }
                            }
                        },
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Tôi đã bấm link xác minh") }
                } else {
                    Text("Nhập mã 6 số đã gửi tới ${current.destination}", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(
                        value = code,
                        onValueChange = { v -> code = v.filter { it.isDigit() }.take(6) },
                        label = { Text("Mã xác minh") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
                    )
                    Button(
                        onClick = {
                            busy = true
                            error = null
                            scope.launch {
                                try {
                                    finish(HanoiGoApi.verifyRegistration(current.verificationId, code))
                                } catch (e: Exception) {
                                    error = e.userMessage()
                                    code = ""
                                } finally {
                                    busy = false
                                }
                            }
                        },
                        enabled = !busy && code.length == 6,
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                    ) { Text("Xác minh và tạo tài khoản") }
                }
                notice?.let { Notice(it, NoticeKind.Info) }
                error?.let { Notice(it, NoticeKind.Error) }
                TextButton(
                    enabled = resendLeft == 0 && !busy,
                    onClick = {
                        busy = true
                        error = null
                        scope.launch {
                            try {
                                info = HanoiGoApi.resendCode(current.verificationId)
                                sentAt = System.currentTimeMillis()
                                notice = "Đã gửi lại tới ${current.destination}"
                            } catch (e: Exception) {
                                error = e.userMessage()
                            } finally {
                                busy = false
                            }
                        }
                    },
                ) { Text(if (resendLeft > 0) "Gửi lại sau ${resendLeft}s" else "Gửi lại") }
            }
        }
    }
}

@Composable
private fun Field(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    type: KeyboardType = KeyboardType.Text,
    secret: Boolean = false,
    last: Boolean = false,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
        visualTransformation = if (secret) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = type, imeAction = if (last) ImeAction.Done else ImeAction.Next),
    )
}
