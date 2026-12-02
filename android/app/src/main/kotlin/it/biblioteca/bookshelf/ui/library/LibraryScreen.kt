package it.biblioteca.bookshelf.ui.library

import android.content.res.Resources
import android.os.SystemClock
import androidx.activity.compose.ReportDrawnWhen
import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.maxLengthTrim
import androidx.compose.material3.AssistChip
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.paging.LoadState
import androidx.paging.compose.LazyPagingItems
import androidx.paging.compose.collectAsLazyPagingItems
import androidx.paging.compose.itemContentType
import androidx.paging.compose.itemKey
import it.biblioteca.bookshelf.AppGraph
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookGroup
import it.biblioteca.bookshelf.data.GroupLabel
import it.biblioteca.bookshelf.data.Grouping
import it.biblioteca.bookshelf.data.indexLetter
import it.biblioteca.bookshelf.ui.SharedKeys
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.DeleteDialog
import it.biblioteca.bookshelf.ui.components.MiniSpine
import it.biblioteca.bookshelf.ui.components.MiniSpinePlace
import it.biblioteca.bookshelf.ui.components.Placeholder
import it.biblioteca.bookshelf.ui.components.StatusBadge
import it.biblioteca.bookshelf.ui.components.rememberFeedback
import it.biblioteca.bookshelf.ui.sharedElement
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors
import it.biblioteca.bookshelf.ui.theme.Motion
import java.text.NumberFormat
import java.util.Locale
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Items composed this soon after the list (re)appears enter in a cascade; later ones just scroll in. */
private const val CASCADE_WINDOW_MS = 600L
private const val CASCADE_MAX_ITEMS = 12
private const val MAX_QUERY_LENGTH = 100

/** "Torna su" is offered only this many rows down (three or four screens): closer than that, scrolling is enough. */
private const val FAR_FROM_TOP_ITEMS = 24

/** How long the letters stay after the finger lifts from the right edge. */
private const val RAIL_HIDE_AFTER_MS = 1_000L
private const val JUMP_SETTLE_MS = 120L

/** The halo around the scan button: it spreads out this far and fades, once every few seconds. */
private const val HALO_MS = 3_000
private val HALO_GROW = 20.dp
private const val HALO_ALPHA = 0.55f

/** How far a row must be swiped, as a share of its width, for the quick action to happen on release. */
private const val SWIPE_THRESHOLD = 0.4f

/**
 * "Torna su", as in Google apps, appears only when the person clearly wants to go back up: a quick flick up, or more
 * than a screen of scrolling up in one go. It leaves when they scroll down or after the list has rested a while.
 */
private val BACK_TO_TOP_FLING = 2_500.dp
private const val BACK_TO_TOP_HIDE_AFTER_MS = 3_000L

