@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.itinerary

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.TipsAndUpdates
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.data.ItineraryEvaluation
import com.hanoigo.app.data.ItineraryIssue
import com.hanoigo.app.data.ItineraryResult
import com.hanoigo.app.data.ItineraryReview
import com.hanoigo.app.data.ItineraryTimelineItem
import com.hanoigo.app.ui.DirectionsRoute
import com.hanoigo.app.ui.components.MapLine
import com.hanoigo.app.ui.components.MapMarker
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.Notice
import com.hanoigo.app.ui.components.NoticeKind
import com.hanoigo.app.ui.components.OsmMap
import com.hanoigo.app.ui.components.SourceList
import com.hanoigo.app.ui.components.geo
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.components.modeShort
import com.hanoigo.app.ui.components.richText
import com.hanoigo.app.ui.directions.DirectionsPreset
import com.hanoigo.app.ui.directions.choiceFromRef
import com.hanoigo.app.ui.directions.preferenceLabel
import com.hanoigo.app.ui.openSource
import com.hanoigo.app.ui.openTab
import com.hanoigo.app.ui.theme.LocalStatusColors
import com.hanoigo.app.ui.theme.ModeColors
import com.hanoigo.app.util.distance
import com.hanoigo.app.util.PlaceRef
import com.hanoigo.app.util.money
import com.hanoigo.app.util.parsePlaceRef
import com.hanoigo.app.util.severityLabel
import com.hanoigo.app.util.viDate
import com.hanoigo.app.util.worstSeverity
import org.osmdroid.util.GeoPoint
import kotlin.math.roundToInt

/** Ket qua kiem tra: diem so, phuong an de xuat, nhan xet AI, ban do, dong thoi gian, van de */
@Composable
internal fun ItineraryResultView(vm: ItineraryViewModel, r: ItineraryResult, nav: NavHostController, onEdit: () -> Unit) {
    val optimized = r.optimized
    val ev = if (vm.showOptimized && optimized != null) optimized else r.original
    val stopNames = r.stops.map { it.name }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Kết quả kiểm tra") },
                navigationIcon = { IconButton(onClick = onEdit) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Sửa lịch trình") } },
                actions = { TextButton(onClick = onEdit) { Icon(Icons.Filled.Edit, null, Modifier.size(18.dp)); Text(" Sửa") } },
            )
        },
    ) { padding ->
        LazyColumn(
            Modifier.padding(padding).fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item { ScoreCard(ev, r) }
            r.warnings.forEach { w -> item { Notice(w, NoticeKind.Warn) } }
            if (optimized != null && r.improvement != null) {
                item {
                    BetterCard(
                        score = optimized.score,
                        gain = r.improvement.scoreGain,
                        changes = r.improvement.changes,
                        busy = vm.busy != null,
                        onApply = { vm.applyOptimized() },
                    )
                }
            }
            vm.error?.let { item { Notice(it, NoticeKind.Error) } }
            r.review?.let { review -> item { ReviewCard(review, nav) } }
            if (optimized != null) {
                item {
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        SegmentedButton(
                            selected = !vm.showOptimized,
                            onClick = { vm.showOptimized = false },
                            shape = SegmentedButtonDefaults.itemShape(0, 2),
                            label = { Text("Của bạn: ${r.original.score.roundToInt()} điểm", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        )
                        SegmentedButton(
                            selected = vm.showOptimized,
                            onClick = { vm.showOptimized = true },
                            shape = SegmentedButtonDefaults.itemShape(1, 2),
                            label = { Text("Đề xuất: ${optimized.score.roundToInt()} điểm", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        )
                    }
                }
                if (vm.showOptimized && r.dropped.isNotEmpty()) {
                    item { Notice("Đã bỏ: " + r.dropped.joinToString(", ") { "${it.name} (${it.reason.lowercase()})" }, NoticeKind.Warn) }
                }
            }
            item {
                // Toa do noi xuat phat: diem toa do lay tu tham chieu, dia diem / tram lay tu diem da chon
                val st = r.start
                val startPoint = st?.let { parsePlaceRef(it.ref) as? PlaceRef.Geo }?.let { geo(it.lat, it.lng) }
                    ?: vm.start?.takeIf { st != null && it.ref == st.ref }?.let { c ->
                        val la = c.lat
                        val ln = c.lng
                        if (la != null && ln != null) geo(la, ln) else null
                    }
                PlanMap(ev, r, startPoint)
            }
            item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                    Column(Modifier.padding(start = 8.dp, end = 12.dp, top = 14.dp, bottom = 4.dp)) {
                        Text(
                            "Dòng thời gian · xong lúc ${ev.totals.end}",
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(start = 8.dp, bottom = 10.dp),
                        )
                        Timeline(ev, stopNames.size) { travel ->
                            val leg = travel.leg ?: return@Timeline
                            val o = choiceFromRef(leg.fromRef, leg.fromName)
                            val d = choiceFromRef(leg.toRef, leg.toName)
                            if (o != null && d != null) {
                                // Mo chang nay tren trang Chi duong, dung gio khoi hanh trong lich trinh
                                DirectionsPreset.set(o, d, search = true, departure = travel.from)
                                nav.openTab(DirectionsRoute)
                            }
                        }
                    }
                }
            }
            item { IssuesCard(ev.issues) }
            r.optimizer?.let { o ->
                item {
                    Text(
                        "Tối ưu: ${o.method} · đã xét ${o.exploredNodes} nút · ma trận ${o.matrixLegs} chặng · ${r.tookMs.roundToInt()} ms · tiêu chí ${preferenceLabel(r.preference).lowercase()}",
                        style = MaterialTheme.typography.labelSmall,
                        color = mutedColor(),
                    )
                }
            }
        }
    }
}

