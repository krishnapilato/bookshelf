package it.biblioteca.bookshelf.live

import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.MemoryCatalog
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.Registration
import it.biblioteca.bookshelf.data.Share
import it.biblioteca.bookshelf.data.Showing
import java.io.IOException
import java.time.OffsetDateTime
import java.time.ZoneId
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement

private const val UNAUTHORIZED = 401
private const val NOT_FOUND = 404
private const val CONFLICT = 409

/** Who is in on this phone: the server's token and the last known profile, so the app opens without a network too. */
@Serializable
private data class Session(
    val token: String,
    val username: String,
    val discoverable: Boolean = false,
    val email: String? = null,
) {
    fun profile() = Profile(username, discoverable, email)
}

@Serializable
private data class Token(val token: String)

@Serializable
private data class Free(val free: Boolean)

@Serializable
private data class People(val people: List<String>)

@Serializable
private data class Added(val bookId: Long, val addedCopy: Boolean)

/** Everything this person can see, as personal_space() in the database answers it. */
@Serializable
private data class Space(val profile: Me, val books: List<Row>, val shares: List<Opened>) {
    @Serializable
    data class Me(val username: String, val discoverable: Boolean, val email: String? = null)

    @Serializable
    data class Row(
        val id: Long,
        val isbn: String? = null,
        val title: String,
        val authors: List<String> = emptyList(),
        val publisher: String? = null,
        val year: Int? = null,
        val pages: Int? = null,
        val genre: String? = null,
        val copies: Int = 1,
        val addedAt: String,
        val owner: String? = null,
    )

    @Serializable
    data class Opened(val id: Long, val person: String, val given: Boolean, val books: Set<Long>? = null)
}

/**
 * The personal space on its own server (supabase/functions/personal), which shares nothing with a library's. The
 * server decides who sees what: here there is only what it sent. [stored] is what [store] was last given.
 *
 * shortcut: what others change is seen when the app or the network comes back, or after a change of one's own; poll
 * like [LiveCatalog] if people start waiting for it with the app open.
 */
