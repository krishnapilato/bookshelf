package it.biblioteca.bookshelf.ui.settings

import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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

/** Warm text instead of white or black: cream by night, by day an ivory grey dark enough to read on the page. */
private val NAME_NIGHT = Color(0xFFF4EEE1)
private val DETAIL_NIGHT = Color(0xFFBDB6A7)
private val NAME_DAY = Color(0xFF575147)
private val DETAIL_DAY = Color(0xFF6E675B)

/** How much of the page the credits take, and how much of that each edge fades over. */
private const val CREDITS_HEIGHT = 0.72f
private const val FADE = 0.16f

/**
 * The open source libraries as the end credits of a film, in a band in the middle of the page: they roll up by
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

    val page = MaterialTheme.colorScheme.background
    val name = if (isSystemInDarkTheme()) NAME_NIGHT else NAME_DAY
    Column(
        modifier
            .fillMaxSize()
            .background(page)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        BackButton(onBack, Modifier.padding(start = 12.dp, top = 8.dp))
        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            BoxWithConstraints(
                Modifier
                    .fillMaxWidth()
                    .fillMaxHeight(CREDITS_HEIGHT)
                    .drawWithContent {
                        drawContent()
                        drawRect(Brush.verticalGradient(0f to page, FADE to page.copy(alpha = 0f)))
                        drawRect(Brush.verticalGradient(1f - FADE to page.copy(alpha = 0f), 1f to page))
                    },
            ) {
                val viewport = maxHeight
                CompositionLocalProvider(LocalContentColor provides name) {
                    Column(
                        Modifier
                            .fillMaxSize()
                            .verticalScroll(scroll)
                            .padding(horizontal = 32.dp),
                    ) {
                        Spacer(Modifier.height(viewport * 0.6f))
                        Credits(libraries, onOpen = { open = it })
                        Spacer(Modifier.height(viewport * 0.5f))
                    }
                }
            }
        }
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

/** What rolls: the app, its libraries, who made it. */
@Composable
private fun Credits(libraries: List<Library>?, onOpen: (Library) -> Unit) {
    val detail = if (isSystemInDarkTheme()) DETAIL_NIGHT else DETAIL_DAY
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            stringResource(R.string.app_name),
            style = MaterialTheme.typography.displaySmall,
            modifier = Modifier.semantics { heading() },
        )
        Text(
            stringResource(R.string.credits_subtitle),
            style = MaterialTheme.typography.bodyLarge,
            color = detail,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 8.dp, bottom = 48.dp),
        )
        if (libraries?.isEmpty() == true) {
            Text(stringResource(R.string.licenses_empty), style = MaterialTheme.typography.bodyLarge, color = detail)
        }
        libraries.orEmpty().forEach { library ->
            Column(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .clickable(role = Role.Button) { onOpen(library) }
                    .padding(vertical = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(library.name, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
                Text(
                    details(library),
                    style = MaterialTheme.typography.bodyMedium,
                    color = detail,
                    textAlign = TextAlign.Center,
                )
            }
        }
        Text(
            stringResource(R.string.about_made_by, stringResource(R.string.author_name)),
            style = MaterialTheme.typography.titleMedium,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 48.dp),
        )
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
