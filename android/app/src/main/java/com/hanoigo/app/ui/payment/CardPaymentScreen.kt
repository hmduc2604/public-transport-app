@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.payment

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Science
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import com.hanoigo.app.data.ApiException
import com.hanoigo.app.data.Bank
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.PaymentMethods
import com.hanoigo.app.data.PaymentView
import com.hanoigo.app.data.TestCard
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.TicketsRoute
import com.hanoigo.app.ui.components.ListRow
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.ui.theme.Brand
import com.hanoigo.app.ui.theme.BrandDeep
import com.hanoigo.app.util.CardRules
import com.hanoigo.app.util.HANOI_ZONE
import com.hanoigo.app.util.digitsOnly
import com.hanoigo.app.util.money
import com.hanoigo.app.util.toCardHolder
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.YearMonth
import java.util.Locale

/* ---------------- Hien thi so the / ngay het han (luat kiem tra o util/CardRules) ---------------- */

private fun detectBrand(n: String) = CardRules.brand(n)
private fun formatCard(n: String) = CardRules.format(n)
private fun expiryText(d: String) = CardRules.expiryText(d)

/**
 * O nhap chi giu chu so; dau cach / dau "/" chi la hien thi (VisualTransformation) nen con tro
 * luon dung cho khi go hoac xoa giua chung (truoc day dinh dang trong onValueChange lam nhay con tro).
 */
private val CardNumberTransformation = VisualTransformation { text ->
    val raw = text.text
    TransformedText(
        AnnotatedString(CardRules.format(raw)),
        object : OffsetMapping {
            override fun originalToTransformed(offset: Int) = CardRules.toDisplayOffset(raw, offset)
            override fun transformedToOriginal(offset: Int) = CardRules.toRawOffset(raw, offset)
        },
    )
}

private val ExpiryTransformation = VisualTransformation { text ->
    val raw = text.text
    TransformedText(
        AnnotatedString(CardRules.expiryText(raw)),
        object : OffsetMapping {
            override fun originalToTransformed(offset: Int) = CardRules.expiryToDisplayOffset(raw, offset)
            override fun transformedToOriginal(offset: Int) = CardRules.expiryToRawOffset(raw, offset)
        },
    )
}

/** Ten chu the: hien IN HOA khong dau, con o nhap van giu chu goc (cung do dai -> con tro khong lech) */
private val HolderTransformation = VisualTransformation { text ->
    TransformedText(AnnotatedString(CardRules.holderDisplay(text.text)), OffsetMapping.Identity)
}

/** Giao dich the dang cho: OTP (3-D Secure) hoac cho ngan hang xu ly */
data class PendingCard(
    val paymentId: Int,
    val amount: Double,
    val card: String,
    val otpMode: Boolean,
    val otpHint: String?,
    val attemptsLeft: Int,
    val deadline: Long,
    val totalSeconds: Int,
)

data class PaidInfo(val amount: Double, val tickets: Int, val card: String)

class CardPaymentViewModel : ViewModel() {
    var kind by mutableStateOf("INTERNATIONAL")
    var number by mutableStateOf("")
    var holder by mutableStateOf("")
    var expiry by mutableStateOf("")
    var cvv by mutableStateOf("")
    var bank by mutableStateOf<Bank?>(null)
    var showErrors by mutableStateOf(false)
    var serverErrors by mutableStateOf<Map<String, String>>(emptyMap())
    var busy by mutableStateOf(false)
    var message by mutableStateOf<Pair<String, NoticeKind>?>(null)
    var pending by mutableStateOf<PendingCard?>(null)
    var paid by mutableStateOf<PaidInfo?>(null)
    var otp by mutableStateOf("")
    var otpError by mutableStateOf<String?>(null)

    val domestic get() = kind == "DOMESTIC"

    fun errors(): Map<String, String> = CardRules.validate(kind, number, toCardHolder(holder), expiry, cvv, hasBank = bank != null)

    fun switchKind(k: String) {
        kind = k
        number = ""
        expiry = ""
        cvv = ""
        bank = null
        showErrors = false
        serverErrors = emptyMap()
        message = null
    }

    /** Dien nhanh the thu nghiem (giong bang the test tren web) */
    fun fillTest(t: TestCard, banks: List<Bank>) {
        val now = YearMonth.now(HANOI_ZONE)
        kind = t.kind
        number = digitsOnly(t.number)
        holder = "NGUYEN VAN A"
        val year = if (t.kind == "DOMESTIC") now.year - 2 else now.year + 3
        expiry = String.format(Locale.US, "%02d%02d", now.monthValue, year % 100)
        cvv = if (t.kind == "DOMESTIC") "" else if (detectBrand(number) == "AMEX") "1234" else "123"
        bank = if (t.kind == "DOMESTIC") banks.firstOrNull { it.bin == "970436" } ?: banks.firstOrNull() else null
        showErrors = false
        serverErrors = emptyMap()
        message = null
    }

