@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.transit

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.ui.StationRoute
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.MapLine
import com.hanoigo.app.ui.components.MapMarker
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.OsmMap
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.geo
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.components.modeLabel
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.util.hhmm

/** Chi tiet 1 tuyen: ban do cac tram theo thu tu, gio chay sap toi, danh sach tram */
@Composable
fun TransitLineScreen(nav: NavHostController, id: Int) {
    val route = rememberLoader(id) { HanoiGoApi.transitRoute(id) }
    val trips = rememberLoader(id) { HanoiGoApi.routeTrips(id, upcoming = true) }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(route.value?.let { "Tuyến ${it.routeCode}" } ?: "Tuyến", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(route) { r ->
                val color = modeColor(r.mode)
                val mapData = remember(r.routeId) {
                    val pts = r.stations.sortedBy { it.stopOrder }.map { geo(it.latitude, it.longitude) }
                    val first = r.stations.minByOrNull { it.stopOrder }
                    val last = r.stations.maxByOrNull { it.stopOrder }
                    listOf(MapLine(pts, color, 5f)) to listOfNotNull(
                        first?.let { MapMarker(geo(it.latitude, it.longitude), it.stationName, color, 16) },
                        last?.let { MapMarker(geo(it.latitude, it.longitude), it.stationName, color, 16) },
                    )
                }
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
                    item { OsmMap(Modifier.fillMaxWidth().height(240.dp), lines = mapData.first, markers = mapData.second) }
                    item {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ModeBadge(r.mode, r.routeCode)
                                Text(modeLabel(r.mode), color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(start = 8.dp))
                            }
                            Text(r.routeName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            r.description?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                            Text("${r.stations.size} trạm · ${r.tripCount} chuyến/ngày", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        HorizontalDivider()
                    }
                    item {
                        Column(Modifier.padding(16.dp)) {
                            SectionTitle("Chuyến sắp chạy")
                            val list = trips.value.orEmpty()
                            if (list.isEmpty()) {
                                Text(
                                    if (trips.value == null) "Đang tải..." else "Hôm nay không còn chuyến nào (hoặc tuyến chạy liên tục như xe đạp / xe điện công cộng).",
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.padding(top = 6.dp),
                                )
                            } else {
                                FlowRow(
                                    Modifier.padding(top = 8.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    list.take(12).forEach { t ->
                                        Text(
                                            hhmm(t.departureTime),
                                            fontWeight = FontWeight.SemiBold,
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(MaterialTheme.colorScheme.surfaceVariant)
                                                .padding(horizontal = 10.dp, vertical = 5.dp),
                                        )
                                    }
                                }
                            }
                        }
                        HorizontalDivider()
                    }
                    item { SectionTitle("Các trạm dừng", Modifier.padding(16.dp)) }
                    val ordered = r.stations.sortedBy { it.stopOrder }
                    itemsIndexed(ordered, key = { _, s -> "s${s.stationId}-${s.stopOrder}" }) { i, s ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .height(IntrinsicSize.Min)
                                .clickable { nav.navigate(StationRoute(s.stationId)) }
                                .padding(horizontal = 16.dp),
                        ) {
                            Column(Modifier.width(24.dp).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(Modifier.width(4.dp).weight(1f).background(if (i == 0) androidx.compose.ui.graphics.Color.Transparent else color))
                                Box(Modifier.size(12.dp).clip(CircleShape).background(color))
                                Box(Modifier.width(4.dp).weight(1f).background(if (i == ordered.lastIndex) androidx.compose.ui.graphics.Color.Transparent else color))
                            }
                            Column(Modifier.padding(start = 12.dp, top = 10.dp, bottom = 10.dp)) {
                                Text(s.stationName, fontWeight = if (i == 0 || i == ordered.lastIndex) FontWeight.Bold else FontWeight.Normal)
                                Text(s.stationCode, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }
    }
}
