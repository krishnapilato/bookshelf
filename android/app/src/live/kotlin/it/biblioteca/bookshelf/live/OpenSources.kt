package it.biblioteca.bookshelf.live

import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Isbn
import it.biblioteca.bookshelf.data.YEARS
import it.biblioteca.bookshelf.data.searchKey
import java.io.IOException
import java.net.URLEncoder
import kotlin.time.TimeSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

private const val PATIENCE_MS = 1_000L
private const val LIMIT_MS = 5_000L
private const val MAX_FOUND = 5
private const val MAX_QUERY = 200
private const val MAX_TITLE = 200
private const val MAX_AUTHOR = 100
private const val MAX_AUTHORS = 10
private const val MAX_PUBLISHER = 120
private val PAGES = 1..20_000
private val YEAR = Regex("""\d{4}""")
private const val AUTHOR = "[Autore]"
private val SORTING_MARKS = Regex("[\u0088\u0089]")
private val VOLUME = Regex("""^\[?\d+]?: """)
private val LIFE_DATES = Regex("""\s*<[^>]*>""")
private val LEAVES = Regex("""(\d+)]? p\.""")
private val BLANKS = Regex("""[\s\p{Cntrl}]+""")

@Serializable
private data class OpenLibrary(val docs: List<Doc> = emptyList()) {
    @Serializable
    data class Doc(
        val title: String = "",
        @SerialName("author_name") val authors: List<String> = emptyList(),
        @SerialName("publisher") val publishers: List<String> = emptyList(),
        @SerialName("first_publish_year") val year: Int? = null,
        @SerialName("number_of_pages_median") val pages: Int? = null,
        val isbn: List<String> = emptyList(),
    )
}

@Serializable
private data class GoogleBooks(val items: List<Item> = emptyList()) {
    @Serializable
    data class Item(val volumeInfo: Info = Info())

    @Serializable
    data class Info(
        val title: String = "",
        val authors: List<String> = emptyList(),
        val publisher: String? = null,
        val publishedDate: String = "",
        val pageCount: Int? = null,
        val industryIdentifiers: List<Code> = emptyList(),
    )

    @Serializable
    data class Code(val identifier: String = "")
}

@Serializable
private data class SbnFound(val briefRecords: List<SbnBook> = emptyList())

@Serializable
private data class SbnBook(
    @SerialName("codiceIdentificativo") val id: String = "",
    val isbn: String = "",
    @SerialName("tipo") val kind: String = "",
    @SerialName("titolo") val title: String = "",
    @SerialName("autorePrincipale") val author: String = "",
    @SerialName("nomi") val names: List<String> = emptyList(),
    @SerialName("pubblicazione") val published: String = "",
    @SerialName("descrizioneFisica") val extent: String = "",
) {
    /** Without the authors, the number of the volume, the sorting marks and the subtitle. */
    val shortTitle
        get() = title.substringBefore(" / ").replace(SORTING_MARKS, "").replace(VOLUME, "").substringBefore(" : ")

    /** Only who wrote it, not who translated or edited it, first name first. */
    val authors
        get() = names.filter { it.startsWith(AUTHOR) }.map { it.removePrefix(AUTHOR) }.ifEmpty { listOf(author) }
            .map { it.replace(SORTING_MARKS, "").replace(LIFE_DATES, "") }
            .map { if (", " in it) it.substringAfter(", ") + " " + it.substringBefore(", ") else it }
            // The particle is a field of its own: "Droste-Hülshoff, Annette : von".
            .map { it.replace(" : ", " ") }

    val publisher
        get() = published.substringAfter(" : ", "").substringBeforeLast(',').substringBefore(" ; ").trim('[', ']')

    val year get() = YEAR.find(published.substringAfterLast(','))?.value?.toInt()

    val pages get() = LEAVES.find(extent)?.groupValues?.get(1)?.toIntOrNull()
}

/**
 * The open book sources, asked straight by a private person's phone: the Go proxy only answers a library's. The same
 * steps and limits as proxy/sources.go, without the foreign libraries' catalogs.
 */
