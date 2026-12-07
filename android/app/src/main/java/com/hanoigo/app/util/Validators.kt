package com.hanoigo.app.util

/** Kiem tra du lieu nhap (dang ky, sua ho so) - giong quy tac ben backend */
object Validators {
    private val EMAIL = Regex("^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$")
    private val PHONE = Regex("^(0|\\+84|84)?[35789]\\d{8}$")

    fun isEmail(s: String): Boolean = EMAIL.matches(s.trim()) && !s.contains("..")

    /** Bo khoang trang, dau cham, gach ngang, ngoac: "091 234.5678" -> "0912345678" */
    fun cleanPhone(s: String): String = s.replace(Regex("[\\s.\\-()]"), "")

    /** So di dong Viet Nam: 0xxxxxxxxx, +84xxxxxxxxx, 84xxxxxxxxx (dau 3, 5, 7, 8, 9) */
    fun isVnPhone(s: String): Boolean = PHONE.matches(cleanPhone(s))
}
