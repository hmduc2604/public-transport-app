@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.hanoigo.app.ui.directions

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.hanoigo.app.data.RouteResult
import com.hanoigo.app.data.RouteStep
import com.hanoigo.app.ui.components.MapLine
import com.hanoigo.app.ui.components.MapMarker
import com.hanoigo.app.ui.components.ModeBadge
import com.hanoigo.app.ui.components.ModeDot
import com.hanoigo.app.ui.components.geo
import com.hanoigo.app.ui.components.modeColor
import com.hanoigo.app.ui.theme.LocalStatusColors
import com.hanoigo.app.ui.theme.ModeColors
import com.hanoigo.app.util.addMinutes
import com.hanoigo.app.util.distance
import com.hanoigo.app.util.minutes
import com.hanoigo.app.util.money
import com.hanoigo.app.util.stepTimes

fun preferenceLabel(p: String): String = when (p) {
    "FASTEST" -> "Nhanh nhất"
    "CHEAPEST" -> "Rẻ nhất"
    "LEAST_WALKING" -> "Ít đi bộ"
    "FEWEST_TRANSFERS" -> "Ít chuyển tuyến"
    else -> p
}

val PREFERENCES = listOf("FASTEST", "CHEAPEST", "LEAST_WALKING", "FEWEST_TRANSFERS")

/** Ten ngan cua 1 chang: "Bus 09A", "Metro 2A", "Đi bộ" */
fun stepTitle(step: RouteStep): String = when (step.mode) {
    "WALK" -> "Đi bộ"
    "BUS" -> "Bus ${step.routeCode.orEmpty()}".trim()
    "METRO" -> "Metro ${step.routeCode.orEmpty().removePrefix("METRO")}".trim()
    "BICYCLE" -> "Xe đạp"
    "ELECTRIC_VEHICLE" -> "Xe điện"
    else -> step.mode
}

/** The 1 phuong an: thoi gian, gio den, chuoi phuong tien, gia, di bo */
@Composable
fun RouteCard(route: RouteResult, departure: String, selected: Boolean, onClick: () -> Unit) {
    val status = LocalStatusColors.current
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(minutes(route.totalDuration), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    if (departure.isNotBlank()) {
                        Text(
                            "$departure → ${addMinutes(departure, route.totalDuration)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        if (route.fareToPay <= 0.0) "Miễn phí" else money(route.fareToPay),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    if (route.fareToPay < route.totalFare) {
                        Text("Vé tháng: -${money(route.totalFare - route.fareToPay)}", style = MaterialTheme.typography.labelSmall, color = status.success)
                    }
                }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                route.steps.forEachIndexed { i, s ->
                    if (s.mode == "WALK" && s.duration < 1) return@forEachIndexed
                    if (i > 0) {
                        Icon(
                            Icons.AutoMirrored.Filled.KeyboardArrowRight,
                            null,
                            tint = MaterialTheme.colorScheme.outline,
                            modifier = Modifier.size(18.dp).align(Alignment.CenterVertically),
                        )
                    }
                    ModeBadge(s.mode, if (s.mode == "WALK") "${s.duration.toInt()}'" else stepTitle(s))
                }
            }
            Text(
                "Đi bộ ${distance(route.walkingDistance)} · ${if (route.transfers == 0) "không chuyển tuyến" else "${route.transfers} lần chuyển"}" +
                    if (route.waitingTime >= 1) " · chờ ${minutes(route.waitingTime)}" else "",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (route.steps.any { it.serviceEnded }) {
                Text(
                    "Có chặng đã hết chuyến trong ngày",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.error,
                )
            }
            if (route.labels.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    route.labels.forEach { l ->
                        Text(
                            preferenceLabel(l),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(MaterialTheme.colorScheme.secondaryContainer)
                                .padding(horizontal = 8.dp, vertical = 2.dp),
                        )
                    }
                }
            }
        }
    }
}

