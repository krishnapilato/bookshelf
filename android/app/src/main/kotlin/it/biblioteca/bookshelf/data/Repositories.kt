package it.biblioteca.bookshelf.data

import androidx.paging.PagingData
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/**
 * The catalog, read-only: the app reads Supabase with the public key and read-only rules, and never writes.
 * Flows update by themselves when the catalog changes (realtime on the live backend).
 */
interface Catalog {
    /** The last attempt to read the catalog did not work: no network, or the server did not answer as expected. */
    val failed: StateFlow<Boolean>

    /** Reads again now, without waiting for the next attempt: someone asked, or the app or the network came back. */
    fun refresh()

    /**
     * Registered books in alphabetical order of [sortKey], in pages of about 50. [query] is matched on the server, ignoring accents
     * and case. With a [group] (a [BookGroup.key] of [grouping]) only the books of that section are returned.
     * The paging data is refreshed when the catalog changes, with bursts of changes batched together.
     */
    fun books(query: String, grouping: Grouping = Grouping.None, group: String? = null): Flow<PagingData<Book>>

    /** Where each initial starts among the books matching [query], for the A–Z bar. */
    fun letters(query: String): Flow<List<LetterStart>>

    /** How many books match [query] (all of them when blank). */
    fun count(query: String): Flow<Int>

    /**
     * The sections of the books matching [query], each with its count: sorted alphabetically (or by decade),
     * with "unknown" last. A book with several authors counts in each of their sections.
     */
    fun groups(query: String, grouping: Grouping): Flow<List<BookGroup>>

    /** One book, updated live (e.g. while the server completes its data); null once it is gone. */
    fun book(id: Long): Flow<Book?>
}

/**
 * The Go proxy: the only way the phone reaches the book sources and writes to the catalog.
 * All functions throw on network or server errors; screens offer to retry.
 */
interface Proxy {
    /** Returns once the proxy answers: the splash waits for it at launch. */
    suspend fun ping()

    /** Candidates for a valid ISBN-13, merged across sources; empty when no source knows it. */
    suspend fun findByIsbn(isbn: String): List<Candidate>

    /** A few candidates for the text read from a title page, best first; possibly none. */
    suspend fun findByText(text: String): List<Candidate>

    /** Registers the chosen book (or one more copy). The server completes its data afterwards. */
    suspend fun register(candidate: Candidate): Registration

    /** "Annulla" right after [register]: removes the book, or the copy it added. */
    suspend fun undo(registration: Registration)

    /** Removes a book from the catalog for good (after the librarian confirmed it on the phone). */
    suspend fun remove(bookId: Long)
}

/**
 * Fake camera readings, so the whole flow can be tried on an emulator or without a book: invented books in the
 * mock build, real ISBNs (sent to the real proxy) in the live one.
 */
interface DemoReadings {
    fun nextIsbn(): String

    fun titlePageText(): String
}