/* ======================= Diem so ======================= */

@Composable
private fun gradeColor(grade: String): Color {
    val s = LocalStatusColors.current
    return when (grade) {
        "excellent", "good" -> s.success
        "fair" -> s.warn
        else -> s.danger
    }
}

@Composable
private fun ScoreCard(ev: ItineraryEvaluation, r: ItineraryResult) {
    val color = gradeColor(ev.grade)
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), elevation = CardDefaults.cardElevation(1.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(72.dp).clip(CircleShape).border(5.dp, color, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("${ev.score.roundToInt()}", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = color)
                }
                Column(Modifier.padding(start = 14.dp)) {
                    Text(ev.gradeLabel, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
                    Text("${ev.score.roundToInt()}/100 điểm", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Text(
                        "${r.weekday}, ${viDate(r.date)} · mặt trời lặn ${r.sunset}",
                        style = MaterialTheme.typography.bodySmall,
                        color = mutedColor(),
                    )
                }
            }
            Row {
                Stat("Kết thúc", ev.totals.end, Modifier.weight(1f))
                Stat("Di chuyển", "${ev.totals.travelMinutes.roundToInt()} phút", Modifier.weight(1f))
                Stat("Đi bộ", distance(ev.totals.walkingMeters), Modifier.weight(1f))
                Stat("Vé xe", money(ev.totals.fare), Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun Stat(label: String, value: String, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center)
        Text(label, style = MaterialTheme.typography.labelSmall, color = mutedColor())
    }
}

@Composable
private fun BetterCard(score: Double, gain: Double, changes: List<String>, busy: Boolean, onApply: () -> Unit) {
    val s = LocalStatusColors.current
    Card(colors = CardDefaults.cardColors(containerColor = s.successBg, contentColor = s.success)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.TipsAndUpdates, null)
                Text(
                    "Có cách sắp xếp tốt hơn: ${score.roundToInt()} điểm (${if (gain >= 0) "+" else ""}${gain.roundToInt()})",
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 8.dp),
                )
            }
            changes.forEach { Text("• $it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface) }
            Button(onClick = onApply, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else Text("Áp dụng phương án đề xuất")
            }
        }
    }
}

@Composable
private fun ReviewCard(review: ItineraryReview, nav: NavHostController) {
    val cite = MaterialTheme.colorScheme.primary
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f))) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.AutoAwesome, null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(18.dp))
                Text(
                    if (review.mode == "ai") "Nhận xét của AI" else "Nhận xét tự động",
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 6.dp),
                )
            }
            if (review.summary.isNotBlank()) Text(richText(review.summary, review.sources, cite), style = MaterialTheme.typography.bodyMedium)
            if (review.advice.isNotEmpty()) {
                Text(richText(review.advice.joinToString("\n") { "- $it" }, review.sources, cite), style = MaterialTheme.typography.bodyMedium)
            }
            SourceList(review.sources, onOpen = { nav.openSource(it) })
        }
    }
}

/* ======================= Ban do cac diem ======================= */

