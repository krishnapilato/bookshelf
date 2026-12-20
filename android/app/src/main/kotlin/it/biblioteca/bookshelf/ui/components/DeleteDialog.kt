package it.biblioteca.bookshelf.ui.components

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors

/** Deleting cannot be undone: from the list or from the book's page, it always asks first. */
@Composable
fun DeleteDialog(title: String, personal: Boolean, onDelete: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(painterResource(R.drawable.ic_delete), contentDescription = null) },
        title = { Text(stringResource(R.string.delete_title, title)) },
        text = { Text(stringResource(if (personal) R.string.delete_body_personal else R.string.delete_body)) },
        confirmButton = {
            TextButton(onClick = onDelete) {
                Text(stringResource(R.string.action_delete), color = LocalStatusColors.current.danger)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_keep)) }
        },
    )
}
