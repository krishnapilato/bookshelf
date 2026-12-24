package it.biblioteca.bookshelf.ui.profile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.USERNAME_MIN
import it.biblioteca.bookshelf.data.emailFrom
import it.biblioteca.bookshelf.data.isEmail
import it.biblioteca.bookshelf.data.isUsername
import it.biblioteca.bookshelf.data.usernameFrom
import it.biblioteca.bookshelf.ui.components.Avatar
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.PopIn
import it.biblioteca.bookshelf.ui.components.ProfilePicture
import it.biblioteca.bookshelf.ui.components.SettingsPage
import it.biblioteca.bookshelf.ui.components.answered
import it.biblioteca.bookshelf.ui.components.rememberAttempt
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors
import java.io.IOException
import kotlinx.coroutines.delay

/** Long enough that a name is asked about once, not at every letter. */
private const val TYPING_PAUSE_MS = 300L

/** What is known about the name being typed. */
internal enum class NameState { Incomplete, Checking, Free, Taken, Offline }

/** Asks about [username] while it is being typed; [current] is the one already mine, with nothing to ask. */
@Composable
internal fun rememberNameState(
    personal: Personal,
    username: String,
    current: String? = null,
): MutableState<NameState> {
    val state = remember { mutableStateOf(NameState.Incomplete) }
    LaunchedEffect(username) {
        state.value = if (isUsername(username) && username != current) NameState.Checking else NameState.Incomplete
        if (state.value == NameState.Incomplete) return@LaunchedEffect
        delay(TYPING_PAUSE_MS)
        state.value = try {
            if (personal.isFree(username)) NameState.Free else NameState.Taken
        } catch (_: IOException) {
            NameState.Offline
        }
    }
    return state
}

/**
 * A private person's first step, and the only thing it asks: a username, checked while it is being typed, then the
 * phone's passkey. E-mail and being found by others wait in the settings. Whoever already has a profile gets back in
 * from the same page.
 */
@Composable
fun ProfileScreen(personal: Personal, onBack: () -> Unit, modifier: Modifier = Modifier) {
    var username by rememberSaveable { mutableStateOf("") }
    var name by rememberNameState(personal, username)
    var busy by remember { mutableStateOf(false) }
    var noPasskey by rememberSaveable { mutableStateOf(false) }
    val attempt = rememberAttempt()
    val haptics = LocalHapticFeedback.current
    BackHandler(enabled = !busy, onBack = onBack)

    /** One passkey request at a time: the buttons come back when it ends, however it ends. */
    fun withPasskey(action: suspend () -> Unit) {
        busy = true
        attempt {
            try {
                action()
            } finally {
                busy = false
            }
        }
    }

    SettingsPage(
        stringResource(R.string.profile_title),
        onBack,
        modifier,
        footer = {
            Column(
                Modifier.padding(start = 24.dp, end = 24.dp, bottom = 8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                BigButton(
                    stringResource(if (busy) R.string.profile_creating else R.string.profile_create),
                    onClick = {
                        withPasskey {
                            val created = personal.create(Profile(username))
                            haptics.answered(created)
                            if (!created) name = NameState.Taken
                        }
                    },
                    icon = R.drawable.ic_key,
                    enabled = !busy && name == NameState.Free,
                )
                TextButton(
                    onClick = {
                        withPasskey {
                            noPasskey = !personal.signIn()
                            haptics.answered(!noPasskey)
                        }
                    },
                    enabled = !busy,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
                ) {
                    Text(
                        stringResource(if (noPasskey) R.string.profile_no_passkey else R.string.profile_sign_in),
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
            }
        },
    ) {
        Avatar(
            username.ifEmpty { "@" },
            Modifier.align(Alignment.CenterHorizontally).padding(vertical = 24.dp),
            ProfilePicture,
        )
        UsernameField(
            username,
            name,
            onChange = { username = it },
            Modifier.padding(horizontal = 24.dp),
        )
    }
}

/**
 * The username with what is known about it, the same when signing up and in the settings. What a name cannot have never
 * gets in, and the line below says so.
 */
@Composable
internal fun UsernameField(
    username: String,
    state: NameState,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val status = LocalStatusColors.current
    val haptics = LocalHapticFeedback.current
    var refused by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = username,
        onValueChange = { typed ->
            // The "@" of a pasted name and the space a suggestion leaves are nobody's mistake.
            val name = typed.trim().removePrefix("@").lowercase()
            refused = name.any { it !in 'a'..'z' }
            if (refused) haptics.answered(false)
            onChange(usernameFrom(name))
        },
        label = { Text(stringResource(R.string.settings_username)) },
        prefix = { Text("@") },
        singleLine = true,
        isError = state == NameState.Taken,
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.None,
            autoCorrectEnabled = false,
            keyboardType = KeyboardType.Ascii,
            imeAction = ImeAction.Done,
        ),
        trailingIcon = {
            when (state) {
                NameState.Checking -> CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
                NameState.Free -> PopIn { Icon(painterResource(R.drawable.ic_check), null, tint = status.success) }
                NameState.Taken -> PopIn { Icon(painterResource(R.drawable.ic_close), null) }
                NameState.Incomplete, NameState.Offline -> Unit
            }
        },
        supportingText = {
            Text(
                if (refused) {
                    stringResource(R.string.username_letters)
                } else {
                    when (state) {
                        NameState.Incomplete -> stringResource(
                            if (username.length in
                                1 until USERNAME_MIN
                            ) {
                                R.string.username_short
                            } else {
                                R.string.username_seen
                            },
                        )

                        NameState.Checking -> stringResource(R.string.username_checking)

                        NameState.Free -> stringResource(R.string.username_free, username)

                        NameState.Taken -> stringResource(R.string.username_taken, username)

                        NameState.Offline -> stringResource(R.string.network_failed)
                    }
                },
                color = if (state == NameState.Free &&
                    !refused
                ) {
                    status.success
                } else {
                    MaterialTheme.typography.bodySmall.color
                },
                // TalkBack says the answer when it arrives, without leaving the field.
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        },
        shape = MaterialTheme.shapes.medium,
        modifier = modifier.fillMaxWidth(),
    )
}

/** The optional e-mail, the same when signing up and in the settings. */
@Composable
internal fun EmailField(email: String, onChange: (String) -> Unit, modifier: Modifier = Modifier) {
    // Nothing is wrong yet while the part before the "@" is being typed.
    val wrong = '@' in email && !isEmail(email)
    OutlinedTextField(
        value = email,
        onValueChange = { onChange(emailFrom(it)) },
        label = { Text(stringResource(R.string.profile_email)) },
        supportingText = { Text(stringResource(if (wrong) R.string.email_wrong else R.string.profile_email_body)) },
        singleLine = true,
        isError = wrong,
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.None,
            autoCorrectEnabled = false,
            keyboardType = KeyboardType.Email,
            imeAction = ImeAction.Done,
        ),
        shape = MaterialTheme.shapes.medium,
        modifier = modifier.fillMaxWidth(),
    )
}
