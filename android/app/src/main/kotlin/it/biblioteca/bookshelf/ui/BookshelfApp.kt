package it.biblioteca.bookshelf.ui

import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.EnterExitState
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import it.biblioteca.bookshelf.AppGraph
import it.biblioteca.bookshelf.ui.book.BookSheet
import it.biblioteca.bookshelf.ui.library.LibraryScreen
import it.biblioteca.bookshelf.ui.pair.PairScreen
import it.biblioteca.bookshelf.ui.scan.ScanScreen
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlinx.serialization.Serializable

@Serializable
private data object LibraryRoute

@Serializable
private data object ScanRoute

/** Shared-element keys: the camera grows from the scan button. */
object SharedKeys {
    const val SCAN = "scan"
}

@OptIn(ExperimentalSharedTransitionApi::class)
private class SharedScopes(val transition: SharedTransitionScope, val visibility: AnimatedVisibilityScope)

private val LocalSharedScopes = staticCompositionLocalOf<SharedScopes?> { null }

/**
 * Makes this element open into (or close back from) the element with the same [key] on the next screen, as a
 * Material container transform: it grows into the page from exactly where it was, with its rounded corners. Both
 * contents stay aligned at the top; the first dissolves almost at once and the page appears right after, so what the
 * eye follows is one thing growing into the other.
 */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun Modifier.sharedElement(key: String): Modifier {
    val scopes = LocalSharedScopes.current ?: return this
    val shape = MaterialTheme.shapes.large
    return with(scopes.transition) {
        this@sharedElement.sharedBounds(
            sharedContentState = rememberSharedContentState(key),
            animatedVisibilityScope = scopes.visibility,
            boundsTransform = { _, _ -> Motion.container() },
            enter = fadeIn(tween(CONTENT_IN_MS, delayMillis = CONTENT_OUT_MS / 2)),
            exit = fadeOut(tween(CONTENT_OUT_MS)),
            resizeMode = SharedTransitionScope.ResizeMode.scaleToBounds(ContentScale.FillWidth, Alignment.TopCenter),
            clipInOverlayDuringTransition = OverlayClip(shape),
        )
    }
}

/**
 * True once this screen has finished coming in (and from then on, while it leaves too). Heavy work such as starting
 * the camera waits for it, so the main thread is free while the transition is drawn.
 */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun rememberArrived(): Boolean {
    val transition = LocalSharedScopes.current?.visibility?.transition ?: return true
    var arrived by remember { mutableStateOf(false) }
    if (transition.currentState == EnterExitState.Visible && transition.targetState == EnterExitState.Visible) {
        arrived = true
    }
    return arrived
}

/** The old content goes in a blink; the new one is fully there while the card is still growing. */
private const val CONTENT_OUT_MS = 120
private const val CONTENT_IN_MS = 200

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun BookshelfApp(modifier: Modifier = Modifier) {
    // Not paired yet (first run, or the back office revoked this phone): only the pairing screen.
    val paired by AppGraph.pairing.paired.collectAsStateWithLifecycle()
    if (!paired) {
        PairScreen(AppGraph.pairing, modifier)
        return
    }
    val navController = rememberNavController()
    // The book whose card is open over the list: it survives turning the phone.
    var openBook by rememberSaveable { mutableStateOf<Long?>(null) }
    SharedTransitionLayout(modifier) {
        NavHost(
            navController = navController,
            startDestination = LibraryRoute,
            enterTransition = { fadeIn(Motion.effects()) },
            exitTransition = { fadeOut(Motion.effects()) },
        ) {
            screen<LibraryRoute>(this@SharedTransitionLayout) {
                LibraryScreen(
                    onScan = { navController.navigate(ScanRoute) { launchSingleTop = true } },
                    onOpenBook = { id -> openBook = id },
                )
            }
            screen<ScanRoute>(this@SharedTransitionLayout) {
                ScanScreen(onClose = { navController.navigateUp() })
            }
        }
    }
    openBook?.let { id -> BookSheet(id, onClose = { openBook = null }) }
}

@OptIn(ExperimentalSharedTransitionApi::class)
private inline fun <reified T : Any> androidx.navigation.NavGraphBuilder.screen(
    transition: SharedTransitionScope,
    crossinline content: @Composable () -> Unit,
) {
    composable<T> {
        CompositionLocalProvider(LocalSharedScopes provides SharedScopes(transition, this)) {
            content()
        }
    }
}
