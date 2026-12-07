@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.explore

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.Attraction
import com.hanoigo.app.data.Catalog
import com.hanoigo.app.data.HanoiGoApi
import com.hanoigo.app.ui.AttractionRoute
import com.hanoigo.app.ui.components.EmptyView
import com.hanoigo.app.ui.components.LoadContent
import com.hanoigo.app.ui.components.NetworkImage
import com.hanoigo.app.ui.components.OneLine
import com.hanoigo.app.ui.components.RefreshBox
import com.hanoigo.app.ui.components.rememberLoader

/** Kham pha: 50 dia diem tham quan, loc theo loai + tim khong dau */
@Composable
fun ExploreScreen(nav: NavHostController) {
    var query by rememberSaveable { mutableStateOf("") }
    var category by rememberSaveable { mutableStateOf<String?>(null) }
    var sort by rememberSaveable { mutableStateOf("popular") }
    val categories = rememberLoader { HanoiGoApi.categories() }
    val list = rememberLoader(category, sort) { HanoiGoApi.attractions(category = category, sort = sort) }

    Scaffold(topBar = { TopAppBar(title = { Text("Khám phá Hà Nội") }) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                placeholder = { Text("Tìm địa điểm (không cần dấu)") },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                trailingIcon = { if (query.isNotEmpty()) IconButton(onClick = { query = "" }) { Icon(Icons.Filled.Close, "Xóa") } },
                singleLine = true,
            )
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item {
                    FilterChip(selected = category == null, onClick = { category = null }, label = { Text("Tất cả") })
                }
                items(categories.value.orEmpty(), key = { it.category }) { c ->
                    FilterChip(
                        selected = category == c.category,
                        onClick = { category = if (category == c.category) null else c.category },
                        label = { Text("${c.category} (${c.total})") },
                    )
                }
                item {
                    FilterChip(
                        selected = sort == "name",
                        onClick = { sort = if (sort == "name") "popular" else "name" },
                        label = { Text(if (sort == "name") "Xếp theo tên" else "Phổ biến nhất") },
                    )
                }
            }
            RefreshBox(list, Modifier.fillMaxSize()) {
            LoadContent(list) { all ->
                val shown = Catalog.filter(all, query, all.size) { "${it.name} ${it.category.orEmpty()} ${it.address.orEmpty()}" }
                if (shown.isEmpty()) {
                    EmptyView("Không có địa điểm phù hợp", Icons.Filled.SearchOff)
                } else {
                    LazyVerticalGrid(
                        columns = GridCells.Adaptive(160.dp),
                        contentPadding = PaddingValues(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            Text("${shown.size} địa điểm", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        items(shown, key = { it.attractionId }) { a ->
                            AttractionCard(a) { nav.navigate(AttractionRoute(a.attractionId)) }
                        }
                    }
                }
            }
            }
        }
    }
}

@Composable
fun AttractionCard(a: Attraction, onClick: () -> Unit) {
    Card(onClick = onClick, elevation = CardDefaults.cardElevation(1.dp)) {
        NetworkImage(a.imageUrl, a.name, Modifier.fillMaxWidth().height(110.dp))
        Column(Modifier.padding(10.dp)) {
            Text(a.name, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
            OneLine(a.category ?: "")
            a.priceFrom?.let { OneLine(it, color = MaterialTheme.colorScheme.primary) }
        }
    }
}
