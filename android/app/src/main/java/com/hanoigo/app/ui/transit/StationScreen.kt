@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.transit

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.Museum
import androidx.compose.material3.Button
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.ui.AttractionRoute
import com.hanoigo.app.ui.DirectionsRoute
import com.hanoigo.app.ui.TransitLineRoute
import com.hanoigo.app.ui.components.ListRow
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.MapMarker
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.ModeDot
import com.hanoigo.app.ui.components.OsmMap
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.geo
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.components.modeLabel
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.directions.DirectionsPreset
import com.hanoigo.app.ui.directions.stationChoice
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.util.distance
import com.hanoigo.app.util.minutes

/** Chi tiet tram / ga: cac tuyen dung tai tram, dia diem di bo toi duoc */
@Composable
fun StationScreen(nav: NavHostController, id: Int) {
    val station = rememberLoader(id) { HanoiGoApi.station(id) }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(station.value?.stationName ?: "Trạm", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(station) { s ->
                val markers = remember(s.stationId) { listOf(MapMarker(geo(s.latitude, s.longitude), s.stationName, modeColor(s.mode), 18)) }
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
                    item { OsmMap(Modifier.fillMaxWidth().height(220.dp), markers = markers) }
                    item {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ModeDot(s.mode)
                                Column(Modifier.padding(start = 12.dp)) {
                                    Text(s.stationName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                                    Text("${modeLabel(s.mode)} · ${s.stationCode}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            s.address?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                            Button(
                                onClick = {
                                    DirectionsPreset.set(destination = stationChoice(s.stationId, s.stationName, s.latitude, s.longitude), search = true)
                                    nav.openTab(DirectionsRoute)
                                },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Icon(Icons.Filled.Directions, null)
                                Spacer(Modifier.width(8.dp))
                                Text("Chỉ đường tới trạm")
                            }
                        }
                        HorizontalDivider()
                    }
                    if (s.routes.isNotEmpty()) {
                        item { SectionTitle("Tuyến dừng tại đây (${s.routes.size})", Modifier.padding(16.dp)) }
                        items(s.routes, key = { "r${it.routeId}" }) { r ->
                            ListRow(
                                title = r.routeName,
                                subtitle = "Trạm thứ ${r.stopOrder} của tuyến",
                                leading = { ModeBadge(r.mode, r.routeCode) },
                                trailing = { Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null) },
                                onClick = { nav.navigate(TransitLineRoute(r.routeId)) },
                            )
                        }
                    }
                    if (s.attractions.isNotEmpty()) {
                        item { SectionTitle("Địa điểm đi bộ tới được", Modifier.padding(16.dp)) }
                        items(s.attractions, key = { "a${it.attractionId}" }) { a ->
                            ListRow(
                                title = a.name,
                                subtitle = "${a.category ?: ""} · đi bộ ${distance(a.walkingDistance)} (${minutes(a.walkingDuration)})",
                                leading = { Icon(Icons.Filled.Museum, null, tint = MaterialTheme.colorScheme.secondary) },
                                onClick = { nav.navigate(AttractionRoute(a.attractionId)) },
                            )
                        }
                    }
                }
            }
        }
    }
}
