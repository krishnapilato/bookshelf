package it.biblioteca.bookshelf.ui.settings

import android.app.LocaleManager
import android.content.Context
import android.os.Build
import android.os.LocaleList
import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.annotation.RequiresApi
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Choices
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.ThemeChoice
import it.biblioteca.bookshelf.data.isEmail
import it.biblioteca.bookshelf.ui.components.Avatar
import it.biblioteca.bookshelf.ui.components.ChoiceDialog
import it.biblioteca.bookshelf.ui.components.ProfilePicture
import it.biblioteca.bookshelf.ui.components.Section
import it.biblioteca.bookshelf.ui.components.SettingRow
import it.biblioteca.bookshelf.ui.components.SettingsPage
import it.biblioteca.bookshelf.ui.components.answered
import it.biblioteca.bookshelf.ui.components.openLink
import it.biblioteca.bookshelf.ui.components.rememberAttempt
import it.biblioteca.bookshelf.ui.profile.EmailField
import it.biblioteca.bookshelf.ui.profile.NameState
import it.biblioteca.bookshelf.ui.profile.UsernameField
import it.biblioteca.bookshelf.ui.profile.rememberNameState
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors
import it.biblioteca.bookshelf.ui.theme.Tone

private enum class Open { Language, Theme, Username, Email }

/**
 * The settings, one page for both spaces, as in Google's apps: who is using the app, then groups of white rows on grey,
 * each with its colored icon. The profile exists only in the personal space; sharing is shown to a library too, but off, so staff
 * know it exists and where.
 */
@Composable
fun SettingsScreen(
    choices: Choices,
    personal: Personal?,
    onLeave: () -> Unit,
    onBack: () -> Unit,
    onLicenses: () -> Unit,
    onSharing: () -> Unit,
    modifier: Modifier = Modifier,
    repaint: (() -> Unit) -> Unit = { it() },
) {
    val context = LocalContext.current
    val version = remember(context) {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty()
    }
    var open by rememberSaveable { mutableStateOf<Open?>(null) }
    val attempt = rememberAttempt()
    val theme by choices.theme.collectAsStateWithLifecycle()
    var language by remember { mutableStateOf(context.language()) }
    // Back to the first page, still signed in to both.
    val onSwitch = { choices.use(space = null) }
    SettingsPage(stringResource(R.string.action_settings), onBack, modifier) {
        if (personal != null) {
            ProfileSection(
                personal,
                onUsername = { open = Open.Username },
                onEmail = { open = Open.Email },
                onSwitch = onSwitch,
                onLeave = onLeave,
            )
        } else {
            Account(
                stringResource(R.string.settings_section_library),
                picture = {
                    Box(Modifier.size(ProfilePicture).background(Tone.Blue.container, CircleShape), Alignment.Center) {
                        Icon(
                            painterResource(R.drawable.ic_account_balance),
                            contentDescription = null,
                            Modifier.size(ProfilePicture / 2),
                            tint = Tone.Blue.content,
                        )
                    }
                },
            ) {
                Text(
                    stringResource(R.string.settings_paired_body),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
            Section {
                SwitchRow(onSwitch)
                LeaveRow(
                    stringResource(R.string.settings_leave_library_body),
                    question = stringResource(R.string.leave_library_title),
                    warning = stringResource(R.string.leave_library_body),
                    onLeave = onLeave,
                )
            }
        }

        Section(R.string.settings_section_sharing) {
            SettingRow(
                R.drawable.ic_share,
                Tone.Sage,
                stringResource(R.string.settings_sharing),
                stringResource(
                    if (personal != null) R.string.settings_sharing_body else R.string.settings_personal_only,
                ),
                enabled = personal != null,
                onClick = onSharing,
            )
        }

        Section(R.string.settings_section_look) {
            SettingRow(
                R.drawable.ic_palette,
                Tone.Blue,
                stringResource(R.string.settings_theme),
                stringResource(theme.label()),
                onClick = { open = Open.Theme },
            )
            // Per-app language exists from Android 13; before it the app simply follows the phone.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                SettingRow(
                    R.drawable.ic_language,
                    Tone.Violet,
                    stringResource(R.string.settings_language),
                    stringResource(language.label),
                    onClick = { open = Open.Language },
                )
            }
        }

        Author(version, onLicenses, Modifier.padding(top = 32.dp))
    }
    val close = { open = null }
    when (open) {
        Open.Theme -> ChoiceDialog(
            stringResource(R.string.settings_theme),
            ThemeChoice.entries.map { stringResource(it.label()) },
            selected = theme.ordinal,
            onSelect = { repaint { choices.use(ThemeChoice.entries[it]) } },
            onClose = close,
        )

        Open.Language -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ChoiceDialog(
                stringResource(R.string.settings_language),
                Language.entries.map { stringResource(it.label) },
                selected = language.ordinal,
                onSelect = {
                    language = Language.entries[it]
                    repaint { context.speak(language) }
                },
                onClose = close,
            )
        }

        Open.Email -> if (personal != null) {
            EmailDialog(personal, onClose = close, onSave = { attempt { personal.update(it) } })
        }

        Open.Username -> if (personal != null) UsernameDialog(personal, onClose = close)

        null -> Unit
    }
}

