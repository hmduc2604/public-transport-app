// File cau hinh chung cho moi module (chi khai bao plugin, khong ap dung o day)
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
}
