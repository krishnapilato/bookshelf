package it.biblioteca.bookshelf.ui.share

import org.junit.Assert.assertEquals
import org.junit.Test

class BookDeckTest {
    @Test
    fun oneSwipeTurnsThreeBooks() {
        assertEquals(3, deckStop(rest = 0, position = 0.6f, reach = 0.5f, count = 18))
        // Even when the finger goes all the way up.
        assertEquals(3, deckStop(rest = 0, position = 3.3f, reach = 1.3f, count = 18))
        assertEquals(0, deckStop(rest = 3, position = 2.4f, reach = -0.5f, count = 18))
        // A second one, before the first has finished.
        assertEquals(6, deckStop(rest = 3, position = 1.2f, reach = 0.5f, count = 18))
        // A hard one goes further, still by threes.
        assertEquals(6, deckStop(rest = 0, position = 2.5f, reach = 4f, count = 18))
    }

    @Test
    fun withoutAPushTheNearestThreeStay() {
        assertEquals(0, deckStop(rest = 0, position = 1.2f, reach = 0f, count = 18))
        assertEquals(3, deckStop(rest = 0, position = 1.8f, reach = 0f, count = 18))
    }

    @Test
    fun thereAreAlwaysThreeAlsoAtTheEnd() {
        assertEquals(10, deckStop(rest = 9, position = 9.4f, reach = 0.5f, count = 13))
        assertEquals(10, deckStop(rest = 10, position = 10f, reach = 0f, count = 13))
        assertEquals(9, deckStop(rest = 10, position = 9.8f, reach = -0.5f, count = 13))
        assertEquals(0, deckStop(rest = 0, position = 0f, reach = 1f, count = 2))
    }
}
