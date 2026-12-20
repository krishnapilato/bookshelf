package it.biblioteca.bookshelf.data

import android.os.Trace
import androidx.paging.InvalidatingPagingSourceFactory
import androidx.paging.Pager
import androidx.paging.PagingConfig
import androidx.paging.PagingData
import androidx.paging.PagingSource
import androidx.paging.PagingState
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val PAGE_SIZE = 50
private const val BATCH_WINDOW_MS = 500L

/** A named piece of work in system traces, so that benchmarks can time it. Costs nothing while nobody records. */
internal inline fun <T> trace(name: String, work: () -> T): T {
    Trace.beginSection(name)
    try {
        return work()
    } finally {
        Trace.endSection()
    }
}

/** The words of a search, accent- and case-folded: every one must appear in the book. */
fun searchWords(query: String): List<String> = searchKey(query).split(' ').filter(String::isNotEmpty)

/**
 * The catalog searched in memory, shared by the fake library and the real one: a town library fits in memory,
 * so search, A–Z, sections and paging are the same code whatever the books come from. Subclasses only fill
 * [state]; everything else is computed here, off the main thread ([worker]), and refreshes on every change.
 */
abstract class MemoryCatalog(protected val worker: CoroutineDispatcher) : Catalog {
    /** A catalog row with its precomputed search and sort keys, like the generated columns behind indexes. */
    protected class Entry(val book: Book) {
        val key: String = searchKey("${book.title} ${book.authors.joinToString(" ")} ${book.isbn.orEmpty()}")
        val sort: String = sortKey(book.title)

        /** The A–Z letter, from the filing title (computed once, like an indexed column). */
        val letter: Char = indexLetter(book.title)

        // Sections per grouping, computed once on first use: accents and case folding are not cheap.
        private val genre by lazy { sectionsOf(book, Grouping.Genre) }
        private val author by lazy { sectionsOf(book, Grouping.Author) }
        private val decade by lazy { sectionsOf(book, Grouping.Decade) }

        fun sections(grouping: Grouping): List<Pair<String, GroupLabel>> = when (grouping) {
            Grouping.None -> emptyList()
            Grouping.Genre -> genre
            Grouping.Author -> author
            Grouping.Decade -> decade
        }

        /** Every typed word appears somewhere in title, authors or ISBN, in any order: "campane po". */
        fun matches(words: List<String>) = words.all { it in key }
    }

    /** In filing order; null until the first load. Replaced as a whole, so readers see a consistent snapshot. */
    protected val state = MutableStateFlow<List<Entry>?>(null)
    private val loaded: Flow<List<Entry>> = state.filterNotNull()

    /** Every book, for a [CatalogView] made from this one. */
    val everything: Flow<List<Book>> = loaded.map { list -> list.map { it.book } }

    protected val failure = MutableStateFlow(false)
    override val failed: StateFlow<Boolean> = failure.asStateFlow()

    /** Nothing to read again from, unless the subclass says otherwise. */
    override fun refresh() = Unit

    protected fun snapshot(): List<Entry> = state.value.orEmpty()

    /** Replaces the whole catalog (a fresh read from the server, or a fake one). */
    protected fun publish(entries: List<Entry>) {
        state.value = entries.sortedWith(FILING_ORDER)
    }

    /** Applies a change to the catalog and keeps the filing order. */
    protected fun change(transform: (List<Entry>) -> List<Entry>) =
        state.update { transform(it.orEmpty()).sortedWith(FILING_ORDER) }

    override fun books(query: String, grouping: Grouping, group: String?): Flow<PagingData<Book>> = channelFlow {
        val words = searchWords(query)
        val factory = InvalidatingPagingSourceFactory {
            // Until the first read the page waits: an empty catalog and one not read yet are not the same thing.
            SnapshotSource(worker, loaded) { entry ->
                entry.matches(words) && (group == null || entry.sections(grouping).any { it.first == group })
            }
        }
        // Realtime: a burst of changes becomes at most one refresh every half second.
        // Listening before the first page is made: no change can slip in between.
        launch(start = CoroutineStart.UNDISPATCHED) {
            state.drop(1).conflate().collect {
                factory.invalidate()
                delay(BATCH_WINDOW_MS)
            }
        }
        // Placeholders and jumps: the A–Z bar can land anywhere in 100.000 books, loading only that page.
        val config = PagingConfig(pageSize = PAGE_SIZE, enablePlaceholders = true, jumpThreshold = PAGE_SIZE * 3)
        Pager(config, pagingSourceFactory = factory).flow.collect { send(it) }
    }

    override fun count(query: String): Flow<Int> {
        val words = searchWords(query)
        return loaded.map { list -> if (words.isEmpty()) list.size else list.count { it.matches(words) } }
            .distinctUntilChanged()
            .flowOn(worker)
    }

    override fun letters(query: String): Flow<List<LetterStart>> {
        val words = searchWords(query)
        return loaded.map { list ->
            val starts = mutableListOf<LetterStart>()
            list.asSequence().filter { it.matches(words) }.forEachIndexed { index, entry ->
                if (starts.lastOrNull()?.letter != entry.letter) starts += LetterStart(entry.letter, index)
            }
            starts.toList()
        }.distinctUntilChanged().flowOn(worker)
    }

    override fun groups(query: String, grouping: Grouping): Flow<List<BookGroup>> {
        val words = searchWords(query)
        return loaded.map { list ->
            countSections(list.asSequence().filter { it.matches(words) }.map { it.sections(grouping) })
        }.distinctUntilChanged().flowOn(worker)
    }

    override fun book(id: Long): Flow<Book?> =
        loaded.map { list -> list.firstOrNull { it.book.id == id }?.book }.distinctUntilChanged().flowOn(worker)

    private companion object {
        /** Alphabetical by filing title, then by author, then by id: the order never changes by itself. */
        val FILING_ORDER: Comparator<Entry> =
            compareBy<Entry>({ it.sort }, { it.book.authors.joinToString() }, { it.book.id })
    }

    /** A frozen page view of one catalog snapshot; any change invalidates it and a new one is made. */
    private class SnapshotSource(
        private val worker: CoroutineDispatcher,
        private val loaded: Flow<List<Entry>>,
        private val select: (Entry) -> Boolean,
    ) : PagingSource<Int, Book>() {
        private var selected: List<Entry>? = null

        override suspend fun load(params: LoadParams<Int>): LoadResult<Int, Book> {
            // Paging loads one page at a time, so the cached selection is never computed twice at once.
            val rows = selected ?: withContext(worker) {
                val all = loaded.first()
                trace("Bookshelf.select") { all.filter(select) }
            }.also { selected = it }
            // Keys are row offsets: where a page starts, or where it ends when loading backwards.
            val key = (params.key ?: 0).coerceIn(0, rows.size)
            val start = if (params is LoadParams.Prepend) (key - params.loadSize).coerceAtLeast(0) else key
            val end = if (params is LoadParams.Prepend) key else (start + params.loadSize).coerceAtMost(rows.size)
            return LoadResult.Page(
                data = rows.subList(start, end).map { it.book },
                prevKey = if (start == 0) null else start,
                nextKey = if (end >= rows.size) null else end,
                itemsBefore = start,
                itemsAfter = rows.size - end,
            )
        }

        override fun getRefreshKey(state: PagingState<Int, Book>): Int? =
            state.anchorPosition?.let { (it - state.config.initialLoadSize / 2).coerceAtLeast(0) }

        override val jumpingSupported: Boolean get() = true
    }
}