    fun submit(orderId: Int) {
        showErrors = true
        if (errors().isNotEmpty() || busy) return
        busy = true
        message = null
        viewModelScope.launch {
            try {
                val r = HanoiGoApi.payByCard(
                    orderId = orderId,
                    cardKind = kind,
                    cardNumber = number,
                    cardHolder = toCardHolder(holder).trim(),
                    expiry = expiryText(expiry),
                    cvv = if (domestic) null else cvv,
                    bankBin = if (domestic) bank?.bin else null,
                )
                val card = "${r.cardBrand ?: "Thẻ"} •••• ${r.cardLast4 ?: number.takeLast(4)}"
                when (r.status) {
                    "SUCCESS" -> paid = PaidInfo(r.amount, r.ticketIds.size, card)
                    "PENDING" -> {
                        val secs = (r.secondsLeft ?: 60.0).toInt().coerceAtLeast(5)
                        otp = ""
                        otpError = null
                        pending = PendingCard(
                            paymentId = r.paymentId,
                            amount = r.amount,
                            card = card,
                            otpMode = r.nextAction == "OTP",
                            otpHint = r.otpHint,
                            attemptsLeft = r.otpAttemptsLeft ?: 3,
                            deadline = System.currentTimeMillis() + secs * 1000L,
                            totalSeconds = secs,
                        )
                    }
                    else -> message = (r.message ?: "Giao dịch bị từ chối") to NoticeKind.Error
                }
            } catch (e: Exception) {
                if (e is ApiException && e.details.isNotEmpty()) serverErrors = e.details
                message = (if (e is ApiException && e.details.isNotEmpty()) e.message.orEmpty() else e.userMessage()) to NoticeKind.Error
            } finally {
                busy = false
            }
        }
    }

    /** Giao dich ket thuc: thanh cong -> man hinh thanh cong; that bai -> quay lai form, hien ly do */
    fun finish(v: PaymentView, fallback: String? = null) {
        val p = pending ?: return
        when (v.status) {
            "SUCCESS" -> {
                pending = null
                paid = PaidInfo(v.amount, v.ticketIds.size, p.card)
            }
            "PENDING" -> Unit
            else -> {
                pending = null
                message = (v.note ?: fallback ?: when (v.status) {
                    "EXPIRED" -> "Hết thời gian xác thực, giao dịch đã hủy. Bạn chưa bị trừ tiền."
                    "CANCELLED" -> "Giao dịch đã hủy."
                    else -> "Ngân hàng từ chối giao dịch."
                }) to NoticeKind.Error
            }
        }
    }

    fun verifyOtp() {
        val p = pending ?: return
        if (!Regex("^\\d{6}$").matches(otp)) {
            otpError = "Mã OTP gồm 6 chữ số"
            return
        }
        busy = true
        otpError = null
        viewModelScope.launch {
            try {
                val r = HanoiGoApi.verifyOtp(p.paymentId, otp)
                if (r.status == "PENDING") {
                    pending = p.copy(attemptsLeft = r.otpAttemptsLeft ?: (p.attemptsLeft - 1))
                    otpError = r.message ?: "Mã OTP không đúng"
                    otp = ""
                } else {
                    finish(r, r.message)
                }
            } catch (e: Exception) {
                otpError = e.userMessage()
            } finally {
                busy = false
            }
        }
    }

    fun cancel() {
        val p = pending ?: return
        busy = true
        viewModelScope.launch {
            try {
                finish(HanoiGoApi.cancelPayment(p.paymentId), "Bạn đã hủy giao dịch.")
            } catch (e: Exception) {
                otpError = e.userMessage()
            } finally {
                busy = false
            }
        }
    }

    /** Hoi trang thai: cho xu ly -> moi 3 giay; OTP -> khi het gio */
    suspend fun poll() {
        val p = pending ?: return
        runCatching { HanoiGoApi.payment(p.paymentId) }.getOrNull()?.let { finish(it) }
    }
}

