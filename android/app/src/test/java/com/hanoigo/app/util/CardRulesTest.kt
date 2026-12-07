package com.hanoigo.app.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.YearMonth

/** Kiem tra the ngan hang phia app (cung quy tac voi backend /payments/card) */
class CardRulesTest {
    private val now = YearMonth.of(2026, 12)

    @Test
    fun brand_fromBin() {
        assertEquals("VISA", CardRules.brand("4242424242424242"))
        assertEquals("MASTERCARD", CardRules.brand("5555555555554444"))
        assertEquals("MASTERCARD", CardRules.brand("2223000048400011"))
        assertEquals("JCB", CardRules.brand("3530111333300000"))
        assertEquals("AMEX", CardRules.brand("378282246310005"))
        assertEquals("NAPAS", CardRules.brand("9704000000000018"))
        assertEquals("", CardRules.brand("6011111111111117"))
    }

    @Test
    fun luhn_checksum() {
        assertTrue(CardRules.luhn("4242424242424242"))
        assertTrue(CardRules.luhn("5555555555554444"))
        assertTrue(CardRules.luhn("378282246310005"))
        assertFalse(CardRules.luhn("4242424242424241"))
        assertFalse(CardRules.luhn(""))
        assertFalse(CardRules.luhn("42a2"))
    }

    @Test
    fun format_groupsDigits() {
        assertEquals("4242 4242 4242 4242", CardRules.format("4242424242424242"))
        assertEquals("4242 4", CardRules.format("42424"))
        assertEquals("4242", CardRules.format("4242"))
        assertEquals("3782 822463 10005", CardRules.format("378282246310005"))
        assertEquals("9704 0000 0000 0000 018", CardRules.format("9704000000000000018"))
        assertEquals(15, CardRules.maxLength("37"))
        assertEquals(19, CardRules.maxLength("4"))
    }

    @Test
    fun cursor_staysAtEndWhileTyping() {
        // Go chu so thu 5: con tro phai o cuoi "4242 4" (truoc day bi nhay lui 1 o)
        assertEquals(6, CardRules.toDisplayOffset("42424", 5))
        assertEquals(9, CardRules.toDisplayOffset("42424242", 8))
        assertEquals(4, CardRules.toDisplayOffset("42424242", 4))
        assertEquals(8, CardRules.toRawOffset("42424242", 9))
        assertEquals(4, CardRules.toRawOffset("42424242", 5))
        assertEquals(0, CardRules.toRawOffset("42424242", 0))
    }

    @Test
    fun cursor_roundTripForEveryPosition() {
        listOf("4242424242424242", "378282246310005", "9704000000000000018", "424", "").forEach { n ->
            for (o in 0..n.length) {
                val shown = CardRules.toDisplayOffset(n, o)
                assertTrue(shown in 0..CardRules.format(n).length)
                assertEquals("$n @$o", o, CardRules.toRawOffset(n, shown))
            }
        }
    }

    @Test
    fun expiry_slashIsDisplayOnly() {
        assertEquals("01/30", CardRules.expiryText("0130"))
        assertEquals("01", CardRules.expiryText("01"))
        assertEquals(4, CardRules.expiryToDisplayOffset("013", 3))
        assertEquals(2, CardRules.expiryToDisplayOffset("013", 2))
        assertEquals(3, CardRules.expiryToRawOffset("013", 4))
        assertEquals(2, CardRules.expiryToRawOffset("013", 3))
        assertEquals(2, CardRules.expiryToRawOffset("01", 2))
    }

    @Test
    fun validate_internationalOk() {
        val e = CardRules.validate(CardRules.INTERNATIONAL, "4242424242424242", "NGUYEN VAN A", "1230", "123", hasBank = false, now = now)
        assertTrue(e.toString(), e.isEmpty())
    }

