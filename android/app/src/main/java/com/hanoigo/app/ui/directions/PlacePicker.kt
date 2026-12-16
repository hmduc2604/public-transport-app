@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.directions

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Museum
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.hanoigo.app.data.AddressResult
import com.hanoigo.app.data.Attraction
import com.hanoigo.app.data.Catalog
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Station
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.components.HANOI_CENTER
import com.hanoigo.app.ui.components.ListRow
import com.hanoigo.app.ui.components.Load
import com.hanoigo.app.ui.components.ModeDot
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.applyDarkTiles
import com.hanoigo.app.ui.components.modeLabel
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.components.rememberOsmMapView
import com.hanoigo.app.ui.theme.LocalDarkTheme
import com.hanoigo.app.util.DeviceLocation
import com.hanoigo.app.util.PlaceRef
import com.hanoigo.app.util.geoRef
import com.hanoigo.app.util.parsePlaceRef
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.osmdroid.events.DelayedMapListener
import org.osmdroid.events.MapListener
import org.osmdroid.events.ScrollEvent
import org.osmdroid.events.ZoomEvent
import org.osmdroid.util.GeoPoint
import java.util.Locale

/**
 * Diem da chon: input = tham so gui len /routing/search;
 * ref = tham chieu cho /itinerary/check ("attraction:ID", "station:ID", "geo:lat,lng|Ten").
 */
data class PlaceChoice(
    val label: String,
    val detail: String,
    val input: JsonObject,
    val lat: Double? = null,
    val lng: Double? = null,
    val ref: String = "",
)

fun attractionChoice(a: Attraction) = PlaceChoice(
    a.name, a.category ?: "Địa điểm tham quan",
    buildJsonObject { put("attractionId", a.attractionId) }, a.latitude, a.longitude, "attraction:${a.attractionId}",
)

fun attractionChoice(id: Int, name: String, lat: Double? = null, lng: Double? = null) = PlaceChoice(
    name, "Địa điểm tham quan", buildJsonObject { put("attractionId", id) }, lat, lng, "attraction:$id",
)

fun stationChoice(s: Station) = PlaceChoice(
    s.stationName, "${modeLabel(s.mode)} · ${s.stationCode}",
    buildJsonObject { put("stationId", s.stationId) }, s.latitude, s.longitude, "station:${s.stationId}",
)

fun stationChoice(id: Int, name: String, lat: Double? = null, lng: Double? = null) = PlaceChoice(
    name, "Trạm / ga", buildJsonObject { put("stationId", id) }, lat, lng, "station:$id",
)

/** Diem theo toa do (dia chi, diem tren ban do, vi tri hien tai) */
fun pointChoice(lat: Double, lng: Double, label: String, detail: String) = PlaceChoice(
    label, detail,
    buildJsonObject {
        put("latitude", lat)
        put("longitude", lng)
        put("name", label)
    },
    lat, lng, geoRef(lat, lng, label),
)

fun addressChoice(r: AddressResult) = pointChoice(r.latitude, r.longitude, r.name, r.detail.ifBlank { "Địa chỉ" })

fun locationChoice(lat: Double, lng: Double, label: String = "Vị trí của tôi", detail: String = "Vị trí hiện tại") =
    pointChoice(lat, lng, label, detail)

/** "attraction:11" / "station:5" / "geo:21.03,105.85|Ten" -> diem (dung cho tro ly AI, lich trinh) */
fun choiceFromRef(ref: String?, name: String, lat: Double? = null, lng: Double? = null): PlaceChoice? {
    val r = parsePlaceRef(ref)
    return when {
        r is PlaceRef.Attraction -> attractionChoice(r.id, name, lat, lng)
        r is PlaceRef.Station -> stationChoice(r.id, name, lat, lng)
        r is PlaceRef.Geo -> pointChoice(r.lat, r.lng, r.name ?: name, "Điểm theo tọa độ")
        lat != null && lng != null -> pointChoice(lat, lng, name, "Điểm theo tọa độ")
        else -> null
    }
}

/**
 * Chon diem: vi tri hien tai, dia diem tham quan, tram / ga (loc ngay khi go, khong dau),
 * dia chi so nha (goi y tu chi muc OpenStreetMap cua backend) hoac cham 1 diem tren ban do.
 */
@Composable
fun PlacePickerDialog(title: String, onDismiss: () -> Unit, onPick: (PlaceChoice) -> Unit) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        var onMap by remember { mutableStateOf(false) }
        if (onMap) {
            MapPickContent(title, onBack = { onMap = false }, onPick = onPick)
        } else {
            PlacePickerContent(title, onDismiss, onPick, onOpenMap = { onMap = true })
        }
    }
}

