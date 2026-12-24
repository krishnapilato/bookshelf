package it.biblioteca.bookshelf.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteractionCollection
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Choices
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.Showing
import it.biblioteca.bookshelf.data.SpaceKind
import it.biblioteca.bookshelf.mock.MockPersonal
import it.biblioteca.bookshelf.ui.book.BookCard
import it.biblioteca.bookshelf.ui.book.EditScreen
import it.biblioteca.bookshelf.ui.library.LibraryScreen
import it.biblioteca.bookshelf.ui.library.LibraryViewModel
import it.biblioteca.bookshelf.ui.profile.ProfileScreen
import it.biblioteca.bookshelf.ui.scan.ManualEntry
import it.biblioteca.bookshelf.ui.settings.SettingsScreen
import it.biblioteca.bookshelf.ui.share.ShareScreen
import it.biblioteca.bookshelf.ui.welcome.WelcomeScreen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.annotation.Config

/** The first page, the profile, sharing and the book typed by hand. */
class PersonalScreensTest : UiTest() {
    private val personal by lazy {
        MockPersonal(
            compose.activity.getSharedPreferences("personal", 0),
            CoroutineScope(Dispatchers.Unconfined),
            latencyMs = 0,
            worker = Dispatchers.Unconfined,
        )
    }

    @Test
    fun welcomeAsksWhoseBooks() {
        val chosen = mutableListOf<SpaceKind>()
        show { WelcomeScreen(personalReady = true, onChoose = { chosen += it }) }
        screenshot("benvenuto")
        compose.onNodeWithText("Continua come biblioteca").performClick()
        compose.onNodeWithText("Continua come privato").performClick()
        assertEquals(listOf(SpaceKind.Library, SpaceKind.Personal), chosen)
    }

    @Test
    @Config(qualifiers = "+night")
    fun welcomeInTheDark() {
        show { WelcomeScreen(personalReady = true, onChoose = {}) }
        screenshot("benvenuto-scuro")
    }

    @Test
    fun profileNeedsAFreeName() {
        show { ProfileScreen(personal, onBack = {}) }
        val create = compose.onNodeWithText("Crea con una passkey")
        create.assertIsNotEnabled()
        screenshot("profilo-vuoto")
        compose.onNodeWithText("Nome utente").performTextInput("Giulia")
        waitFor("@giulia è già preso")
        create.assertIsNotEnabled()
        compose.onNodeWithText("Nome utente").performTextInput("99")
        waitFor("Solo lettere, senza numeri, spazi o simboli")
        compose.onNodeWithText("Nome utente").performTextInput("bella")
        waitFor("@giuliabella è libero")
        screenshot("profilo")
        create.assertIsEnabled().performClick()
        compose.waitUntil { personal.profile.value?.username == "giuliabella" }
    }

    @Test
    fun onlyTheTickedBooksAreShared() {
        var finished = false
        show { ShareScreen(personal, onBack = {}, onFinish = { finished = true }) }
        compose.onNodeWithText("Con chi").performTextInput("mart")
        waitFor("@martino")
        screenshot("condividi-con-chi")
        compose.onNodeWithText("@martino").performClick()
        // The whole catalog: three books to look at, nothing to tick.
        compose.onAllNodes(aTick).assertCountEquals(0)
        screenshot("condividi-tutto")
        compose.onNodeWithText("Solo alcuni libri").performClick()
        compose.onNodeWithText("Condividi").assertIsNotEnabled()
        compose.onAllNodes(aTick).assertCountEquals(3)
        screenshot("condividi")
        val first = compose.onAllNodes(aTick).titles()
        compose.onAllNodes(aTick)[1].performClick()
        compose.onNodeWithText("Condividi 1 libro con @martino").assertIsEnabled()
        // However long the list, one swipe brings three others and the page stays where it is.
        compose.onAllNodes(hasScrollAction()).onLast().performTouchInput { swipeUp(durationMillis = 300) }
        val second = compose.onAllNodes(aTick).titles()
        assertEquals(3, second.size)
        assertEquals(emptySet<String>(), first intersect second)
        compose.onNodeWithText("Condividi i miei libri").assertIsDisplayed()
        screenshot("condividi-scorso")
        compose.onNodeWithText("Tutto il catalogo").performClick()
        compose.onNodeWithText("Condividi tutto con @martino").performClick()
        compose.waitUntil { finished }
        assertEquals(listOf("martino"), personal.shares.value.filter { it.given }.map { it.person })
    }