    @Test
    fun validate_internationalErrors() {
        val expired = CardRules.validate(CardRules.INTERNATIONAL, "4242424242424242", "NGUYEN VAN A", "1125", "123", false, now)
        assertEquals("Thẻ đã hết hạn", expired["expiry"])

        val amex = CardRules.validate(CardRules.INTERNATIONAL, "378282246310005", "A B", "1230", "123", false, now)
        assertEquals("CVV gồm 4 chữ số ở mặt sau thẻ", amex["cvv"])

        val badLuhn = CardRules.validate(CardRules.INTERNATIONAL, "4242424242424241", "NGUYEN VAN A", "1230", "123", false, now)
        assertEquals("Số thẻ không hợp lệ", badLuhn["cardNumber"])

        val discover = CardRules.validate(CardRules.INTERNATIONAL, "6011111111111117", "NGUYEN VAN A", "1230", "123", false, now)
        assertTrue(discover["cardNumber"]!!.startsWith("Chỉ nhận thẻ"))

        val month = CardRules.validate(CardRules.INTERNATIONAL, "4242424242424242", "NGUYEN VAN A", "1330", "123", false, now)
        assertEquals("Định dạng MM/YY", month["expiry"])

        val holder = CardRules.validate(CardRules.INTERNATIONAL, "4242424242424242", "nguyen", "1230", "123", false, now)
        assertTrue(holder.containsKey("cardHolder"))
    }

    @Test
    fun validate_domesticNapas() {
        val ok = CardRules.validate(CardRules.DOMESTIC, "9704000000000018", "NGUYEN VAN A", "0124", "", hasBank = true, now = now)
        assertTrue(ok.toString(), ok.isEmpty())

        val noBank = CardRules.validate(CardRules.DOMESTIC, "9704000000000018", "NGUYEN VAN A", "0124", "", hasBank = false, now = now)
        assertEquals(setOf("bankBin"), noBank.keys)

        val future = CardRules.validate(CardRules.DOMESTIC, "9704000000000018", "NGUYEN VAN A", "0127", "", true, now)
        assertEquals("Ngày phát hành không thể ở tương lai", future["expiry"])

        val visaAsDomestic = CardRules.validate(CardRules.DOMESTIC, "4242424242424242", "NGUYEN VAN A", "0124", "", true, now)
        assertTrue(visaAsDomestic.containsKey("cardNumber"))
    }

    @Test
    fun holder_typedTextKeptDisplayUppercase() {
        // o nhap giu chu goc (ban phim khong bi mat dong bo), chi hien IN HOA khong dau
        assertEquals("nguyen van an", CardRules.holderInput("nguyen van an"))
        assertEquals("NGUYEN VAN AN", CardRules.holderDisplay("nguyen van an"))
        assertEquals("DO CHI THANH", CardRules.holderDisplay("Đỗ Chí Thành"))
        // cung do dai -> con tro khong lech, ke ca dau to hop tach rieng
        val decomposed = "Nguye\u0302\u0303n"
        assertEquals(decomposed.length, CardRules.holderDisplay(decomposed).length)
        assertEquals("NGUYEN", CardRules.holderDisplay(decomposed).replace("\u200B", ""))
        // bo so / ky hieu / chu khong in duoc tren the
        assertEquals("tran thi b", CardRules.holderInput("tran1 thi_ b!"))
        assertEquals("an ", CardRules.holderInput("an 李"))
        // gia tri gui di khop voi chu dang hien
        assertEquals("TRAN THI BICH", toCardHolder(CardRules.holderInput("trần thị  bích")))
    }


    @Test
    fun declinedNotice_noDoublePeriodOrRepeatedAdvice() {
        assertEquals(
            "Giao dịch thẻ •••• 0002 bị từ chối: Ngân hàng từ chối giao dịch. Vui lòng dùng thẻ khác.",
            CardRules.declinedNotice("0002", "Ngân hàng từ chối giao dịch. Vui lòng dùng thẻ khác."),
        )
        assertEquals("Giao dịch thẻ •••• 0002 bị từ chối: Thẻ đã hết hạn. Vui lòng thử lại.", CardRules.declinedNotice("0002", "Thẻ đã hết hạn."))
        assertEquals("Giao dịch thẻ •••• 1234 bị từ chối. Vui lòng thử lại.", CardRules.declinedNotice("1234", null))
    }

}
