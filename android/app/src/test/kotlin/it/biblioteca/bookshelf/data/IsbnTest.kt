package it.biblioteca.bookshelf.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class IsbnTest {
    @Test
    fun acceptsValidIsbn13() {
        assertEquals("9788804668237", Isbn.normalize("9788804668237"))
        assertEquals("9791032305690", Isbn.normalize("9791032305690"))
    }

    @Test
    fun acceptsDashesAndSpaces() {
        assertEquals("9780306406157", Isbn.normalize("978-0-306-40615-7"))
        assertEquals("9780306406157", Isbn.normalize(" 978 0306 40615 7"))
    }

    @Test
    fun convertsIsbn10To13() {
        assertEquals("9780306406157", Isbn.normalize("0-306-40615-2"))
    }

    @Test
    fun acceptsIsbn10WithXCheckDigit() {
        assertEquals("9780439420891", Isbn.normalize("043942089x"))
    }

    @Test
    fun rejectsWrongCheckDigits() {
        assertNull(Isbn.normalize("9788804668238"))
        assertNull(Isbn.normalize("0306406153"))
    }

    @Test
    fun rejectsOtherProductsAndGarbage() {
        // A valid EAN-13 of a grocery product: not a book.
        assertNull(Isbn.normalize("4006381333931"))
        assertNull(Isbn.normalize(""))
        assertNull(Isbn.normalize("97888046682"))
        assertNull(Isbn.normalize("97888O4668237"))
    }
}
