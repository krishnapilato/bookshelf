package it.biblioteca.bookshelf.ui.share

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.ToggleButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.paging.compose.collectAsLazyPagingItems
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.usernameFrom
import it.biblioteca.bookshelf.ui.components.Avatar
import it.biblioteca.bookshelf.ui.components.BackButton
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.PopIn
import it.biblioteca.bookshelf.ui.components.answered
import it.biblioteca.bookshelf.ui.components.rememberAttempt
import it.biblioteca.bookshelf.ui.components.toggled
import java.io.IOException
import kotlinx.coroutines.delay

private const val TYPING_PAUSE_MS = 300L

/** Names are suggested only from the third letter: nobody can be listed by trying the alphabet. */
private const val SEARCH_FROM = 3

/** Opens my books to one person: who, then all of them or the ones ticked. Everything else on the page is books. */
@Composable
fun ShareScreen(personal: Personal, onBack: () -> Unit, onFinish: () -> Unit, modifier: Modifier = Modifier) {
    var typed by rememberSaveable { mutableStateOf("") }
    var person by rememberSaveable { mutableStateOf<String?>(null) }
    var everything by rememberSaveable { mutableStateOf(true) }
    var picked by rememberSaveable { mutableStateOf(longArrayOf()) }
    var busy by remember { mutableStateOf(false) }
    val attempt = rememberAttempt()
    val haptics = LocalHapticFeedback.current
    val focus = LocalFocusManager.current
    val books = remember(personal) { personal.mine.books("") }.collectAsLazyPagingItems()

    Column(
        modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        BoxWithConstraints(Modifier.weight(1f)) {
            val room = maxHeight
            var above by remember { mutableIntStateOf(0) }
            // The page stays still, and the keyboard goes over it: it scrolls only when large text leaves too little
            // room, or when the keyboard covers some of the names.
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Column(Modifier.onSizeChanged { above = it.height }) {
                    Row(Modifier.padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        BackButton(onBack)
                        Text(
                            stringResource(R.string.share_start),
                            style = MaterialTheme.typography.titleLarge,
                            modifier = Modifier.padding(horizontal = 4.dp).semantics { heading() },
                        )
                    }
                    PersonField(
                        typed,
                        person,
                        onType = {
                            typed = usernameFrom(it)
                            person = null
                        },
                        Modifier.padding(horizontal = 16.dp),
                    )
                }
                Box {
                    var choice by remember { mutableIntStateOf(0) }
                    Column {
                        WhatChoice(
                            everything,
                            onChoose = {
                                haptics.toggled(it)
                                everything = it
                            },
                            Modifier.onSizeChanged { choice = it.height }.padding(16.dp),
                        )
                        if (choice > 0) {
                            BookDeck(
                                books,
                                picked = if (everything) null else picked.toSet(),
                                onPick = { id, on ->
                                    picked = if (on) picked + id else picked.filterNot { it == id }.toLongArray()
                                },
                                height = maxOf(
                                    DeckMinHeight,
                                    room - with(LocalDensity.current) { (above + choice).toDp() },
                                ),
                            )
                        }
                    }
                    People(
                        rememberFound(personal, typed, person),
                        onPick = {
                            focus.clearFocus()
                            typed = it
                            person = it
                        },
                        Modifier.padding(horizontal = 16.dp, vertical = 8.dp).imePadding(),
                    )
                }
            }
        }
        val to = person
        BigButton(
            when {
                to == null || (!everything && picked.isEmpty()) -> stringResource(R.string.share_action)
                everything -> stringResource(R.string.share_all_with, to)
                else -> pluralStringResource(R.plurals.share_some_with, picked.size, picked.size, to)
            },
            onClick = {
                busy = true
                attempt {
                    try {
                        // Gone, or hidden from search, since it was picked: back to choosing who.
                        val shared = personal.share(checkNotNull(to), picked.toSet().takeUnless { everything })
                        haptics.answered(shared)
                        if (shared) onFinish() else person = null
                    } finally {
                        busy = false
                    }
                }
            },
            enabled = !busy && to != null && (everything || picked.isNotEmpty()),
            icon = R.drawable.ic_share,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp),
        )
    }
}

@Composable
private fun PersonField(typed: String, person: String?, onType: (String) -> Unit, modifier: Modifier = Modifier) {
    OutlinedTextField(
        value = typed,
        onValueChange = onType,
        label = { Text(stringResource(R.string.share_with)) },
        placeholder = { Text(stringResource(R.string.settings_username)) },
        prefix = { Text("@") },
        singleLine = true,
        leadingIcon = person?.let { { PopIn { Avatar(it, size = 28.dp) } } },
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.None,
            autoCorrectEnabled = false,
            keyboardType = KeyboardType.Ascii,
            imeAction = ImeAction.Done,
        ),
        shape = MaterialTheme.shapes.medium,
        modifier = modifier.fillMaxWidth(),
    )
}

/** Who can be found while [typed] is being written; null: not searched yet, already picked, or no connection. */
@Composable
private fun rememberFound(personal: Personal, typed: String, person: String?): List<String>? {
    var found by remember { mutableStateOf<List<String>?>(null) }
    LaunchedEffect(typed, person) {
        if (person != null || typed.length < SEARCH_FROM) {
            found = null
            return@LaunchedEffect
        }
        delay(TYPING_PAUSE_MS)
        found = try {
            personal.find(typed)
        } catch (_: IOException) {
            null
        }
    }
    return found
}

/** The names found, on a card over the page, which does not move to make room for them. */
@Composable
private fun People(found: List<String>?, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    if (found == null) return
    Surface(
        modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
        shadowElevation = 6.dp,
    ) {
        Column {
            if (found.isEmpty()) {
                Text(
                    stringResource(R.string.share_nobody),
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(20.dp).semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
            found.forEach { name ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clickable { onPick(name) }
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Avatar(name)
                    Text("@$name", style = MaterialTheme.typography.titleSmall)
                }
            }
        }
    }
}

/** Everything or some books: two halves of one button, side by side. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun WhatChoice(everything: Boolean, onChoose: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier.height(IntrinsicSize.Min),
        horizontalArrangement = Arrangement.spacedBy(ButtonGroupDefaults.ConnectedSpaceBetween),
    ) {
        listOf(true, false).forEach { all ->
            ToggleButton(
                checked = everything == all,
                onCheckedChange = { onChoose(all) },
                shapes = if (all) {
                    ButtonGroupDefaults.connectedLeadingButtonShapes()
                } else {
                    ButtonGroupDefaults.connectedTrailingButtonShapes()
                },
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 52.dp)
                    .fillMaxHeight()
                    .semantics { role = Role.RadioButton },
            ) {
                Text(
                    stringResource(if (all) R.string.share_all else R.string.share_pick),
                    style = MaterialTheme.typography.labelLarge,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}