/**
 * Books, newest first, with the search pill and the grouping chips on top and the big scan button at the bottom.
 * Grouped, the list shows one section per genre, author or decade; one section opens at a time.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LibraryScreen(
    onScan: () -> Unit,
    onOpenBook: (Long) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: LibraryViewModel = viewModel { LibraryViewModel(AppGraph.catalog, AppGraph.proxy) },
) {
    val count by viewModel.count.collectAsStateWithLifecycle()
    val failed by viewModel.failed.collectAsStateWithLifecycle()
    val grouping by viewModel.grouping.collectAsStateWithLifecycle()
    val openGroup by viewModel.openGroup.collectAsStateWithLifecycle()
    val groups by viewModel.groups.collectAsStateWithLifecycle()
    val letters by viewModel.letters.collectAsStateWithLifecycle()
    val books = viewModel.books.collectAsLazyPagingItems()
    // Back in sight: what changed meanwhile is read now, not at the next turn.
    LifecycleResumeEffect(viewModel) {
        viewModel.refresh()
        onPauseOrDispose {}
    }
    val scope = rememberCoroutineScope()
    // While searching (keyboard open) the scan button steps aside for the results.
    val searching = WindowInsets.isImeVisible
    val listState = rememberLazyListState()
    val density = LocalDensity.current

    // Search and chips slide away, whole and animated, while scrolling down and come back as soon as the list
    // moves up: the same rule and the same motion as the scan button.
    var headerHeight by remember { mutableIntStateOf(0) }
    // How far the list has gone up in one go, and whether that (or a quick flick up) says "take me to the top".
    var upDistance by remember { mutableFloatStateOf(0f) }
    var wantsTop by remember { mutableStateOf(false) }
    val flingUpVelocity = with(density) { BACK_TO_TOP_FLING.toPx() }
    // "Scansiona libro" steps aside while scrolling down, so it never covers the book being read, and comes
    // back as soon as the list moves up.
    var hiddenByScroll by remember { mutableStateOf(false) }
    val hideOnScroll = remember {
        object : NestedScrollConnection {
            // After the list has scrolled, and only by as much as it really moved: a list too short to scroll
            // (a single book) keeps its search, chips and scan button where they are.
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                val moved = consumed.y
                if (moved == 0f) return Offset.Zero
                hiddenByScroll = moved < 0f
                // Going up adds up; any move down starts over and takes "Torna su" away.
                upDistance = if (moved > 0f) upDistance + moved else 0f
                val screen = listState.layoutInfo.viewportSize.height
                wantsTop = moved > 0f && (wantsTop || (screen > 0 && upDistance > screen))
                return Offset.Zero
            }

            // A quick flick up is the clearest sign of all.
            override suspend fun onPreFling(available: Velocity): Velocity {
                if (available.y > flingUpVelocity) wantsTop = true
                return Velocity.Zero
            }
        }
    }
    // A new search or grouping starts from the top, and the results enter in a cascade again.
    // Only a real change does that: coming back from a book's page, the list stays where it was left.
    var listShownFor by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(count?.query, grouping) {
        val shown = count?.query?.let { "$it|$grouping" } ?: return@LaunchedEffect
        if (listShownFor != null && listShownFor != shown) {
            hiddenByScroll = false
            listState.scrollToItem(0)
        }
        listShownFor = shown
    }
    // Near the top the search stays: sliding it away would only uncover the empty space reserved for it.
    val nearTop by remember {
        derivedStateOf {
            listState.firstVisibleItemIndex == 0 && listState.firstVisibleItemScrollOffset < headerHeight
        }
    }
    // At the very top there is nothing to cover: the button is always there.
    val atTop by remember {
        derivedStateOf { listState.firstVisibleItemIndex == 0 && listState.firstVisibleItemScrollOffset == 0 }
    }
    // No books at all yet: nothing to search or group, only a kind message and the way to register the first one.
    val libraryEmpty = count?.let { it.query.isEmpty() && it.count == 0 } == true
    // Tells Android (and the benchmarks) when the books are really on screen.
    ReportDrawnWhen { books.itemCount > 0 || libraryEmpty }
    val scanVisible = libraryEmpty || (!searching && (!hiddenByScroll || atTop))
    // While typing the search stays, whatever the list did before.
    val headerShown = searching || !hiddenByScroll || nearTop
    val headerOffset by animateFloatAsState(
        if (headerShown) 0f else -headerHeight.toFloat(),
        Motion.spatial(),
        label = "header",
    )

    // A swipe on a row ends in a snackbar, with a vibration and a sound like the scan screen.
    // Deleting cannot be undone: the swipe only asks, the dialog does it.
    var confirmDelete by remember { mutableStateOf<Book?>(null) }
    confirmDelete?.let { book ->
        DeleteDialog(
            title = book.title,
            onDelete = {
                confirmDelete = null
                viewModel.delete(book)
            },
            onDismiss = { confirmDelete = null },
        )
    }

    val snackbar = remember { SnackbarHostState() }
    val feedback = rememberFeedback()
    val resources = LocalResources.current
    LaunchedEffect(viewModel) {
        viewModel.quickActions.collect { result ->
            if (result is QuickActionResult.Failed) feedback.failure() else feedback.success()
            // A new action replaces the message of the previous one at once.
            snackbar.currentSnackbarData?.dismiss()
            launch {
                snackbar.showSnackbar(quickActionMessage(resources, result), duration = SnackbarDuration.Long)
            }
        }
    }
    // An opened section moves to the top, so its books are right below it.
    val sections = groups?.takeIf { it.grouping == grouping }?.groups
    // Only when it is opened now, not when coming back to the list with it already open.
    var openedBefore by rememberSaveable { mutableStateOf(openGroup) }
    LaunchedEffect(openGroup) {
        if (openGroup == openedBefore) return@LaunchedEffect
        openedBefore = openGroup
        val index = sections?.indexOfFirst { it.key == openGroup } ?: -1
        if (index >= 0) listState.animateScrollToItem(index + 1)
    }
    val listShownAt = remember(count?.query, grouping, openGroup) { SystemClock.uptimeMillis() }
    // Inside an open section "Torna su" goes back to that section's title; anywhere else to the top of the list.
    val openSection = sections?.withIndex()?.firstOrNull { it.value.key == openGroup }
    val openHeaderIndex = openSection?.index?.plus(1)
    val backTarget by remember(openHeaderIndex) {
        derivedStateOf {
            val first = listState.firstVisibleItemIndex
            val insideOpen =
                openHeaderIndex != null && first > openHeaderIndex && first <= openHeaderIndex + books.itemCount
            if (insideOpen) openHeaderIndex else 0
        }
    }
    val farFromTop by remember { derivedStateOf { listState.firstVisibleItemIndex > backTarget + FAR_FROM_TOP_ITEMS } }

    // Like Contacts: the letters stay invisible until a finger touches the right edge, and fade after it lifts.
    var railDragging by remember { mutableStateOf(false) }
    var railShown by remember { mutableStateOf(false) }
    LaunchedEffect(railDragging) {
        if (railDragging) {
            railShown = true
        } else {
            delay(RAIL_HIDE_AFTER_MS)
            railShown = false
        }
    }
    // Once the list rests for a while, "Torna su" goes away and needs a new sign to come back.
    LaunchedEffect(listState.isScrollInProgress) {
        if (!listState.isScrollInProgress) {
            delay(BACK_TO_TOP_HIDE_AFTER_MS)
            upDistance = 0f
            wantsTop = false
        }
    }
    val offerBackToTop = wantsTop && farFromTop && !railDragging

    // The A–Z bar: in the plain list it jumps to the first book of a letter, grouped to the first section.
    val railLetters: List<Char> = when (grouping) {
        Grouping.None -> letters.map { it.letter }
        Grouping.Genre, Grouping.Author -> sections.orEmpty().mapNotNull { sectionLetter(it.label) }.distinct()
        Grouping.Decade -> emptyList()
    }
    var jumpJob by remember { mutableStateOf<Job?>(null) }
    val jumpTo: (Char) -> Unit = { letter ->
        val index = when (grouping) {
            Grouping.None -> letters.firstOrNull { it.letter == letter }?.position

            else -> sections.orEmpty().let { all ->
                val target = all.indexOfFirst { sectionLetter(it.label) == letter }
                val openBefore = all.take(target.coerceAtLeast(0)).any { it.key == openGroup }
                target.takeIf { it >= 0 }?.plus(if (openBefore) books.itemCount else 0)
            }
        }
        // The bubble follows the finger at once; the list jumps when the finger rests on a letter for a moment,
        // so sliding across many letters does not load a page for each of them.
        jumpJob?.cancel()
        if (index != null) {
            jumpJob = scope.launch {
                delay(JUMP_SETTLE_MS)
                listState.scrollToItem(index + 1)
            }
        }
    }

    val rowActions = remember(viewModel, onOpenBook) {
        RowActions(open = onOpenBook, delete = { confirmDelete = it })
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .nestedScroll(hideOnScroll),
    ) {
        val bottomInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
        // Room for the scan button only while it is there, so the end of the list has no empty band.
        val listBottom by animateDpAsState(if (scanVisible) 120.dp else 24.dp, Motion.spatial(), label = "listBottom")
        LazyColumn(
            state = listState,
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = with(density) { headerHeight.toDp() },
                bottom = bottomInset + listBottom,
            ),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            count?.takeUnless { libraryEmpty }?.let { current ->
                item(key = "count", contentType = "count") { CountLine(current, Modifier.animateItem()) }
            }
            if (grouping == Grouping.None) {
                bookItems(books, listShownAt, rowActions, letterHeaders = true)
            } else {
                sections?.forEach { group ->
                    val open = group.key == openGroup
                    item(key = "group-${group.key}", contentType = "group") {
                        GroupHeader(group, open, onClick = { viewModel.toggleGroup(group.key) }, Modifier.animateItem())
                    }
                    if (open) {
                        bookItems(books, listShownAt, rowActions, letterHeaders = false)
                        if (books.loadState.refresh is LoadState.Loading && books.itemCount == 0) {
                            item(key = "group-loading", contentType = "loading") {
                                Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                                    Loading()
                                }
                            }
                        }
                    }
                }
            }
        }

        val query = viewModel.query.text
        val refresh = books.loadState.refresh
        val nothingFound = if (grouping == Grouping.None) {
            refresh is LoadState.NotLoading && books.itemCount == 0 && count != null
        } else {
            sections?.isEmpty() == true
        }
        when {
            failed && count == null -> Message(
                icon = R.drawable.ic_menu_book,
                title = stringResource(R.string.library_error_title),
                body = stringResource(R.string.library_error_body),
                modifier = Modifier.align(Alignment.Center),
            ) { BigButton(stringResource(R.string.action_retry), onClick = viewModel::refresh) }

            grouping == Grouping.None && refresh is LoadState.Loading && books.itemCount == 0 ->
                Loading(Modifier.align(Alignment.Center))

            grouping != Grouping.None && sections == null -> Loading(Modifier.align(Alignment.Center))

            nothingFound -> Message(
                icon = if (query.isBlank()) R.drawable.ic_menu_book else R.drawable.ic_search,
                title = stringResource(
                    if (query.isBlank()) R.string.library_empty_title else R.string.search_empty_title,
                ),
                body = stringResource(if (query.isBlank()) R.string.library_empty_body else R.string.search_empty_body),
                modifier = Modifier.align(Alignment.Center),
            )
        }

        if (!libraryEmpty) {
            LibraryHeader(
                query = viewModel.query,
                onClear = viewModel::clearQuery,
                grouping = grouping,
                onGrouping = viewModel::setGrouping,
                modifier = Modifier
                    .onSizeChanged { headerHeight = it.height }
                    .graphicsLayer { translationY = headerOffset },
            )
        }
        // The search slides away under a solid status bar, never under the clock.
        Box(
            Modifier
                .fillMaxWidth()
                .windowInsetsTopHeight(WindowInsets.statusBars)
                .background(MaterialTheme.colorScheme.background),
        )

        val headerBottom = with(density) { (headerHeight + headerOffset).coerceAtLeast(0f).toDp() }
        val statusBarTop = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
        if (railLetters.size > 1 && !searching) {
            AlphabetRail(
                letters = railLetters,
                shown = railShown,
                onLetter = jumpTo,
                onDraggingChange = { railDragging = it },
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    // Below the search when it shows, below the status bar when it has slid away.
                    .padding(top = maxOf(headerBottom, statusBarTop) + 8.dp, bottom = 8.dp)
                    .navigationBarsPadding()
                    .padding(bottom = 112.dp),
            )
        }

        // A clear way back to the top, only when wanted: it drops in from under the search, as in Google apps.
        AnimatedVisibility(
            visible = offerBackToTop,
            enter = slideInVertically(Motion.spatial()) { -it } + fadeIn(Motion.effects()),
            exit = slideOutVertically(Motion.effects()) { -it } + fadeOut(Motion.effects()),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = maxOf(headerBottom, statusBarTop) + 12.dp),
        ) {
            val section = openSection?.value?.takeIf { backTarget != 0 }
            BackToTopButton(
                label = if (section != null) {
                    stringResource(R.string.action_back_to_section, groupTitle(section.label))
                } else {
                    stringResource(R.string.action_back_to_top)
                },
                onClick = {
                    upDistance = 0f
                    wantsTop = false
                    hiddenByScroll = false
                    val target = backTarget
                    scope.launch { listState.scrollToItem(target) }
                },
            )
        }

        // Slides down out of the way, and back up: the same direction as the finger, like in Google apps.
        AnimatedVisibility(
            visible = scanVisible,
            enter = slideInVertically(Motion.spatial()) { it * 2 } + fadeIn(Motion.effects()),
            exit = slideOutVertically(Motion.effects()) { it * 2 } + fadeOut(Motion.effects()),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 24.dp),
        ) {
            ScanButton(onScan)
        }

        // Above the scan button when it is there, at the bottom when it is not.
        val snackbarBottom by animateDpAsState(if (scanVisible) 112.dp else 16.dp, Motion.spatial(), label = "snackbar")
        SnackbarHost(
            hostState = snackbar,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .imePadding()
                .padding(start = 16.dp, end = 16.dp, bottom = snackbarBottom),
        )
    }
}

/** "Torna su": a small light-blue pill with a soft shadow, in the family of the chips; it never shouts. */
@Composable
private fun BackToTopButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = MaterialTheme.colorScheme.primaryContainer,
        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
        shadowElevation = 3.dp,
        modifier = modifier.heightIn(min = 48.dp),
    ) {
        Row(
            modifier = Modifier.padding(start = 14.dp, end = 18.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(
                painterResource(R.drawable.ic_arrow_back),
                contentDescription = null,
                modifier = Modifier
                    .size(20.dp)
                    .graphicsLayer { rotationZ = 90f },
            )
            Text(label, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** What a book row does: open on tap, quick actions on a swipe. */
private class RowActions(val open: (Long) -> Unit, val delete: (Book) -> Unit)

private fun quickActionMessage(resources: Resources, result: QuickActionResult): String = when (result) {
    is QuickActionResult.Deleted -> resources.getString(R.string.quick_deleted, result.title)
    is QuickActionResult.Failed -> resources.getString(R.string.quick_failed, result.title)
}

/**
 * A book row that a swipe right deletes, as in Gmail (after a confirmation, since it cannot be undone).
 * The row slides back in place. TalkBack users get the same action from the actions menu.
 */
@Composable
private fun SwipeableBookRow(book: Book, actions: RowActions, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    // Almost half the row: a sideways wobble while scrolling never triggers anything.
    val state = rememberSwipeToDismissBoxState(positionalThreshold = { it * SWIPE_THRESHOLD })
    val armed = state.targetValue != SwipeToDismissBoxValue.Settled
    LaunchedEffect(armed) {
        if (armed) haptics.performHapticFeedback(HapticFeedbackType.GestureThresholdActivate)
    }
    val deleteLabel = stringResource(R.string.action_delete)
    SwipeToDismissBox(
        state = state,
        enableDismissFromEndToStart = false,
        onDismiss = { direction ->
            if (direction == SwipeToDismissBoxValue.StartToEnd) actions.delete(book)
            scope.launch { state.reset() }
        },
        backgroundContent = { SwipeHint(state.dismissDirection, armed) },
        modifier = modifier.semantics {
            customActions = listOf(
                CustomAccessibilityAction(deleteLabel) {
                    actions.delete(book)
                    true
                },
            )
        },
    ) {
        BookRow(book = book, onClick = { actions.open(book.id) })
    }
}

/** What is under a row being swiped: the action, with its color filling in once letting go would do it. */
@Composable
private fun SwipeHint(direction: SwipeToDismissBoxValue, armed: Boolean, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val status = LocalStatusColors.current
    val container by animateColorAsState(
        if (armed) status.danger else colors.surfaceContainerHigh,
        Motion.effects(),
        label = "swipe",
    )
    val content by animateColorAsState(
        if (armed) status.onDanger else colors.onSurfaceVariant,
        Motion.effects(),
        label = "swipe",
    )
    Row(
        modifier = modifier
            .fillMaxSize()
            .background(container, MaterialTheme.shapes.large)
            .padding(horizontal = 24.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Start,
    ) {
        if (direction != SwipeToDismissBoxValue.Settled) {
            Icon(
                painterResource(R.drawable.ic_delete),
                contentDescription = null,
                tint = content,
                modifier = Modifier.size(28.dp),
            )
            Spacer(Modifier.size(12.dp))
            Text(stringResource(R.string.action_delete), style = MaterialTheme.typography.labelLarge, color = content)
        }
    }
}

/**
 * The screen's main action: big, blue, always labelled. The camera grows out of it. A soft blue halo spreads
 * out around it and fades, again and again, so the eye always finds where to start; the button itself stays still.
 */
@Composable
private fun ScanButton(onClick: () -> Unit, modifier: Modifier = Modifier) {
    // It starts at the button's edge and dissolves as it grows.
    val halo = rememberInfiniteTransition(label = "halo").animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(HALO_MS, easing = LinearOutSlowInEasing), RepeatMode.Restart),
        label = "halo",
    )
    val shape = MaterialTheme.shapes.large
    Box(modifier, contentAlignment = Alignment.Center) {
        Box(
            Modifier
                .matchParentSize()
                .graphicsLayer {
                    // The same distance all around, not stretched along the wide button.
                    val grow = HALO_GROW.toPx() * 2 * halo.value
                    scaleX = 1f + grow / size.width
                    scaleY = 1f + grow / size.height
                    alpha = HALO_ALPHA * (1f - halo.value)
                }
                .background(MaterialTheme.colorScheme.primary, shape),
        )
        ExtendedFloatingActionButton(
            onClick = onClick,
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
            shape = shape,
            modifier = Modifier
                .heightIn(min = 72.dp)
                .sharedElement(SharedKeys.SCAN),
        )
    }
}

/** The paged books, as list items; rows composed right after the list (re)appears enter in a cascade. */
private fun LazyListScope.bookItems(
    books: LazyPagingItems<Book>,
    shownAt: Long,
    actions: RowActions,
    letterHeaders: Boolean,
) {
    items(
        count = books.itemCount,
        key = books.itemKey { "book-${it.id}" },
        contentType = books.itemContentType { "book" },
    ) { index ->
        val book = books[index]
        if (book == null) {
            // Not loaded yet (e.g. right after a jump with the A–Z bar): a pulsing row of the same size.
            PlaceholderRow()
            return@items
        }
        val cascade = remember {
            index < CASCADE_MAX_ITEMS && SystemClock.uptimeMillis() - shownAt < CASCADE_WINDOW_MS
        }
        val letter = indexLetter(book.title)
        // Like Contacts: a big letter above the first book filed under it. peek() never triggers a load.
        val firstOfLetter =
            letterHeaders && (index == 0 || books.peek(index - 1)?.let { indexLetter(it.title) } != letter)
        Column(
            modifier = Modifier
                .animateItem()
                .cascadeIn(if (cascade) index else null),
        ) {
            if (firstOfLetter) {
                Text(
                    letter.toString(),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier
                        .padding(start = 8.dp, top = 12.dp, bottom = 4.dp)
                        .semantics { heading() },
                )
            }
            SwipeableBookRow(book = book, actions = actions)
        }
    }
}

/** Search pill and grouping chips: they always travel together. */
@Composable
private fun LibraryHeader(
    query: TextFieldState,
    onClear: () -> Unit,
    grouping: Grouping,
    onGrouping: (Grouping) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
            // The chips bring 6 dp of touch area above and below themselves.
            .padding(top = 12.dp, bottom = 2.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        SearchPill(query, onClear, Modifier.padding(horizontal = 16.dp))
        GroupingChips(grouping, onGrouping)
    }
}

/** Chips are low (taller with large text), but their touch area stays at least 48 dp tall. */
private val CHIP_HEIGHT = 36.dp

@Composable
private fun GroupingChips(selected: Grouping, onSelect: (Grouping) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Grouping.entries.forEach { grouping ->
            val isSelected = grouping == selected
            FilterChip(
                selected = isSelected,
                onClick = { onSelect(grouping) },
                label = { Text(stringResource(grouping.label()), style = MaterialTheme.typography.labelLarge) },
                leadingIcon = if (isSelected) {
                    { Icon(painterResource(R.drawable.ic_check), contentDescription = null, Modifier.size(20.dp)) }
                } else {
                    null
                },
                shape = CircleShape,
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                    selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                    selectedLeadingIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                ),
                modifier = Modifier.heightIn(min = CHIP_HEIGHT),
            )
        }
    }
}

private fun Grouping.label(): Int = when (this) {
    Grouping.None -> R.string.grouping_none
    Grouping.Genre -> R.string.grouping_genre
    Grouping.Author -> R.string.grouping_author
    Grouping.Decade -> R.string.grouping_decade
}

/** A section title with its count; tapping opens it (and closes the one that was open). */
@Composable
private fun GroupHeader(group: BookGroup, open: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val rotation by animateFloatAsState(if (open) 180f else 0f, Motion.spatial(), label = "chevron")
    val container by animateColorAsState(
        if (open) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainer,
        Motion.effects(),
        label = "container",
    )
    val state = stringResource(if (open) R.string.section_open else R.string.section_closed)
    val action = stringResource(if (open) R.string.action_collapse else R.string.action_expand)
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = container,
        modifier = modifier
            .fillMaxWidth()
            .semantics {
                stateDescription = state
                onClick(label = action) {
                    onClick()
                    true
                }
            },
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(groupTitle(group.label), style = MaterialTheme.typography.titleMedium)
                Text(
                    pluralStringResource(
                        R.plurals.group_count,
                        group.count,
                        NumberFormat.getIntegerInstance(Locale.ITALY).format(group.count),
                    ),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Icon(
                painterResource(R.drawable.ic_expand_more),
                contentDescription = null,
                modifier = Modifier
                    .size(32.dp)
                    .graphicsLayer { rotationZ = rotation },
            )
        }
    }
}

