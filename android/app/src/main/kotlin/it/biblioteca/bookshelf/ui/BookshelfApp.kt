package it.biblioteca.bookshelf.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.EnterExitState
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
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
import androidx.navigation.NavBackStackEntry
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import it.biblioteca.bookshelf.AppGraph
import it.biblioteca.bookshelf.data.Choices
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.SpaceKind
import it.biblioteca.bookshelf.ui.book.BookSheet
import it.biblioteca.bookshelf.ui.book.EditScreen
import it.biblioteca.bookshelf.ui.library.LibraryScreen
import it.biblioteca.bookshelf.ui.pair.PairScreen
import it.biblioteca.bookshelf.ui.profile.ProfileScreen
import it.biblioteca.bookshelf.ui.scan.ScanScreen
import it.biblioteca.bookshelf.ui.settings.CreditsScreen
import it.biblioteca.bookshelf.ui.settings.SettingsScreen
import it.biblioteca.bookshelf.ui.share.ShareScreen
import it.biblioteca.bookshelf.ui.share.SharingScreen
import it.biblioteca.bookshelf.ui.theme.Motion
import it.biblioteca.bookshelf.ui.welcome.WelcomeScreen
import kotlinx.serialization.Serializable

@Serializable
private data object LibraryRoute

@Serializable
private data object ScanRoute

@Serializable
private data class EditRoute(val id: Long)

@Serializable
private data object SettingsRoute

@Serializable
private data object LicensesRoute

@Serializable
private data object SharingRoute

@Serializable
private data object ShareRoute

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

/** What has to be settled before the books: how Bookshelf is used, then the pairing or the profile that use needs. */
private sealed interface Stage {
    data object Welcome : Stage

    data object Pairing : Stage

    data object Profile : Stage

    data class Books(val space: SpaceKind) : Stage
}

@Composable
fun BookshelfApp(modifier: Modifier = Modifier, repaint: (() -> Unit) -> Unit = { it() }) {
    val choices = AppGraph.choices
    val personal = AppGraph.personal
    val space by choices.space.collectAsStateWithLifecycle()
    val paired by AppGraph.pairing.paired.collectAsStateWithLifecycle()
    val profile = personal?.profile?.collectAsStateWithLifecycle()?.value
    val stage = when (val use = space) {
        null -> Stage.Welcome

        // Not paired yet, or the back office revoked this phone.
        SpaceKind.Library -> if (paired) Stage.Books(use) else Stage.Pairing

        SpaceKind.Personal -> when {
            personal == null -> Stage.Welcome
            profile == null -> Stage.Profile
            else -> Stage.Books(use)
        }
    }
    AnimatedContent(
        stage,
        transitionSpec = { fadeIn(Motion.effects()) togetherWith fadeOut(Motion.effects()) },
        label = "stage",
        modifier = modifier,
    ) { current ->
        val back = { choices.use(space = null) }
        when (current) {
            Stage.Welcome -> WelcomeScreen(
                personalReady = personal != null,
                onChoose = choices::use,
                paired = paired,
                username = profile?.username,
            )

            Stage.Pairing -> PairScreen(AppGraph.pairing, onBack = back)

            Stage.Profile -> personal?.let { ProfileScreen(it, onBack = back) }

            is Stage.Books -> Books(choices, personal.takeIf { current.space == SpaceKind.Personal }, repaint)
        }
    }
}

/** The list, the camera and the settings: the same for a library and for a private person ([personal]). */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
private fun Books(
    choices: Choices,
    personal: Personal?,
    repaint: (() -> Unit) -> Unit,
    modifier: Modifier = Modifier,
) {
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
                    onSettings = { navController.navigate(SettingsRoute) { launchSingleTop = true } },
                    personal = personal,
                    onShare = { navController.navigate(ShareRoute) { launchSingleTop = true } },
                )
            }
            screen<ScanRoute>(this@SharedTransitionLayout) {
                ScanScreen(onClose = { navController.navigateUp() }, personal = personal != null)
            }
            page<SettingsRoute>(this@SharedTransitionLayout) {
                SettingsScreen(
                    choices,
                    personal,
                    onLeave = {
                        choices.use(space = null)
                        if (personal != null) personal.signOut() else AppGraph.pairing.forget()
                    },
                    onBack = { navController.navigateUp() },
                    onLicenses = { navController.navigate(LicensesRoute) { launchSingleTop = true } },
                    onSharing = { navController.navigate(SharingRoute) { launchSingleTop = true } },
                    repaint = repaint,
                )
            }
            if (personal != null) {
                page<EditRoute>(this@SharedTransitionLayout) { entry ->
                    val id = entry.toRoute<EditRoute>().id
                    EditScreen(
                        id,
                        personal,
                        // Back to the book's card, which shows what changed.
                        onClose = {
                            navController.popBackStack<EditRoute>(inclusive = true)
                            openBook = id
                        },
                    )
                }
                page<SharingRoute>(this@SharedTransitionLayout) {
                    SharingScreen(
                        personal,
                        onBack = { navController.navigateUp() },
                        onShare = { navController.navigate(ShareRoute) { launchSingleTop = true } },
                        onOpenCatalog = { navController.popBackStack(LibraryRoute, inclusive = false) },
                    )
                }
                page<ShareRoute>(this@SharedTransitionLayout) {
                    ShareScreen(
                        personal,
                        onBack = { navController.navigateUp() },
                        // To who sees what, where the new one is, without this page behind it.
                        onFinish = {
                            navController.navigate(SharingRoute) {
                                popUpTo(LibraryRoute)
                                launchSingleTop = true
                            }
                        },
                    )
                }
            }
            page<LicensesRoute>(this@SharedTransitionLayout) {
                CreditsScreen(onBack = { navController.navigateUp() })
            }
        }
    }
    openBook?.let { id ->
        BookSheet(
            id,
            onClose = { openBook = null },
            personal = personal != null,
            onEdit = personal?.let {
                { book ->
                    openBook = null
                    navController.navigate(EditRoute(book.id)) { launchSingleTop = true }
                }
            },
        )
    }
}

@OptIn(ExperimentalSharedTransitionApi::class)
private inline fun <reified T : Any> androidx.navigation.NavGraphBuilder.screen(
    transition: SharedTransitionScope,
    crossinline content: @Composable (NavBackStackEntry) -> Unit,
) {
    composable<T> { entry ->
        CompositionLocalProvider(LocalSharedScopes provides SharedScopes(transition, this)) {
            content(entry)
        }
    }
}

/** How far to the side a page starts from, as a share of the screen: enough to say which way, not a whole journey. */
private const val PAGE_SHIFT = 12

/**
 * A page one step deeper: it comes in from the side and goes back there, so the way back is where it came from. The
 * one underneath only dissolves, both ways.
 */
@OptIn(ExperimentalSharedTransitionApi::class)
private inline fun <reified T : Any> androidx.navigation.NavGraphBuilder.page(
    transition: SharedTransitionScope,
    crossinline content: @Composable (NavBackStackEntry) -> Unit,
) {
    composable<T>(
        enterTransition = { fadeIn(Motion.effects()) + slideInHorizontally(Motion.spatial()) { it / PAGE_SHIFT } },
        popEnterTransition = { fadeIn(Motion.effects()) },
        popExitTransition = { fadeOut(Motion.effects()) + slideOutHorizontally(Motion.spatial()) { it / PAGE_SHIFT } },
    ) { entry ->
        CompositionLocalProvider(LocalSharedScopes provides SharedScopes(transition, this)) {
            content(entry)
        }
    }
}
