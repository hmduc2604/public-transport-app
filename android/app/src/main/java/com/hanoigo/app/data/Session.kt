package com.hanoigo.app.data

import android.content.Context
import android.content.SharedPreferences
import com.hanoigo.app.BuildConfig
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Phien dang nhap + dia chi may chu, luu trong SharedPreferences (giong localStorage 'pta_token' ben web).
 * JWT stateless: dang xuat = xoa token o may.
 */
object Session {
    private const val PREFS = "hanoigo"
    private const val KEY_TOKEN = "token"
    private const val KEY_USER = "user"
    private const val KEY_SERVER = "server"

    private lateinit var prefs: SharedPreferences

    @Volatile
    var token: String? = null
        private set

    private val _user = MutableStateFlow<User?>(null)
    val user: StateFlow<User?> = _user.asStateFlow()

    private val _server = MutableStateFlow(BuildConfig.DEFAULT_SERVER)
    val server: StateFlow<String> = _server.asStateFlow()
    val serverUrl: String get() = _server.value

    /** Token het han / tai khoan bi khoa -> man hinh hien thong bao dang nhap lai */
    private val _expired = MutableSharedFlow<String>(extraBufferCapacity = 1)
    val expired: SharedFlow<String> = _expired.asSharedFlow()

    val isLoggedIn: Boolean get() = token != null

    fun init(context: Context) {
        prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        token = prefs.getString(KEY_TOKEN, null)
        _user.value = prefs.getString(KEY_USER, null)?.let {
            runCatching { ApiClient.json.decodeFromString(User.serializer(), it) }.getOrNull()
        }
        if (token == null) _user.value = null
        _server.value = prefs.getString(KEY_SERVER, null) ?: BuildConfig.DEFAULT_SERVER
    }

    fun signIn(auth: AuthResponse) {
        token = auth.token
        _user.value = auth.user
        prefs.edit()
            .putString(KEY_TOKEN, auth.token)
            .putString(KEY_USER, ApiClient.json.encodeToString(User.serializer(), auth.user))
            .apply()
    }

    fun updateUser(user: User) {
        _user.value = user
        prefs.edit().putString(KEY_USER, ApiClient.json.encodeToString(User.serializer(), user)).apply()
    }

    fun signOut() {
        token = null
        _user.value = null
        prefs.edit().remove(KEY_TOKEN).remove(KEY_USER).apply()
    }

    /** Backend tra 401 khi dang co token: token het han hoac tai khoan bi khoa / xoa */
    fun onUnauthorized() {
        if (token == null) return
        signOut()
        _expired.tryEmit("Phiên đăng nhập đã hết hạn hoặc tài khoản không còn hoạt động. Vui lòng đăng nhập lại.")
    }

    fun setServer(url: String) {
        val clean = url.trim().trimEnd('/').let { if (it.startsWith("http://") || it.startsWith("https://")) it else "http://$it" }
        _server.value = clean
        prefs.edit().putString(KEY_SERVER, clean).apply()
        Catalog.clear()
    }
}
