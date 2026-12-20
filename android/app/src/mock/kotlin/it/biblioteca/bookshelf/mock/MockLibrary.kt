package it.biblioteca.bookshelf.mock

import androidx.paging.InvalidatingPagingSourceFactory
import androidx.paging.Pager
import androidx.paging.PagingConfig
import androidx.paging.PagingData
import androidx.paging.PagingSource
import androidx.paging.PagingState
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookGroup
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.GroupLabel
import it.biblioteca.bookshelf.data.Grouping
import it.biblioteca.bookshelf.data.LetterStart
import it.biblioteca.bookshelf.data.MemoryCatalog
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.Registration
import it.biblioteca.bookshelf.data.TYPED_BY_HAND
import it.biblioteca.bookshelf.data.countSections
import it.biblioteca.bookshelf.data.indexLetter
import it.biblioteca.bookshelf.data.searchKey
import it.biblioteca.bookshelf.data.sectionsOf
import it.biblioteca.bookshelf.data.sortKey
import java.time.LocalDate
import java.util.concurrent.atomic.AtomicLong
import kotlin.random.Random
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val MAX_TEXT_RESULTS = 4
private const val MIN_WORD_LENGTH = 3

/**
 * The catalog and the Go proxy in memory, with the same rules as the real ones: the proxy searches and
 * writes, the catalog is read-only and live. [size] fake books (10.000 by default, try 100.000 for the
 * performance target), simulated network latency, and a server that completes a new book after a while.
 */
