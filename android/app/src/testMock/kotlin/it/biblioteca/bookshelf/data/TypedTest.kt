package it.biblioteca.bookshelf.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What people type: usernames, e-mails, books. */
class TypedTest {
    private fun typed(title: String = "Titolo", year: String = "", pages: String = "", isbn: String = "") =
        typedBook(title, "", "", year, pages, isbn)

    @Test
    fun usernamesKeepOnlyWhatIsAllowed() {
        assertEquals("martalegge", usernameFrom("@Marta.Legge 99_"))
        assertEquals("perch", usernameFrom("perché"))
        assertEquals(USERNAME_MAX, usernameFrom("a".repeat(50)).length)
        listOf("abc", "martalegge").forEach { assertTrue(it, isUsername(it)) }
        listOf("", "ab", "a".repeat(21), "marta.legge", "luca9", "Marta", "a b c").forEach {
            assertFalse(it, isUsername(it))
        }
    }

    @Test
    fun emailsAreSmallAndWhole() {
        assertEquals("marta.legge99@posta.it", emailFrom(" Marta.Legge99@Posta.it "))
        listOf("a@b.it", "marta.legge99+libri@posta.esempio.it").forEach { assertTrue(it, isEmail(it)) }
        listOf("a@b", "@b.it", "a b@c.it", "a@b..it", "a@b.i", "à@b.it", "a@@b.it", "").forEach {
            assertFalse(it, isEmail(it))
        }
    }

    @Test
    fun aTitleIsEnoughForABook() {
        val candidate = typed(title = "  Ricette di casa ").candidate!!
        assertEquals("Ricette di casa", candidate.title)
        assertEquals(TYPED_BY_HAND, candidate.key)
        assertEquals(emptyList<String>(), candidate.authors)
        assertNull(candidate.isbn)
        assertNull(typed(title = "  ").candidate)
    }

    @Test
    fun theRestIsReadAsWritten() {
        val candidate =
            typedBook("Titolo", "Carlo Fruttero, Franco Lucentini,, ", " Einaudi ", "1972", "300", "88-452-9261-4")
                .candidate!!
        assertEquals(listOf("Carlo Fruttero", "Franco Lucentini"), candidate.authors)
        assertEquals("Einaudi", candidate.publisher)
        assertEquals(1972, candidate.year)
        assertEquals(300, candidate.pages)
        assertEquals("9788845292613", candidate.isbn)
    }

    @Test
    fun pastedTextBecomesOneLineThatFits() {
        val candidate = typedBook(
            "Il nome\n\tdella  rosa",
            "Umberto\tEco,${"x".repeat(300)}",
            "",
            "",
            "",
            "",
        ).candidate!!
        assertEquals("Il nome della rosa", candidate.title)
        assertEquals(listOf("Umberto Eco", "x".repeat(100)), candidate.authors)
    }

    @Test
    fun whatMakesNoSenseStopsTheBook() {
        assertNotNull(typed(year = "1450", pages = "20000").candidate)
        assertTrue(typed(year = "1449").wrongYear)
        assertTrue(typed(year = "3000").wrongYear)
        assertTrue(typed(pages = "0").wrongPages)
        assertTrue(typed(isbn = "9788845292614").wrongIsbn)
        assertNull(typed(year = "boh").candidate)
        assertNull(typed(isbn = "123").candidate)
    }

    @Test
    fun aGenreIsSuggestedButAnyWordIsFine() {
        fun genre(typed: String) = typedBook("T", "", "", "", "", "", typed).candidate?.genre
        assertEquals(listOf("Filosofia"), genresLike("FILO"))
        assertEquals("Attualità", genre(" attualita "))
        assertEquals("Letteratura russa", genre("Letteratura  russa"))
        assertNull(genre("  "))
        assertEquals(GENRES.sorted().distinct(), GENRES)
    }
}
