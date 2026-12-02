package it.biblioteca.bookshelf.ui.library

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.paging.PagingData
import androidx.paging.cachedIn
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookGroup
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.Grouping
import it.biblioteca.bookshelf.data.LetterStart
import it.biblioteca.bookshelf.data.Proxy
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

private const val TYPING_PAUSE_MS = 300L
private const val STOP_TIMEOUT_MS = 5_000L

/** What the list shows: the count line needs the query it was computed for. */
data class LibraryCount(val query: String, val count: Int)

/** The sections for the current search and grouping; null while they load. */
data class LibraryGroups(val query: String, val grouping: Grouping, val groups: List<BookGroup>?)

@OptIn(FlowPreview::class, ExperimentalCoroutinesApi::class)
class LibraryViewModel(private val catalog: Catalog, private val proxy: Proxy) : ViewModel() {
    private val results = Channel<QuickActionResult>(Channel.BUFFERED)

    /** What each swipe on a row did, once, for the snackbar. */
    val quickActions: Flow<QuickActionResult> = results.receiveAsFlow()

    /** The catalog could not be read; it matters to the screen only while there is nothing to show. */
    val failed: StateFlow<Boolean> = catalog.failed

    /** The search field, updated at every key press. */
    val query = TextFieldState()

    private val mutableGrouping = MutableStateFlow(Grouping.None)
    val grouping: StateFlow<Grouping> = mutableGrouping.asStateFlow()

    /** The open section: only one at a time, so the list never turns into a maze of open sections. */
    private val mutableOpenGroup = MutableStateFlow<String?>(null)
    val openGroup: StateFlow<String?> = mutableOpenGroup.asStateFlow()

    // The server is asked only when typing pauses, and only for the latest text.
    private val searched = snapshotFlow { query.text.toString() }
        .debounce { if (it.isEmpty()) 0 else TYPING_PAUSE_MS }
        .map(String::trim)
        .distinctUntilChanged()

    /** All matching books, or only those of the open section when the list is grouped. */
    val books: Flow<PagingData<Book>> = combine(searched, mutableGrouping, mutableOpenGroup) { q, g, open ->
        Triple(q, g, open)
    }
        .distinctUntilChanged()
        .flatMapLatest { (q, g, open) ->
            when {
                g == Grouping.None -> catalog.books(q)
                open != null -> catalog.books(q, g, open)
                else -> flowOf(PagingData.empty())
            }
        }
        .cachedIn(viewModelScope)

    /** Where each initial starts, for the A–Z bar (ungrouped list only). */
    val letters: StateFlow<List<LetterStart>> = searched
        .flatMapLatest(catalog::letters)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), emptyList())

    val count: StateFlow<LibraryCount?> = searched
        .flatMapLatest { q -> catalog.count(q).map { LibraryCount(q, it) } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), null)

    val groups: StateFlow<LibraryGroups?> = combine(searched, mutableGrouping, ::Pair)
        .flatMapLatest { (q, g) ->
            if (g == Grouping.None) {
                flowOf(LibraryGroups(q, g, emptyList()))
            } else {
                catalog.groups(q, g).map<List<BookGroup>, LibraryGroups> { LibraryGroups(q, g, it) }
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), null)

    fun refresh() = catalog.refresh()

    fun clearQuery() = query.clearText()

    fun setGrouping(grouping: Grouping) {
        mutableOpenGroup.value = null
        mutableGrouping.value = grouping
    }

    /** Opens [key], closing the section that was open; tapping the open one closes it. */
    fun toggleGroup(key: String) {
        mutableOpenGroup.value = if (mutableOpenGroup.value == key) null else key
    }

    /** Swipe right on a row, then "Elimina" in the dialog: the book leaves the catalog. */
    fun delete(book: Book) = act(book.title) {
        proxy.remove(book.id)
        QuickActionResult.Deleted(book.title)
    }

    private fun act(title: String, action: suspend () -> QuickActionResult) {
        viewModelScope.launch {
            val result = try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                QuickActionResult.Failed(title)
            }
            results.send(result)
        }
    }
}
