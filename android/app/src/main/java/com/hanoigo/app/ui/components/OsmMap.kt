package com.hanoigo.app.ui.components

import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.hanoigo.app.ui.theme.LocalDarkTheme
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import kotlin.math.min

/** Trung tam Ha Noi (Ho Hoan Kiem) */
val HANOI_CENTER = GeoPoint(21.0285, 105.8542)

/** Duong ve tren ban do (1 chang cua lo trinh, 1 tuyen xe...) */
data class MapLine(val points: List<GeoPoint>, val color: Color, val widthDp: Float = 5f, val dashed: Boolean = false)

/** Diem danh dau: cham tron mau (label = so thu tu ve o giua), sizeDp lon hon cho diem di / diem den */
data class MapMarker(val point: GeoPoint, val title: String, val color: Color, val sizeDp: Int = 14, val label: String? = null)

/** MapView osmdroid gan voi vong doi man hinh (dung cho OsmMap va man chon diem tren ban do) */
@Composable
fun rememberOsmMapView(center: GeoPoint = HANOI_CENTER, zoom: Double = 13.0): MapView {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val mapView = remember {
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            isTilesScaledToDpi = true
            minZoomLevel = 9.0
            maxZoomLevel = 19.0
            controller.setZoom(zoom)
            controller.setCenter(center)
        }
    }
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        mapView.onResume()
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView.onPause()
            mapView.onDetach()
        }
    }
    return mapView
}

/** Bat / tat bo loc ban do toi (chi ap dung lai khi doi che do) */
fun MapView.applyDarkTiles(dark: Boolean) {
    if (tag == dark) return
    overlayManager.tilesOverlay.setColorFilter(if (dark) DarkTiles else null)
    tag = dark
    invalidate()
}

/**
 * Ban do OpenStreetMap (osmdroid) - cung nguon ban do voi ban web (Leaflet + OSM).
 * Ve lai lop phu chi khi lines / markers thay doi; tu thu phong vua noi dung.
 */
@Composable
fun OsmMap(
    modifier: Modifier = Modifier,
    lines: List<MapLine> = emptyList(),
    markers: List<MapMarker> = emptyList(),
    center: GeoPoint = HANOI_CENTER,
    zoom: Double = 13.0,
) {
    val dark = LocalDarkTheme.current
    val mapView = rememberOsmMapView(center, zoom)
    // Khoa noi dung da ve: chi ve lai khi du lieu doi (tranh nhay ban do khi man hinh ve lai)
    val drawnKey = remember { intArrayOf(Int.MIN_VALUE) }

    AndroidView(
        factory = { mapView },
        // osmdroid ve tile tran ra ngoai khung -> cat theo dung kich thuoc ban do
        modifier = modifier.clipToBounds(),
        update = { mv ->
            mv.applyDarkTiles(dark)
            val key = (lines.hashCode() * 31 + markers.hashCode()) * 31 + center.hashCode()
            if (key == drawnKey[0]) return@AndroidView
            drawnKey[0] = key

            val density = mv.resources.displayMetrics.density
            mv.overlays.clear()
            lines.filter { it.points.size >= 2 }.forEach { l ->
                mv.overlays.add(Polyline(mv).apply {
                    setPoints(l.points)
                    outlinePaint.color = l.color.toArgb()
                    outlinePaint.strokeWidth = l.widthDp * density
                    outlinePaint.strokeCap = Paint.Cap.ROUND
                    outlinePaint.strokeJoin = Paint.Join.ROUND
                    if (l.dashed) outlinePaint.pathEffect = DashPathEffect(floatArrayOf(4 * density, 7 * density), 0f)
                    infoWindow = null
                })
            }
            markers.forEach { m ->
                mv.overlays.add(Marker(mv).apply {
                    position = m.point
                    title = m.title
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                    icon = DotDrawable(m.color.toArgb(), m.label, (m.sizeDp * density).toInt(), density)
                })
            }
            mv.invalidate()

            val points = lines.flatMap { it.points } + markers.map { it.point }
            val fit = {
                when {
                    points.size >= 2 -> {
                        val box = BoundingBox.fromGeoPointsSafe(points)
                        mv.zoomToBoundingBox(box.increaseByScale(1.25f), false, (24 * density).toInt())
                    }
                    points.size == 1 -> {
                        mv.controller.setZoom(16.0)
                        mv.controller.setCenter(points.first())
                    }
                    else -> {
                        mv.controller.setZoom(zoom)
                        mv.controller.setCenter(center)
                    }
                }
            }
            if (mv.width > 0 && mv.height > 0) fit() else mv.addOnFirstLayoutListener { _, _, _, _, _ -> fit() }
        },
    )
}

