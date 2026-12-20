package it.biblioteca.bookshelf.ui.components

import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import it.biblioteca.bookshelf.R
import java.io.IOException
import kotlinx.coroutines.launch

/** Runs something that needs the server. Without a connection it says so, and everything stays as it was. */
@Composable
fun rememberAttempt(): (suspend () -> Unit) -> Unit {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    return remember(scope, context) {
        { action ->
            scope.launch {
                try {
                    action()
                } catch (_: IOException) {
                    Toast.makeText(context, R.string.network_failed, Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}
