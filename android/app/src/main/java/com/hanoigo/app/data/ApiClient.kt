package com.hanoigo.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.serializer
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Loi tu backend (hoac loi mang). Giong ApiError ben web:
 * message hien cho nguoi dung, errorCode de xu ly rieng (vd INVALID_CREDENTIALS), details = loi theo tung truong.
 */
class ApiException(
    message: String,
    val status: Int,
    val code: String? = null,
    val details: Map<String, String> = emptyMap(),
) : Exception(message)

/** Thong bao loi de hien thi (loi theo truong duoc noi vao sau) */
fun Throwable.userMessage(): String = when (this) {
    is ApiException -> if (details.isEmpty()) message.orEmpty() else "${message}: ${details.values.joinToString("; ")}"
    else -> message ?: "Đã có lỗi xảy ra"
}

/**
 * HTTP client dung chung: tu gan JWT, tu boc { success, data, message } cua backend /api/v1.
 * Dia chi may chu lay tu Session.serverUrl (doi duoc trong app).
 */
object ApiClient {
    val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        coerceInputValues = true
        isLenient = true
    }

    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()

    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        // Tro ly AI / tu van ve goi Gemini co the mat 20-60 giay
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    /** Client tai anh (Coil): gui User-Agent rieng (Wikimedia yeu cau) */
    val imageClient: OkHttpClient by lazy {
        http.newBuilder()
            .readTimeout(30, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                chain.proceed(chain.request().newBuilder().header("User-Agent", "HanoiGo-Android/1.0").build())
            }
            .build()
    }

    private fun buildUrl(path: String, query: Map<String, Any?>): HttpUrl {
        val base = Session.serverUrl.trim().trimEnd('/') + "/api/v1"
        val url = (base + path).toHttpUrlOrNull()
            ?: throw ApiException("Địa chỉ máy chủ không hợp lệ: ${Session.serverUrl}", 0, "BAD_SERVER_URL")
        return url.newBuilder().apply {
            query.forEach { (k, v) ->
                val s = v?.toString()
                if (!s.isNullOrEmpty()) addQueryParameter(k, s)
            }
        }.build()
    }

    /** Goi API, tra ve phan "data" (JsonElement) */
    suspend fun raw(method: String, path: String, query: Map<String, Any?> = emptyMap(), body: JsonElement? = null): JsonElement =
        withContext(Dispatchers.IO) {
            val url = buildUrl(path, query)
            val requestBody = when {
                body != null -> json.encodeToString(JsonElement.serializer(), body).toRequestBody(JSON_TYPE)
                method == "POST" || method == "PUT" || method == "PATCH" -> "{}".toRequestBody(JSON_TYPE)
                else -> null
            }
            val token = Session.token
            val request = Request.Builder()
                .url(url)
                .method(method, requestBody)
                .header("Accept", "application/json")
                .apply { if (token != null) header("Authorization", "Bearer $token") }
                .build()

            val response = try {
                http.newCall(request).execute()
            } catch (e: IOException) {
                throw ApiException(
                    "Không kết nối được máy chủ ${Session.serverUrl}. Kiểm tra backend đã chạy và địa chỉ máy chủ (Tài khoản → Máy chủ).",
                    0,
                    "NETWORK_ERROR",
                )
            }
            response.use { r ->
                val text = r.body.string()
                val obj: JsonObject? = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
                val success = (obj?.get("success") as? JsonPrimitive)?.booleanOrNull
                if (!r.isSuccessful || obj == null || success == false) {
                    if (r.code == 401 && token != null) Session.onUnauthorized()
                    val message = (obj?.get("message") as? JsonPrimitive)?.contentOrNull
                        ?: if (r.code >= 500) "Máy chủ đang khởi động lại hoặc chưa chạy, vui lòng thử lại." else "Lỗi ${r.code}"
                    val code = (obj?.get("errorCode") as? JsonPrimitive)?.contentOrNull
                    val details = (obj?.get("details") as? JsonObject)
                        ?.mapValues { (_, v) -> (v as? JsonPrimitive)?.contentOrNull ?: v.toString() }
                        .orEmpty()
                    throw ApiException(message, r.code, code, details)
                }
                obj["data"] ?: JsonNull
            }
        }

    suspend inline fun <reified T> get(path: String, query: Map<String, Any?> = emptyMap()): T =
        json.decodeFromJsonElement(serializer<T>(), raw("GET", path, query))

    suspend inline fun <reified T> post(path: String, body: JsonElement? = null): T =
        json.decodeFromJsonElement(serializer<T>(), raw("POST", path, body = body))

    suspend inline fun <reified T> put(path: String, body: JsonElement? = null): T =
        json.decodeFromJsonElement(serializer<T>(), raw("PUT", path, body = body))

    /** Goi API khong can doc du lieu tra ve */
    suspend fun send(method: String, path: String, body: JsonElement? = null) {
        raw(method, path, body = body)
    }

    /** Duong dan anh: "/images/..." -> anh tren backend; URL day du giu nguyen */
    fun imageUrl(path: String?): String? = when {
        path.isNullOrBlank() -> null
        path.startsWith("http://") || path.startsWith("https://") -> path
        else -> Session.serverUrl.trim().trimEnd('/') + (if (path.startsWith("/")) path else "/$path")
    }

    /** Kiem tra ket noi: GET /api/v1/health */
    suspend fun ping(serverUrl: String): String = withContext(Dispatchers.IO) {
        val url = (serverUrl.trim().trimEnd('/') + "/api/v1/health").toHttpUrlOrNull()
            ?: throw ApiException("Địa chỉ không hợp lệ (vd: http://10.0.2.2:5000)", 0)
        try {
            http.newBuilder().connectTimeout(5, TimeUnit.SECONDS).readTimeout(8, TimeUnit.SECONDS).build()
                .newCall(Request.Builder().url(url).build()).execute().use { r ->
                    if (!r.isSuccessful) throw ApiException("Máy chủ trả lỗi ${r.code}", r.code)
                    val obj = runCatching { json.parseToJsonElement(r.body.string()).jsonObject }.getOrNull()
                    val ok = (obj?.get("success") as? JsonPrimitive)?.booleanOrNull == true
                    if (!ok) throw ApiException("Đây không phải backend HanoiGo", r.code)
                    "Kết nối thành công"
                }
        } catch (e: IOException) {
            throw ApiException("Không kết nối được $serverUrl (${e.javaClass.simpleName})", 0)
        }
    }
}
