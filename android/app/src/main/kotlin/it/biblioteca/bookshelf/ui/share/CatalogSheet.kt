package it.biblioteca.bookshelf.ui.share

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Showing
import it.biblioteca.bookshelf.ui.components.Avatar
import it.biblioteca.bookshelf.ui.components.BigOutlinedButton
import it.biblioteca.bookshelf.ui.components.picked
import it.biblioteca.bookshelf.ui.theme.Tone

/** Which catalog to look at, like the account list in Google's apps: mine, each one opened to me, or all together. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CatalogSheet(personal: Personal, onClose: () -> Unit, onShare: () -> Unit, modifier: Modifier = Modifier) {
    val showing by personal.showing.collectAsStateWithLifecycle()
    val shares by personal.shares.collectAsStateWithLifecycle()
    val profile by personal.profile.collectAsStateWithLifecycle()
    val received = shares.filterNot { it.given }
    val haptics = LocalHapticFeedback.current
    val choose = { what: Showing ->
        haptics.picked()
        personal.show(what)
        onClose()
    }
    ModalBottomSheet(
        onDismissRequest = onClose,
        modifier = modifier,
        sheetState = rememberBottomSheetState(
            initialValue = SheetValue.Hidden,
            enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded),
        ),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
    ) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
            Text(
                stringResource(R.string.catalogs_title),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp).semantics { heading() },
            )
            CatalogRow(
                stringResource(R.string.catalog_mine),
                "@${profile?.username.orEmpty()}",
                selected = showing == Showing.Mine,
                onClick = { choose(Showing.Mine) },
            ) { Avatar(profile?.username.orEmpty()) }
            received.forEach { share ->
                CatalogRow(
                    "@${share.person}",
                    shareSize(share),
                    selected = showing == Showing.Of(share.person),
                    onClick = { choose(Showing.Of(share.person)) },
                ) { Avatar(share.person) }
            }
            if (received.isNotEmpty()) {
                CatalogRow(
                    stringResource(R.string.catalog_everyone),
                    stringResource(R.string.catalog_everyone_body),
                    selected = showing == Showing.Everyone,
                    onClick = { choose(Showing.Everyone) },
                ) {
                    Box(
                        Modifier.size(40.dp).background(Tone.Blue.container, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(painterResource(R.drawable.ic_group), contentDescription = null, tint = Tone.Blue.content)
                    }
                }
            }
            BigOutlinedButton(
                stringResource(R.string.share_start),
                onClick = {
                    onClose()
                    onShare()
                },
                icon = R.drawable.ic_share,
                modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 16.dp),
            )
        }
    }
}

@Composable
private fun CatalogRow(
    title: String,
    body: String,
    selected: Boolean,
    onClick: () -> Unit,
    content: @Composable () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .selectable(selected, role = Role.RadioButton, onClick = onClick)
            .heightIn(min = 72.dp)
            .padding(horizontal = 24.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        content()
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(
                body,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (selected) {
            Icon(
                painterResource(R.drawable.ic_check),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
            )
        }
    }
}