@Composable
private fun groupTitle(label: GroupLabel): String = when (label) {
    is GroupLabel.Text -> label.value
    is GroupLabel.Decade -> stringResource(R.string.group_decade, label.startYear)
    GroupLabel.NoGenre -> stringResource(R.string.group_no_genre)
    GroupLabel.NoAuthor -> stringResource(R.string.group_no_author)
    GroupLabel.NoYear -> stringResource(R.string.group_no_year)
}

@Composable
private fun SearchPill(query: TextFieldState, onClear: () -> Unit, modifier: Modifier = Modifier) {
    val focusManager = LocalFocusManager.current
    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .heightIn(min = 64.dp)
                .padding(start = 20.dp, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                painterResource(R.drawable.ic_search),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(28.dp),
            )
            Spacer(Modifier.size(16.dp))
            BasicTextField(
                state = query,
                lineLimits = TextFieldLineLimits.SingleLine,
                inputTransformation = InputTransformation.maxLengthTrim(MAX_QUERY_LENGTH),
                textStyle = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface),
                cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                onKeyboardAction = { focusManager.clearFocus() },
                modifier = Modifier
                    .weight(1f)
                    .padding(vertical = 16.dp),
                decorator = { field ->
                    if (query.text.isEmpty()) {
                        Text(
                            stringResource(R.string.search_hint),
                            style = MaterialTheme.typography.bodyLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    field()
                },
            )
            if (query.text.isNotEmpty()) {
                IconButton(onClick = onClear, modifier = Modifier.size(56.dp)) {
                    Icon(
                        painterResource(R.drawable.ic_close),
                        contentDescription = stringResource(R.string.action_clear_search),
                    )
                }
            }
        }
    }
}

