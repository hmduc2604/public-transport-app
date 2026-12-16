package com.hanoigo.app.ui.components

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.DirectionsBus
import androidx.compose.material.icons.filled.ElectricScooter
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.PedalBike
import androidx.compose.material.icons.filled.Subway
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import coil3.compose.SubcomposeAsyncImage
import com.hanoigo.app.data.ApiClient
import com.hanoigo.app.data.Citation
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.theme.LocalStatusColors
import com.hanoigo.app.ui.theme.ModeColors
import com.hanoigo.app.util.Inline
import com.hanoigo.app.util.lineKind
import com.hanoigo.app.util.parseInline
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/* ======================= Tai du lieu (loading / loi / co du lieu) ======================= */

sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Error(val message: String) : Load<Nothing>
    data class Ok<T>(val value: T) : Load<T>
}

/** Goi API va giu trang thai; reload() de tai lai (vd. bam "Thu lai"), refresh() khi keo xuong de lam moi */
class Loader<T>(private val scope: CoroutineScope, private val block: suspend () -> T) {
    var state by mutableStateOf<Load<T>>(Load.Loading)
        private set

    /** Dang lam moi bang thao tac keo xuong (giu du lieu cu, vong xoay o dau danh sach) */
    var refreshing by mutableStateOf(false)
        private set
    private var job: Job? = null

    val value: T? get() = (state as? Load.Ok<T>)?.value

    /** silent = giu du lieu cu trong luc tai lai (khong hien vong xoay) */
    fun reload(silent: Boolean = false) {
        job?.cancel()
        if (!silent || state !is Load.Ok) state = Load.Loading
        job = scope.launch {
            state = try {
                Load.Ok(block())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (silent && state is Load.Ok) state else Load.Error(e.userMessage())
            }
        }
    }

    /** Keo xuong de lam moi: loi mang thi giu du lieu dang hien */
    fun refresh() {
        job?.cancel()
        refreshing = true
        job = scope.launch {
            try {
                state = Load.Ok(block())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (state !is Load.Ok) state = Load.Error(e.userMessage())
            } finally {
                refreshing = false
            }
        }
    }
}

/** Keo xuong de lam moi (noi dung ben trong phai cuon duoc: LazyColumn, LazyVerticalGrid...) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RefreshBox(loader: Loader<*>, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    PullToRefreshBox(isRefreshing = loader.refreshing, onRefresh = { loader.refresh() }, modifier = modifier, content = content)
}

/** Tao Loader va tai ngay; doi [keys] -> tai lai */
@Composable
fun <T> rememberLoader(vararg keys: Any?, block: suspend () -> T): Loader<T> {
    val scope = rememberCoroutineScope()
    val latest by rememberUpdatedState(block)
    val loader = remember(*keys) { Loader(scope) { latest() } }
    LaunchedEffect(loader) { loader.reload() }
    return loader
}

/** Hien vong xoay / loi + nut thu lai / noi dung */
@Composable
fun <T> LoadContent(loader: Loader<T>, modifier: Modifier = Modifier, content: @Composable (T) -> Unit) {
    when (val s = loader.state) {
        is Load.Loading -> LoadingView(modifier)
        is Load.Error -> ErrorView(s.message, modifier) { loader.reload() }
        is Load.Ok -> content(s.value)
    }
}

@Composable
fun LoadingView(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

@Composable
fun ErrorView(message: String, modifier: Modifier = Modifier, onRetry: (() -> Unit)? = null) {
    Column(
        modifier.fillMaxWidth().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(Icons.Filled.CloudOff, null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(40.dp))
        Text(message, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
        if (onRetry != null) OutlinedButton(onClick = onRetry) { Text("Thử lại") }
    }
}

@Composable
fun EmptyView(text: String, icon: ImageVector? = null, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    Column(
        modifier.fillMaxWidth().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (icon != null) Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(44.dp))
        Text(text, textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant)
        action?.invoke()
    }
}

/** Man hinh can dang nhap */
@Composable
fun LoginRequired(message: String, onLogin: () -> Unit, modifier: Modifier = Modifier) {
    EmptyView(text = message, icon = Icons.Filled.Lock, modifier = modifier.fillMaxSize()) {
        Button(onClick = onLogin) { Text("Đăng nhập") }
    }
}

/** Khung thong bao mau (thanh cong / loi / canh bao / thong tin) */
enum class NoticeKind { Success, Error, Warn, Info }

@Composable
fun Notice(text: String, kind: NoticeKind = NoticeKind.Info, modifier: Modifier = Modifier) {
    val c = LocalStatusColors.current
    val (fg, bg) = when (kind) {
        NoticeKind.Success -> c.success to c.successBg
        NoticeKind.Error -> c.danger to c.dangerBg
        NoticeKind.Warn -> c.warn to c.warnBg
        NoticeKind.Info -> c.info to c.infoBg
    }
    Surface(color = bg, contentColor = fg, shape = MaterialTheme.shapes.small, modifier = modifier.fillMaxWidth()) {
        Text(text, modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp), style = MaterialTheme.typography.bodyMedium)
    }
}