@Composable
private fun SwitchRow(onSwitch: () -> Unit) {
    SettingRow(
        R.drawable.ic_swap_horiz,
        Tone.Sage,
        stringResource(R.string.settings_switch),
        stringResource(R.string.settings_switch_body),
        onClick = onSwitch,
    )
}

/** "Esci" asks first, right where it is: the row opens and only its second button leaves. */
@Composable
private fun LeaveRow(body: String, question: String, warning: String, onLeave: () -> Unit) {
    var asking by rememberSaveable { mutableStateOf(false) }
    BackHandler(enabled = asking) { asking = false }
    val status = LocalStatusColors.current
    Column(Modifier.clip(RoundedCornerShape(4.dp)).background(MaterialTheme.colorScheme.surfaceContainerLowest)) {
        SettingRow(
            R.drawable.ic_logout,
            Tone.Rose,
            if (asking) question else stringResource(R.string.settings_sign_out),
            if (asking) warning else body,
            onClick = { asking = !asking },
        )
        AnimatedVisibility(asking) {
            Row(
                Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilledTonalButton(onClick = { asking = false }, Modifier.weight(1f).heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.leave_stay))
                }
                Button(
                    onClick = onLeave,
                    Modifier.weight(1f).heightIn(min = 48.dp),
                    colors = ButtonDefaults.buttonColors(status.dangerContainer, status.onDangerContainer),
                ) { Text(stringResource(R.string.settings_sign_out)) }
            }
        }
    }
}

/** Who is using the app, in the middle and large, as on the page of a Google account. */
@Composable
private fun Account(
    name: String,
    picture: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    below: @Composable () -> Unit,
) {
    Column(
        modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 8.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        picture()
        Text(name, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
        below()
    }
}

@Composable
private fun ProfileSection(
    personal: Personal,
    onUsername: () -> Unit,
    onEmail: () -> Unit,
    onSwitch: () -> Unit,
    onLeave: () -> Unit,
) {
    // Null only while this page fades out after "Esci".
    val profile = personal.profile.collectAsStateWithLifecycle().value ?: return
    val attempt = rememberAttempt()
    Account("@${profile.username}", picture = { Avatar(profile.username, size = ProfilePicture) }) {
        OutlinedButton(onClick = onUsername, Modifier.heightIn(min = 48.dp)) {
            Text(stringResource(R.string.settings_username_change), style = MaterialTheme.typography.labelMedium)
        }
    }
    Section {
        SettingRow(
            R.drawable.ic_key,
            Tone.Ochre,
            stringResource(R.string.settings_passkey),
            stringResource(R.string.settings_passkey_body),
        )
        SettingRow(
            R.drawable.ic_visibility,
            Tone.Teal,
            stringResource(R.string.settings_discoverable),
            stringResource(R.string.settings_discoverable_body),
            checked = profile.discoverable,
            onCheckedChange = { on -> attempt { personal.update(profile.copy(discoverable = on)) } },
        )
        SettingRow(
            R.drawable.ic_mail,
            Tone.Violet,
            stringResource(R.string.settings_email),
            profile.email ?: stringResource(R.string.settings_email_body),
            onClick = onEmail,
        )
        SwitchRow(onSwitch)
        LeaveRow(
            stringResource(R.string.settings_sign_out_body),
            question = stringResource(R.string.leave_personal_title),
            warning = stringResource(R.string.settings_sign_out_body),
            onLeave = onLeave,
        )
    }
}

/** A new name for the same profile, checked while typing like the first one; shares and books stay as they are. */
@Composable
private fun UsernameDialog(personal: Personal, onClose: () -> Unit) {
    val profile = personal.profile.collectAsStateWithLifecycle().value ?: return
    var username by rememberSaveable { mutableStateOf(profile.username) }
    var state by rememberNameState(personal, username, current = profile.username)
    var busy by remember { mutableStateOf(false) }
    val attempt = rememberAttempt()
    val haptics = LocalHapticFeedback.current
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(stringResource(R.string.settings_username_change)) },
        text = { UsernameField(username, state, onChange = { username = it }) },
        confirmButton = {
            TextButton(
                enabled = !busy && state == NameState.Free,
                onClick = {
                    busy = true
                    attempt {
                        try {
                            val renamed = personal.rename(username)
                            haptics.answered(renamed)
                            if (renamed) onClose() else state = NameState.Taken
                        } finally {
                            busy = false
                        }
                    }
                },
            ) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.action_close)) } },
    )
}

