@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.account

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import com.hanoigo.app.BuildConfig
import com.hanoigo.app.ui.theme.Brand
import com.hanoigo.app.ui.theme.BrandDeep
import com.hanoigo.app.ui.theme.ModeColors
import com.hanoigo.app.ui.theme.Ochre

/* Thong tin do an va nhom (giong frontend/src/data/team.ts - trang "Ve chung toi" ben web) */
private const val PROJECT_TITLE = "Xây dựng hệ thống hỗ trợ tra cứu và lập lộ trình giao thông công cộng đa phương thức"
private const val SCHOOL = "Học viện Công nghệ Bưu chính Viễn thông"
private const val FACULTY = "Khoa Công nghệ Thông tin 1 · Khóa 2022 – 2027"
private const val SUPERVISOR = "TS. Kim Ngọc Bách"

private data class Part(val id: Int, val title: String, val desc: String, val color: Color)

private val PARTS = listOf(
    Part(
        1, "Bản đồ, mạng lưới và tìm đường",
        "Dữ liệu trạm, tuyến, lịch chạy; thuật toán tìm lộ trình đa phương thức theo 4 tiêu chí; đường phố và đường ray thật; tìm địa chỉ có số nhà; quản trị mạng lưới.",
        ModeColors.Bus,
    ),
    Part(
        2, "Người dùng, vé và thanh toán",
        "Đăng ký xác minh email, đăng nhập; vé lượt, vé tháng và bảng giá; thanh toán thẻ và VietQR có chế độ thử nghiệm; vé QR, soát vé, lịch sử chuyến đi.",
        ModeColors.Metro,
    ),
    Part(
        3, "Khám phá, AI và nền tảng hệ thống",
        "Điểm tham quan và gợi ý theo sở thích; trợ lý AI, kho tri thức RAG, kiểm tra và tối ưu lịch trình; kiến trúc, cơ sở dữ liệu, bảo mật, trang quản trị và thống kê.",
        ModeColors.Bicycle,
    ),
)

private data class Member(val name: String, val studentId: String, val part: Int, val leader: Boolean = false)

private val TEAM = listOf(
    Member("Hoàng Minh Đức", "B22DCCN225", 3),
    Member("Đỗ Chí Thành", "B22DCVT512", 2, leader = true),
    Member("Trịnh Quang Bách", "B22DCVT045", 1),
)

/** Gioi thieu ung dung, do an va nhom thuc hien */
@Composable
fun AboutScreen(nav: NavHostController) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Giới thiệu") },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") } },
            )
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Card(colors = CardDefaults.cardColors(containerColor = BrandDeep, contentColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("Hanoi", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                        Text("Go", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = Ochre)
                        Text(
                            "  Android ${BuildConfig.VERSION_NAME}",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White.copy(alpha = 0.7f),
                            modifier = Modifier.padding(bottom = 4.dp),
                        )
                    }
                    Text(
                        "Tìm đường đa phương thức (xe buýt, Metro, xe đạp, xe điện công cộng), kiểm tra lịch trình, khám phá địa điểm và mua vé điện tử ở Hà Nội. " +
                            "Dùng chung tài khoản và dữ liệu với trang web HanoiGo.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.88f),
                    )
                }
            }

            Section("Đồ án tốt nghiệp") {
                Text(PROJECT_TITLE, fontWeight = FontWeight.SemiBold)
                Text(SCHOOL, style = MaterialTheme.typography.bodyMedium)
                Text(FACULTY, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("Giảng viên hướng dẫn: $SUPERVISOR", style = MaterialTheme.typography.bodyMedium)
            }

            Section("Nhóm thực hiện") {
                TEAM.forEachIndexed { i, m ->
                    if (i > 0) HorizontalDivider()
                    val part = PARTS.first { it.id == m.part }
                    Row(Modifier.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(44.dp).clip(CircleShape).background(part.color), contentAlignment = Alignment.Center) {
                            Text(m.name.trim().split(' ').last().take(1), color = Color.White, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                        }
                        Column(Modifier.padding(start = 12.dp).weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(m.name, fontWeight = FontWeight.Bold)
                                if (m.leader) {
                                    Text(
                                        "Trưởng nhóm",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = Brand,
                                        modifier = Modifier
                                            .padding(start = 8.dp)
                                            .clip(RoundedCornerShape(50))
                                            .background(Ochre)
                                            .padding(horizontal = 8.dp, vertical = 2.dp),
                                    )
                                }
                            }
                            Text(m.studentId, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("Phần ${part.id}: ${part.title}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }

            Section("Ba phần của hệ thống") {
                PARTS.forEach { p ->
                    Row(Modifier.padding(vertical = 4.dp)) {
                        Box(Modifier.padding(top = 4.dp).size(width = 4.dp, height = 40.dp).background(p.color, RoundedCornerShape(2.dp)))
                        Column(Modifier.padding(start = 10.dp)) {
                            Text("${p.id}. ${p.title}", fontWeight = FontWeight.SemiBold)
                            Text(p.desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }

            Text(
                "Ứng dụng này dành cho khách hàng; quản trị hệ thống (mạng lưới, vé, đối soát, người dùng, kho tri thức AI) dùng trên trang web.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            content()
        }
    }
}
