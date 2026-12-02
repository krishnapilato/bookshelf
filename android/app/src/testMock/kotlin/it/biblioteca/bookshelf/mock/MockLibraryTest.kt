package it.biblioteca.bookshelf.mock

import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.GroupLabel
import it.biblioteca.bookshelf.data.Grouping
import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class MockLibraryTest {
    private val today = LocalDate.of(2026, 11, 24)

    private fun TestScope.library(size: Int = 100) = MockLibrary(
        backgroundScope,
        size = size,
        latencyMs = 10,
        completeAfterMs = 1_000,
        today = today,
        worker = StandardTestDispatcher(testScheduler),
    )

    @Test
    fun seedsTheRequestedNumberOfBooks() = runTest {
        assertEquals(100_000, library(size = 100_000).count("").first())
    }

    @Test
    fun searchIgnoresAccentsAndCase() = runTest {
        val library = library()
        val isbn = KNOWN_BY_ISBN.first { it.title == "Se questo è un uomo" }.isbn!!
        library.register(library.findByIsbn(isbn).single())
        assertEquals(1, library.count("QUESTO E UN UOMO").first())
        // Se questo è un uomo, La tregua, Il sistema periodico.
        assertEquals(3, library.count("primo levi").first())
        // Every word must match, in any order.
        assertEquals(1, library.count("uomo levi").first())
        assertEquals(0, library.count("uomo calvino").first())
    }

    @Test
    fun newBookIsCompletedByTheServerAfterSaving() = runTest {
        val library = library()
        val candidate = library.findByIsbn(KNOWN_BY_ISBN.first().isbn!!).single()
        val registration = library.register(candidate)
        assertFalse(registration.addedCopy)

        val saved = library.book(registration.bookId).first()!!
        assertEquals(BookStatus.Completing, saved.status)
        assertNull(saved.pages)

        advanceTimeBy(1_001)
        runCurrent()
        val completed = library.book(registration.bookId).first()!!
        assertEquals(BookStatus.Ready, completed.status)
        assertEquals(624, completed.pages)
    }

    @Test
    fun sameIsbnAddsACopyAndUndoRemovesIt() = runTest {
        val library = library()
        val isbn = KNOWN_BY_ISBN.first().isbn!!
        val first = library.register(library.findByIsbn(isbn).single())

        val again = library.findByIsbn(isbn).single()
        assertEquals(1, again.copiesInLibrary)
        val copy = library.register(again)
        assertTrue(copy.addedCopy)
        assertEquals(first.bookId, copy.bookId)
        assertEquals(2, library.book(first.bookId).first()!!.copies)

        library.undo(copy)
        assertEquals(1, library.book(first.bookId).first()!!.copies)
        library.undo(first)
        assertNull(library.book(first.bookId).first())
    }

    @Test
    fun deleteRemovesTheBookFromTheCatalog() = runTest {
        val library = library()
        val book = library.book(1).first()!!

        library.remove(book.id)
        assertNull(library.book(book.id).first())
    }

    @Test
    fun unknownIsbnStillFindsABook() = runTest {
        val library = library()
        val candidate = library.findByIsbn(isbn("978889999999")).single()
        val registration = library.register(candidate)
        advanceTimeBy(1_001)
        runCurrent()
        assertEquals(BookStatus.Ready, library.book(registration.bookId).first()!!.status)
    }

    @Test
    fun lettersPointAtTheFirstBookOfEachInitial() = runTest {
        val library = library(size = 2_000)
        val letters = library.letters("").first()
        assertTrue(letters.isNotEmpty())
        assertEquals(0, letters.first().position)
        assertEquals(letters.map { it.letter }.sorted(), letters.map { it.letter })
        assertTrue(letters.zipWithNext().all { (a, b) -> a.position < b.position })
    }

    @Test
    fun sectionsCountEveryAuthorAndKeepUnknownLast() = runTest {
        val library = library(size = 500)
        suspend fun omero() = library.groups("", Grouping.Author).first().single {
            it.label == GroupLabel.Text("Omero")
        }.count
        val before = omero()
        library.register(library.findByText("OMERO ODISSEA").first())
        assertEquals(before + 1, omero())
        val decades = library.groups("", Grouping.Decade).first()
        assertEquals(
            decades.map {
                (it.label as GroupLabel.Decade).startYear
            }.sorted(),
            decades.map { (it.label as GroupLabel.Decade).startYear },
        )
        val genres = library.groups("", Grouping.Genre).first()
        assertEquals(500 + 1, genres.sumOf { it.count })
    }

    @Test
    fun titlePageTextFindsOldEditionsBestFirst() = runTest {
        val library = library()
        val found = library.findByText("DANTE ALIGHIERI LA DIVINA COMMEDIA con note")
        assertTrue(found.size in 1..4)
        assertTrue(found.all { it.title.startsWith("La Divina Commedia") })
        assertTrue(found.all { it.isbn == null })
        assertEquals(emptyList<Any>(), library.findByText("zz"))
    }
}
