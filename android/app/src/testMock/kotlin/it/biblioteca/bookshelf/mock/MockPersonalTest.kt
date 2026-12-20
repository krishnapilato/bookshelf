package it.biblioteca.bookshelf.mock

import android.content.Context
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.Showing
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class MockPersonalTest {
    private val prefs = RuntimeEnvironment.getApplication().getSharedPreferences("personal", Context.MODE_PRIVATE)

    private fun TestScope.personal() =
        MockPersonal(prefs, backgroundScope, latencyMs = 10, worker = StandardTestDispatcher(testScheduler))

    private suspend fun TestScope.shown(personal: MockPersonal, showing: Showing): Int {
        personal.show(showing)
        runCurrent()
        return personal.catalog.count("").first()
    }

    @Test
    fun aUsernameBelongsToOnePerson() = runTest {
        val personal = personal()
        // Taken even by someone who does not want to be found.
        assertFalse(personal.isFree("paolo"))
        assertEquals(emptyList<String>(), personal.find("paolo"))
        assertFalse(personal.create(Profile("paolo")))
        assertNull(personal.profile.value)
        assertTrue(personal.create(Profile("annab")))
        assertEquals("annab", personal.profile.value?.username)
    }

    @Test
    fun aNewNameKeepsTheRest() = runTest {
        val personal = personal()
        personal.create(Profile("annab", email = "a@b.it"))
        val shares = personal.shares.value
        assertFalse(personal.rename("paolo"))
        assertEquals("annab", personal.profile.value?.username)
        assertTrue(personal.rename("annabianchi"))
        assertEquals(Profile("annabianchi", email = "a@b.it"), personal.profile.value)
        assertEquals(shares, personal.shares.value)
    }

    @Test
    fun theProfileComesBackWithThePasskey() = runTest {
        val personal = personal()
        assertFalse(personal.signIn())
        personal.create(Profile("annab", email = "a@b.it"))
        personal.signOut()
        assertNull(personal.profile.value)
        assertTrue(personal.signIn())
        assertEquals(Profile("annab", email = "a@b.it"), personal.profile.value)
    }

    @Test
    fun catalogsStaySeparateAndCanBeSeenTogether() = runTest {
        val personal = personal()
        val mine = shown(personal, Showing.Mine)
        val whole = shown(personal, Showing.Of("martalegge"))
        // Luca opened only four books out of twenty-five.
        val some = shown(personal, Showing.Of("lucabianchi"))
        assertEquals(40, whole)
        assertEquals(4, some)
        assertEquals(mine + whole + some, shown(personal, Showing.Everyone))
        // Nothing of theirs ended up among mine.
        assertEquals(mine, personal.mine.count("").first())
    }

    @Test
    fun endingAShareTakesItsBooksAway() = runTest {
        val personal = personal()
        shown(personal, Showing.Of("martalegge"))
        personal.stop(personal.shares.value.first { it.person == "martalegge" })
        runCurrent()
        assertEquals(Showing.Mine, personal.showing.value)
        assertEquals(0, shown(personal, Showing.Of("martalegge")))
    }

    @Test
    fun sharingAgainReplacesWhatWasShared() = runTest {
        val personal = personal()
        assertTrue(personal.share("giulia", setOf(1, 2)))
        assertTrue(personal.share("giulia", null))
        assertEquals(listOf(null), personal.shares.value.filter { it.given }.map { it.books })
        assertFalse(personal.share("paolo", null))
    }
}