@Composable
private fun PlanMap(ev: ItineraryEvaluation, r: ItineraryResult, startPoint: GeoPoint?) {
    val primary = MaterialTheme.colorScheme.primary
    val data = remember(ev, r, startPoint, primary) {
        val visits = ev.timeline.filter { it.kind == "visit" }.mapNotNull { it.stopIndex?.let { i -> r.stops.getOrNull(i) } }
        val markers = visits.mapIndexed { n, s ->
            MapMarker(geo(s.latitude, s.longitude), "${n + 1}. ${s.name}", Color(0xFFC0392B), 24, "${n + 1}")
        }
        val all = buildList {
            startPoint?.let { add(it) }
            addAll(visits.map { geo(it.latitude, it.longitude) })
        }
        val lines = if (all.size >= 2) listOf(MapLine(all, primary.copy(alpha = 0.55f), 3f, dashed = true)) else emptyList()
        val startMarker = listOfNotNull(startPoint?.let { MapMarker(it, r.start?.name ?: "Xuất phát", Color(0xFF1E8E5A), 18) })
        lines to (startMarker + markers)
    }
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        OsmMap(Modifier.fillMaxWidth().height(230.dp), lines = data.first, markers = data.second)
        Text(
            "Số trên bản đồ là thứ tự tham quan; nét đứt chỉ nối thứ tự, không phải đường đi.",
            style = MaterialTheme.typography.labelSmall,
            color = mutedColor(),
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
        )
    }
}

/* ======================= Dong thoi gian ======================= */

