package com.hanoigo.app

import android.app.Application
import android.content.Context
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import com.hanoigo.app.data.ApiClient
import com.hanoigo.app.data.Session
import com.hanoigo.app.ui.theme.ThemeSettings
import org.osmdroid.config.Configuration
import java.io.File

/**
 * Khoi tao 1 lan khi mo app: phien dang nhap, giao dien sang / toi, cau hinh ban do OpenStreetMap (osmdroid),
 * bo tai anh Coil (dung chung OkHttp, co User-Agent rieng).
 */
class HanoiGoApplication : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        Session.init(this)
        ThemeSettings.init(this)
        Configuration.getInstance().apply {
            load(this@HanoiGoApplication, getSharedPreferences("osmdroid", Context.MODE_PRIVATE))
            // Chinh sach su dung tile OSM yeu cau User-Agent rieng cua ung dung
            userAgentValue = "HanoiGo-Android/${BuildConfig.VERSION_NAME}"
            osmdroidBasePath = File(cacheDir, "osmdroid")
            osmdroidTileCache = File(cacheDir, "osmdroid/tiles")
        }
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader =
        ImageLoader.Builder(context)
            .components { add(OkHttpNetworkFetcherFactory(callFactory = { ApiClient.imageClient })) }
            .crossfade(true)
            .build()
}
