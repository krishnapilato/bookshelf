package it.biblioteca.bookshelf.ui.book

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.Proxy
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch

/** How an action on the book's page ended. */
enum class BookActionResult { Deleted, Failed }

/** Deleting from the book's page: the same as swiping its row in the list. */
class BookViewModel(private val proxy: Proxy) : ViewModel() {
    private val results = Channel<BookActionResult>(Channel.BUFFERED)
    val actions: Flow<BookActionResult> = results.receiveAsFlow()

    /** Non-null while [Book] is leaving (and once it left): the page keeps showing it until it closes. */
    private val mutableDeleting = MutableStateFlow<Book?>(null)
    val deleting: StateFlow<Book?> = mutableDeleting.asStateFlow()

    private val mutableBusy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = mutableBusy.asStateFlow()

    fun delete(book: Book) {
        if (!mutableBusy.compareAndSet(expect = false, update = true)) return
        mutableDeleting.value = book
        viewModelScope.launch {
            val result = try {
                proxy.remove(book.id)
                BookActionResult.Deleted
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                mutableDeleting.value = null
                BookActionResult.Failed
            }
            mutableBusy.value = false
            results.send(result)
        }
    }
}