@Composable
private fun CountLine(count: LibraryCount, modifier: Modifier = Modifier) {
    val number = NumberFormat.getIntegerInstance(Locale.ITALY).format(count.count)
    val text = if (count.query.isEmpty()) {
        pluralStringResource(R.plurals.library_count, count.count, number)
    } else {
        pluralStringResource(R.plurals.search_count, count.count, number, count.query)
    }
    Text(
        text = text,
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = modifier
            .padding(horizontal = 8.dp, vertical = 8.dp)
            .semantics { heading() },
    )
}

@Composable
private fun BookRow(book: Book, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            MiniSpine(book.id, book.title)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    book.title,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                // The number of copies shows only when there is more than one, so a swipe right is visible here too.
                val copies = pluralStringResource(R.plurals.copies, book.copies, book.copies).takeIf { book.copies > 1 }
                val byline = listOfNotNull(book.authors.joinToString(", ").ifBlank { null }, copies)
                    .joinToString(" · ")
                if (byline.isNotEmpty()) {
                    Text(
                        byline,
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                StatusBadge(book.status, Modifier.padding(top = 4.dp))
            }
            // In its own column, as in the site's list: long author names never push the year out of sight.
            book.year?.let { year ->
                Text(
                    year.toString(),
                    style = MaterialTheme.typography.bodyLarge.copy(fontFeatureSettings = "tnum"),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

/** Rows that slide up and fade in one after the other; [index] null means no animation. */
@Composable
private fun Modifier.cascadeIn(index: Int?): Modifier {
    if (index == null) return this
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        delay(index * Motion.CASCADE_STEP_MS.toLong())
        progress.animateTo(1f, Motion.spatial())
    }
    return graphicsLayer {
        alpha = progress.value.coerceIn(0f, 1f)
        translationY = (1f - progress.value) * 32.dp.toPx()
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Loading(modifier: Modifier = Modifier) {
    LoadingIndicator(modifier.size(64.dp))
}

@Composable
private fun Message(
    @DrawableRes icon: Int,
    title: String,
    body: String,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit = {},
) {
    Column(
        modifier = modifier.padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            modifier = Modifier
                .size(96.dp)
                .background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                painterResource(icon),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                modifier = Modifier.size(48.dp),
            )
        }
        Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        Text(
            body,
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        content()
    }
}

/** The letter a section is filed under in the A–Z bar; "unknown" sections have none. */
private fun sectionLetter(label: GroupLabel): Char? = (label as? GroupLabel.Text)?.let { indexLetter(it.value) }

/** A book row still loading: same size as a real one, so the list does not jump when it arrives. */
@Composable
private fun PlaceholderRow(modifier: Modifier = Modifier) {
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(
                Modifier
                    .size(width = MiniSpinePlace, height = 64.dp)
                    .background(MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.shapes.extraSmall),
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Placeholder(width = 0.7f, height = 22.dp)
                Placeholder(width = 0.45f)
            }
        }
    }
}
