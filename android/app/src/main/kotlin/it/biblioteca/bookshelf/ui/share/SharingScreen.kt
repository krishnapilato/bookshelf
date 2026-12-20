package it.biblioteca.bookshelf.ui.share

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Share
import it.biblioteca.bookshelf.data.Showing
import it.biblioteca.bookshelf.ui.components.Avatar
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.GroupRow
import it.biblioteca.bookshelf.ui.components.Section
import it.biblioteca.bookshelf.ui.components.SettingsPage
import it.biblioteca.bookshelf.ui.components.rememberAttempt

/** Who sees my books and whose books I see; both can be ended from here. A received catalog opens with a tap. */
@Composable
fun SharingScreen(
    personal: Personal,
    onBack: () -> Unit,
    onShare: () -> Unit,
    onOpenCatalog: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val shares by personal.shares.collectAsStateWithLifecycle()
    val attempt = rememberAttempt()
    val (given, received) = shares.partition { it.given }
    SettingsPage(
        stringResource(R.string.settings_sharing),
        onBack,
        modifier,
        footer = {
            BigButton(
                stringResource(R.string.share_start),
                onClick = onShare,
                icon = R.drawable.ic_share,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp),
            )
        },
    ) {
        Section(R.string.sharing_given) {
            if (given.isEmpty()) Nobody(stringResource(R.string.sharing_given_empty))
            given.forEach { share ->
                ShareRow(share, stringResource(R.string.sharing_stop), onEnd = { attempt { personal.stop(share) } })
            }
        }
        Section(R.string.settings_shared_with_me) {
            if (received.isEmpty()) Nobody(stringResource(R.string.sharing_received_empty))
            received.forEach { share ->
                ShareRow(
                    share,
                    stringResource(R.string.sharing_remove),
                    onEnd = { attempt { personal.stop(share) } },
                    onClick = {
                        personal.show(Showing.Of(share.person))
                        onOpenCatalog()
                    },
                )
            }
        }
    }
}

@Composable
private fun Nobody(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.bodyLarge,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
    )
}

@Composable
private fun ShareRow(share: Share, end: String, onEnd: () -> Unit, onClick: (() -> Unit)? = null) {
    GroupRow(
        "@${share.person}",
        shareSize(share),
        leading = { Avatar(share.person) },
        onClick = onClick,
        trailing = { TextButton(onClick = onEnd) { Text(end, style = MaterialTheme.typography.labelMedium) } },
    )
}

/** "Tutto il catalogo", or how many books were picked. */
@Composable
internal fun shareSize(share: Share): String = share.books?.let { books ->
    pluralStringResource(R.plurals.share_some, books.size, books.size)
} ?: stringResource(R.string.share_all)
