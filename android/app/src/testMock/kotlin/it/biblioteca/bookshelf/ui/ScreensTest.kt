package it.biblioteca.bookshelf.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.PairResult
import it.biblioteca.bookshelf.data.Pairing
import it.biblioteca.bookshelf.data.Registration
import it.biblioteca.bookshelf.ui.book.BookCard
import it.biblioteca.bookshelf.ui.components.MiniSpine
import it.biblioteca.bookshelf.ui.components.UnboundSpine
import it.biblioteca.bookshelf.ui.pair.PairScreen
import it.biblioteca.bookshelf.ui.scan.ScanActions
import it.biblioteca.bookshelf.ui.scan.ScanMode
import it.biblioteca.bookshelf.ui.scan.ScanStep
import it.biblioteca.bookshelf.ui.scan.ScanUiState
import it.biblioteca.bookshelf.ui.scan.Sheet
import it.biblioteca.bookshelf.ui.scan.StepPanel
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.assertEquals
import org.junit.Test
import org.robolectric.annotation.Config

class ScreensTest : UiTest() {
    private val book = Book(
        id = 7,
        isbn = "9788845292613",
        title = "Il nome della rosa",
        authors = listOf("Umberto Eco"),
        publisher = "Bompiani",
        year = 1980,
        pages = 624,
        genre = "Giallo storico",
        copies = 2,
        status = BookStatus.Ready,
        addedOn = LocalDate.of(2026, 11, 24),
    )
    private val candidate =
        Candidate("isbn-1", book.isbn, book.title, book.authors, book.publisher, book.year)
    private val done = mutableListOf<String>()
    private val actions = ScanActions(
        next = { done += "next" },
        retry = { done += "retry" },
        setMode = { done += it.name },
        register = { done += "register ${it.title}" },
        undo = { done += "undo" },
        takePhoto = { done += "photo" },
    )

    private fun showStep(step: ScanStep, mode: ScanMode = ScanMode.Barcode, saved: Book? = null) = show {
        Sheet { StepPanel(ScanUiState(mode = mode, step = step), saved, actions) }
    }

    // The book's page

    @Test
    fun bookPage() {
        show { BookCard(book, onClose = {}, onDelete = { done += "delete ${it.id}" }) }
        compose.onNodeWithText("Il nome della rosa").assertIsDisplayed()
        screenshot("scheda")
        compose.onNodeWithContentDescription("Elimina").performClick()
        assertEquals(listOf("delete 7"), done)
    }

    @Test
    fun bookPageStillCompletingShowsWhatItKnows() {
        compose.mainClock.autoAdvance = false
        show {
            BookCard(book.copy(status = BookStatus.Completing, pages = null, genre = null), onClose = {
            }, onDelete = { done += "delete ${it.id}" })
        }
        compose.onNodeWithText("Sto completando i dati…").assertIsDisplayed()
        compose.onNodeWithText("Bompiani").assertIsDisplayed()
    }

    @Test
    fun bookPageWithTheLargestSystemTextStacksTheFacts() {
        show(fontScale = 2f) { BookCard(book, onClose = {}, onDelete = { done += "delete ${it.id}" }) }
        screenshot("scheda-testo-200")
    }

    @Test
    fun bookPageWithoutSomeFactsSaysSo() {
        show { BookCard(book.copy(publisher = null, year = null, pages = null), onClose = {}, onDelete = {}) }
        screenshot("scheda-dati-mancanti")
    }

    @Test
    @Config(qualifiers = "+w891dp-h411dp-land")
    fun bookPageOnItsSide() {
        show { BookCard(book, onClose = {}, onDelete = {}) }
        screenshot("scheda-orizzontale")
    }

    @Test
    fun bookPageWithAVeryLongTitle() {
        show {
            BookCard(
                book.copy(
                    id = 77,
                    title = "Le avventurose peripezie del signor Pickwick e del suo circolo, narrate per intero",
                    authors = listOf("Charles Dickens", "Giovanni Battista Vattelapesca"),
                ),
                onClose = {},
                onDelete = { done += "delete ${it.id}" },
            )
        }
        screenshot("scheda-titolo-lungo")
    }

    @Test
    fun goneBook() {
        show { BookCard(null, onClose = {}, onDelete = { done += "delete ${it.id}" }) }
        compose.onNodeWithText("Questo libro non è più in biblioteca").assertIsDisplayed()
    }

    @Test
    fun spines() {
        // Books of different cloths, with and without band and rule, then one not registered yet.
        val ids = listOf(1L, 2L, 3L, 7L, 42L, 77L, 999L, 4096L)
        show {
            Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                ids.forEach { MiniSpine(it, "Titolo $it") }
                UnboundSpine()
            }
        }
        screenshot("dorsi")
    }

    // Scanning, step by step

    @Test
    fun scanAiming() {
        showStep(ScanStep.Aiming)
        compose.onNodeWithText("Il libro non ha il codice").performClick()
        assertEquals(listOf("TitlePage"), done)
        screenshot("scansione-inquadra")
    }

    @Test
    fun scanConfirmRegistersTheBook() {
        showStep(ScanStep.Confirm(candidate))
        screenshot("scansione-conferma")
        compose.onNodeWithText("Registra libro").performClick()
        assertEquals(listOf("register Il nome della rosa"), done)
    }

    @Test
    fun scanConfirmOfABookAlreadyThereAddsACopy() {
        showStep(ScanStep.Confirm(candidate.copy(copiesInLibrary = 1)))
        compose.onNodeWithText("Aggiungi una copia").assertIsDisplayed()
        screenshot("scansione-copia")
    }

    @Test
    fun scanSavedCanBeUndone() {
        showStep(ScanStep.Saved(Registration(book.id, addedCopy = false)), saved = book)
        screenshot("scansione-registrato")
        compose.onNodeWithText("Annulla").performClick()
        assertEquals(listOf("undo"), done)
    }

    @Test
    fun scanNotFoundOffersTheCover() {
        showStep(ScanStep.NotFound(book.isbn))
        compose.onNodeWithText("Fotografa la copertina").performClick()
        assertEquals(listOf("TitlePage"), done)
        screenshot("scansione-non-trovato")
    }

    @Test
    fun scanFailedOffersToRetry() {
        showStep(ScanStep.Failed)
        compose.onNodeWithText("Riprova").performClick()
        assertEquals(listOf("retry"), done)
    }

    // Pairing

    @Test
    fun pairing() {
        val pairing = object : Pairing {
            override val paired = MutableStateFlow(false)

            override suspend fun pair(qr: String) = PairResult.Paired
        }
        show { PairScreen(pairing) }
        compose.onNodeWithText("Inquadra il codice QR").assertIsDisplayed()
        screenshot("associa")
    }
}
