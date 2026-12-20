package it.biblioteca.bookshelf.ui.book

import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.ui.components.rememberAttempt
import it.biblioteca.bookshelf.ui.components.rememberFeedback
import it.biblioteca.bookshelf.ui.scan.ManualEntry
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first

/** Correcting one of a private person's own books. What was typed stays there until it is saved. */
@Composable
fun EditScreen(id: Long, personal: Personal, onClose: () -> Unit) {
    // As it was on opening: a refresh in the meantime does not touch what is being typed.
    val book by produceState<Book?>(null, id) { value = personal.mine.book(id).filterNotNull().first() }
    val attempt = rememberAttempt()
    val feedback = rememberFeedback()
    val context = LocalContext.current
    var saving by remember { mutableStateOf(false) }
    book?.let {
        ManualEntry(
            isbn = null,
            onClose = onClose,
            onSave = { typed ->
                if (!saving) {
                    saving = true
                    attempt {
                        try {
                            if (personal.edit(id, typed)) {
                                feedback.success()
                                onClose()
                            } else {
                                feedback.failure()
                                Toast.makeText(context, R.string.edit_same_isbn, Toast.LENGTH_LONG).show()
                            }
                        } finally {
                            saving = false
                        }
                    }
                }
            },
            personal = true,
            book = it,
        )
    }
}