    private val aTick = SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Checkbox)

    private fun SemanticsNodeInteractionCollection.titles() =
        fetchSemanticsNodes().map { it.config[SemanticsProperties.Text].first().text }.toSet()

    @Test
    fun aBookTypedByHandNeedsOnlyItsTitle() {
        val saved = mutableListOf<Candidate>()
        show { ManualEntry(isbn = null, onClose = {}, onSave = { saved += it }) }
        compose.onNodeWithText("Registra libro").assertIsNotEnabled()
        compose.onNodeWithText("Titolo").performTextInput("Ricette di casa")
        screenshot("a-mano")
        compose.onNodeWithText("Anno").performScrollTo().performTextInput("12")
        compose.onNodeWithText("Registra libro").assertIsNotEnabled()
        compose.onNodeWithText("Anno").performTextReplacement("1998")
        compose.onNodeWithText("Registra libro").assertIsEnabled().performClick()
        assertEquals(listOf("Ricette di casa" to 1998), saved.map { it.title to it.year })
    }

    @Test
    fun aBookOfMineIsCorrectedAndTheOneOfOthersIsOnlyLookedAt() {
        val mine = runBlocking { personal.mine.book(18).filterNotNull().first() }
        var closed = false
        show { EditScreen(mine.id, personal, onClose = { closed = true }) }
        screenshot("modifica")
        compose.onNodeWithText("Titolo").performTextReplacement("Un altro titolo")
        compose.onNodeWithText("Genere").performClick()
        screenshot("modifica-genere")
        compose.onNodeWithText("Genere").performTextReplacement("gial")
        compose.onNodeWithText("Filosofia").assertDoesNotExist()
        compose.onNodeWithText("Gialli").performClick()
        compose.onNodeWithText("Salva").performClick()
        compose.waitUntil { closed }
        // Everything that was not touched is still there.
        assertEquals(
            mine.copy(title = "Un altro titolo", genre = "Gialli"),
            runBlocking {
                personal.mine.book(mine.id).first()
            },
        )
    }

    @Test
    fun onlyMyBooksCanBeEdited() {
        val mine = runBlocking { personal.mine.book(18).filterNotNull().first() }
        var shown by mutableStateOf(mine)
        val edited = mutableListOf<Long>()
        show { BookCard(shown, onDelete = {}, onEdit = { edited += it.id }) }
        screenshot("scheda-privato")
        compose.onNodeWithText("Modifica").performClick()
        assertEquals(listOf(18L), edited)
        shown = mine.copy(owner = "martino")
        compose.onNodeWithText("Modifica").assertDoesNotExist()
        compose.onNodeWithText("Elimina").assertDoesNotExist()
    }

    @Test
    fun withLargeTextTheButtonsStack() {
        val mine = runBlocking { personal.mine.book(18).filterNotNull().first() }
        show(fontScale = 2f) { BookCard(mine, onDelete = {}, onEdit = {}) }
        compose.onNodeWithText("Elimina").performScrollTo()
        screenshot("scheda-privato-testo-200")
    }

    @Test
    fun theBooksOfOthersWearTheirColor() {
        personal.show(Showing.Everyone)
        showEveryone()
        screenshot("lista-condivisa")
    }

    @Test
    @Config(qualifiers = "+night")
    fun theBooksOfOthersWearTheirColorInTheDarkToo() {
        personal.show(Showing.Everyone)
        showEveryone()
        screenshot("lista-condivisa-scuro")
    }

    private fun showEveryone() {
        val viewModel = LibraryViewModel(personal.catalog, personal.proxy)
        show { LibraryScreen(onScan = {}, onOpenBook = {}, viewModel = viewModel, personal = personal) }
        compose.waitUntil(timeoutMillis = 30_000) {
            compose.onAllNodes(hasText("@martalegge")).fetchSemanticsNodes().isNotEmpty()
        }
        compose.waitForIdle()
    }

    @Test
    @Config(qualifiers = "+night")
    fun leavingTheLibraryAsksFirst() {
        var left = false
        show {
            SettingsScreen(
                Choices(compose.activity),
                personal = null,
                onLeave = { left = true },
                onBack = {},
                onLicenses = {},
                onSharing = {},
            )
        }
        screenshot("impostazioni-biblioteca-scuro")
        compose.onNodeWithText("Esci").performClick()
        compose.onNodeWithText("Uscire dalla biblioteca?").assertIsDisplayed()
        assertFalse(left)
        screenshot("esci-dalla-biblioteca")
        compose.onNodeWithText("Resta").performClick()
        compose.onNodeWithText("Esci").performClick()
        compose.onNodeWithText("Uscire dalla biblioteca?").assertIsDisplayed()
        compose.onNodeWithText("Esci").performClick()
        assertTrue(left)
    }

    @Test
    fun settingsOfAPrivatePerson() {
        runBlocking { personal.create(Profile("annab")) }
        show {
            SettingsScreen(Choices(compose.activity), personal, onLeave = {
            }, onBack = {}, onLicenses = {}, onSharing = {})
        }
        compose.onNodeWithText("@annab").assertIsDisplayed()
        screenshot("impostazioni-privato")
    }

    @Test
    fun theLibrariesOpenFromTheBottomOfTheSettings() {
        var opened = false
        show {
            SettingsScreen(Choices(compose.activity), null, onLeave = {}, onBack = {}, onLicenses = {
                opened = true
            }, onSharing = {})
        }
        compose.onNodeWithText("Versione", substring = true).performScrollTo()
        screenshot("impostazioni-fondo")
        compose.onNodeWithText("Librerie open source").performClick()
        assertTrue(opened)
    }

    private fun waitFor(text: String) = compose.waitUntil(timeoutMillis = 5_000) {
        compose.onAllNodes(hasText(text)).fetchSemanticsNodes().isNotEmpty()
    }
}
