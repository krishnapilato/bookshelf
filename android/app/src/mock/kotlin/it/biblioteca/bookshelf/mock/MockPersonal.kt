package it.biblioteca.bookshelf.mock

import android.content.SharedPreferences
import androidx.core.content.edit
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.CatalogView
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.Share
import it.biblioteca.bookshelf.data.Showing
import java.time.LocalDate
import java.util.concurrent.atomic.AtomicLong
import kotlin.random.Random
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update

private class Person(val username: String, val discoverable: Boolean, size: Int, firstId: Long) {
    val books: List<Book> = Random(username.hashCode()).let { random ->
        List(size) { fakeBook(random).asBook(firstId + it, username) }
    }
}

internal fun SourceBook.asBook(id: Long, owner: String) = Book(
    id = id,
    isbn = isbn,
    title = title,
    authors = authors,
    publisher = publisher,
    year = year,
    pages = pages,
    genre = genre,
    copies = 1,
    status = BookStatus.Ready,
    addedOn = LocalDate.of(2026, 12, 1),
    owner = owner,
)

/**
 * The personal space in memory: a few people already there, two of whom opened their books to whoever signs up, so
 * that sharing can be tried alone. The profile outlives the app ([prefs]); books and shares start over with it.
 */
class MockPersonal(
    private val prefs: SharedPreferences,
    scope: CoroutineScope,
    private val latencyMs: Long = 600,
    worker: CoroutineDispatcher = Dispatchers.Default,
) : Personal {
    private val people = listOf(
        Person("martalegge", discoverable = true, size = 40, firstId = 1_000_000),
        Person("lucabianchi", discoverable = true, size = 25, firstId = 2_000_000),
        Person("martino", discoverable = true, size = 12, firstId = 3_000_000),
        Person("giulia", discoverable = true, size = 8, firstId = 4_000_000),
        // Exists, so the name is taken, but does not want to be found.
        Person("paolo", discoverable = false, size = 5, firstId = 5_000_000),
    ).associateBy { it.username }

    private val library = MockLibrary(scope, size = 18, latencyMs = latencyMs, worker = worker)
    override val mine: Catalog = library
    override val proxy: Proxy = library

    override suspend fun edit(bookId: Long, data: Candidate): Boolean = library.edit(bookId, data)

    private val mutableProfile = MutableStateFlow(stored())
    override val profile: StateFlow<Profile?> = mutableProfile.asStateFlow()

    private val nextShare = AtomicLong(3)
    private val mutableShares = MutableStateFlow(
        listOf(
            Share(1, "martalegge", given = false, books = null),
            Share(2, "lucabianchi", given = false, books = setOf(2_000_000, 2_000_003, 2_000_004, 2_000_009)),
        ),
    )
    override val shares: StateFlow<List<Share>> = mutableShares.asStateFlow()

    private val mutableShowing = MutableStateFlow<Showing>(Showing.Mine)
    override val showing: StateFlow<Showing> = mutableShowing.asStateFlow()

    override val catalog: Catalog = CatalogView(
        scope,
        worker,
        combine(library.everything, shares, showing) { own, shares, showing ->
            val received = shares.filterNot { it.given }
            when (showing) {
                Showing.Mine -> own
                Showing.Everyone -> own + received.flatMap(::opened)
                is Showing.Of -> received.filter { it.person == showing.person }.flatMap(::opened)
            }
        },
    )

    private fun opened(share: Share): List<Book> =
        people.getValue(share.person).books.filter { share.books == null || it.id in share.books }

    private fun stored(): Profile? = prefs.getString("username", null)?.let { username ->
        Profile(username, prefs.getBoolean("discoverable", false), prefs.getString("email", null))
    }

    private fun store(profile: Profile) {
        prefs.edit {
            putString("username", profile.username)
            putBoolean("discoverable", profile.discoverable)
            putString("email", profile.email)
        }
        mutableProfile.value = profile
    }

    override suspend fun isFree(username: String): Boolean {
        delay(latencyMs / 2)
        return username !in people
    }

    override suspend fun create(profile: Profile): Boolean {
        // About what Android's own passkey sheet takes, when a fingerprint answers at once.
        delay(latencyMs * 2)
        if (profile.username in people) return false
        store(profile)
        return true
    }

    override suspend fun signIn(): Boolean {
        delay(latencyMs)
        val last = prefs.getString("lastProfile", null) ?: return false
        store(Profile(last, prefs.getBoolean("discoverable", false), prefs.getString("email", null)))
        return true
    }

    override fun signOut() {
        // The passkey stays on the phone: signing in again finds the same profile.
        prefs.edit {
            putString("lastProfile", mutableProfile.value?.username)
            remove("username")
        }
        mutableShowing.value = Showing.Mine
        mutableProfile.value = null
    }

    override suspend fun update(profile: Profile) = store(profile)

    override suspend fun rename(username: String): Boolean {
        delay(latencyMs)
        if (username in people) return false
        mutableProfile.value?.let { store(it.copy(username = username)) }
        return true
    }

    override suspend fun find(username: String): List<String> {
        delay(latencyMs / 2)
        return people.values.filter { it.discoverable && it.username.startsWith(username) }.map { it.username }
    }

    override suspend fun share(person: String, books: Set<Long>?): Boolean {
        delay(latencyMs)
        if (people[person]?.discoverable != true) return false
        mutableShares.update { all ->
            all.filterNot { it.given && it.person == person } +
                Share(nextShare.getAndIncrement(), person, given = true, books = books)
        }
        return true
    }

    override suspend fun stop(share: Share) {
        delay(latencyMs / 2)
        mutableShares.update { all -> all.filterNot { it.id == share.id } }
        if (mutableShowing.value == Showing.Of(share.person) && !share.given) mutableShowing.value = Showing.Mine
    }

    override fun show(showing: Showing) {
        mutableShowing.value = showing
    }
}
