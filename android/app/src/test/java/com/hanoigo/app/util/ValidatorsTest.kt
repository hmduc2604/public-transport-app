package com.hanoigo.app.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Kiem tra email / so dien thoai khi dang ky, sua ho so */
class ValidatorsTest {

    @Test
    fun email() {
        assertTrue(Validators.isEmail("an@example.com"))
        assertTrue(Validators.isEmail(" an.nguyen+test@mail.vn "))
        assertFalse(Validators.isEmail("an@example"))
        assertFalse(Validators.isEmail("an@@example.com"))
        assertFalse(Validators.isEmail("a b@example.com"))
        assertFalse(Validators.isEmail("an..b@example.com"))
        assertFalse(Validators.isEmail(""))
    }

    @Test
    fun vietnamesePhone() {
        assertTrue(Validators.isVnPhone("0912345678"))
        assertTrue(Validators.isVnPhone("+84912345678"))
        assertTrue(Validators.isVnPhone("84 912 345 678"))
        assertTrue(Validators.isVnPhone("091.234.5678"))
        assertFalse(Validators.isVnPhone("0212345678"))
        assertFalse(Validators.isVnPhone("091234567"))
        assertFalse(Validators.isVnPhone("abc"))
        assertEquals("0912345678", Validators.cleanPhone("(091) 234-5678"))
    }
}
