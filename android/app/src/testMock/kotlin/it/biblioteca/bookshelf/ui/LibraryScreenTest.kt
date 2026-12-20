package it.biblioteca.bookshelf.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotDisplayed
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.MemoryCatalog
import it.biblioteca.bookshelf.ui.library.LibraryScreen
import it.biblioteca.bookshelf.ui.library.LibraryViewModel
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The first test pays for starting Android on the computer. */
private const val TIMEOUT_MS = 30_000L

/** A catalog still on its way. */
private class SlowCatalog : MemoryCatalog(Dispatchers.Default) {
    var refreshed = 0

    override fun refresh() {
        refreshed++
        failure.value = false
    }

    fun fail() {
        failure.value = true
    }

    fun arrive() = publish(
        listOf(
            Entry(
                Book(
                    id = 1,
                    isbn = null,
                    title = "Il Gattopardo",
                    authors = emptyList(),
                    publisher = null,
                    year = null,
                    pages = null,
                    genre = null,
                    copies = 1,
                    status = BookStatus.Ready,
                    addedOn = LocalDate.of(2026, 11, 24),
                ),
            ),
        ),
    )
}

@OptIn(ExperimentalTestApi::class)
class LibraryScreenTest : UiTest() {
    private val opened = mutableListOf<Long>()
    private var scans = 0

    private fun showLibrary(fontScale: Float = 1f) {
        val viewModel = LibraryViewModel(library, library)
        show(fontScale) {
            LibraryScreen(onScan = { scans++ }, onOpenBook = { opened += it }, viewModel = viewModel)
        }
        compose.waitUntilAtLeastOneExists(hasText("60 libri in biblioteca"), TIMEOUT_MS)
        // The first page of books comes from another thread, and its rows enter in a cascade.
        row("L'amica geniale")
        compose.waitForIdle()
    }

    private fun search(text: String) {
        compose.onNodeWithContentDescription("Impostazioni").assertIsDisplayed()
        compose.onNode(hasSetTextAction()).performTextInput(text)
        compose.waitUntilAtLeastOneExists(hasText("per «$text»", substring = true), TIMEOUT_MS)
        compose.onNodeWithContentDescription("Impostazioni").assertDoesNotExist()
    }

    private fun row(title: String): SemanticsNodeInteraction {
        val matcher = hasText(title, substring = true) and hasClickAction()
        compose.waitUntilAtLeastOneExists(matcher, TIMEOUT_MS)
        return compose.onAllNodes(matcher).onFirst()
    }

    /** What TalkBack offers on a row, the same as swiping it. */
    private fun rowAction(title: String, label: String) {
        row(title)
        val node = compose.onAllNodes(
            SemanticsMatcher.keyIsDefined(SemanticsActions.CustomActions) and hasAnyDescendant(hasText(title)),
            useUnmergedTree = true,
        ).onFirst().fetchSemanticsNode()
        val action = node.config[SemanticsActions.CustomActions].single { it.label == label }
        compose.runOnUiThread { assertTrue(action.action()) }
        compose.waitForIdle()
    }

    @Test
    fun theListLooksAsDesigned() {
        showLibrary()
        screenshot("lista")
    }

    @Test
    fun scrollingTheBooksPassThroughTwoPilesAndComeToRestInPlace() {
        showLibrary()
        val list = compose.onNode(hasScrollToIndexAction())
        list.performTouchInput { swipe(center, center.copy(y = center.y - 400), durationMillis = 800) }
        compose.waitForIdle()
        // Coming to rest moves the rows back a little: that does not bring the search back.
        compose.onNode(hasSetTextAction()).assertIsNotDisplayed()
        screenshot("lista-scorsa")
        // Half way between two places, with the finger still down.
        list.performTouchInput {
            down(center)
            repeat(6) { moveBy(Offset(0f, -20f)) }
        }
        compose.waitForIdle()
        screenshot("lista-mentre-scorre")
        list.performTouchInput { up() }
    }

