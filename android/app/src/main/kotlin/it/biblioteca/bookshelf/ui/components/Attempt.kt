package it.biblioteca.bookshelf.ui.components

import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.PasskeyException
import java.io.IOException
import kotlinx.coroutines.launch

/** Runs something that needs the server. Without a connection it says so, and everything stays as it was. */
@Composable
fun rememberAttempt(): (suspend () -> Unit) -> Unit {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val resources = LocalResources.current
    return remember(scope, context, resources) {
        { action ->
            scope.launch {
                try {
                    action()
                } catch (_: IOException) {
                    Toast.makeText(context, R.string.network_failed, Toast.LENGTH_LONG).show()
                } catch (e: PasskeyException) {
                    Toast.makeText(
                        context,
                        resources.getString(R.string.profile_passkey_failed, e.reason),
                        Toast.LENGTH_LONG,
                    ).show()
                }
            }
        }
    }
}
