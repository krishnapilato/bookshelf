package it.biblioteca.bookshelf.ui.library

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.ui.SharedKeys
import it.biblioteca.bookshelf.ui.components.givesWay
import it.biblioteca.bookshelf.ui.sharedElement

/**
 * The screen's main action: big, blue, always labelled. The camera grows out of it. It stands out by size, color
 * and place, not by moving: nothing loops on screen, which would tire the eye and drain the battery.
 */
@Composable
internal fun ScanButton(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val touch = remember { MutableInteractionSource() }
    ExtendedFloatingActionButton(
        onClick = onClick,
        interactionSource = touch,
        icon = {
            // Material hides the button's text from TalkBack and reads the icon instead.
            Icon(
                painterResource(R.drawable.ic_barcode_scanner),
                contentDescription = stringResource(R.string.action_scan_book),
                modifier = Modifier.size(28.dp),
            )
        },
        text = { Text(stringResource(R.string.action_scan_book), style = MaterialTheme.typography.titleMedium) },
        containerColor = MaterialTheme.colorScheme.primary,
        contentColor = MaterialTheme.colorScheme.onPrimary,
        shape = MaterialTheme.shapes.large,
        modifier = modifier
            .heightIn(min = 72.dp)
            .givesWay(touch)
            .sharedElement(SharedKeys.SCAN),
    )
}
