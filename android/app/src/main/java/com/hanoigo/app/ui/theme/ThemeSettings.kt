package com.hanoigo.app.ui.theme

import android.app.Activity
import android.app.UiModeManager
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Lua chon giao dien (giong ban web: Sang, Toi, Theo thiet bi) */
enum class ThemeMode(val label: String, val hint: String) {
    SYSTEM("Theo thiết bị", "Tự đổi theo cài đặt sáng / tối của điện thoại"),
    LIGHT("Sáng", "Nền sáng, chữ xanh mực"),
    DARK("Tối", "Nền xanh mực đậm, dịu mắt khi trời tối"),
}

/**
 * Luu lua chon giao dien (SharedPreferences) va bao cho he thong (Android 12+)
 * de man hinh khoi dong (splash) cung dung mau sang / toi da chon.
 */
object ThemeSettings {
    private const val KEY = "theme"
    private lateinit var prefs: SharedPreferences
    private lateinit var appContext: Context

    private val _mode = MutableStateFlow(ThemeMode.SYSTEM)
    val mode: StateFlow<ThemeMode> = _mode.asStateFlow()

    fun init(context: Context) {
        appContext = context.applicationContext
        prefs = context.getSharedPreferences("hanoigo", Context.MODE_PRIVATE)
        _mode.value = prefs.getString(KEY, null)?.let { saved -> ThemeMode.entries.firstOrNull { it.name == saved } } ?: ThemeMode.SYSTEM
    }

    fun set(mode: ThemeMode) {
        if (_mode.value == mode) return
        _mode.value = mode
        prefs.edit().putString(KEY, mode.name).apply()
        // Android 12+: he thong nho che do sang / toi rieng cua app (ap dung ca man hinh khoi dong)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                appContext.getSystemService(UiModeManager::class.java)?.setApplicationNightMode(
                    when (mode) {
                        ThemeMode.SYSTEM -> UiModeManager.MODE_NIGHT_AUTO
                        ThemeMode.LIGHT -> UiModeManager.MODE_NIGHT_NO
                        ThemeMode.DARK -> UiModeManager.MODE_NIGHT_YES
                    },
                )
            }
        }
    }
}

/** Giao dien toi dang bat khong (theo lua chon trong app, "Theo thiet bi" thi doc cai dat he thong) */
@Composable
fun resolveDark(mode: ThemeMode): Boolean = when (mode) {
    ThemeMode.SYSTEM -> isSystemInDarkTheme()
    ThemeMode.LIGHT -> false
    ThemeMode.DARK -> true
}

/**
 * Dung tren man hinh co phan dau nen dam (vd. Trang chu): icon thanh trang thai mau sang
 * trong luc man hinh hien, roi tra lai theo giao dien khi roi man hinh.
 */
@Composable
fun LightStatusBarIcons() {
    val view = LocalView.current
    val dark = LocalDarkTheme.current
    if (view.isInEditMode) return
    DisposableEffect(dark) {
        val window = (view.context as? Activity)?.window
        val controller = window?.let { WindowCompat.getInsetsController(it, view) }
        controller?.isAppearanceLightStatusBars = false
        onDispose { controller?.isAppearanceLightStatusBars = !dark }
    }
}
