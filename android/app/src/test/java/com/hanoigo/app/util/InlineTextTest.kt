package com.hanoigo.app.util

import org.junit.Assert.assertEquals
import org.junit.Test

/** Van ban AI: **dam**, *nghieng*, nhan nguon RAG [K1] -> so thu tu trong "Nguon tham khao" */
class InlineTextTest {

    @Test
    fun boldAndItalic() {
        assertEquals(
            listOf(Inline.Plain("Văn Miếu "), Inline.Bold("mở cửa"), Inline.Plain(" 8h, "), Inline.Italic("nên đi sớm")),
            parseInline("Văn Miếu **mở cửa** 8h, *nên đi sớm*"),
        )
        // Dau * trong phep nhan khong phai chu nghieng
        assertEquals(listOf(Inline.Plain("5 * 3 * 2")), parseInline("5 * 3 * 2"))
    }

    @Test
    fun citations_numberedByCitedOrder() {
        assertEquals(
            listOf(Inline.Plain("Giá vé 30.000đ"), Inline.Cite(1), Inline.Plain(" và giờ mở"), Inline.Cite(2), Inline.Plain(".")),
            parseInline("Giá vé 30.000đ [K2] và giờ mở [K1].", listOf("K2", "K1")),
        )
    }

    @Test
    fun citations_listFormAndUnknownIds() {
        assertEquals(
            listOf(Inline.Plain("Theo"), Inline.Cite(2), Inline.Cite(1), Inline.Plain(".")),
            parseInline("Theo [K1, K3].", listOf("K3", "K1")),
        )
        // Nhan AI bia (khong co trong danh sach nguon) bi bo, chu hai ben duoc noi lai
        assertEquals(listOf(Inline.Plain("Đẹp lắm")), parseInline("Đẹp [K9] lắm", listOf("K1")))
    }

    @Test
    fun lineKinds() {
        assertEquals("bullet" to "Mục 1", lineKind("- Mục 1"))
        assertEquals("bullet" to "Mục", lineKind("  * Mục"))
        assertEquals("heading" to "Tiêu đề", lineKind("## Tiêu đề"))
        assertEquals("text" to "Bình thường", lineKind("Bình thường"))
    }

    @Test
    fun plainText_stripsMarkup() {
        assertEquals("Đậm\n• ý", plainText("**Đậm** [K1]\n- ý"))
    }
}
