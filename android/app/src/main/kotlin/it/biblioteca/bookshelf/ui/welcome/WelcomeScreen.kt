package it.biblioteca.bookshelf.ui.welcome

import androidx.activity.compose.LocalActivity
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.SpaceKind
import it.biblioteca.bookshelf.ui.components.givesWay
import it.biblioteca.bookshelf.ui.theme.Tone

/**
 * The very first page: books everywhere, and two ways in. Both lead to the same list and the same camera; only where
 * the books live changes. One phone can be in both at once: [paired] and [username] say where it already is.
 * [personalReady] false shows the private one as coming soon.
 */
@Composable
fun WelcomeScreen(
    personalReady: Boolean,
    onChoose: (SpaceKind) -> Unit,
    modifier: Modifier = Modifier,
    paired: Boolean = false,
    username: String? = null,
) {
    ClockOnCovers()
    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
        BooksFromAbove()
        Column(
            // With large text, or on its side, the two ways in scroll over the books.
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).safeDrawingPadding().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            WayIn(
                R.drawable.ic_account_balance,
                Tone.Blue,
                stringResource(R.string.welcome_library),
                stringResource(R.string.welcome_library_body),
                signedIn = if (paired) stringResource(R.string.welcome_paired) else null,
            ) { onChoose(SpaceKind.Library) }
            WayIn(
                R.drawable.ic_home,
                Tone.Ochre,
                stringResource(R.string.welcome_personal),
                stringResource(if (personalReady) R.string.welcome_personal_body else R.string.settings_coming_soon),
                signedIn = username?.let { "@$it" },
                enabled = personalReady,
            ) { onChoose(SpaceKind.Personal) }
        }
    }
}

/** The books at the top edge are all dark, so here the clock and the battery are white in the light theme too. */
@Composable
private fun ClockOnCovers() {
    val activity = LocalActivity.current ?: return
    val configuration = LocalConfiguration.current
    DisposableEffect(activity, configuration) {
        val bars = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
        bars.isAppearanceLightStatusBars = false
        onDispose { bars.isAppearanceLightStatusBars = !configuration.isNightModeActive }
    }
}

/** A button that says what it leads to and, when this phone is already in, as whom. */
@Composable
private fun WayIn(
    @DrawableRes icon: Int,
    tone: Tone,
    title: String,
    body: String,
    signedIn: String?,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val touch = remember { MutableInteractionSource() }
    Surface(
        onClick = onClick,
        interactionSource = touch,
        enabled = enabled,
        shape = MaterialTheme.shapes.large,
        color = scheme.surfaceContainerLowest,
        shadowElevation = 12.dp,
        modifier = Modifier.givesWay(touch).widthIn(max = 480.dp).fillMaxWidth().semantics { role = Role.Button },
    ) {
        Row(
            Modifier.padding(20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            val faded = Modifier.alpha(if (enabled) 1f else 0.38f)
            Box(faded.size(56.dp).background(tone.container, CircleShape), contentAlignment = Alignment.Center) {
                Icon(painterResource(icon), null, Modifier.size(28.dp), tint = tone.content)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium, modifier = faded)
                Text(body, style = MaterialTheme.typography.bodyMedium, color = scheme.onSurfaceVariant)
                if (signedIn != null) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Icon(painterResource(R.drawable.ic_check), null, Modifier.size(18.dp), tint = scheme.primary)
                        Text(signedIn, style = MaterialTheme.typography.labelSmall, color = scheme.primary)
                    }
                }
            }
        }
    }
}
