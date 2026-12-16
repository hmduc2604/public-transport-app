package com.hanoigo.app.util

import java.text.Normalizer
import java.time.YearMonth

/**
 * Kiem tra the ngan hang phia app (backend kiem tra lai lan nua) - giong trang thanh toan the ben web.
 * Tach rieng khoi giao dien de viet unit test.
 */
object CardRules {

    const val DOMESTIC = "DOMESTIC"
    const val INTERNATIONAL = "INTERNATIONAL"

    /** Hang the tu dau so (BIN): NAPAS 9704, Visa 4, Mastercard 51-55 / 2221-2720, JCB 3528-3589, AMEX 34/37 */
    fun brand(n: String): String = when {
        n.startsWith("9704") -> "NAPAS"
        n.startsWith("4") -> "VISA"
        Regex("^(5[1-5]|2(2[2-9]|[3-6]\\d|7[01]|720))").containsMatchIn(n) -> "MASTERCARD"
        Regex("^35(2[89]|[3-8]\\d)").containsMatchIn(n) -> "JCB"
        Regex("^3[47]").containsMatchIn(n) -> "AMEX"
        else -> ""
    }

    /** Thuat toan Luhn (so kiem tra cua so the) */
    fun luhn(n: String): Boolean {
        if (n.isEmpty() || n.any { !it.isDigit() }) return false
        var sum = 0
        var dbl = false
        for (i in n.indices.reversed()) {
            var d = n[i] - '0'
            if (dbl) {
                d *= 2
                if (d > 9) d -= 9
            }
            sum += d
            dbl = !dbl
        }
        return sum % 10 == 0
    }

    /** So chu so toi da duoc nhap: AMEX 15, con lai 19 */
    fun maxLength(n: String): Int = if (brand(n) == "AMEX") 15 else 19

    /** Vi tri dau cach (tinh theo chu so) khi hien so the: AMEX 4-6-5, con lai nhom 4 */
    fun breaks(n: String): List<Int> = if (brand(n) == "AMEX") listOf(4, 10) else listOf(4, 8, 12, 16)

    /** "4242424242424242" -> "4242 4242 4242 4242" (AMEX "3782 822463 10005") */
    fun format(n: String): String {
        val cuts = breaks(n).filter { it < n.length }
        val sb = StringBuilder()
        n.forEachIndexed { i, c ->
            if (i in cuts) sb.append(' ')
            sb.append(c)
        }
        return sb.toString()
    }

    /** Vi tri con tro: chu so thu [offset] -> vi tri trong chuoi da chen dau cach */
    fun toDisplayOffset(n: String, offset: Int): Int {
        val o = offset.coerceIn(0, n.length)
        return o + breaks(n).count { it < o && it < n.length }
    }

    /** Vi tri con tro trong chuoi hien thi -> chu so thu may */
    fun toRawOffset(n: String, displayOffset: Int): Int {
        val spaces = breaks(n).filter { it < n.length }.mapIndexed { k, b -> b + k }
        return (displayOffset - spaces.count { it < displayOffset }).coerceIn(0, n.length)
    }

    /** 4 chu so "0130" -> "01/30" */
    fun expiryText(d: String): String = if (d.length > 2) d.take(2) + "/" + d.drop(2) else d

    fun expiryToDisplayOffset(d: String, offset: Int): Int {
        val o = offset.coerceIn(0, d.length)
        return if (d.length > 2 && o > 2) o + 1 else o
    }

    fun expiryToRawOffset(d: String, displayOffset: Int): Int =
        (if (d.length > 2 && displayOffset > 2) displayOffset - 1 else displayOffset).coerceIn(0, d.length)

