@file:OptIn(ExperimentalMaterial3Api::class)

package com.hanoigo.app.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.NavHostController
import com.hanoigo.app.ui.LoginRoute

/**
 * Ca man hinh chi danh cho thanh vien (giong trang web va API): thanh tieu de co nut quay lai
 * + loi moi dang nhap. Dang nhap xong man hinh dang nhap quay lai day -> hien noi dung that.
 * Dung cho: chi tiet dia diem, kiem tra lich trinh (tim lo trinh chan ngay o nut "Tim duong").
 */
@Composable
fun LoginGateScreen(nav: NavHostController, title: String, message: String) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(title) },
                navigationIcon = {
                    if (nav.previousBackStackEntry != null) {
                        IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại") }
                    }
                },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            LoginRequired(message, onLogin = { nav.navigate(LoginRoute) })
        }
    }
}
