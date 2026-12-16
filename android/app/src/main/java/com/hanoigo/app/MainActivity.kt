package com.hanoigo.app

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hanoigo.app.ui.HanoiGoApp
import com.hanoigo.app.ui.theme.HanoiGoTheme
import com.hanoigo.app.ui.theme.ThemeSettings
import com.hanoigo.app.ui.theme.resolveDark

/** Activity duy nhat: toan bo giao dien la Jetpack Compose (ui/AppNav.kt) */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val mode by ThemeSettings.mode.collectAsStateWithLifecycle()
            val dark = resolveDark(mode)
            // Mau icon thanh trang thai / thanh dieu huong theo giao dien da chon (khong chi theo he thong)
            DisposableEffect(dark) {
                enableEdgeToEdge(
                    statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark },
                    navigationBarStyle = SystemBarStyle.auto(LIGHT_SCRIM, DARK_SCRIM) { dark },
                )
                onDispose {}
            }
            HanoiGoTheme(dark = dark) {
                HanoiGoApp()
            }
        }
    }

    private companion object {
        /** Lop phu thanh dieu huong 3 nut (giong mac dinh cua Android) */
        val LIGHT_SCRIM = Color.argb(0xe6, 0xFF, 0xFF, 0xFF)
        val DARK_SCRIM = Color.argb(0x80, 0x1b, 0x1b, 0x1b)
    }
}