@Composable
private fun severityColor(sev: String?): Color {
    val s = LocalStatusColors.current
    return when (sev) {
        "high" -> s.danger
        "medium" -> s.warn
        "low" -> s.info
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
}

@Composable
private fun severityBg(sev: String?): Color {
    val s = LocalStatusColors.current
    return when (sev) {
        "high" -> s.dangerBg
        "medium" -> s.warnBg
        "low" -> s.infoBg
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
}

/** Lich trinh ve nhu 1 tuyen xe: diem tham quan la "ga", chang di chuyen to mau theo phuong tien */
@Composable
private fun Timeline(ev: ItineraryEvaluation, stopCount: Int, onLegMap: (ItineraryTimelineItem) -> Unit) {
    var visitNo = 0
    Column {
        ev.timeline.forEachIndexed { k, item ->
            val last = k == ev.timeline.lastIndex
            when (item.kind) {
                "travel" -> {
                    val issues = ev.issues.filter { it.code in item.issues && (it.stopIndex == item.stopIndex || it.stopIndex == null) }
                    TravelRow(item, issues, onLegMap)
                }
                "wait" -> TimelineRow(item.from, bold = false, rail = { RailLine(MaterialTheme.colorScheme.outline, 2.dp) }) {
                    Text("⏳ ${item.name} · ${item.minutes.roundToInt()} phút", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                }
                "visit" -> {
                    visitNo++
                    val issues = ev.issues.filter { it.stopIndex != null && it.stopIndex == item.stopIndex && (it.code in item.issues || it.code == "HOURS_UNCERTAIN") }
                    VisitRow(item, visitNo, issues, last)
                }
                else -> TimelineRow(item.from, bold = true, rail = { TerminalNode(showLine = !last) }) {
                    Text(
                        if (item.kind == "start") "Xuất phát: ${item.name}" else "${item.name} · $stopCount điểm",
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}

@Composable
private fun TimelineRow(time: String, bold: Boolean, rail: @Composable () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
        Text(
            time,
            modifier = Modifier.width(46.dp).padding(top = 3.dp),
            style = MaterialTheme.typography.labelMedium,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
            color = if (bold) MaterialTheme.colorScheme.onSurface else mutedColor(),
            textAlign = TextAlign.End,
        )
        Box(Modifier.width(32.dp).fillMaxHeight(), contentAlignment = Alignment.TopCenter) { rail() }
        Column(Modifier.weight(1f).heightIn(min = 34.dp).padding(start = 6.dp, bottom = 12.dp), content = content)
    }
}

@Composable
private fun RailLine(color: Color, width: androidx.compose.ui.unit.Dp) {
    Box(Modifier.width(width).fillMaxHeight().background(color))
}

@Composable
private fun TerminalNode(showLine: Boolean) {
    Column(Modifier.fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.padding(top = 3.dp).size(14.dp).clip(CircleShape).border(3.dp, MaterialTheme.colorScheme.primary, CircleShape))
        if (showLine) Box(Modifier.width(3.dp).weight(1f).background(MaterialTheme.colorScheme.outlineVariant))
    }
}

@Composable
private fun VisitRow(item: ItineraryTimelineItem, number: Int, issues: List<ItineraryIssue>, last: Boolean) {
    val sev = worstSeverity(issues.map { it.severity }.filter { it != "info" })
    val nodeColor = if (sev != null) severityColor(sev) else MaterialTheme.colorScheme.primary
    TimelineRow(item.from, bold = true, rail = {
        Column(Modifier.fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(24.dp).clip(CircleShape).background(nodeColor), contentAlignment = Alignment.Center) {
                Text("$number", color = MaterialTheme.colorScheme.surface, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
            }
            if (!last) Box(Modifier.width(3.dp).weight(1f).background(MaterialTheme.colorScheme.outlineVariant))
        }
    }) {
        Text(item.name, fontWeight = FontWeight.Bold)
        Text("${item.from} – ${item.to} · ${item.minutes.roundToInt()} phút", style = MaterialTheme.typography.bodySmall, color = mutedColor())
        item.note?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = LocalStatusColors.current.danger) }
        if (issues.isNotEmpty()) {
            Spacer(Modifier.height(4.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                issues.forEach { IssueFlag(it) }
            }
        }
    }
}

@Composable
private fun TravelRow(item: ItineraryTimelineItem, issues: List<ItineraryIssue>, onLegMap: (ItineraryTimelineItem) -> Unit) {
    val leg = item.leg ?: return
    var open by remember { mutableStateOf(false) }
    val steps = leg.steps.ifEmpty { null }
    TimelineRow(item.from, bold = false, rail = {
        // Doan tuyen to mau theo phuong tien, do dai ti le so phut
        Column(Modifier.width(6.dp).fillMaxHeight().padding(vertical = 2.dp).clip(RoundedCornerShape(3.dp))) {
            if (steps == null) {
                Box(Modifier.fillMaxWidth().weight(1f).background(ModeColors.Walk.copy(alpha = 0.6f)))
            } else {
                steps.forEach { s ->
                    val w = (s.minutes + (s.waitMinutes ?: 0.0)).coerceAtLeast(1.0).toFloat()
                    Box(Modifier.fillMaxWidth().weight(w).background(if (s.mode == "WALK") ModeColors.Walk.copy(alpha = 0.55f) else modeColor(s.mode)))
                }
            }
        }
    }) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            (steps ?: emptyList()).filter { it.mode != "WALK" || it.minutes >= 1 }.forEach { s ->
                ModeBadge(s.mode, if (s.mode == "WALK") "${s.minutes.roundToInt()}'" else s.routeCode ?: modeShort(s.mode))
            }
            if (steps == null) ModeBadge("WALK", "${item.minutes.roundToInt()}'")
        }
        Text(
            buildList {
                add("${item.minutes.roundToInt()} phút")
                add(if (leg.fare > 0) money(leg.fare) else "0đ")
                add("đi bộ ${distance(leg.walking)}")
                if (leg.transfers > 0) add("${leg.transfers} lần chuyển")
            }.joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = mutedColor(),
            modifier = Modifier.padding(top = 4.dp),
        )
        if (leg.noRoute) Text("Không có xe phù hợp, ước lượng đi bộ", style = MaterialTheme.typography.bodySmall, color = LocalStatusColors.current.warn)
        leg.lastService?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = LocalStatusColors.current.warn) }
        if (issues.isNotEmpty()) {
            FlowRow(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                issues.forEach { IssueFlag(it) }
            }
        }
        if (open && steps != null) {
            Column(Modifier.padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                steps.forEach { s ->
                    Text(
                        "• ${s.instruction}" + (s.waitMinutes?.takeIf { it >= 1 }?.let { " (chờ ~${it.roundToInt()} phút)" } ?: ""),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
        Row {
            if (steps != null) TextButton(onClick = { open = !open }) { Text(if (open) "Thu gọn" else "Chi tiết") }
            TextButton(onClick = { onLegMap(item) }) {
                Icon(Icons.Filled.Map, null, Modifier.size(16.dp))
                Text(" Xem trên bản đồ")
            }
        }
    }
}

@Composable
private fun IssueFlag(issue: ItineraryIssue) {
    Text(
        issue.title,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.SemiBold,
        color = severityColor(issue.severity),
        modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(severityBg(issue.severity)).padding(horizontal = 6.dp, vertical = 2.dp),
    )
}

/* ======================= Van de ======================= */

@Composable
private fun IssuesCard(issues: List<ItineraryIssue>) {
    val counted = issues.count { it.severity != "info" }
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Vấn đề phát hiện ($counted)", fontWeight = FontWeight.Bold)
            if (issues.isEmpty()) {
                Text("Không phát hiện vấn đề nào.", style = MaterialTheme.typography.bodyMedium, color = LocalStatusColors.current.success)
            }
            issues.forEachIndexed { i, issue ->
                if (i > 0) HorizontalDivider()
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        severityLabel(issue.severity),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = severityColor(issue.severity),
                        modifier = Modifier.clip(RoundedCornerShape(50)).background(severityBg(issue.severity)).padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                    Text(issue.title, fontWeight = FontWeight.SemiBold)
                    if (issue.detail.isNotBlank()) Text(issue.detail, style = MaterialTheme.typography.bodySmall)
                    issue.suggestion?.takeIf { it.isNotBlank() }?.let { tip ->
                        Text("→ $tip", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    }
                }
            }
        }
    }
}