@Composable
fun CardPaymentScreen(nav: NavHostController, orderId: Int) {
    val vm: CardPaymentViewModel = viewModel { CardPaymentViewModel() }
    val data = rememberLoader(orderId) { HanoiGoApi.order(orderId) to HanoiGoApi.paymentMethods() }
    var askCancel by remember { mutableStateOf(false) }
    // Dang cho OTP / ngan hang xu ly: nut Back cua he thong hoi truoc khi huy giao dich (khong bo do giao dich treo)
    BackHandler(enabled = vm.pending != null) { askCancel = true }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Thanh toán bằng thẻ") },
                navigationIcon = {
                    IconButton(onClick = { if (vm.pending != null) askCancel = true else nav.popBackStack() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại")
                    }
                },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize().imePadding()) {
            LoadContent(data) { (order, methods) ->
                val paid = vm.paid
                val pending = vm.pending
                when {
                    paid != null -> PaymentSuccess(paid.amount, paid.tickets, "Đã thanh toán bằng ${paid.card}") { nav.openTab(TicketsRoute) }
                    order.status != "PENDING" -> Column(Modifier.padding(16.dp)) {
                        Notice("Đơn #${order.orderId} không còn chờ thanh toán.", NoticeKind.Info)
                    }
                    pending != null -> PendingStep(vm, pending)
                    else -> CardForm(vm, order.orderId, order.totalAmount, methods)
                }
            }
        }
    }
    if (askCancel) {
        AlertDialog(
            onDismissRequest = { askCancel = false },
            title = { Text("Hủy giao dịch?") },
            text = { Text("Giao dịch đang chờ xác thực. Hủy thì bạn chưa bị trừ tiền và có thể thanh toán lại.") },
            confirmButton = {
                TextButton(onClick = {
                    askCancel = false
                    vm.cancel()
                }) { Text("Hủy giao dịch") }
            },
            dismissButton = { TextButton(onClick = { askCancel = false }) { Text("Tiếp tục") } },
        )
    }
}

@Composable
private fun CardForm(vm: CardPaymentViewModel, orderId: Int, amount: Double, methods: PaymentMethods) {
    val errors = if (vm.showErrors) vm.errors() else emptyMap()
    fun err(k: String) = errors[k] ?: vm.serverErrors[k]
    var pickBank by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // The minh hoa
        Box(
            Modifier
                .fillMaxWidth()
                .height(170.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(Brush.linearGradient(listOf(BrandDeep, Brand, Color(0xFF2E5B9A))))
                .padding(18.dp),
        ) {
            Text(
                if (vm.domestic) (vm.bank?.name ?: "Thẻ ATM nội địa") else (detectBrand(vm.number).ifBlank { "Thẻ quốc tế" }),
                color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.TopStart),
            )
            Text(
                formatCard(vm.number).ifBlank { if (vm.domestic) "9704 •••• •••• ••••" else "•••• •••• •••• ••••" },
                color = Color.White, fontFamily = FontFamily.Monospace, fontSize = 20.sp,
                modifier = Modifier.align(Alignment.CenterStart),
            )
            Text(toCardHolder(vm.holder).trim().ifBlank { "TÊN CHỦ THẺ" }, color = Color.White.copy(alpha = 0.9f), modifier = Modifier.align(Alignment.BottomStart))
            Text(expiryText(vm.expiry).ifBlank { "MM/YY" }, color = Color.White.copy(alpha = 0.9f), modifier = Modifier.align(Alignment.BottomEnd))
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !vm.domestic, onClick = { vm.switchKind("INTERNATIONAL") }, label = { Text("Thẻ quốc tế") })
            FilterChip(selected = vm.domestic, onClick = { vm.switchKind("DOMESTIC") }, label = { Text("ATM nội địa (NAPAS)") })
        }

        if (vm.domestic) {
            OutlinedTextField(
                value = vm.bank?.name ?: "",
                onValueChange = {},
                readOnly = true,
                label = { Text("Ngân hàng phát hành") },
                trailingIcon = { Icon(Icons.Filled.ArrowDropDown, null) },
                isError = err("bankBin") != null,
                supportingText = err("bankBin")?.let { { Text(it) } },
                modifier = Modifier.fillMaxWidth().clickable { pickBank = true },
                enabled = false,
            )
            TextButton(onClick = { pickBank = true }) { Text(if (vm.bank == null) "Chọn ngân hàng" else "Đổi ngân hàng") }
        }
        OutlinedTextField(
            value = vm.number,
            onValueChange = { v ->
                val digits = digitsOnly(v)
                vm.number = digits.take(CardRules.maxLength(digits))
            },
            visualTransformation = CardNumberTransformation,
            label = { Text("Số thẻ") },
            isError = err("cardNumber") != null,
            supportingText = err("cardNumber")?.let { { Text(it) } },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        )
        OutlinedTextField(
            value = vm.holder,
            onValueChange = { vm.holder = CardRules.holderInput(it) },
            visualTransformation = HolderTransformation,
            label = { Text("Tên chủ thẻ (không dấu)") },
            isError = err("cardHolder") != null,
            supportingText = err("cardHolder")?.let { { Text(it) } },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Characters,
                autoCorrectEnabled = false,
                keyboardType = KeyboardType.Text,
                imeAction = ImeAction.Next,
            ),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(
                value = vm.expiry,
                onValueChange = { vm.expiry = digitsOnly(it).take(4) },
                visualTransformation = ExpiryTransformation,
                label = { Text(if (vm.domestic) "Ngày phát hành (MM/YY)" else "Hết hạn (MM/YY)") },
                isError = err("expiry") != null,
                supportingText = err("expiry")?.let { { Text(it) } },
                singleLine = true,
                modifier = Modifier.weight(1f),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
            if (!vm.domestic) {
                OutlinedTextField(
                    value = vm.cvv,
                    onValueChange = { vm.cvv = digitsOnly(it).take(4) },
                    label = { Text("CVV") },
                    isError = err("cvv") != null,
                    supportingText = err("cvv")?.let { { Text(it) } },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.weight(0.7f),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                )
            }
        }
        vm.message?.let { (text, kind) -> Notice(text, kind) }
        Button(onClick = { vm.submit(orderId) }, enabled = !vm.busy, modifier = Modifier.fillMaxWidth().height(52.dp)) {
            if (vm.busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
            else {
                Icon(Icons.Filled.Lock, null, modifier = Modifier.size(18.dp))
                Text("  Thanh toán ${money(amount)}")
            }
        }
        Text(
            "HanoiGo không lưu số thẻ và CVV, chỉ lưu hãng thẻ và 4 số cuối.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        val sandbox = methods.sandbox
        if (sandbox != null && sandbox.enabled && sandbox.testCards.isNotEmpty()) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Science, null, tint = MaterialTheme.colorScheme.secondary)
                        Text("Thẻ thử nghiệm (chế độ sandbox)", fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 8.dp))
                    }
                    sandbox.otp?.let { Text("Mã OTP thử nghiệm: $it", style = MaterialTheme.typography.bodySmall) }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        sandbox.testCards.forEach { t ->
                            AssistChip(onClick = { vm.fillTest(t, methods.banks) }, label = { Text(t.label.ifBlank { t.number }) })
                        }
                    }
                }
            }
        }
    }

    if (pickBank) {
        AlertDialog(
            onDismissRequest = { pickBank = false },
            confirmButton = { TextButton(onClick = { pickBank = false }) { Text("Đóng") } },
            title = { Text("Ngân hàng phát hành") },
            text = {
                LazyColumn(Modifier.height(380.dp)) {
                    items(methods.banks, key = { it.bin }) { b ->
                        ListRow(
                            title = b.name,
                            subtitle = b.code ?: b.bin,
                            onClick = {
                                vm.bank = b
                                pickBank = false
                            },
                        )
                    }
                }
            },
        )
    }
}

