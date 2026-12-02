package it.biblioteca.bookshelf.live

import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.MemoryCatalog
import java.io.IOException
import java.time.OffsetDateTime
import java.time.ZoneId
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

private const val DB_PAGE = 1000
private const val POLL_MS = 3_000L
private const val RETRY_MS = 5_000L
private val ROME: ZoneId = ZoneId.of("Europe/Rome")

@Serializable
private data class BookRow(
    val id: Long,
    val isbn: String? = null,
    val title: String,
    val authors: List<String> = emptyList(),
    val publisher: String? = null,
    val year: Int? = null,
    val pages: Int? = null,
    val genres: List<String> = emptyList(),
    val copies: Int = 1,
    val status: String,
    @SerialName("added_at") val addedAt: String,
)

@Serializable
private data class Stamp(@SerialName("updated_at") val updatedAt: String)

/**
 * The real catalog, read from Supabase with the public key and read-only rules, then searched in memory like
 * the fake one ([MemoryCatalog]). It stays live: while a screen is watching, two tiny requests every few seconds
 * tell whether this phone is still paired and whether anything changed (count and last update); only then the
 * catalog is read again. Writes go through the proxy, never from here.
 */
internal class LiveCatalog(
    private val connection: StateFlow<Connection?>,
    private val forget: () -> Unit,
    scope: CoroutineScope,
    worker: CoroutineDispatcher,
) : MemoryCatalog(worker) {
    private val wake = Channel<Unit>(Channel.CONFLATED)

    init {
        scope.launch(worker) { watch() }
    }

    override fun refresh() {
        failure.value = false
        wake.trySend(Unit)
    }

    /** Waits for the next turn, or for [refresh]. */
    private suspend fun pause(millis: Long) {
        withTimeoutOrNull(millis) { wake.receive() }
    }

    /** Reads again whenever the catalog changed, but only while someone is looking at it. */
    private suspend fun watch() {
        var seenStamp: String? = null
        while (true) {
            state.subscriptionCount.first { it > 0 }
            val connection = connection.value
            if (connection == null) {
                this.connection.first { it != null }
                continue
            }
            try {
                // Revocato nel gestionale: si torna subito alla schermata del QR, senza aspettare una scrittura.
                if (!stillPaired(connection)) {
                    forget()
                    continue
                }
                val stamp = stamp(connection)
                if (stamp != seenStamp || state.value == null) {
                    publish(readAll(connection).map(::Entry))
                    seenStamp = stamp
                }
                failure.value = false
                pause(POLL_MS)
            } catch (_: IOException) {
                failure.value = true
                pause(RETRY_MS)
            }
        }
    }

    private fun headers(connection: Connection) = mapOf("apikey" to connection.key)

    /** Asks the database whether this phone is still paired; only a clear "no" counts, never a network error. */
    private suspend fun stillPaired(connection: Connection): Boolean {
        val response = http(
            "POST",
            "${connection.supabase}/rest/v1/rpc/device_active",
            headers(connection),
            """{"p_token":${json.encodeToString(connection.token)}}""",
        )
        if (!response.ok) throw HttpException(response.status, response.body)
        return response.body.trim() != "false"
    }

    /** How many books there are and when the last one changed: a different answer means "read again". */
    private suspend fun stamp(connection: Connection): String {
        val response = http(
            "GET",
            "${connection.supabase}/rest/v1/books?select=updated_at&order=updated_at.desc&limit=1",
            headers(connection) + ("Prefer" to "count=exact"),
        )
        if (!response.ok) throw HttpException(response.status, response.body)
        val last = decode<List<Stamp>>(response.body).firstOrNull()?.updatedAt.orEmpty()
        return "${response.headers["content-range"]}|$last"
    }

    private suspend fun readAll(connection: Connection): List<Book> {
        val books = mutableListOf<Book>()
        var from = 0
        while (true) {
            val response = http(
                "GET",
                "${connection.supabase}/rest/v1/books?select=id,isbn,title,authors,publisher,year,pages,genres," +
                    "copies,status,added_at&order=id",
                headers(connection) + ("Range" to "$from-${from + DB_PAGE - 1}"),
            )
            if (!response.ok) throw HttpException(response.status, response.body)
            val rows = decode<List<BookRow>>(response.body)
            rows.mapTo(books) { it.toBook() }
            if (rows.size < DB_PAGE) return books
            from += DB_PAGE
        }
    }

    private fun BookRow.toBook() = Book(
        id = id,
        isbn = isbn,
        title = title,
        authors = authors,
        publisher = publisher,
        year = year,
        pages = pages,
        genre = genres.firstOrNull(),
        copies = copies,
        status = when (status) {
            "completing" -> BookStatus.Completing
            else -> BookStatus.Ready
        },
        addedOn = OffsetDateTime.parse(addedAt).atZoneSameInstant(ROME).toLocalDate(),
    )
}