internal class OpenSources(
    private val openLibrary: String = "https://openlibrary.org",
    private val googleBooks: String = "https://www.googleapis.com",
    private val sbn: String = "https://opac.sbn.it",
) {
    /** Not the caller's: a request nobody waits for any more ends by itself, and holds no one up. */
    private val asking = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /**
     * One code, one book. Italy's catalog first; the others, together, only for what it lacks (or when it fails, or takes
     * longer than [PATIENCE_MS]), until nothing is missing. After [LIMIT_MS] an incomplete book will do.
     */
    suspend fun byIsbn(isbn: String): List<Candidate> {
        val sources = listOf<suspend () -> List<Candidate>>(
            { fromSbn(isbn) },
            { fromOpenLibrary("isbn=$isbn", isbn) },
            { fromGoogle("isbn:$isbn", isbn) },
        )
        // Which source and what it said; null when only some time has gone by.
        val arrived = Channel<Pair<Int, Result<List<Candidate>>>?>(Channel.UNLIMITED)
        val answers = arrayOfNulls<List<Candidate>>(sources.size)
        var asked = 0
        var answered = 0
        fun askNext() {
            val source = asked++
            asking.launch { arrived.send(source to runCatching { sources[source]() }) }
        }
        val start = TimeSource.Monotonic.markNow()
        val clock = asking.launch {
            for (wait in listOf(PATIENCE_MS, LIMIT_MS - PATIENCE_MS)) {
                delay(wait)
                arrived.send(null)
            }
        }
        try {
            askNext()
            while (answered < asked) {
                arrived.receive()?.let { (source, answer) ->
                    answered++
                    answers[source] = answer.getOrElse { if (it is IOException) null else throw it }
                }
                val book = whole(answers.filterNotNull().flatten())
                if (book != null && (book.nothingMissing || start.elapsedNow().inWholeMilliseconds >= LIMIT_MS)) {
                    return listOf(book)
                }
                while (asked < sources.size) askNext()
            }
        } finally {
            clock.cancel()
        }
        if (answers.all { it == null }) throw IOException("no book source answered")
        return listOfNotNull(whole(answers.filterNotNull().flatten()))
    }

    /** The first book, with its gaps filled by the next ones. */
    private fun whole(found: List<Candidate>): Candidate? =
        found.filter { it.title.isNotEmpty() }.reduceOrNull { book, other ->
            book.copy(
                authors = book.authors.ifEmpty { other.authors },
                publisher = book.publisher ?: other.publisher,
                year = book.year ?: other.year,
                pages = book.pages ?: other.pages,
            )
        }

    /** The genre is not looked up here: a private person chooses it. */
    private val Candidate.nothingMissing
        get() = authors.isNotEmpty() && publisher != null && year != null && pages != null

    suspend fun byText(text: String): List<Candidate> {
        val words = text.tidy(MAX_QUERY)
        return ask({ fromOpenLibrary("q=${words.encoded()}", null) }, { fromGoogle(words, null) })
            .distinctBy { it.isbn ?: searchKey(it.title + it.authors.firstOrNull().orEmpty()) }
            .take(MAX_FOUND)
    }

    /** All at once. One that does not answer leaves the others' books; only when none does it is an error. */
    private suspend fun ask(vararg sources: suspend () -> List<Candidate>): List<Candidate> = coroutineScope {
        val answers = sources.map { async { orNull(it) } }.awaitAll()
        if (answers.all { it == null }) throw IOException("no book source answered")
        answers.filterNotNull().flatten().filter { it.title.isNotEmpty() }
    }

    private suspend fun orNull(read: suspend () -> List<Candidate>): List<Candidate>? = try {
        read()
    } catch (_: IOException) {
        null
    }

    /** How the fields are read, and why the commonest author and the median year: proxy/sbn.go. */
    private suspend fun fromSbn(isbn: String): List<Candidate> {
        suspend fun search(code: String) = get<SbnFound>("$sbn/opacmobilegw/search.json?isbn=$code").briefRecords
            .filter { it.id.isNotEmpty() && it.kind == "Testo a stampa" && Isbn.normalize(it.isbn) == isbn }
        // A book from before 2007 may be listed only with the ten digits printed on it.
        val found = search(isbn).ifEmpty { Isbn.ten(isbn)?.let { search(it) }.orEmpty() }
        val votes = found.groupingBy { it.author }.eachCount()
        val agreed = found.filter { votes[it.author] == votes.values.max() }.sortedBy { it.year ?: 0 }
        val brief = agreed.getOrNull(agreed.size / 2) ?: return emptyList()
        // Without its full card the book is still there: only the pages are missing.
        val book = try {
            get<SbnBook>("$sbn/opacmobilegw/full.json?bid=${brief.id.encoded()}").takeIf { it.title.isNotEmpty() }
        } catch (_: IOException) {
            null
        } ?: brief
        return listOf(
            candidate(isbn, book.shortTitle, book.authors, book.publisher, book.year, book.pages),
        )
    }

    private suspend fun fromOpenLibrary(query: String, isbn: String?): List<Candidate> {
        val fields = "title,author_name,publisher,first_publish_year,number_of_pages_median,isbn"
        return get<OpenLibrary>("$openLibrary/search.json?$query&fields=$fields&limit=$MAX_FOUND").docs.map {
            candidate(isbn ?: it.isbn.valid(), it.title, it.authors, it.publishers.firstOrNull(), it.year, it.pages)
        }
    }

    private suspend fun fromGoogle(query: String, isbn: String?): List<Candidate> {
        val path = "/books/v1/volumes?q=${query.encoded()}&maxResults=$MAX_FOUND&printType=books"
        return get<GoogleBooks>(googleBooks + path).items.map { (book) ->
            val code = isbn ?: book.industryIdentifiers.map { it.identifier }.valid()
            val year = YEAR.find(book.publishedDate)?.value?.toInt()
            candidate(code, book.title, book.authors, book.publisher, year, book.pageCount)
        }
    }

    private suspend inline fun <reified T> get(url: String): T {
        val response = http("GET", url)
        if (!response.ok) throw HttpException(response.status, response.body)
        return decode<T>(response.body)
    }

    private fun candidate(
        isbn: String?,
        title: String,
        authors: List<String>,
        publisher: String?,
        year: Int?,
        pages: Int?,
    ) = Candidate(
        key = isbn ?: "$title|${authors.firstOrNull()}",
        isbn = isbn,
        title = title.tidy(MAX_TITLE),
        authors = authors.map { it.tidy(MAX_AUTHOR) }.filter(String::isNotEmpty).distinct().take(MAX_AUTHORS),
        publisher = publisher?.tidy(MAX_PUBLISHER)?.ifEmpty { null },
        year = year?.takeIf { it in YEARS },
        pages = pages?.takeIf { it in PAGES },
    )

    private fun List<String>.valid(): String? = firstNotNullOfOrNull { Isbn.normalize(it) }

    private fun String.tidy(max: Int) = replace(BLANKS, " ").trim().take(max).trim()

    private fun String.encoded(): String = URLEncoder.encode(this, "UTF-8")
}