    @Test
    fun untilTheBooksArriveItLoadsAndOnAFailureItOffersToTryAgain() {
        val slow = SlowCatalog()
        val viewModel = LibraryViewModel(slow, library)
        show { LibraryScreen(onScan = {}, onOpenBook = {}, viewModel = viewModel) }
        val loading = SemanticsMatcher.keyIsDefined(SemanticsProperties.ProgressBarRangeInfo)
        compose.waitUntilAtLeastOneExists(loading, TIMEOUT_MS)
        // Not just for an instant: until something arrives.
        Thread.sleep(500)
        compose.waitForIdle()
        compose.onNode(loading).assertIsDisplayed()

        slow.fail()
        compose.waitUntilAtLeastOneExists(hasText("Non riesco a caricare i libri"), TIMEOUT_MS)
        compose.onNode(loading).assertDoesNotExist()
        screenshot("lista-errore")

        val asked = slow.refreshed
        compose.onNodeWithText("Riprova").performClick()
        assertEquals(asked + 1, slow.refreshed)
        compose.waitUntilAtLeastOneExists(loading, TIMEOUT_MS)

        slow.arrive()
        row("Il Gattopardo").assertIsDisplayed()
        compose.onNode(loading).assertDoesNotExist()
    }

    @Test
    fun theListStaysReadableWithTheLargestSystemText() {
        showLibrary(fontScale = 2f)
        screenshot("lista-testo-200")
    }

    @Test
    fun searchingFindsByTitleIgnoringAccentsAndCase() {
        showLibrary()
        search("GATTOPARDÒ")
        row("Il Gattopardo").assertIsDisplayed()
        screenshot("ricerca")
    }

    @Test
    fun aSearchWithoutResultsSaysWhatToTry() {
        showLibrary()
        search("zzzz")
        compose.waitUntilAtLeastOneExists(hasText("Nessun libro trovato"), TIMEOUT_MS)
        screenshot("ricerca-vuota")
    }

    @Test
    fun groupingByGenreShowsSectionsAndOpensOne() {
        showLibrary()
        compose.onNodeWithText("Genere").performClick()
        val section = row("Narrativa")
        section.performClick()
        compose.waitForIdle()
        screenshot("sezioni")
    }

    @Test
    fun aRowOpensItsBook() {
        showLibrary()
        search("gattopardo")
        row("Il Gattopardo").performClick()
        compose.waitForIdle()
        assertEquals(1, opened.size)
    }

    @Test
    fun everyRowInViewOpensItsOwnBookEvenHalfCovered() {
        showLibrary()
        // The last one is coming out of the pile, with others out of sight right behind it.
        val titles = listOf("Anna Karenina", "Il barbiere e il raccolto", "Il barone rampante")
        titles.forEach { row(it).performClick() }
        compose.waitForIdle()
        assertEquals(titles, runBlocking { opened.map { library.book(it).first()?.title } })
    }

    @Test
    fun theMainButtonScans() {
        showLibrary()
        // Found by its accessible name: what TalkBack says.
        compose.onNodeWithContentDescription("Scansiona libro").performClick()
        compose.waitForIdle()
        assertEquals(1, scans)
    }

    @Test
    fun deletingAsksFirstAndOnlyThenRemoves() {
        showLibrary()
        search("gattopardo")
        rowAction("Il Gattopardo", "Elimina")
        compose.onNodeWithText("Eliminare «Il Gattopardo»?").assertIsDisplayed()
        screenshot("elimina")

        compose.onNodeWithText("Non eliminare").performClick()
        row("Il Gattopardo").assertIsDisplayed()

        rowAction("Il Gattopardo", "Elimina")
        compose.onNodeWithText("Elimina").performClick()
        compose.waitUntilAtLeastOneExists(hasText("«Il Gattopardo» eliminato"), TIMEOUT_MS)
        compose.waitUntilAtLeastOneExists(hasText("Nessun libro trovato"), TIMEOUT_MS)
    }
}
