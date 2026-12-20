package it.biblioteca.bookshelf.data

import java.time.Year

/** What was typed by hand, checked with the same limits as the proxy and the database: [candidate] is null until it can be saved. */
class TypedBook(val candidate: Candidate?, val wrongYear: Boolean, val wrongPages: Boolean, val wrongIsbn: Boolean)

private const val MAX_TITLE = 200
private const val MAX_PUBLISHER = 120
private const val MAX_AUTHORS = 10
private const val MAX_GENRE = 40

/** Ten of these fit in the thousand characters the database keeps. */
private const val MAX_AUTHOR = 100
private val PAGES = 1..20_000

/** From the first printed books to the ones announced for next year. */
val YEARS: IntRange get() = 1450..Year.now().value + 1

/** One line with single spaces, whatever was pasted. */
private fun String.tidy() = trim().replace(Regex("""[\s\p{Cntrl}]+"""), " ")

/** Only the title is needed; the rest may stay empty, but what is written has to make sense. */
fun typedBook(
    title: String,
    authors: String,
    publisher: String,
    year: String,
    pages: String,
    isbn: String,
    genre: String = "",
): TypedBook {
    val isbnCode = Isbn.normalize(isbn)
    val yearNumber = year.trim().toIntOrNull()?.takeIf { it in YEARS }
    val pageCount = pages.trim().toIntOrNull()?.takeIf { it in PAGES }
    val wrongYear = year.isNotBlank() && yearNumber == null
    val wrongPages = pages.isNotBlank() && pageCount == null
    val wrongIsbn = isbn.isNotBlank() && isbnCode == null
    val candidate = Candidate(
        key = TYPED_BY_HAND,
        isbn = isbnCode,
        title = title.tidy().take(MAX_TITLE),
        authors = authors.split(',').map { it.tidy().take(MAX_AUTHOR) }.filter(String::isNotEmpty).distinct()
            .take(MAX_AUTHORS),
        publisher = publisher.tidy().take(MAX_PUBLISHER).ifEmpty { null },
        year = yearNumber,
        pages = pageCount,
        genre = genre.tidy().take(MAX_GENRE).trim().ifEmpty { null }?.let { written ->
            // One spelling for each: "filosofia" goes with "Filosofia".
            GENRES.firstOrNull { searchKey(it) == searchKey(written) } ?: written
        },
    ).takeUnless { title.isBlank() || wrongYear || wrongPages || wrongIsbn }
    return TypedBook(candidate, wrongYear, wrongPages, wrongIsbn)
}
