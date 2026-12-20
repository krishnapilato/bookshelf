package it.biblioteca.bookshelf.ui.library

import org.junit.Assert.assertEquals
import org.junit.Test

/** Rows of 100 with 10 between them, open from 200 to 800. */
class PileTest {
    private fun depth(y: Float, bottom: Float = 800f) = pileDepth(y, height = 100f, gap = 10f, top = 200f, bottom)

    @Test
    fun betweenTheTwoLinesARowLiesOpen() {
        listOf(200f, 450f, 700f).forEach { assertEquals(0f, depth(it), 0f) }
    }

    @Test
    fun aRowIsBehindExactlyWhenTheNextTookItsPlace() {
        assertEquals(-0.5f, depth(145f), 0.001f)
        assertEquals(-1f, depth(90f), 0.001f)
        assertEquals(-1f, depth(-500f), 0f)
        assertEquals(0.5f, depth(755f), 0.001f)
        assertEquals(1f, depth(810f), 0.001f)
        assertEquals(1f, depth(2_000f), 0f)
    }

    @Test
    fun withoutRoomForTwoRowsThereAreNoPiles() {
        listOf(100f, 200f, 390f).forEach { assertEquals(0f, depth(it, bottom = 399f), 0f) }
    }
}