    /**
     * O "Ten chu the" giu nguyen chu nguoi dung go: neu doi chu (in hoa, bo dau) ngay trong luc ban phim
     * dang ghep chu thi ban phim mat dong bo va nuot chu ("nguyen van an" -> "NYNA A").
     * O day chi bo ky tu khong the in tren the (so, ky hieu, chu khong phai Latin); in hoa la viec cua [holderDisplay].
     */
    fun holderInput(raw: String): String =
        raw.filter { it == ' ' || it.category == CharCategory.NON_SPACING_MARK || holderChar(it) in 'A'..'Z' }.take(50)

    /** Chu hien trong o nhap: IN HOA, khong dau, moi ky tu ra dung 1 ky tu nen con tro khong bi lech */
    fun holderDisplay(raw: String): String = buildString(raw.length) { raw.forEach { append(holderChar(it)) } }

    /** 'ễ' -> 'E', 'đ' -> 'D'; dau tach rieng (to hop) -> ky tu rong khong chiem cho */
    private fun holderChar(c: Char): Char = when {
        c == 'đ' || c == 'Đ' -> 'D'
        c.category == CharCategory.NON_SPACING_MARK -> '\u200B'
        else -> Normalizer.normalize(c.toString(), Normalizer.Form.NFD)[0].uppercaseChar()
    }

    /** "Giao dich the •••• 0002 bi tu choi: <ly do cua ngan hang>." - khong lap dau cham, khong lap loi khuyen "Vui long..." */
    fun declinedNotice(last4: String?, note: String?): String {
        val reason = note?.trim()?.trimEnd('.', ' ').orEmpty()
        val head = "Giao dịch thẻ •••• ${last4.orEmpty()} bị từ chối" + if (reason.isNotEmpty()) ": $reason" else ""
        return head + if (reason.contains("vui lòng", ignoreCase = true)) "." else ". Vui lòng thử lại."
    }

    /**
     * Loi theo tung truong (khoa giong backend: cardNumber, cardHolder, expiry, cvv, bankBin).
     * Thẻ quốc tế: ngay het han khong o qua khu; the ATM noi dia: ngay phat hanh khong o tuong lai.
     */
    fun validate(
        kind: String,
        number: String,
        holder: String,
        expiry: String,
        cvv: String,
        hasBank: Boolean,
        now: YearMonth = YearMonth.now(HANOI_ZONE),
    ): Map<String, String> {
        val e = linkedMapOf<String, String>()
        val domestic = kind == DOMESTIC
        val b = brand(number)
        if (domestic) {
            if (!hasBank) e["bankBin"] = "Chọn ngân hàng phát hành thẻ"
            if (b != "NAPAS" || number.length !in listOf(16, 19)) e["cardNumber"] = "Thẻ ATM nội địa có 16 hoặc 19 số, bắt đầu bằng 9704"
        } else {
            if (b !in listOf("VISA", "MASTERCARD", "JCB", "AMEX")) e["cardNumber"] = "Chỉ nhận thẻ Visa, Mastercard, JCB, American Express"
            else if (number.length < 13 || !luhn(number)) e["cardNumber"] = "Số thẻ không hợp lệ"
            val len = if (b == "AMEX") 4 else 3
            if (cvv.length != len || cvv.any { !it.isDigit() }) e["cvv"] = "CVV gồm $len chữ số ở mặt sau thẻ"
        }
        if (!Regex("^[A-Z ]{2,50}$").matches(holder.trim())) e["cardHolder"] = "Nhập tên in trên thẻ (không dấu)"
        val mm = expiry.take(2).toIntOrNull()
        val yy = expiry.drop(2).toIntOrNull()
        if (expiry.length != 4 || mm == null || yy == null || mm !in 1..12) {
            e["expiry"] = "Định dạng MM/YY"
        } else {
            val value = YearMonth.of(2000 + yy, mm)
            if (!domestic && value.isBefore(now)) e["expiry"] = "Thẻ đã hết hạn"
            if (domestic && value.isAfter(now)) e["expiry"] = "Ngày phát hành không thể ở tương lai"
        }
        return e
    }
}
