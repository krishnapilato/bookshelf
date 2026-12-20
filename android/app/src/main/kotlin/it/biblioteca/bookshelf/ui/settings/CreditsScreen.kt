package it.biblioteca.bookshelf.ui.settings

import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.mikepenz.aboutlibraries.Libs
import com.mikepenz.aboutlibraries.entity.Library
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.ui.components.BackButton
import it.biblioteca.bookshelf.ui.components.openLink
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext

/** How fast the credits roll: slow enough to read a name as it passes. */
private val ROLL_SPEED_PER_SECOND = 40.dp
private const val NANOS_PER_SECOND = 1_000_000_000f

/**
 * The open source libraries as the end credits of a film, on the same grey as the settings: they roll up by
 * themselves. A finger
 * stops them (and the list is then scrolled by hand); a tap on a library opens its card from the bottom, which
 * can be pulled up to the full screen. With "Remove animations" on, nothing moves by itself.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreditsScreen(onBack: () -> Unit, modifier: Modifier = Modifier) {
    val resources = LocalResources.current
    val context = LocalContext.current
    val libraries by produceState<List<Library>?>(null, resources) {
        value = withContext(Dispatchers.IO) {
            val json = resources.openRawResource(R.raw.aboutlibraries).bufferedReader().use { it.readText() }
            Libs.Builder().withJson(json).build().libraries.sortedBy { it.name.lowercase() }
        }
    }
    var open by remember { mutableStateOf<Library?>(null) }
    val scroll = rememberScrollState()
    val speed = with(LocalDensity.current) { ROLL_SPEED_PER_SECOND.toPx() }
    val still = remember(context) {
        Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
    // Rolls while no card is open, one small step per frame: between steps the list is still, so a tap on a name
    // opens it (during a long scroll animation Compose takes a tap as "stop"). A drag outranks the steps and ends the
    // roll for good.
    LaunchedEffect(libraries, open == null) {
        if (libraries == null || open != null || still) return@LaunchedEffect
        snapshotFlow { scroll.maxValue }.first { it in 1 until Int.MAX_VALUE }
        var last = withFrameNanos { it }
        while (scroll.value < scroll.maxValue) {
            val now = withFrameNanos { it }
            scroll.scrollBy(speed * (now - last) / NANOS_PER_SECOND)
            last = now
        }
    }

    BoxWithConstraints(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        val viewport = maxHeight
        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(scroll)
                .padding(horizontal = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(viewport * 0.6f))
            Text(
                stringResource(R.string.app_name),
                style = MaterialTheme.typography.displaySmall,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.semantics { heading() },
            )
            Text(
                stringResource(R.string.credits_subtitle),
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 8.dp, bottom = 48.dp),
            )
            val list = libraries.orEmpty()
            if (libraries != null && list.isEmpty()) {
                Text(
                    stringResource(R.string.licenses_empty),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            list.forEach { library ->
                Column(
                    Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .clickable(role = Role.Button) { open = library }
                        .padding(vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        library.name,
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        textAlign = TextAlign.Center,
                    )
                    Text(
                        details(library),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                }
            }
            Text(
                stringResource(R.string.about_made_by, stringResource(R.string.author_name)),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 48.dp),
            )
            Spacer(Modifier.height(viewport * 0.5f))
        }
        BackButton(onBack, Modifier.statusBarsPadding().padding(start = 12.dp, top = 8.dp))
    }

    open?.let { library ->
        ModalBottomSheet(
            onDismissRequest = { open = null },
            sheetState = rememberBottomSheetState(initialValue = SheetValue.Hidden),
            containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
        ) {
            LibraryCard(library, onSite = { context.openLink(it) })
        }
    }
}

private fun details(library: Library) =
    listOfNotNull(library.artifactVersion, library.licenses.firstOrNull()?.name).joinToString(" · ")

/** One library: what it is, its license in full, its site. Long, so it scrolls and the sheet can be pulled up. */
@Composable
private fun LibraryCard(library: Library, onSite: (String) -> Unit) {
    val site = library.website ?: library.licenses.firstOrNull()?.url
    Column(
        Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(start = 24.dp, end = 24.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column {
            Text(
                library.name,
                style = MaterialTheme.typography.headlineSmall,
                modifier = Modifier.semantics {
                    heading()
                },
            )
            Text(
                details(library),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        library.description?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = MaterialTheme.typography.bodyLarge)
        }
        site?.let { url ->
            Button(onClick = { onSite(url) }, modifier = Modifier.heightIn(min = 56.dp)) {
                Text(stringResource(R.string.credits_open_site))
            }
        }
        library.licenses.firstOrNull()?.licenseContent?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
