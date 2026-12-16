package com.hanoigo.app.util

/**
 * Tim khong dau trong danh sach: "ho guom" khop "Hồ Gươm", "van mieu" khop "Văn Miếu – Quốc Tử Giám".
 * Moi tu khoa deu phai xuat hien; uu tien ten bat dau bang tu khoa, roi ten chua ca cum tu khoa.
 */
fun <T> searchByText(items: List<T>, query: String, limit: Int, text: (T) -> String): List<T> {
    val q = normalizeVi(query)
    if (q.isBlank()) return items.take(limit)
    val words = q.split(' ').filter { it.isNotBlank() }
    return items
        .map { it to normalizeVi(text(it)) }
        .filter { (_, name) -> words.all { name.contains(it) } }
        .sortedBy { (_, name) -> if (name.startsWith(q)) 0 else if (name.contains(q)) 1 else 2 }
        .take(limit)
        .map { it.first }
}