@Composable
private fun PlacePickerContent(title: String, onDismiss: () -> Unit, onPick: (PlaceChoice) -> Unit, onOpenMap: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var query by remember { mutableStateOf("") }
    var addresses by remember { mutableStateOf<List<AddressResult>>(emptyList()) }
    var searching by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var locating by remember { mutableStateOf(false) }
    val catalog = rememberLoader { Catalog.attractions() to Catalog.stations() }

    val useLocation: () -> Unit = {
        locating = true
        message = null
        scope.launch {
            val loc = DeviceLocation.current(context)
            locating = false
            when {
                loc == null -> message = "Không lấy được vị trí. Hãy bật định vị (GPS) rồi thử lại."
                !DeviceLocation.inHanoi(loc.latitude, loc.longitude) ->
                    message = "Vị trí hiện tại nằm ngoài Hà Nội (máy ảo mặc định ở Mỹ). Hãy chọn điểm khác hoặc đặt vị trí giả lập trong Extended controls."
                else -> onPick(locationChoice(loc.latitude, loc.longitude))
            }
        }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        if (granted.values.any { it }) useLocation() else message = "Bạn chưa cho phép HanoiGo dùng vị trí. Có thể chọn điểm trên bản đồ thay thế."
    }

    // Goi y dia chi (so nha) khi dang go - doi 350ms sau phim cuoi
    LaunchedEffect(query) {
        val q = query.trim()
        if (q.length < 3) {
            addresses = emptyList()
            return@LaunchedEffect
        }
        delay(350)
        addresses = runCatching { HanoiGoApi.geocodeSuggest(q) }.getOrDefault(emptyList()).take(5)
    }

    val searchAddress: () -> Unit = {
        val q = query.trim()
        if (q.length >= 3) {
            searching = true
            message = null
            scope.launch {
                try {
                    val r = HanoiGoApi.geocodeSearch(q)
                    addresses = r.take(8)
                    if (r.isEmpty()) message = "Không tìm thấy địa chỉ \"$q\" ở Hà Nội. Thử chọn trên bản đồ."
                } catch (e: Exception) {
                    message = e.userMessage()
                } finally {
                    searching = false
                }
            }
        }
    }

    Scaffold(
        modifier = Modifier.fillMaxSize().imePadding(),
        topBar = {
            TopAppBar(
                title = { Text(title) },
                navigationIcon = { IconButton(onClick = onDismiss) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                placeholder = { Text("Tên địa điểm, trạm, số nhà (vd: 20 Thụy Khuê)") },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                trailingIcon = {
                    if (query.isNotEmpty()) IconButton(onClick = { query = "" }) { Icon(Icons.Filled.Close, "Xóa") }
                },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { searchAddress() }),
            )
            message?.let {
                Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
            }
            LazyColumn(Modifier.fillMaxSize()) {
                item {
                    ListRow(
                        title = "Vị trí của tôi",
                        subtitle = "Dùng GPS của điện thoại",
                        bold = true,
                        leading = {
                            if (locating) CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
                            else Icon(Icons.Filled.MyLocation, null, tint = MaterialTheme.colorScheme.primary)
                        },
                        onClick = {
                            if (!locating) {
                                if (DeviceLocation.hasPermission(context)) useLocation() else permission.launch(DeviceLocation.PERMISSIONS)
                            }
                        },
                    )
                    HorizontalDivider()
                    ListRow(
                        title = "Chọn trên bản đồ",
                        subtitle = "Kéo bản đồ để đặt ghim vào đúng chỗ",
                        bold = true,
                        leading = { Icon(Icons.Filled.Map, null, tint = MaterialTheme.colorScheme.primary) },
                        onClick = onOpenMap,
                    )
                    HorizontalDivider()
                }
                val data = catalog.value
                if (catalog.state is Load.Loading) item { Box(Modifier.fillMaxWidth().padding(24.dp)) { CircularProgressIndicator() } }
                if (catalog.state is Load.Error) {
                    item {
                        Text(
                            (catalog.state as Load.Error).message,
                            color = MaterialTheme.colorScheme.error,
                            modifier = Modifier.padding(16.dp),
                        )
                    }
                }
                if (data != null) {
                    val (attractions, stations) = data
                    val foundAttractions = Catalog.filter(attractions, query, if (query.isBlank()) 8 else 5) { it.name }
                    val foundStations = if (query.isBlank()) emptyList() else Catalog.filter(stations, query, 8) { "${it.stationName} ${it.stationCode}" }
                    if (foundAttractions.isNotEmpty()) {
                        item { SectionTitle(if (query.isBlank()) "Địa điểm phổ biến" else "Địa điểm tham quan", Modifier.padding(start = 16.dp, top = 12.dp, end = 16.dp)) }
                        items(foundAttractions, key = { "a${it.attractionId}" }) { a ->
                            ListRow(
                                title = a.name,
                                subtitle = listOfNotNull(a.category, a.address).joinToString(" · "),
                                leading = { Icon(Icons.Filled.Museum, null, tint = MaterialTheme.colorScheme.secondary) },
                                onClick = { onPick(attractionChoice(a)) },
                            )
                        }
                    }
                    if (foundStations.isNotEmpty()) {
                        item { SectionTitle("Trạm / ga", Modifier.padding(start = 16.dp, top = 12.dp, end = 16.dp)) }
                        items(foundStations, key = { "s${it.stationId}" }) { s ->
                            ListRow(
                                title = s.stationName,
                                subtitle = "${modeLabel(s.mode)} · ${s.stationCode}",
                                leading = { ModeDot(s.mode, 28) },
                                onClick = { onPick(stationChoice(s)) },
                            )
                        }
                    }
                }
                if (addresses.isNotEmpty()) {
                    item { SectionTitle("Địa chỉ", Modifier.padding(start = 16.dp, top = 12.dp, end = 16.dp)) }
                    items(addresses, key = { "g${it.latitude},${it.longitude},${it.name}" }) { r ->
                        ListRow(
                            title = r.name,
                            subtitle = listOfNotNull(r.detail.ifBlank { null }, r.note).joinToString(" · "),
                            leading = { Icon(Icons.Filled.Home, null, tint = MaterialTheme.colorScheme.tertiary) },
                            onClick = { onPick(addressChoice(r)) },
                        )
                    }
                }
                if (query.trim().length >= 3) {
                    item {
                        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.Center) {
                            if (searching) CircularProgressIndicator(Modifier.size(24.dp))
                            else TextButton(onClick = searchAddress) { Text("Tìm địa chỉ \"${query.trim()}\" trên bản đồ") }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Chon diem tren ban do: keo ban do de ghim o giua chi dung cho can chon (de bam tren dien thoai hon cham tung diem).
 * Dung yen ~0,5 giay -> hoi backend dia chi gan nhat (OpenStreetMap), giong cham ban do tren web.
 */
@Composable
private fun MapPickContent(title: String, onBack: () -> Unit, onPick: (PlaceChoice) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val dark = LocalDarkTheme.current
    val mapView = rememberOsmMapView(HANOI_CENTER, 15.0)
    var center by remember { mutableStateOf(HANOI_CENTER) }
    var address by remember { mutableStateOf<AddressResult?>(null) }
    var looking by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    DisposableEffect(mapView) {
        val listener = DelayedMapListener(object : MapListener {
            override fun onScroll(event: ScrollEvent?): Boolean {
                center = GeoPoint(mapView.mapCenter.latitude, mapView.mapCenter.longitude)
                return false
            }

            override fun onZoom(event: ZoomEvent?): Boolean {
                center = GeoPoint(mapView.mapCenter.latitude, mapView.mapCenter.longitude)
                return false
            }
        }, 300)
        mapView.addMapListener(listener)
        onDispose { mapView.removeMapListener(listener) }
    }
    val inArea = DeviceLocation.inHanoi(center.latitude, center.longitude)
    // Dia chi gan ghim nhat (doi ban do dung yen)
    LaunchedEffect(center) {
        address = null
        looking = inArea
        if (!inArea) return@LaunchedEffect
        delay(450)
        address = runCatching { HanoiGoApi.geocodeReverse(center.latitude, center.longitude) }.getOrNull()
        looking = false
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        if (!granted.values.any { it }) message = "Bạn chưa cho phép HanoiGo dùng vị trí."
    }

    BackHandler(onBack = onBack)
    Scaffold(
        modifier = Modifier.fillMaxSize(),
        topBar = {
            TopAppBar(
                title = { Text(title) },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại danh sách") } },
                actions = {
                    IconButton(onClick = {
                        if (!DeviceLocation.hasPermission(context)) {
                            permission.launch(DeviceLocation.PERMISSIONS)
                        } else {
                            scope.launch {
                                val loc = DeviceLocation.current(context)
                                if (loc != null && DeviceLocation.inHanoi(loc.latitude, loc.longitude)) {
                                    mapView.controller.animateTo(GeoPoint(loc.latitude, loc.longitude))
                                } else {
                                    message = "Không lấy được vị trí ở Hà Nội."
                                }
                            }
                        }
                    }) { Icon(Icons.Filled.MyLocation, "Về vị trí của tôi") }
                },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            AndroidView(
                factory = { mapView },
                modifier = Modifier.fillMaxSize().clipToBounds(),
                update = { it.applyDarkTiles(dark) },
            )
            // Ghim co dinh o giua: dau nhon cua ghim cham dung tam ban do
            Icon(
                Icons.Filled.Place,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.error,
                modifier = Modifier.align(Alignment.Center).size(48.dp).offset(y = (-22).dp),
            )
            Card(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(12.dp),
                elevation = CardDefaults.cardElevation(6.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val name = address?.name
                    Text(
                        when {
                            !inArea -> "Điểm này nằm ngoài khu vực Hà Nội mà HanoiGo hỗ trợ"
                            name != null -> "Gần $name"
                            looking -> "Đang tìm địa chỉ..."
                            else -> "Điểm đã chọn"
                        },
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        address?.detail?.ifBlank { null } ?: String.format(Locale.US, "%.5f, %.5f", center.latitude, center.longitude),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    message?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                    Button(
                        onClick = {
                            val label = name?.let { "Gần $it" } ?: "Điểm đã chọn"
                            val detail = address?.detail?.ifBlank { null } ?: String.format(Locale.US, "%.5f, %.5f", center.latitude, center.longitude)
                            onPick(pointChoice(center.latitude, center.longitude, label, detail))
                        },
                        enabled = inArea,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Filled.Check, null)
                        Text("  Chọn điểm này")
                    }
                }
            }
        }
    }
}