internal class LivePersonal(
    private val server: String,
    private val passkeys: Passkeys,
    internal val sources: OpenSources,
    stored: String?,
    private val store: (String?) -> Unit,
    private val scope: CoroutineScope,
    private val worker: CoroutineDispatcher,
) : Personal {
    private val session = MutableStateFlow(
        try {
            stored?.let { decode<Session>(it) }
        } catch (_: IOException) {
            null
        },
    )
    private val mutableProfile = MutableStateFlow(session.value?.profile())
    override val profile: StateFlow<Profile?> = mutableProfile.asStateFlow()

    /** Null until the first answer, and again once signed out. */
    internal val books = MutableStateFlow<List<Book>?>(null)
    private val mutableShares = MutableStateFlow(emptyList<Share>())
    override val shares: StateFlow<List<Share>> = mutableShares.asStateFlow()

    private val mutableShowing = MutableStateFlow<Showing>(Showing.Mine)
    override val showing: StateFlow<Showing> = mutableShowing.asStateFlow()

    internal val unread = MutableStateFlow(false)
    private val reading = Mutex()

    override val mine: Catalog = View(books.map { all -> all?.filter { it.owner == null } })
    override val catalog: Catalog = View(
        combine(books, showing) { all, showing ->
            when (showing) {
                Showing.Mine -> all?.filter { it.owner == null }
                Showing.Everyone -> all
                is Showing.Of -> all?.filter { it.owner == showing.person }
            }
        },
    )

    /** Part of what the server sent, searched in memory like every catalog. */
    private inner class View(part: Flow<List<Book>?>) : MemoryCatalog(worker) {
        override val failed: StateFlow<Boolean> = unread.asStateFlow()

        init {
            // Null again after signing out: the next person never sees the previous one's books.
            scope.launch(worker) { part.collect { if (it == null) state.value = null else publish(it.map(::Entry)) } }
        }

        override fun refresh() = this@LivePersonal.refresh()
    }

    init {
        refresh()
    }

    fun refresh() {
        unread.value = false
        scope.launch(worker) { read() }
    }

    private fun keep(session: Session?) {
        this.session.value = session
        store(session?.let { json.encodeToString(Session.serializer(), it) })
        mutableProfile.value = session?.profile()
    }

    private fun leave() {
        books.value = null
        mutableShares.value = emptyList()
        mutableShowing.value = Showing.Mine
        // Last: whoever sees nobody in must find nothing left of who was.
        keep(null)
    }

    private suspend fun send(method: String, path: String, body: JsonElement? = null, token: String? = null) = http(
        method,
        "$server/$path",
        token?.let { mapOf("Authorization" to "Bearer $it") }.orEmpty(),
        body?.toString(),
    )

    /** A request of whoever is in. A token the server no longer knows signs this phone out; [allowed] is no error. */
    internal suspend fun call(method: String, path: String, body: JsonElement? = null, allowed: Int = 0): HttpResponse {
        val token = session.value?.token ?: throw IOException("signed out")
        val response = send(method, path, body, token)
        if (response.status == UNAUTHORIZED && session.value?.token == token) leave()
        return response.orThrow(allowed)
    }

    private fun HttpResponse.orThrow(allowed: Int = 0): HttpResponse =
        if (ok || status == allowed) this else throw HttpException(status, body)

    /**
     * Reads everything again, one reading at a time so that an old answer never covers a newer one. Network errors do
     * not leave it: after a change that did go through, a failed reading must not look like a failed change.
     */
    internal suspend fun read() = reading.withLock {
        val token = session.value?.token ?: return@withLock
        try {
            val space = decode<Space>(call("GET", "space").body)
            // Signed out, or someone else in, while waiting.
            if (session.value?.token != token) return@withLock
            keep(Session(token, space.profile.username, space.profile.discoverable, space.profile.email))
            mutableShares.value = space.shares.map { Share(it.id, it.person, it.given, it.books) }
            books.value = space.books.map { it.toBook() }
            val person = (mutableShowing.value as? Showing.Of)?.person
            if (person != null && space.shares.none { !it.given && it.person == person }) {
                mutableShowing.value = Showing.Mine
            }
            unread.value = false
        } catch (_: IOException) {
            unread.value = true
        }
    }

    private fun Space.Row.toBook() = Book(
        id = id,
        isbn = isbn,
        title = title,
        authors = authors,
        publisher = publisher,
        year = year,
        pages = pages,
        genre = genre,
        copies = copies,
        status = BookStatus.Ready,
        addedOn = OffsetDateTime.parse(addedAt).atZoneSameInstant(ZoneId.systemDefault()).toLocalDate(),
        owner = owner,
    )

    internal fun fields(vararg fields: Pair<String, JsonElement>) = JsonObject(mapOf(*fields))

    override suspend fun isFree(username: String): Boolean =
        decode<Free>(send("GET", "username/$username").orThrow().body).free

    override suspend fun create(profile: Profile): Boolean {
        val name = JsonPrimitive(profile.username)
        val options = send("POST", "passkey", fields("username" to name)).orThrow(allowed = CONFLICT)
        if (!options.ok) return false
        val body = fields(
            "credential" to decode<JsonElement>(passkeys.create(options.body)),
            "username" to name,
            "discoverable" to JsonPrimitive(profile.discoverable),
            "email" to JsonPrimitive(profile.email),
        )
        val created = send("POST", "profile", body).orThrow(allowed = CONFLICT)
        if (!created.ok) return false
        enter(decode<Token>(created.body).token, profile)
        return true
    }

    override suspend fun signIn(): Boolean {
        val options = send("POST", "passkey", fields()).orThrow()
        val credential = decode<JsonElement>(passkeys.get(options.body) ?: return false)
        val answer = send("POST", "session", fields("credential" to credential)).orThrow(allowed = NOT_FOUND)
        // A passkey left on the phone by a profile that is gone.
        if (!answer.ok) return false
        val token = decode<Token>(answer.body).token
        val me = decode<Space>(send("GET", "space", token = token).orThrow().body).profile
        enter(token, Profile(me.username, me.discoverable, me.email))
        return true
    }

    private fun enter(token: String, profile: Profile) {
        keep(Session(token, profile.username, profile.discoverable, profile.email))
        refresh()
    }

    override fun signOut() {
        val token = session.value?.token ?: return
        leave()
        scope.launch(worker) {
            try {
                send("DELETE", "session", token = token)
            } catch (_: IOException) {
                // The phone has already forgotten it; the server does the same after ninety days unused.
            }
        }
    }

    override suspend fun update(profile: Profile) {
        val body = fields(
            "discoverable" to JsonPrimitive(profile.discoverable),
            "email" to JsonPrimitive(profile.email),
        )
        call("PUT", "profile", body)
        read()
    }

    override suspend fun rename(username: String): Boolean {
        val answer = call("PUT", "username", fields("username" to JsonPrimitive(username)), allowed = CONFLICT)
        if (answer.ok) read()
        return answer.ok
    }

    override suspend fun find(username: String): List<String> =
        decode<People>(call("GET", "people/$username").body).people

    override suspend fun share(person: String, books: Set<Long>?): Boolean {
        val body = fields(
            "person" to JsonPrimitive(person),
            "books" to (books?.let { json.encodeToJsonElement(it) } ?: JsonNull),
        )
        val answer = call("PUT", "shares", body, allowed = NOT_FOUND)
        if (answer.ok) read()
        return answer.ok
    }

    /** Not found: the other side ended it first. */
    override suspend fun stop(share: Share) {
        call("DELETE", "shares/${share.id}", allowed = NOT_FOUND)
        read()
    }

    override fun show(showing: Showing) {
        mutableShowing.value = showing
    }

    internal fun written(book: Candidate) = fields(
        "isbn" to JsonPrimitive(book.isbn),
        "title" to JsonPrimitive(book.title),
        "authors" to json.encodeToJsonElement(book.authors),
        "publisher" to JsonPrimitive(book.publisher),
        "year" to JsonPrimitive(book.year),
        "pages" to JsonPrimitive(book.pages),
        "genre" to JsonPrimitive(book.genre),
    )

    override suspend fun edit(bookId: Long, data: Candidate): Boolean {
        val answer = call("PUT", "books/$bookId", written(data), allowed = CONFLICT)
        if (answer.ok) read()
        return answer.ok
    }

    override val proxy: Proxy = object : Proxy {
        /** Nothing to wake up: the splash already waits for the books. */
        override suspend fun ping() = Unit

        override suspend fun findByIsbn(isbn: String) = withCopies(sources.byIsbn(isbn))

        override suspend fun findByText(text: String) = withCopies(sources.byText(text))

        private fun withCopies(found: List<Candidate>): List<Candidate> {
            val own = books.value.orEmpty().filter { it.owner == null && it.isbn != null }.associateBy { it.isbn }
            return found.map { it.copy(copiesInLibrary = own[it.isbn]?.copies ?: 0) }
        }

        override suspend fun register(candidate: Candidate): Registration {
            val added = decode<Added>(call("POST", "books", written(candidate)).body)
            read()
            return Registration(added.bookId, added.addedCopy)
        }

        override suspend fun undo(registration: Registration) {
            val body = fields(
                "bookId" to JsonPrimitive(registration.bookId),
                "addedCopy" to JsonPrimitive(registration.addedCopy),
            )
            call("POST", "undo", body, allowed = NOT_FOUND)
            read()
        }

        /** Not found: already gone. */
        override suspend fun remove(bookId: Long) {
            call("DELETE", "books/$bookId", allowed = NOT_FOUND)
            read()
        }
    }
}
