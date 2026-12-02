package it.biblioteca.bookshelf.data

import org.junit.Assert.assertEquals
import org.junit.Test

/** The expected values come from `spineFor` of the readers' site: if one side changes, this fails. */
class SpineStyleTest {
    @Test
    fun matchesTheReadersSite() {
        val expected = mapOf(
            1L to SpineStyle(SpineCloth.Paper, 3.3f, band = false, rule = true),
            2L to SpineStyle(SpineCloth.Mustard, 3.85f, band = false, rule = false),
            3L to SpineStyle(SpineCloth.Ivory, 3.92f, band = false, rule = true),
            7L to SpineStyle(SpineCloth.Charcoal, 4.12f, band = true, rule = false),
            13L to SpineStyle(SpineCloth.Charcoal, 4.33f, band = false, rule = true),
            42L to SpineStyle(SpineCloth.Brick, 3.64f, band = false, rule = false),
            77L to SpineStyle(SpineCloth.Burgundy, 4.21f, band = true, rule = false),
            999L to SpineStyle(SpineCloth.Sage, 4.44f, band = true, rule = false),
            4096L to SpineStyle(SpineCloth.Bottle, 3.76f, band = false, rule = true),
            10000L to SpineStyle(SpineCloth.Ivory, 3.16f, band = false, rule = true),
        )
        for ((id, want) in expected) {
            val got = spineStyle(id, "Titolo")
            assertEquals("book $id", want.copy(width = 0f), got.copy(width = 0f))
            assertEquals("book $id", want.width, got.width, 0.0051f)
        }
    }
}