/** Adds, changes or (left empty) removes the recovery e-mail. */
@Composable
private fun EmailDialog(personal: Personal, onClose: () -> Unit, onSave: (Profile) -> Unit) {
    val profile = personal.profile.collectAsStateWithLifecycle().value ?: return
    var email by rememberSaveable { mutableStateOf(profile.email.orEmpty()) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(stringResource(R.string.settings_email)) },
        text = { EmailField(email, onChange = { email = it }) },
        confirmButton = {
            TextButton(
                enabled = email.isEmpty() || isEmail(email),
                onClick = {
                    onClose()
                    onSave(profile.copy(email = email.ifEmpty { null }))
                },
            ) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.action_close)) } },
    )
}

private enum class Language(val tag: String, @StringRes val label: Int) {
    System("", R.string.settings_as_phone),
    Italian("it", R.string.language_italian),
    English("en", R.string.language_english),
}

/** Per-app language exists from Android 13; before it the app simply follows the phone. */
private fun Context.language(): Language {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return Language.System
    val tag = getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags()
    return Language.entries.firstOrNull { it.tag.isNotEmpty() && tag.startsWith(it.tag) } ?: Language.System
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Context.speak(language: Language) {
    getSystemService(LocaleManager::class.java).applicationLocales = LocaleList.forLanguageTags(language.tag)
}

@StringRes
private fun ThemeChoice.label(): Int = when (this) {
    ThemeChoice.System -> R.string.settings_as_phone
    ThemeChoice.Light -> R.string.settings_theme_light
    ThemeChoice.Dark -> R.string.settings_theme_dark
}

/** Where to find the author, and the catalog anyone can look at. [size] is what makes every mark look as large. */
private enum class Link(
    @param:DrawableRes val icon: Int,
    @param:StringRes val label: Int,
    val url: String,
    val size: Dp = 20.dp,
) {
    Instagram(R.drawable.ic_instagram, R.string.social_instagram, "https://www.instagram.com/khovakrishnapilato/"),
    LinkedIn(R.drawable.ic_linkedin, R.string.social_linkedin, "https://www.linkedin.com/in/khovakrishnapilato/"),
    GitHub(R.drawable.ic_github, R.string.social_github, "https://github.com/krishnapilato/"),
    Email(R.drawable.ic_mail, R.string.social_email, "mailto:krishnak.pilato@gmail.com", 24.dp),

    // The launcher's drawing, with the margins every launcher cuts away.
    Catalog(R.drawable.ic_launcher_foreground, R.string.public_catalog, "https://bookshelf-catalog.vercel.app/", 46.dp),
}

/**
 * At the very end, the author in small type and only marks, as in Plico: every page opens inside the app. Below them the
 * open source libraries and the version, for the few who look for them.
 */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Author(version: String, onLicenses: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Column(modifier.fillMaxWidth().padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            stringResource(R.string.about_made_by, stringResource(R.string.author_name)),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Text(
            stringResource(R.string.about_reply),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Link.entries.forEach { link ->
                IconButton(onClick = { context.openLink(link.url) }, shapes = IconButtonDefaults.shapes()) {
                    Icon(
                        painterResource(link.icon),
                        stringResource(link.label),
                        Modifier.requiredSize(link.size),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        TextButton(
            onClick = onLicenses,
            Modifier.padding(top = 8.dp),
            colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
        ) { Text(stringResource(R.string.about_licenses), style = MaterialTheme.typography.bodySmall) }
        Text(
            stringResource(R.string.about_version, version),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