@Composable
private fun PendingStep(vm: CardPaymentViewModel, p: PendingCard) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val left = ((p.deadline - now) / 1000).toInt().coerceAtLeast(0)

    // Dong ho dem nguoc + hoi trang thai giao dich
    LaunchedEffect(p.paymentId) {
        var tick = 0
        while (vm.pending?.paymentId == p.paymentId) {
            delay(1000)
            now = System.currentTimeMillis()
            tick++
            val secondsLeft = ((p.deadline - now) / 1000).toInt()
            if ((!p.otpMode && tick % 3 == 0) || secondsLeft <= 0 && tick % 3 == 0) vm.poll()
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (!p.otpMode) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(Modifier.size(32.dp))
                Text("Ngân hàng đang xử lý giao dịch", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 12.dp))
            }
            Text("${p.card} · ${money(p.amount)}. Vé chỉ phát hành khi ngân hàng xác nhận, vui lòng không thoát màn hình.")
            LinearProgressIndicator(
                progress = { (1f - left.toFloat() / p.totalSeconds.coerceAtLeast(1)).coerceIn(0f, 1f) },
                modifier = Modifier.fillMaxWidth(),
            )
            Text(
                if (left > 0) "Dự kiến có kết quả sau $left giây" else "Đang lấy kết quả...",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Text("Xác thực giao dịch (3-D Secure)", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text("Ngân hàng đã gửi mã OTP tới số điện thoại đăng ký thẻ ${p.card}. Số tiền: ${money(p.amount)}.")
            p.otpHint?.let { Notice(it, NoticeKind.Info) }
            OutlinedTextField(
                value = vm.otp,
                onValueChange = { vm.otp = digitsOnly(it).take(6) },
                label = { Text("Mã OTP (6 số)") },
                singleLine = true,
                isError = vm.otpError != null,
                supportingText = vm.otpError?.let { { Text(it) } },
                modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            )
            Text(
                "Còn ${p.attemptsLeft} lần nhập · hết hạn sau ${left / 60}:${String.format("%02d", left % 60)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Button(onClick = { vm.verifyOtp() }, enabled = !vm.busy && left > 0, modifier = Modifier.fillMaxWidth().height(50.dp)) {
                if (vm.busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp) else Text("Xác nhận")
            }
        }
        OutlinedButton(onClick = { vm.cancel() }, enabled = !vm.busy, modifier = Modifier.fillMaxWidth()) { Text("Hủy giao dịch") }
    }
}
