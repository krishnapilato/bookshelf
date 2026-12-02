package it.biblioteca.bookshelf.ui.library

/**
 * The outcome of deleting a book from its row, shown in a snackbar. It cannot be undone, so it asks first.
 */
sealed interface QuickActionResult {
    val title: String

    /** Swipe right, then confirmed: the book is gone from the catalog. Cannot be undone. */
    data class Deleted(override val title: String) : QuickActionResult

    /** The server could not be reached: nothing changed. */
    data class Failed(override val title: String) : QuickActionResult
}