/* ======================= Phuong tien ======================= */

fun modeLabel(mode: String): String = when (mode) {
    "WALK" -> "Đi bộ"
    "BUS" -> "Xe buýt"
    "METRO" -> "Metro"
    "BICYCLE" -> "Xe đạp công cộng"
    "ELECTRIC_VEHICLE" -> "Xe điện"
    else -> mode
}

fun modeShort(mode: String): String = when (mode) {
    "WALK" -> "Đi bộ"
    "BUS" -> "Bus"
    "METRO" -> "Metro"
    "BICYCLE" -> "Xe đạp"
    "ELECTRIC_VEHICLE" -> "Xe điện"
    else -> mode
}

fun modeColor(mode: String): Color = when (mode) {
    "BUS" -> ModeColors.Bus
    "METRO" -> ModeColors.Metro
    "BICYCLE" -> ModeColors.Bicycle
    "ELECTRIC_VEHICLE" -> ModeColors.Electric
    else -> ModeColors.Walk
}

fun modeIcon(mode: String): ImageVector = when (mode) {
    "BUS" -> Icons.Filled.DirectionsBus
    "METRO" -> Icons.Filled.Subway
    "BICYCLE" -> Icons.Filled.PedalBike
    "ELECTRIC_VEHICLE" -> Icons.Filled.ElectricScooter
    else -> Icons.AutoMirrored.Filled.DirectionsWalk
}

