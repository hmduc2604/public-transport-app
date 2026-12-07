package com.hanoigo.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/* Mau thuong hieu HanoiGo (giong ban web): xanh muc + vang hoang thanh */
val Brand = Color(0xFF13294B)
val BrandDeep = Color(0xFF0B1A33)
val Ochre = Color(0xFFE0A526)
val OchreInk = Color(0xFF8F6407)

/** Mau tung phuong tien (khop MODE_META ben web) */
object ModeColors {
    val Walk = Color(0xFF6B7280)
    val Bus = Color(0xFF1D6FD1)
    val Metro = Color(0xFFD43F3A)
    val Bicycle = Color(0xFF1E9E5A)
    val Electric = Color(0xFF8A4FD6)
}

/** Mau trang thai (thanh cong / canh bao / loi) dung chung 2 che do */
@Immutable
data class StatusColors(
    val success: Color,
    val successBg: Color,
    val warn: Color,
    val warnBg: Color,
    val danger: Color,
    val dangerBg: Color,
    val info: Color,
    val infoBg: Color,
)

private val LightStatus = StatusColors(
    success = Color(0xFF17603F), successBg = Color(0xFFE6F5EC),
    warn = Color(0xFF7A5310), warnBg = Color(0xFFFFF4DC),
    danger = Color(0xFF8E2A1F), dangerBg = Color(0xFFFDECEA),
    info = Color(0xFF164B8C), infoBg = Color(0xFFE8F1FC),
)

private val DarkStatus = StatusColors(
    success = Color(0xFF8FE0B4), successBg = Color(0xFF123A2A),
    warn = Color(0xFFF3D28A), warnBg = Color(0xFF3A2E12),
    danger = Color(0xFFF5A99F), dangerBg = Color(0xFF451E1A),
    info = Color(0xFFA9CBF5), infoBg = Color(0xFF16304F),
)

val LocalStatusColors = staticCompositionLocalOf { LightStatus }

/** true = dang dung giao dien toi (theo lua chon trong app, khong chi theo he thong) */
val LocalDarkTheme = staticCompositionLocalOf { false }

private val LightColors = lightColorScheme(
    primary = Brand,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE6F6),
    onPrimaryContainer = Brand,
    secondary = Ochre,
    onSecondary = Brand,
    secondaryContainer = Color(0xFFFBF1D9),
    onSecondaryContainer = OchreInk,
    tertiary = Color(0xFF1F4F9A),
    background = Color(0xFFF5F5F1),
    onBackground = Color(0xFF1B2331),
    surface = Color.White,
    onSurface = Color(0xFF1B2331),
    surfaceVariant = Color(0xFFF2F1EC),
    onSurfaceVariant = Color(0xFF5D6676),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFFAFAF7),
    surfaceContainer = Color(0xFFF2F1EC),
    surfaceContainerHigh = Color(0xFFECEBE5),
    surfaceContainerHighest = Color(0xFFE8E6DF),
    outline = Color(0xFFCDC8BB),
    outlineVariant = Color(0xFFE3E0D7),
    error = Color(0xFFC0392B),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFF0BE4E),
    onPrimary = BrandDeep,
    primaryContainer = Color(0xFF213F6D),
    onPrimaryContainer = Color(0xFFDCE6F6),
    secondary = Ochre,
    onSecondary = BrandDeep,
    secondaryContainer = Color(0xFF3A2E12),
    onSecondaryContainer = Color(0xFFF3D28A),
    tertiary = Color(0xFFA9CBF5),
    background = Color(0xFF0B1A33),
    onBackground = Color(0xFFE6EAF2),
    surface = Color(0xFF12223F),
    onSurface = Color(0xFFE6EAF2),
    surfaceVariant = Color(0xFF1A2C4D),
    onSurfaceVariant = Color(0xFFA8B3C7),
    surfaceContainerLowest = Color(0xFF0B1A33),
    surfaceContainerLow = Color(0xFF10203B),
    surfaceContainer = Color(0xFF152846),
    surfaceContainerHigh = Color(0xFF1A2F52),
    surfaceContainerHighest = Color(0xFF20375E),
    outline = Color(0xFF3A4E73),
    outlineVariant = Color(0xFF263A5E),
    error = Color(0xFFF5A99F),
)

private val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(24.dp),
)

@Composable
fun HanoiGoTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(
        LocalStatusColors provides if (dark) DarkStatus else LightStatus,
        LocalDarkTheme provides dark,
    ) {
        MaterialTheme(
            colorScheme = if (dark) DarkColors else LightColors,
            shapes = AppShapes,
            content = content,
        )
    }
}