class MockLibrary(
    private val scope: CoroutineScope,
    size: Int = 10_000,
    private val latencyMs: Long = 600,
    private val completeAfterMs: Long = 2_200,
    private val today: LocalDate = LocalDate.now(),
    /** Where the in-memory work runs: never the main thread, which only draws. Tests pass their own. */
    worker: CoroutineDispatcher = Dispatchers.Default,
) : MemoryCatalog(worker),
    Proxy {
    init {
        // Built off the main thread: 10.000 books with their keys take a moment, and the first frame must not wait.
        scope.launch(worker) { publish(seed(size)) }
    }

    private val nextId = AtomicLong(size + 1L)

    // Proxy

    override suspend fun ping() = delay(latencyMs / 2)

    override suspend fun findByIsbn(isbn: String): List<Candidate> {
        delay(latencyMs)
        return withContext(worker) {
            val known = KNOWN_BY_ISBN.firstOrNull { it.isbn == isbn }
                ?: snapshot().firstOrNull { it.book.isbn == isbn }?.book?.toSource()
            // An ISBN no fake source knows still gets a plausible book, so real books can be scanned on a phone.
            val source = known ?: fakeBook(Random(isbn.hashCode())).copy(isbn = isbn)
            listOf(source.toCandidate("isbn-$isbn"))
        }
    }

    override suspend fun findByText(text: String): List<Candidate> {
        delay(latencyMs)
        val words = searchKey(text).split(' ').filter { it.length >= MIN_WORD_LENGTH }.toSet()
        if (words.isEmpty()) return emptyList()
        return TITLE_PAGE_WORKS
            .map { work -> work to searchKey("${work.title} ${work.authors.joinToString(" ")}").split(' ') }
            .map { (work, workWords) -> work to workWords.count { it in words } }
            .filter { (_, score) -> score > 0 }
            .sortedByDescending { (_, score) -> score }
            .take(MAX_TEXT_RESULTS)
            .map { (work, _) -> work.toCandidate("text-${searchKey(work.title)}-${work.year}") }
    }

    override suspend fun register(candidate: Candidate): Registration {
        delay(latencyMs)
        return withContext(worker) { save(candidate) }
    }

    private fun save(candidate: Candidate): Registration {
        val existing = snapshot().firstOrNull { candidate.isbn != null && it.book.isbn == candidate.isbn }
        if (existing != null) {
            replace(existing.book.id) { it.copy(copies = it.copies + 1) }
            return Registration(existing.book.id, addedCopy = true)
        }
        val id = nextId.getAndIncrement()
        val book = Book(
            id = id,
            isbn = candidate.isbn,
            title = candidate.title,
            authors = candidate.authors,
            publisher = candidate.publisher,
            year = candidate.year,
            pages = candidate.pages,
            genre = candidate.genre,
            copies = 1,
            status = BookStatus.Completing,
            addedOn = today,
        )
        change { it + Entry(book) }
        scope.launch { complete(id, candidate) }
        return Registration(id, addedCopy = false)
    }

    override suspend fun undo(registration: Registration) {
        delay(latencyMs / 2)
        withContext(worker) {
            if (registration.addedCopy) {
                replace(registration.bookId) { it.copy(copies = (it.copies - 1).coerceAtLeast(1)) }
            } else {
                change { list -> list.filterNot { it.book.id == registration.bookId } }
            }
        }
    }

    override suspend fun remove(bookId: Long) {
        delay(latencyMs / 2)
        withContext(worker) { change { list -> list.filterNot { it.book.id == bookId } } }
    }

    /** Only for a private person's books: false when another one already has that ISBN. */
    suspend fun edit(bookId: Long, data: Candidate): Boolean {
        delay(latencyMs)
        return withContext(worker) {
            val taken = data.isbn != null && snapshot().any { it.book.isbn == data.isbn && it.book.id != bookId }
            if (!taken) {
                replace(bookId) {
                    it.copy(
                        isbn = data.isbn,
                        title = data.title,
                        authors = data.authors,
                        publisher = data.publisher,
                        year = data.year,
                        pages = data.pages,
                        genre = data.genre,
                    )
                }
            }
            !taken
        }
    }

    /** What the server does after saving: fills in the rest from the sources and marks the book. */
    private suspend fun complete(id: Long, candidate: Candidate) {
        delay(completeAfterMs)
        // Nothing to add to what someone typed.
        if (candidate.key == TYPED_BY_HAND) return replace(id) { it.copy(status = BookStatus.Ready) }
        val source =
            (KNOWN_BY_ISBN + TITLE_PAGE_WORKS).firstOrNull { it.title == candidate.title && it.year == candidate.year }
                ?: fakeBook(Random(candidate.key.hashCode()))
        replace(id) {
            it.copy(
                publisher = it.publisher ?: source.publisher,
                pages = source.pages,
                genre = source.genre,
                status = BookStatus.Ready,
            )
        }
    }

    private fun replace(id: Long, edit: (Book) -> Book) = change { list ->
        list.map { if (it.book.id == id) Entry(edit(it.book)) else it }
    }

    // Helpers

    private fun SourceBook.toCandidate(key: String) = Candidate(
        key = key,
        isbn = isbn,
        title = title,
        authors = authors,
        publisher = publisher,
        year = year,
        copiesInLibrary = isbn?.let { code -> snapshot().firstOrNull { it.book.isbn == code }?.book?.copies } ?: 0,
    )

    private fun Book.toSource() = SourceBook(isbn, title, authors, publisher, year, pages, genre)

    private fun seed(size: Int): List<Entry> {
        val random = Random(seed = 1977)
        return (size downTo 1).map { id ->
            // The first books are real classics, the rest plausible fakes.
            val source = CLASSICS.getOrNull(size - id) ?: fakeBook(random)
            Book(
                id = id.toLong(),
                isbn = source.isbn,
                title = source.title,
                authors = source.authors,
                publisher = source.publisher,
                year = source.year,
                pages = source.pages,
                genre = source.genre,
                copies = if (random.nextInt(8) == 0) 2 else 1,
                status = BookStatus.Ready,
                // About three books registered a day, going back from today.
                addedOn = today.minusDays(((size - id) / 3).toLong()),
            ).let(::Entry)
        }
    }
}