/** Nhan phuong tien: nen mau, icon + ten (vd. "Bus 09A") */
@Composable
fun ModeBadge(mode: String, text: String? = null, modifier: Modifier = Modifier) {
    Row(
        modifier
            .clip(RoundedCornerShape(8.dp))
            .background(modeColor(mode))
            .padding(horizontal = 7.dp, vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(modeIcon(mode), null, tint = Color.White, modifier = Modifier.size(15.dp))
        Spacer(Modifier.width(4.dp))
        Text(
            text ?: modeShort(mode),
            color = Color.White,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
        )
    }
}

/** Icon tron theo mau phuong tien */
@Composable
fun ModeDot(mode: String, size: Int = 34) {
    Box(
        Modifier.size(size.dp).clip(CircleShape).background(modeColor(mode)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(modeIcon(mode), null, tint = Color.White, modifier = Modifier.size((size * 0.58f).dp))
    }
}

/* ======================= Trang thai ======================= */

fun statusLabel(status: String): String = when (status) {
    "ACTIVE" -> "Còn hiệu lực"
    "USED" -> "Đã sử dụng"
    "EXPIRED" -> "Hết hạn"
    "CANCELLED" -> "Đã hủy"
    "PENDING" -> "Chờ thanh toán"
    "PAID" -> "Đã thanh toán"
    "SUCCESS" -> "Thành công"
    "FAILED" -> "Thất bại"
    else -> status
}

@Composable
fun StatusPill(status: String, modifier: Modifier = Modifier) {
    val c = LocalStatusColors.current
    val (fg, bg) = when (status) {
        "ACTIVE", "PAID", "SUCCESS" -> c.success to c.successBg
        "PENDING" -> c.warn to c.warnBg
        "CANCELLED", "FAILED" -> c.danger to c.dangerBg
        else -> MaterialTheme.colorScheme.onSurfaceVariant to MaterialTheme.colorScheme.surfaceVariant
    }
    Text(
        statusLabel(status),
        color = fg,
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier.clip(RoundedCornerShape(50)).background(bg).padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

/* ======================= Anh ======================= */

/** Anh tu backend ("/images/...") hoac URL day du; loi / chua co anh -> nen mau + icon */
@Composable
fun NetworkImage(path: String?, contentDescription: String?, modifier: Modifier = Modifier) {
    val url = ApiClient.imageUrl(path)
    val placeholder: @Composable () -> Unit = {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
            Icon(Icons.Filled.Image, null, tint = MaterialTheme.colorScheme.outline)
        }
    }
    if (url == null) {
        Box(modifier) { placeholder() }
        return
    }
    SubcomposeAsyncImage(
        model = url,
        contentDescription = contentDescription,
        contentScale = ContentScale.Crop,
        modifier = modifier,
        loading = { placeholder() },
        error = { placeholder() },
    )
}

/** Anh QR dang "data:image/png;base64,..." do backend tao */
@Composable
fun DataUrlImage(dataUrl: String?, contentDescription: String?, modifier: Modifier = Modifier) {
    val bitmap = remember(dataUrl) {
        dataUrl?.substringAfter("base64,", "")?.takeIf { it.isNotEmpty() }?.let {
            runCatching {
                val bytes = Base64.decode(it, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
            }.getOrNull()
        }
    }
    if (bitmap != null) {
        Image(
            bitmap = bitmap,
            contentDescription = contentDescription,
            modifier = modifier,
            contentScale = ContentScale.Fit,
            filterQuality = FilterQuality.None,
        )
    } else {
        Box(modifier.background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
            Text("Không tải được mã QR", style = MaterialTheme.typography.bodySmall)
        }
    }
}

/* ======================= Dong danh sach ======================= */

/** 1 dong trong danh sach: icon trai, tieu de + mo ta, phan phai (thay ListItem) */
@Composable
fun ListRow(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    bold: Boolean = false,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
) {
    Row(
        modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 16.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (leading != null) {
            Box(Modifier.widthIn(min = 36.dp), contentAlignment = Alignment.Center) { leading() }
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Normal)
            if (!subtitle.isNullOrBlank()) {
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        if (trailing != null) {
            Spacer(Modifier.width(8.dp))
            trailing()
        }
    }
}

/* ======================= Chu ======================= */

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            text,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.weight(1f),
        )
        action?.invoke()
    }
}

/** Dong "nhan: gia tri" */
@Composable
fun InfoRow(label: String, value: String, modifier: Modifier = Modifier, bold: Boolean = false) {
    Row(modifier.fillMaxWidth().padding(vertical = 3.dp)) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(
            value,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Medium,
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(1.4f),
        )
    }
}

/**
 * Van ban tu AI / mo ta: **dam**, *nghieng*, dong "- " / "* " -> gach dau dong, "## " -> tieu de;
 * nhan nguon [K1] -> so nho (thu tu trong [sources]); nhan khong co trong danh sach bi bo.
 */
fun richText(text: String, sources: List<Citation> = emptyList(), citeColor: Color = Color.Unspecified): AnnotatedString = buildAnnotatedString {
    val ids = sources.map { it.id }
    val lines = text.replace("\r", "").lines()
    lines.forEachIndexed { i, rawLine ->
        val (kind, body) = lineKind(rawLine)
        if (kind == "bullet") append("• ")
        var prevCite = false
        parseInline(body, ids).forEach { part ->
            when (part) {
                is Inline.Plain ->
                    if (kind == "heading") withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(part.text) } else append(part.text)
                is Inline.Bold -> withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(part.text) }
                is Inline.Italic -> withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(part.text) }
                is Inline.Cite -> withStyle(
                    SpanStyle(baselineShift = BaselineShift.Superscript, fontSize = 0.72.em, fontWeight = FontWeight.Bold, color = citeColor),
                ) { append(if (prevCite) ",${part.number}" else "${part.number}") }
            }
            prevCite = part is Inline.Cite
        }
        if (i < lines.lastIndex) append('\n')
    }
}

/** "Nguon tham khao" duoi cau tra loi AI (chi cac nguon da trich); nguon la dia diem / bang gia -> bam de mo */
@Composable
fun SourceList(sources: List<Citation>, modifier: Modifier = Modifier, onOpen: ((Citation) -> Unit)? = null) {
    if (sources.isEmpty()) return
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            "Nguồn tham khảo",
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        sources.forEachIndexed { i, s ->
            // Chi nguon co duong dan (trang dia diem, bang gia ve) moi bam duoc
            val open = onOpen?.takeIf { !s.url.isNullOrBlank() }
            Text(
                "${i + 1}. ${s.title}",
                style = MaterialTheme.typography.bodySmall,
                color = if (open != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = if (open != null) Modifier.clickable { open(s) } else Modifier,
            )
        }
    }
}

/** Mot dong text cat bot */
@Composable
fun OneLine(text: String, modifier: Modifier = Modifier, color: Color = MaterialTheme.colorScheme.onSurfaceVariant) {
    Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis, color = color, style = MaterialTheme.typography.bodySmall, modifier = modifier)
}

@Composable
fun VSpace(h: Int) = Spacer(Modifier.height(h.dp))

@Composable
fun HSpace(w: Int) = Spacer(Modifier.width(w.dp))