fun geo(lat: Double, lng: Double) = GeoPoint(lat, lng)

/** Cham tron vien trang, co the kem so thu tu o giua (diem dung trong lich trinh) */
private class DotDrawable(color: Int, private val label: String?, private val sizePx: Int, density: Float) : Drawable() {
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = android.graphics.Color.WHITE
        style = Paint.Style.STROKE
        strokeWidth = 2.5f * density
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = android.graphics.Color.WHITE
        textAlign = Paint.Align.CENTER
        typeface = Typeface.DEFAULT_BOLD
        textSize = sizePx * 0.5f
    }

    override fun draw(canvas: Canvas) {
        val b = bounds
        val cx = b.exactCenterX()
        val cy = b.exactCenterY()
        val r = min(b.width(), b.height()) / 2f - ring.strokeWidth / 2
        canvas.drawCircle(cx, cy, r, fill)
        canvas.drawCircle(cx, cy, r, ring)
        if (!label.isNullOrEmpty()) canvas.drawText(label, cx, cy - (text.descent() + text.ascent()) / 2, text)
    }

    override fun getIntrinsicWidth() = sizePx
    override fun getIntrinsicHeight() = sizePx

    override fun setAlpha(alpha: Int) {
        fill.alpha = alpha
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        fill.colorFilter = colorFilter
    }

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

/**
 * Ban do toi giong ban web (CSS: invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.86) saturate(0.55)):
 * dao mau roi xoay sac do 180 do de nuoc van xanh, duong van sang; giam do sang / tuong phan / bao hoa cho diu mat.
 */
private val DarkTiles: ColorMatrixColorFilter by lazy {
    val m = ColorMatrix(
        floatArrayOf(
            -1f, 0f, 0f, 0f, 255f,
            0f, -1f, 0f, 0f, 255f,
            0f, 0f, -1f, 0f, 255f,
            0f, 0f, 0f, 1f, 0f,
        ),
    )
    // hue-rotate(180deg): cos = -1, sin = 0
    m.postConcat(
        ColorMatrix(
            floatArrayOf(
                -0.574f, 1.430f, 0.144f, 0f, 0f,
                0.426f, 0.430f, 0.144f, 0f, 0f,
                0.426f, 1.430f, -0.856f, 0f, 0f,
                0f, 0f, 0f, 1f, 0f,
            ),
        ),
    )
    // brightness(0.92)
    m.postConcat(ColorMatrix().apply { setScale(0.92f, 0.92f, 0.92f, 1f) })
    // contrast(0.86): c' = 0.86c + 0.07 (thang 0..255 -> cong 17.85)
    m.postConcat(
        ColorMatrix(
            floatArrayOf(
                0.86f, 0f, 0f, 0f, 17.85f,
                0f, 0.86f, 0f, 0f, 17.85f,
                0f, 0f, 0.86f, 0f, 17.85f,
                0f, 0f, 0f, 1f, 0f,
            ),
        ),
    )
    // saturate(0.55)
    m.postConcat(ColorMatrix().apply { setSaturation(0.55f) })
    ColorMatrixColorFilter(m)
}
