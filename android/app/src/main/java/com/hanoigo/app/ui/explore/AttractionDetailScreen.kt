@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)

package com.hanoigo.app.ui.explore

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.HourglassBottom
import androidx.compose.material.icons.filled.LocalActivity
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.AttractionDetail
import com.hanoigo.app.data.Citation
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.userMessage
import com.hanoigo.app.ui.AttractionRoute
import com.hanoigo.app.ui.DirectionsRoute
import com.hanoigo.app.ui.ItineraryRoute
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.StationRoute
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.LoginGateScreen
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.ModeDot
import com.hanoigo.app.ui.components.NetworkImage
import com.hanoigo.app.ui.components.OneLine
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.SourceList
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.components.richText
import com.hanoigo.app.ui.directions.DirectionsPreset
import com.hanoigo.app.ui.directions.attractionChoice
import com.hanoigo.app.ui.itinerary.itineraryViewModel
import com.hanoigo.app.ui.openSource
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.util.distance
import com.hanoigo.app.util.minutes
import kotlinx.coroutines.launch

@Composable
fun AttractionDetailScreen(nav: NavHostController, id: Int) {
    // Chi tiet dia diem chi danh cho thanh vien (API /attractions/:id bat buoc dang nhap, giong trang web)
    if (!Session.isLoggedIn) {
        LoginGateScreen(nav, "Địa điểm", "Đăng nhập để xem thông tin chi tiết địa điểm: giờ mở cửa, giá vé, ảnh, trạm gần và hỏi đáp AI.")
        return
    }
    val detail = rememberLoader(id) { HanoiGoApi.attraction(id) }
    val itinerary = itineraryViewModel()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = { Text(detail.value?.name ?: "Địa điểm", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoadContent(detail) { a ->
                AttractionBody(a, nav, onAddToPlan = {
                    val msg = itinerary.addPlace(attractionChoice(a.attractionId, a.name, a.latitude, a.longitude))
                    scope.launch {
                        val r = snackbar.showSnackbar(msg, actionLabel = "Xem lịch trình", duration = SnackbarDuration.Long)
                        if (r == SnackbarResult.ActionPerformed) nav.navigate(ItineraryRoute())
                    }
                })
            }
        }
    }
}

@Composable
private fun AttractionBody(a: AttractionDetail, nav: NavHostController, onAddToPlan: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp)) {
        item { Gallery(a) }
        item {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(a.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                a.category?.let { Text(it, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.SemiBold) }
                a.address?.let { InfoLine(Icons.Filled.Place, it) }
                (a.hoursSummary ?: a.openingHours)?.let { InfoLine(Icons.Filled.AccessTime, it) }
                (a.priceFrom ?: a.ticketPrice)?.let { InfoLine(Icons.Filled.LocalActivity, it) }
                a.visitDuration?.let { InfoLine(Icons.Filled.HourglassBottom, "Tham quan khoảng $it") }
                a.bestTime?.let { InfoLine(Icons.Filled.WbSunny, "Nên đi: $it") }
                Button(
                    onClick = {
                        DirectionsPreset.set(destination = attractionChoice(a.attractionId, a.name, a.latitude, a.longitude), search = true)
                        nav.openTab(DirectionsRoute)
                    },
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                ) {
                    Icon(Icons.Filled.Directions, null)
                    Spacer(Modifier.width(8.dp))
                    Text("Chỉ đường tới đây")
                }
                OutlinedButton(onClick = onAddToPlan, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.Event, null)
                    Spacer(Modifier.width(8.dp))
                    Text("Thêm vào lịch trình")
                }
            }
        }
        a.description?.takeIf { it.isNotBlank() }?.let { text ->
            item { Paragraph("Giới thiệu", text) }
        }
        if (a.facts.isNotEmpty()) {
            item {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    SectionTitle("Thông tin nhanh")
                    Card(Modifier.fillMaxWidth().padding(top = 8.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                        Column(Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                            a.facts.forEachIndexed { i, f ->
                                if (i > 0) HorizontalDivider()
                                Row(Modifier.padding(vertical = 8.dp)) {
                                    Text(f.label, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                                    Text(f.value, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1.5f), style = MaterialTheme.typography.bodyMedium)
                                }
                            }
                        }
                    }
                }
            }
        }
        if (a.highlights.isNotEmpty()) {
            item { Paragraph("Điểm nổi bật", a.highlights.joinToString("\n") { "- $it" }) }
        }
        a.history?.takeIf { it.isNotBlank() }?.let { text ->
            item { Paragraph("Lịch sử", text, collapsible = true) }
        }
        if (a.timeline.isNotEmpty()) {
            item {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    SectionTitle("Mốc lịch sử")
                    a.timeline.forEach { t ->
                        Row(Modifier.padding(top = 10.dp)) {
                            Box(Modifier.padding(top = 5.dp).size(10.dp).clip(CircleShape).background(MaterialTheme.colorScheme.secondary))
                            Column(Modifier.padding(start = 12.dp)) {
                                Text(t.year, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                Text(t.event, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                }
            }
        }
        if (a.tips.isNotEmpty()) {
            item { Paragraph("Kinh nghiệm tham quan", a.tips.joinToString("\n") { "- $it" }) }
        }
        if (a.nearbyStations.isNotEmpty()) {
            item { SectionTitle("Trạm gần đây", Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 4.dp)) }
            items(a.nearbyStations, key = { "st${it.stationId}" }) { s ->
                Card(
                    onClick = { nav.navigate(StationRoute(s.stationId)) },
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                ) {
                    Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        ModeDot(s.mode)
                        Column(Modifier.padding(start = 12.dp).weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(s.stationName, fontWeight = FontWeight.SemiBold)
                            OneLine("Đi bộ ${distance(s.walkingDistance)} · ${minutes(s.walkingDuration)}")
                            if (s.routes.isNotEmpty()) {
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    s.routes.take(8).forEach { r -> ModeBadge(s.mode, r.routeCode) }
                                }
                            }
                        }
                    }
                }
            }
        }
        if (a.nearbyAttractions.isNotEmpty()) {
            item {
                SectionTitle("Địa điểm lân cận", Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 8.dp))
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(a.nearbyAttractions, key = { it.attractionId }) { n ->
                        Card(onClick = { nav.navigate(AttractionRoute(n.attractionId)) }, modifier = Modifier.width(180.dp)) {
                            NetworkImage(n.imageUrl, n.name, Modifier.fillMaxWidth().height(100.dp))
                            Column(Modifier.padding(10.dp)) {
                                Text(n.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                OneLine("${distance(n.distanceMeters)} · đi bộ ${n.walkingMinutes.toInt()} phút")
                            }
                        }
                    }
                }
            }
        }
        item { PlaceQa(a, nav) }
    }
}

