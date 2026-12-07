@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.home

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.hanoigo.app.data.Attraction
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.data.Session
import com.hanoigo.app.data.Suggestion
import com.hanoigo.app.ui.AssistantRoute
import com.hanoigo.app.ui.AttractionRoute
import com.hanoigo.app.ui.BuyTicketRoute
import com.hanoigo.app.ui.DirectionsRoute
import com.hanoigo.app.ui.ExploreRoute
import com.hanoigo.app.ui.ItineraryRoute
import com.hanoigo.app.ui.LoginRoute
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.NetworkImage
import com.hanoigo.app.ui.components.OneLine
import com.hanoigo.app.ui.components.SectionTitle
import com.hanoigo.app.ui.components.ThemeMenuButton
import com.hanoigo.app.ui.components.rememberLoader
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.ui.theme.Brand
import com.hanoigo.app.ui.theme.BrandDeep
import com.hanoigo.app.ui.theme.LightStatusBarIcons
import com.hanoigo.app.ui.theme.LocalDarkTheme
import com.hanoigo.app.ui.theme.Ochre
import com.hanoigo.app.util.DeviceLocation
import kotlinx.coroutines.launch

/** Goi y nhanh so thich (giong trang chu web); bam de them / bo vao o so thich */
private val INTERESTS = listOf(
    "Lịch sử", "Kiến trúc Pháp", "Chụp ảnh", "Ẩm thực đường phố", "Tâm linh – chùa chiền",
    "Hồ nước, cây xanh", "Về đêm", "Đi cùng trẻ em", "Nghệ thuật",
)

private fun interestParts(text: String) = text.split(',').map { it.trim() }.filter { it.isNotEmpty() }

@Composable
fun HomeScreen(nav: NavHostController) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val user by Session.user.collectAsStateWithLifecycle()
    // So thich dang go va so thich da gui (doi -> tai lai goi y); vi tri khi bam "Gan toi"
    var interest by rememberSaveable { mutableStateOf("") }
    var submitted by rememberSaveable { mutableStateOf("") }
    var nearLat by rememberSaveable { mutableStateOf<Double?>(null) }
    var nearLng by rememberSaveable { mutableStateOf<Double?>(null) }
    var locating by remember { mutableStateOf(false) }
    var locationError by remember { mutableStateOf<String?>(null) }
    // Dang nhap / dang xuat -> tai lai goi y (ca nhan hoa theo lich su xem, tim duong)
    val suggestions = rememberLoader(user?.userId, submitted, nearLat, nearLng) {
        HanoiGoApi.suggestions(q = submitted.ifBlank { null }, limit = 8, lat = nearLat, lng = nearLng)
    }
    val featured = rememberLoader { HanoiGoApi.featuredAttractions(8) }

    val submit: () -> Unit = { submitted = interest.trim() }
    val locate: () -> Unit = {
        locating = true
        locationError = null
        scope.launch {
            val loc = DeviceLocation.current(context)
            locating = false
            if (loc != null && DeviceLocation.inHanoi(loc.latitude, loc.longitude)) {
                nearLat = loc.latitude
                nearLng = loc.longitude
                submitted = interest.trim()
            } else {
                locationError = "Không lấy được vị trí ở Hà Nội, gợi ý theo sở thích."
            }
        }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        if (granted.values.any { it }) locate() else locationError = "Bạn chưa cho phép HanoiGo dùng vị trí."
    }

    val refreshState = rememberPullToRefreshState()
    val refreshing = suggestions.refreshing || featured.refreshing
    PullToRefreshBox(
        isRefreshing = refreshing,
        onRefresh = {
            suggestions.refresh()
            featured.refresh()
        },
        state = refreshState,
        modifier = Modifier.fillMaxSize(),
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = refreshState,
                isRefreshing = refreshing,
                modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding(),
            )
        },
    ) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
            item { Header(user?.fullName, onSearch = { nav.openTab(DirectionsRoute) }) }
            item {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    QuickAction("Chỉ đường", Icons.Filled.Directions, Modifier.weight(1f)) { nav.openTab(DirectionsRoute) }
                    QuickAction("Lịch trình", Icons.Filled.Event, Modifier.weight(1f)) { nav.navigate(ItineraryRoute()) }
                    QuickAction("Mua vé", Icons.Filled.ConfirmationNumber, Modifier.weight(1f)) { nav.navigate(BuyTicketRoute()) }
                    QuickAction("Trợ lý AI", Icons.Filled.SmartToy, Modifier.weight(1f)) {
                        if (Session.isLoggedIn) nav.navigate(AssistantRoute) else nav.navigate(LoginRoute)
                    }
                }
            }
            item {
                SectionTitle(if (user != null) "Gợi ý dành cho bạn" else "Gợi ý cho bạn", Modifier.padding(horizontal = 16.dp))
                Text(
                    "Nhập điều bạn thích, AI chọn địa điểm hợp nhất" + if (user != null) " và kết hợp những nơi bạn đã xem, đã tìm đường." else ".",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                )
                OutlinedTextField(
                    value = interest,
                    onValueChange = { interest = it.take(300) },
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
                    placeholder = { Text("Bạn thích gì? Vd: lịch sử, chụp ảnh hoàng hôn") },
                    singleLine = true,
                    trailingIcon = {
                        IconButton(onClick = submit) { Icon(Icons.Filled.AutoAwesome, "Gợi ý", tint = MaterialTheme.colorScheme.secondary) }
                    },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { submit() }),
                )
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    item {
                        FilterChip(
                            selected = nearLat != null,
                            onClick = {
                                if (nearLat != null) {
                                    nearLat = null
                                    nearLng = null
                                } else if (DeviceLocation.hasPermission(context)) {
                                    locate()
                                } else {
                                    permission.launch(DeviceLocation.PERMISSIONS)
                                }
                            },
                            label = { Text(if (locating) "Đang định vị..." else "Gần tôi") },
                            leadingIcon = { Icon(Icons.Filled.MyLocation, null, Modifier.size(18.dp)) },
                        )
                    }
                    items(INTERESTS, key = { it }) { tag ->
                        val parts = interestParts(interest)
                        val on = parts.any { it.equals(tag, ignoreCase = true) }
                        FilterChip(
                            selected = on,
                            onClick = {
                                interest = (if (on) parts.filterNot { it.equals(tag, ignoreCase = true) } else parts + tag).joinToString(", ")
                                submitted = interest
                            },
                            label = { Text(tag) },
                        )
                    }
                }
                locationError?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp))
                }
                val r = suggestions.value
                val basedOn = r?.basedOn.orEmpty()
                if (r != null && r.query.isNullOrBlank() && basedOn.isNotEmpty()) {
                    OneLine("Dựa trên nơi bạn đã quan tâm: ${basedOn.joinToString(", ")}", Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                }
                Spacer(Modifier.height(8.dp))
                LoadContent(suggestions) { res ->
                    if (res.items.isEmpty()) {
                        Text(
                            "Chưa tìm được địa điểm hợp với \"${submitted}\". Thử sở thích khác.",
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    } else {
                        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            items(res.items, key = { it.attractionId }) { s ->
                                SuggestionCard(s) { nav.navigate(AttractionRoute(s.attractionId)) }
                            }
                        }
                    }
                    res.notice?.takeIf { it.isNotBlank() }?.let {
                        Text(it, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                    }
                }
            }
            item {
                Spacer(Modifier.height(20.dp))
                SectionTitle("Địa điểm nổi bật", Modifier.padding(horizontal = 16.dp)) {
                    TextButton(onClick = { nav.openTab(ExploreRoute) }) { Text("Xem tất cả") }
                }
            }
            item {
                LoadContent(featured) { list ->
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        list.forEach { a -> FeaturedRow(a) { nav.navigate(AttractionRoute(a.attractionId)) } }
                    }
                }
            }
        }
    }
}

