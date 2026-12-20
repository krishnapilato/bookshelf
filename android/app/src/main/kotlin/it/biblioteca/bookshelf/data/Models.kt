package it.biblioteca.bookshelf.data

import java.time.LocalDate

/** Where a registered book stands on the server. */
enum class BookStatus {
    /** Saved: the server is still filling in the data from the sources (a few seconds). */
    Completing,

    /** Complete. */
    Ready,
}

/** A catalog row. Text metadata only: the app never stores or shows pictures. */
data class Book(
    val id: Long,
    val isbn: String?,
    val title: String,
    val authors: List<String>,
    val publisher: String?,
    val year: Int?,
    val pages: Int?,
    /** At most one, the same the back office shows and edits. */
    val genre: String?,
    val copies: Int,
    val status: BookStatus,
    val addedOn: LocalDate,
    /** Whose book it is when someone shared it with me; null for mine and for a library's. */
    val owner: String? = null,
)

/**
 * A book the proxy found for a scanned ISBN or for the text read from a title page, already cleaned and merged
 * across sources. [copiesInLibrary] > 0 means the catalog already has it: registering adds one more copy.
 */
data class Candidate(
    val key: String,
    val isbn: String?,
    val title: String,
    val authors: List<String>,
    val publisher: String?,
    val year: Int?,
    val copiesInLibrary: Int = 0,
    /** Only when typed by hand: for a book the sources know, the server fills it in. */
    val pages: Int? = null,
    /** Only for a private person's books: a library's is chosen in the back office. */
    val genre: String? = null,
)

/** The key of a book nobody looked up: someone typed it. */
const val TYPED_BY_HAND = "typed-by-hand"

/** Result of registering a [Candidate]: what to show and what "Annulla" has to undo. */
data class Registration(val bookId: Long, val addedCopy: Boolean)

/** "Mario Rossi, Anna Bianchi · 1980": the second line of a book everywhere in the app. */
fun bookByline(authors: List<String>, year: Int?): String =
    listOfNotNull(authors.joinToString(", ").ifBlank { null }, year?.toString()).joinToString(" · ")
