package com.hanoigo.app.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Directions
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import com.hanoigo.app.data.Citation
import com.hanoigo.app.data.Session
import com.hanoigo.app.ui.account.AboutScreen
import com.hanoigo.app.ui.account.AccountScreen
import com.hanoigo.app.ui.account.HistoryScreen
import com.hanoigo.app.ui.account.OrdersScreen
import com.hanoigo.app.ui.account.ServerSettingsScreen
import com.hanoigo.app.ui.assistant.AssistantScreen
import com.hanoigo.app.ui.auth.LoginScreen
import com.hanoigo.app.ui.auth.RegisterScreen
import com.hanoigo.app.ui.directions.DirectionsScreen
import com.hanoigo.app.ui.explore.AttractionDetailScreen
import com.hanoigo.app.ui.explore.ExploreScreen
import com.hanoigo.app.ui.home.HomeScreen
import com.hanoigo.app.ui.itinerary.ItineraryScreen
import com.hanoigo.app.ui.payment.CardPaymentScreen
import com.hanoigo.app.ui.payment.PaymentScreen
import com.hanoigo.app.ui.payment.TransferPaymentScreen
import com.hanoigo.app.ui.tickets.BuyTicketScreen
import com.hanoigo.app.ui.tickets.TicketDetailScreen
import com.hanoigo.app.ui.tickets.TicketsScreen
import com.hanoigo.app.ui.transit.StationScreen
import com.hanoigo.app.ui.transit.TransitLineScreen
import kotlinx.serialization.Serializable
import kotlin.reflect.KClass

/* ---------------- Cac man hinh (type-safe navigation) ---------------- */
@Serializable data object HomeRoute
@Serializable data object DirectionsRoute
@Serializable data object ExploreRoute
@Serializable data object TicketsRoute
@Serializable data object AccountRoute

@Serializable data object LoginRoute
@Serializable data object RegisterRoute
@Serializable data class AttractionRoute(val id: Int)
@Serializable data class StationRoute(val id: Int)
@Serializable data class TransitLineRoute(val id: Int)
/** modes: phuong tien cua lo trinh (chon san ve luot); select: id loai ve chon san (tu tu van ve) */
@Serializable data class BuyTicketRoute(val modes: String = "", val select: String = "")
@Serializable data class PaymentRoute(val orderId: Int)
@Serializable data class CardPaymentRoute(val orderId: Int)
@Serializable data class TransferPaymentRoute(val orderId: Int)
@Serializable data class TicketDetailRoute(val id: Int)
@Serializable data object OrdersRoute
@Serializable data object HistoryRoute
@Serializable data object AssistantRoute
@Serializable data object ServerSettingsRoute
/** query: tham so tro ly AI tra ve (dien san cac diem); auto = kiem tra ngay */
@Serializable data class ItineraryRoute(val query: String = "", val auto: Boolean = false)
@Serializable data object AboutRoute

private data class Tab(val route: Any, val routeClass: KClass<*>, val label: String, val icon: ImageVector, val selectedIcon: ImageVector)

private val TABS = listOf(
    Tab(HomeRoute, HomeRoute::class, "Trang chủ", Icons.Outlined.Home, Icons.Filled.Home),
    Tab(DirectionsRoute, DirectionsRoute::class, "Chỉ đường", Icons.Outlined.Directions, Icons.Filled.Directions),
    Tab(ExploreRoute, ExploreRoute::class, "Khám phá", Icons.Outlined.Explore, Icons.Filled.Explore),
    Tab(TicketsRoute, TicketsRoute::class, "Vé", Icons.Outlined.ConfirmationNumber, Icons.Filled.ConfirmationNumber),
    Tab(AccountRoute, AccountRoute::class, "Tài khoản", Icons.Outlined.Person, Icons.Filled.Person),
)

/** Mo nguon tri thuc AI da trich: "/attractions/12" -> trang dia diem, "/tickets/buy" -> mua ve */
fun NavHostController.openSource(c: Citation) {
    val url = c.url.orEmpty()
    val attraction = Regex("^/attractions/(\\d+)").find(url)?.groupValues?.get(1)?.toIntOrNull()
        ?: c.sourceId?.takeIf { c.sourceType == "ATTRACTION" }
    when {
        attraction != null -> navigate(AttractionRoute(attraction))
        url.startsWith("/tickets") -> navigate(BuyTicketRoute())
    }
}

/** Chuyen sang 1 tab (giu trang thai tab cu, khong chong nhieu lan) */
fun NavHostController.openTab(route: Any) {
    navigate(route) {
        popUpTo(graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

@Composable
fun HanoiGoApp() {
    val nav = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val backStack by nav.currentBackStackEntryAsState()
    val destination = backStack?.destination
    val showBottomBar = TABS.any { tab -> destination?.hierarchy?.any { it.hasRoute(tab.routeClass) } == true }

    // Token het han / tai khoan bi khoa -> thong bao
    LaunchedEffect(Unit) {
        Session.expired.collect { snackbar.showSnackbar(it) }
    }

    Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            if (showBottomBar) {
                NavigationBar {
                    TABS.forEach { tab ->
                        val selected = destination?.hierarchy?.any { it.hasRoute(tab.routeClass) } == true
                        NavigationBarItem(
                            selected = selected,
                            onClick = { nav.openTab(tab.route) },
                            icon = { Icon(if (selected) tab.selectedIcon else tab.icon, contentDescription = null) },
                            label = { Text(tab.label) },
                        )
                    }
                }
            }
        },
    ) { padding ->
        NavHost(
            navController = nav,
            startDestination = HomeRoute,
            modifier = Modifier.padding(padding).consumeWindowInsets(padding),
        ) {
            composable<HomeRoute> { HomeScreen(nav) }
            composable<DirectionsRoute> { DirectionsScreen(nav) }
            composable<ExploreRoute> { ExploreScreen(nav) }
            composable<TicketsRoute> { TicketsScreen(nav) }
            composable<AccountRoute> { AccountScreen(nav) }

            composable<LoginRoute> { LoginScreen(nav) }
            composable<RegisterRoute> { RegisterScreen(nav) }
            composable<AttractionRoute> { AttractionDetailScreen(nav, it.toRoute<AttractionRoute>().id) }
            composable<StationRoute> { StationScreen(nav, it.toRoute<StationRoute>().id) }
            composable<TransitLineRoute> { TransitLineScreen(nav, it.toRoute<TransitLineRoute>().id) }
            composable<BuyTicketRoute> {
                val r = it.toRoute<BuyTicketRoute>()
                BuyTicketScreen(nav, r.modes, r.select)
            }
            composable<PaymentRoute> { PaymentScreen(nav, it.toRoute<PaymentRoute>().orderId) }
            composable<CardPaymentRoute> { CardPaymentScreen(nav, it.toRoute<CardPaymentRoute>().orderId) }
            composable<TransferPaymentRoute> { TransferPaymentScreen(nav, it.toRoute<TransferPaymentRoute>().orderId) }
            composable<TicketDetailRoute> { TicketDetailScreen(nav, it.toRoute<TicketDetailRoute>().id) }
            composable<OrdersRoute> { OrdersScreen(nav) }
            composable<HistoryRoute> { HistoryScreen(nav) }
            composable<AssistantRoute> { AssistantScreen(nav) }
            composable<ServerSettingsRoute> { ServerSettingsScreen(nav) }
            composable<ItineraryRoute> {
                val r = it.toRoute<ItineraryRoute>()
                ItineraryScreen(nav, r.query, r.auto)
            }
            composable<AboutRoute> { AboutScreen(nav) }
        }
    }
}