/** Danh sach chang dang dong thoi gian: icon phuong tien + duong doc mau */
@Composable
fun RouteSteps(route: RouteResult, departure: String) {
    // Gio len xe = gio den tram + thoi gian cho; gio den noi khop "departure + totalDuration" tren the phuong an
    val (starts, arrival) = stepTimes(departure, route.steps.map { it.duration to (it.waitTime ?: 0.0) })
    Column {
        route.steps.forEachIndexed { i, step -> StepRow(step, starts.getOrElse(i) { "" }) }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
            Box(Modifier.size(34.dp), contentAlignment = Alignment.Center) {
                Box(Modifier.size(14.dp).clip(RoundedCornerShape(50)).background(MaterialTheme.colorScheme.error))
            }
            Text(
                "Đến nơi" + if (arrival.isNotBlank()) " lúc $arrival" else "",
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(start = 10.dp),
            )
        }
    }
}

@Composable
private fun StepRow(step: RouteStep, start: String) {
    val lineColor = if (step.mode == "WALK") MaterialTheme.colorScheme.outlineVariant else modeColor(step.mode)
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(34.dp)) {
            ModeDot(step.mode)
            Box(Modifier.width(4.dp).weight(1f).fillMaxHeight().background(lineColor))
        }
        Column(Modifier.weight(1f).padding(start = 10.dp, bottom = 14.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(stepTitle(step), fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                if (start.isNotBlank()) Text(start, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(step.instruction, style = MaterialTheme.typography.bodyMedium)
            val meta = buildList {
                add(minutes(step.duration))
                if (step.distance > 0) add(distance(step.distance))
                if ((step.numStops ?: 0) > 0) add("${step.numStops} trạm")
                if ((step.waitTime ?: 0.0) >= 1) add("chờ ${minutes(step.waitTime ?: 0.0)}")
                if (step.mode != "WALK") add(if (step.coveredByPass) "vé tháng" else if (step.fare > 0) money(step.fare) else "miễn phí")
            }
            Text(meta.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (step.serviceEnded) {
                Text(
                    "Theo lịch chạy, tuyến này đã hết chuyến sau giờ bạn tới ${step.from.name}.",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }
            if (step.nextDepartures.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Chuyến tiếp theo:", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    step.nextDepartures.take(4).forEach {
                        Text(
                            it,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant)
                                .padding(horizontal = 6.dp, vertical = 1.dp),
                        )
                    }
                }
            }
        }
    }
}

/** Duong ve + diem dau / cuoi cua 1 phuong an tren ban do */
fun routeMapData(route: RouteResult): Pair<List<MapLine>, List<MapMarker>> {
    val lines = route.steps.mapNotNull { s ->
        val pts = if (s.path.size >= 2) {
            s.path.mapNotNull { p -> if (p.size >= 2) geo(p[0], p[1]) else null }
        } else {
            listOf(geo(s.from.latitude, s.from.longitude), geo(s.to.latitude, s.to.longitude))
        }
        if (pts.size < 2) null else MapLine(pts, modeColor(s.mode), widthDp = if (s.mode == "WALK") 4f else 6f, dashed = s.mode == "WALK")
    }
    val markers = buildList {
        route.steps.firstOrNull()?.let { add(MapMarker(geo(it.from.latitude, it.from.longitude), it.from.name.ifBlank { "Điểm đi" }, Color(0xFF1E8E5A), 18)) }
        // Diem len / xuong xe giua cac chang
        route.steps.drop(1).forEach { s ->
            if (s.mode != "WALK") add(MapMarker(geo(s.from.latitude, s.from.longitude), s.from.name, modeColor(s.mode), 12))
        }
        route.steps.lastOrNull()?.let { add(MapMarker(geo(it.to.latitude, it.to.longitude), it.to.name.ifBlank { "Điểm đến" }, Color(0xFFC0392B), 18)) }
    }
    return lines to markers
}

/** Mau duong di bo tren ban do */
val WalkColor = ModeColors.Walk
