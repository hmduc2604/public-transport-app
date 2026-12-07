package com.hanoigo.app.util

/**
 * Doan chu trong cau tra loi cua AI (tro ly, hoi dap dia diem, nhan xet lich trinh):
 * **dam**, *nghieng* va nhan nguon RAG [K1] (giong RichText ben web).
 */
sealed interface Inline {
    data class Plain(val text: String) : Inline
    data class Bold(val text: String) : Inline
    data class Italic(val text: String) : Inline

    /** Nhan nguon -> so thu tu trong danh sach "Nguon tham khao" (1, 2...) */
    data class Cite(val number: Int) : Inline
}

private val INLINE = Regex("\\*\\*([^*]+)\\*\\*|\\*([^*\\s][^*]*?)\\*|\\[K(\\d+)]")
private val SPACE_BEFORE_CITE = Regex("[ \\t]+(\\[K\\d+])")
private val CITE_LIST = Regex("\\[(K\\d+(?:\\s*[,;]\\s*K\\d+)+)]")

/**
 * Tach 1 dong thanh cac doan. citedIds: id nguon da trich theo thu tu backend tra ve (vd ["K3", "K1"]):
 * [K3] -> so 1, [K1] -> so 2; nhan khong co trong danh sach (AI bia) bi bo.
 */
fun parseInline(text: String, citedIds: List<String> = emptyList()): List<Inline> {
    val clean = text
        // "[K1, K2]" -> "[K1][K2]"
        .replace(CITE_LIST) { m -> m.groupValues[1].split(Regex("\\s*[,;]\\s*")).joinToString("") { "[$it]" } }
        // Nhan nguon dinh vao chu dung truoc: "Văn Miếu [K1]" -> "Văn Miếu[K1]"
        .replace(SPACE_BEFORE_CITE, "$1")
    val out = mutableListOf<Inline>()
    var last = 0
    for (m in INLINE.findAll(clean)) {
        if (m.range.first > last) out += Inline.Plain(clean.substring(last, m.range.first))
        when {
            m.groups[3] != null -> {
                val idx = citedIds.indexOf("K${m.groupValues[3]}")
                if (idx >= 0) out += Inline.Cite(idx + 1)
            }
            m.groups[1] != null -> out += Inline.Bold(m.groupValues[1])
            else -> out += Inline.Italic(m.groupValues[2])
        }
        last = m.range.last + 1
    }
    if (last < clean.length) out += Inline.Plain(clean.substring(last))
    // Gop cac doan chu thuong lien nhau (sau khi bo nhan nguon khong hop le)
    return out.fold(mutableListOf()) { acc, part ->
        val prev = acc.lastOrNull()
        if (part is Inline.Plain && prev is Inline.Plain) acc[acc.lastIndex] = Inline.Plain(prev.text + part.text) else acc += part
        acc
    }
}

/** Dong bat dau bang "- ", "* ", "• " -> gach dau dong; "## Tieu de" -> tieu de */
fun lineKind(line: String): Pair<String, String> {
    val t = line.trimStart()
    return when {
        t.startsWith("- ") || t.startsWith("* ") || t.startsWith("• ") -> "bullet" to t.drop(2).trimStart()
        t.startsWith("#") -> "heading" to t.trimStart('#').trim()
        else -> "text" to line
    }
}

/** Chuoi chi con chu (bo **, nhan nguon) - dung cho thong bao ngan */
fun plainText(text: String): String =
    text.lines().joinToString("\n") { raw ->
        val (kind, body) = lineKind(raw)
        val s = parseInline(body).joinToString("") {
            when (it) {
                is Inline.Plain -> it.text
                is Inline.Bold -> it.text
                is Inline.Italic -> it.text
                is Inline.Cite -> ""
            }
        }
        if (kind == "bullet") "• $s" else s
    }
