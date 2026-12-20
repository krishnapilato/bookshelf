package it.biblioteca.bookshelf.live

import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Isbn
import it.biblioteca.bookshelf.data.YEARS
import it.biblioteca.bookshelf.data.searchKey
import java.io.IOException
import java.net.URLEncoder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

private const val MAX_FOUND = 5
private const val MAX_QUERY = 200
private const val MAX_TITLE = 200
private const val MAX_AUTHOR = 100
private const val MAX_AUTHORS = 10
private const val MAX_PUBLISHER = 120
private val PAGES = 1..20_000
private val YEAR = Regex("""\d{4}""")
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

/**
 * The two open book sources, asked straight by a private person's phone: the Go proxy only answers a library's. The
 * same sources and limits as proxy/sources.go.
 */
internal class OpenSources(
    private val openLibrary: String = "https://openlibrary.org",
    private val googleBooks: String = "https://www.googleapis.com",
) {
    /** One code, one book: the first source that knows it, with its gaps filled by the other. */
    suspend fun byIsbn(isbn: String): List<Candidate> = listOfNotNull(
        ask("isbn=$isbn", "isbn:$isbn", isbn).reduceOrNull { book, other ->
            book.copy(
                authors = book.authors.ifEmpty { other.authors },
                publisher = book.publisher ?: other.publisher,
                year = book.year ?: other.year,
                pages = book.pages ?: other.pages,
            )
        },
    )

    suspend fun byText(text: String): List<Candidate> {
        val words = text.tidy(MAX_QUERY)
        return ask("q=${words.encoded()}", words, null)
            .distinctBy { it.isbn ?: searchKey(it.title + it.authors.firstOrNull().orEmpty()) }
            .take(MAX_FOUND)
    }

    /** Both at once. One that does not answer leaves the other's books; only when neither does it is an error. */
    private suspend fun ask(open: String, google: String, isbn: String?): List<Candidate> = coroutineScope {
        val answers = listOf(
            async { orNull { fromOpenLibrary(open, isbn) } },
            async { orNull { fromGoogle(google, isbn) } },
        ).awaitAll()
        if (answers.all { it == null }) throw IOException("no book source answered")
        answers.filterNotNull().flatten().filter { it.title.isNotEmpty() }
    }

    private suspend fun orNull(read: suspend () -> List<Candidate>): List<Candidate>? = try {
        read()
    } catch (_: IOException) {
        null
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