@Composable
private fun Header(name: String?, onSearch: () -> Unit) {
    // Phan dau nen xanh muc o ca 2 giao dien -> icon thanh trang thai mau sang
    LightStatusBarIcons()
    val dark = LocalDarkTheme.current
    Box(
        Modifier
            .fillMaxWidth()
            .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(BrandDeep, Brand)))
            .statusBarsPadding()
            .padding(horizontal = 20.dp, vertical = 18.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Hanoi", color = Color.White, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("Go", color = Ochre, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Spacer(Modifier.weight(1f))
                ThemeMenuButton(tint = Color.White)
            }
            Text(
                if (name.isNullOrBlank()) "Đi khắp Hà Nội bằng xe buýt, Metro, xe đạp và xe điện công cộng"
                else "Xin chào, $name! Hôm nay bạn muốn đi đâu?",
                color = Color.White.copy(alpha = 0.85f),
                style = MaterialTheme.typography.bodyMedium,
            )
            Spacer(Modifier.height(10.dp))
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (dark) MaterialTheme.colorScheme.surfaceContainerHighest else Color.White,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).clickable(onClick = onSearch),
            ) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Search, null, tint = if (dark) MaterialTheme.colorScheme.primary else Brand)
                    Spacer(Modifier.width(10.dp))
                    Text("Bạn muốn đi đâu?", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun QuickAction(label: String, icon: ImageVector, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(1.dp),
    ) {
        Column(
            Modifier.fillMaxWidth().padding(vertical = 12.dp, horizontal = 4.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.secondaryContainer),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, null, tint = MaterialTheme.colorScheme.onSecondaryContainer)
            }
            Text(label, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun SuggestionCard(s: Suggestion, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.width(230.dp), elevation = CardDefaults.cardElevation(1.dp)) {
        NetworkImage(s.imageUrl, s.name, Modifier.fillMaxWidth().height(130.dp))
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(s.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            OneLine(listOfNotNull(s.category, s.hoursSummary).joinToString(" · "))
            if (s.reason.isNotBlank()) {
                Row(verticalAlignment = Alignment.Top) {
                    Icon(Icons.Filled.AutoAwesome, null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(14.dp).padding(top = 2.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(s.reason, style = MaterialTheme.typography.bodySmall, maxLines = 3, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun FeaturedRow(a: Attraction, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(1.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            NetworkImage(a.imageUrl, a.name, Modifier.size(width = 104.dp, height = 84.dp))
            Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(a.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                OneLine(a.category ?: "")
                OneLine(listOfNotNull(a.hoursSummary, a.priceFrom).joinToString(" · "))
            }
        }
    }
}
