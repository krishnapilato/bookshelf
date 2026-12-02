package it.biblioteca.bookshelf.data

import it.biblioteca.bookshelf.scan.titlePageQuery
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TextTest {
    @Test
    fun searchKeyIgnoresAccentsCasePunctuationAndSpaces() {
        assertEquals("l amica geniale", searchKey("L’Amica  geniale!"))
        assertEquals(searchKey("perché"), searchKey("PERCHE"))
    }

    @Test
    fun titlePageQueryKeepsTheBiggestLinesWithWords() {
        val lines = listOf(
            "con note di" to 20,
            "LA DIVINA COMMEDIA" to 90,
            "DANTE ALIGHIERI" to 60,
            "12" to 120,
            "SALANI EDITORE" to 30,
            "MCMLV" to 25,
        )
        assertEquals("LA DIVINA COMMEDIA DANTE ALIGHIERI SALANI EDITORE MCMLV", titlePageQuery(lines))
    }

    @Test
    fun titlesAreFiledWithoutTheLeadingArticle() {
        assertEquals('N', indexLetter("Il nome della rosa"))
        assertEquals('A', indexLetter("L'amica geniale"))
        assertEquals('A', indexLetter("L’amica geniale"))
        assertEquals('O', indexLetter("Odissea"))
        assertEquals('E', indexLetter("È stato così"))
        assertEquals('#', indexLetter("1984"))
        assertEquals('P', indexLetter("I promessi sposi"))
        assertTrue(sortKey("Il barone rampante") < sortKey("La coscienza di Zeno"))
    }

    @Test
    fun bylineJoinsAuthorsAndYear() {
        assertEquals("Omero · 1963", bookByline(listOf("Omero"), 1963))
        assertEquals("A, B", bookByline(listOf("A", "B"), null))
        assertEquals("", bookByline(emptyList(), null))
    }
}