@Composable
private fun Gallery(a: AttractionDetail) {
    val images = remember(a) {
        val list = a.images.map { it.imageUrl to (it.credit ?: it.caption) }
        if (list.isEmpty()) listOf((a.imageUrl ?: "") to a.imageCredit) else list
    }
    val pager = rememberPagerState { images.size }
    Box(Modifier.fillMaxWidth().height(240.dp)) {
        HorizontalPager(state = pager, modifier = Modifier.fillMaxSize()) { page ->
            NetworkImage(images[page].first.ifBlank { null }, a.name, Modifier.fillMaxSize())
        }
        if (images.size > 1) {
            Text(
                "${pager.currentPage + 1}/${images.size}",
                color = Color.White,
                style = MaterialTheme.typography.labelMedium,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(10.dp)
                    .clip(RoundedCornerShape(50))
                    .background(Color.Black.copy(alpha = 0.45f))
                    .padding(horizontal = 10.dp, vertical = 3.dp),
            )
        }
        images.getOrNull(pager.currentPage)?.second?.takeIf { it.isNotBlank() }?.let { credit ->
            Text(
                "Ảnh: $credit",
                color = Color.White,
                style = MaterialTheme.typography.labelSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .fillMaxWidth()
                    .background(Color.Black.copy(alpha = 0.4f))
                    .padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
    }
}

@Composable
private fun InfoLine(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.Top) {
        Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp).padding(top = 1.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(start = 8.dp))
    }
}

@Composable
private fun Paragraph(title: String, text: String, collapsible: Boolean = false) {
    var expanded by remember { mutableStateOf(!collapsible) }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        SectionTitle(title)
        Text(
            richText(text),
            style = MaterialTheme.typography.bodyMedium,
            maxLines = if (expanded) Int.MAX_VALUE else 5,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 6.dp),
        )
        if (collapsible) {
            TextButton(onClick = { expanded = !expanded }) { Text(if (expanded) "Thu gọn" else "Xem thêm") }
        }
    }
}

/** Hoi dap ve dia diem (AI chi tra loi tu du lieu cua dia diem) */
@Composable
private fun PlaceQa(a: AttractionDetail, nav: NavHostController) {
    val scope = rememberCoroutineScope()
    val history = remember(a.attractionId) { mutableStateListOf<Pair<String, String>>() }
    val sources = remember(a.attractionId) { mutableStateListOf<List<Citation>>() }
    var question by remember { mutableStateOf("") }
    var followUps by remember { mutableStateOf(listOf("Giá vé vào cửa bao nhiêu?", "Giờ mở cửa thế nào?", "Đi xe buýt nào tới đây?")) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val ask: (String) -> Unit = ask@{ q ->
        val text = q.trim()
        if (text.length < 2 || busy) return@ask
        if (!Session.isLoggedIn) {
            nav.navigate(LoginRoute)
            return@ask
        }
        busy = true
        error = null
        scope.launch {
            try {
                val r = HanoiGoApi.askPlace(a.attractionId, text, history.toList())
                history.add(text to r.answer)
                sources.add(r.sources)
                followUps = r.followUps
                question = ""
            } catch (e: Exception) {
                error = e.userMessage()
            } finally {
                busy = false
            }
        }
    }

    Card(
        Modifier.fillMaxWidth().padding(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f)),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.AutoAwesome, null, tint = MaterialTheme.colorScheme.secondary)
                Text("Hỏi đáp về ${a.name}", fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 8.dp))
            }
            history.forEachIndexed { i, (q, ans) ->
                val cited = sources.getOrNull(i).orEmpty()
                Text(q, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                Text(richText(ans, cited, MaterialTheme.colorScheme.primary), style = MaterialTheme.typography.bodyMedium)
                SourceList(cited, onOpen = { c -> if (c.sourceId != a.attractionId) nav.openSource(c) })
            }
            if (!Session.isLoggedIn) Text("Đăng nhập để hỏi trợ lý AI về địa điểm này.", style = MaterialTheme.typography.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                followUps.forEach { f -> AssistChip(onClick = { ask(f) }, label = { Text(f) }, enabled = !busy) }
            }
            OutlinedTextField(
                value = question,
                onValueChange = { question = it.take(300) },
                modifier = Modifier.fillMaxWidth(),
                placeholder = { Text("Câu hỏi của bạn...") },
                singleLine = true,
                trailingIcon = {
                    if (busy) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                    else IconButton(onClick = { ask(question) }) { Icon(Icons.AutoMirrored.Filled.Send, "Gửi") }
                },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { ask(question) }),
            )
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        }
    }
}
