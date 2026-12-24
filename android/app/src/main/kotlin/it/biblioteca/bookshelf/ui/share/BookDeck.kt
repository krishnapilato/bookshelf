package it.biblioteca.bookshelf.ui.share

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.calculateTargetValue
import androidx.compose.animation.core.exponentialDecay
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.FlingBehavior
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.ScrollScope
import androidx.compose.foundation.gestures.ScrollableState
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.scrollable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.GraphicsLayerScope
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.ScrollAxisRange
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.scrollBy
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.verticalScrollAxisRange
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import androidx.paging.compose.LazyPagingItems
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.bookByline
import it.biblioteca.bookshelf.ui.components.MiniSpine
import it.biblioteca.bookshelf.ui.components.givesWay
import it.biblioteca.bookshelf.ui.components.toggled
import it.biblioteca.bookshelf.ui.library.SHADOW
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.round
import kotlin.math.roundToInt
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

/** Books are seen, and move on, this many at a time. */
private const val PLACES = 3

/** How many of the next ones can be seen under the last place, and how much of each. */
internal const val PEEKING = 3
private val PEEK = 18.dp

/** The same for the ones gone by, behind the first place. */
internal const val PASSED = 2
private val PASSED_PEEK = 12.dp
private val GAP = 8.dp
private val TALLEST_CARD = 148.dp
private val SHORTEST_CARD = 72.dp

internal const val SHRINK = 0.05f
internal const val DIM = 0.22f

/** A push that would carry less than this many books is a finger being lifted, not a push. */
private const val PUSH = 0.1f

/** Higher than Android's own: one swipe turns three books, only a hard one turns more. */
private const val FRICTION = 3f

/** The least room [BookDeck] needs. */
internal val DeckMinHeight = deckHeight(SHORTEST_CARD)

/** The last one in the pile needs some room for its shadow too. */
private fun deckHeight(card: Dp) = PASSED_PEEK * PASSED + card * PLACES + GAP * (PLACES - 1) + PEEK * (PEEKING + 1)

/**
 * Where the books stop, as the first one shown: three new ones each time, and at the end the last three, so that no
 * place is ever left empty. [rest] is where they last stopped, or are going to; [position] where the finger left them;
 * [reach] how many books further its push would carry them.
 */
internal fun deckStop(rest: Int, position: Float, reach: Float, count: Int): Int {
    val last = maxOf(0, count - PLACES)
    val here = rest / PLACES.toFloat()
    val pushed = (position + reach) / PLACES
    // The last stop can be closer than three books to the one before it.
    val lastWhole = last / PLACES * PLACES
    val stop = when {
        reach > PUSH -> maxOf(floor(here) + 1, floor(pushed))
        reach < -PUSH -> minOf(ceil(here) - 1, ceil(pushed))
        position > (lastWhole + last) / 2f -> return last
        else -> round(position / PLACES)
    }
    return (stop.toInt() * PLACES).coerceIn(0, last)
}

/** [position]: how many books have gone by. Everything on screen follows from it. */
@Stable
private class Deck(start: Int) {
    var position by mutableFloatStateOf(start.toFloat())
        private set

    /** Where the books last stopped, or are going to. */
    var rest = start
        private set
    var count by mutableIntStateOf(0)

    /** Pixels from one place to the next. */
    var step by mutableFloatStateOf(1f)

    val last: Int get() = maxOf(0, count - PLACES)

    val scroll = ScrollableState { delta ->
        val before = position
        position = (before + delta / step).coerceIn(0f, last.toFloat())
        (position - before) * step
    }

    val fling = object : FlingBehavior {
        private val decay = exponentialDecay<Float>(FRICTION)

        override suspend fun ScrollScope.performFling(initialVelocity: Float): Float {
            val reach = decay.calculateTargetValue(0f, initialVelocity) / step
            rest = deckStop(rest, position, reach, count)
            val way = (rest - position) * step
            var gone = 0f
            animate(0f, way, initialVelocity, Motion.spatial()) { value, _ -> gone += scrollBy(value - gone) }
            return 0f
        }
    }

    /** The next three, or the three before: for a tap on the pile, and for TalkBack. */
    suspend fun turn(forward: Boolean) {
        rest = deckStop(rest, rest.toFloat(), reach = if (forward) 1f else -1f, count)
        scroll.animateScrollBy((rest - position) * step, Motion.spatial())
    }

    /**
     * The book at [index], where it is now: in one of the three places, under the last one, or gone behind the first.
     * [opened] goes from 0 to 1 when the three are dealt out, the first time.
     */
    fun GraphicsLayerScope.arrange(index: Int, opened: Float) {
        val place = index - position
        val lowest = (PLACES - 1) * opened
        val under = (place - lowest).coerceIn(0f, PEEKING + 1f)
        val gone = (-place).coerceIn(0f, PASSED + 1f)
        translationY = place.coerceIn(0f, lowest) * step +
            PEEK.toPx() * under.coerceAtMost(PEEKING.toFloat()) -
            PASSED_PEEK.toPx() * gone.coerceAtMost(PASSED.toFloat())
        transformOrigin = TransformOrigin(0.5f, if (gone > 0f) 0f else 1f)
        scaleX = 1f - SHRINK * (under + gone)
        scaleY = scaleX
        alpha = (PEEKING + 1f - under).coerceAtMost(1f) * (PASSED + 1f - gone).coerceAtMost(1f)
        // Only where cards lie on each other does one cast a shadow on the next.
        val onNext = (place - lowest + 1f).coerceIn(0f, 1f)
        val onGone = (1f - place).coerceIn(0f, 1f) * position.coerceAtMost(1f)
        spotShadowColor = SHADOW
        shadowElevation = 3.dp.toPx() * maxOf(onNext, onGone) * alpha
    }

    /** How far it is from the three places, above or below, to fade into the page with the depth. */
    fun depth(index: Int, opened: Float): Float {
        val place = index - position
        return maxOf(place - (PLACES - 1) * opened, -place, 0f)
    }
}

private val DeckSaver = Saver<Deck, Int>(save = { it.rest }, restore = { Deck(it) })

/**
 * My books, three in view in three places that never move; the next ones wait piled under the last, the ones gone by
 * behind the first. Swiping, the page stays still and the books pass through the places, three at a time. [picked]
 * null: only to look at, nothing to tick.
 */
@Composable
internal fun BookDeck(
    books: LazyPagingItems<Book>,
    picked: Set<Long>?,
    onPick: (Long, Boolean) -> Unit,
    height: Dp,
    modifier: Modifier = Modifier,
) {
    val deck = rememberSaveable(saver = DeckSaver) { Deck(0) }
    val card = ((height - deckHeight(0.dp)) / PLACES).coerceIn(SHORTEST_CARD, TALLEST_CARD)
    val step = with(LocalDensity.current) { (card + GAP).toPx() }
    val count = books.itemCount
    SideEffect {
        deck.step = step
        deck.count = count
    }
    val opened = remember { Animatable(0f) }
    LaunchedEffect(count > 0) { if (count > 0) opened.animateTo(1f, Motion.spatial()) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    // Every book that takes its place is felt, like the notches of a wheel.
    LaunchedEffect(deck) {
        snapshotFlow { deck.position.roundToInt() }.drop(1).collect {
            haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
        }
    }
    // The cards that can be seen now, the ones gone behind the first place, and the first of the three to read.
    val from by remember { derivedStateOf { deck.position.toInt() } }
    val gone by remember { derivedStateOf { ceil(deck.position).toInt() } }
    val settled by remember { derivedStateOf { deck.position.roundToInt() } }

    Box(
        modifier
            .fillMaxWidth()
            .height(height)
            .semantics {
                verticalScrollAxisRange = ScrollAxisRange({ deck.position }, { deck.last.toFloat() })
                // TalkBack would scroll by the height of the deck and stop between two books.
                scrollBy { _, y ->
                    scope.launch { deck.turn(forward = y > 0) }
                    true
                }
            }
            .scrollable(
                deck.scroll,
                Orientation.Vertical,
                enabled = count > PLACES,
                reverseDirection = true,
                flingBehavior = deck.fling,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.height(deckHeight(card)).padding(top = PASSED_PEEK * PASSED)) {
            for (index in maxOf(0, from - PASSED) until minOf(count, from + PLACES + PEEKING + 2)) {
                key(index) {
                    val book = books[index]
                    val touch = remember { MutableInteractionSource() }
                    DeckCard(
                        book,
                        checked = if (book == null) null else picked?.contains(book.id),
                        shown = index in settled until settled + PLACES,
                        onPick = { on ->
                            haptics.toggled(on)
                            if (book != null) onPick(book.id, on)
                        },
                        onTurn = { scope.launch { deck.turn(forward = index > settled) } },
                        touch = touch,
                        // Short enough that in the piles only clean edges stick out.
                        spine = (card - (PEEK + 4.dp) * 2).coerceAtLeast(48.dp),
                        modifier = Modifier
                            // The three lie on both piles, and each pile goes down from them.
                            .zIndex(if (index < gone) index - 2f * count else -index.toFloat())
                            .padding(horizontal = 16.dp)
                            .height(card)
                            .givesWay(touch)
                            .inDeck(deck, index) { opened.value },
                    )
                }
            }
        }
    }
}

@Composable
private fun Modifier.inDeck(deck: Deck, index: Int, opened: () -> Float): Modifier {
    val corners = MaterialTheme.shapes.large
    val page = MaterialTheme.colorScheme.background
    return graphicsLayer {
        shape = corners
        clip = true
        with(deck) { arrange(index, opened()) }
    }.drawWithContent {
        drawContent()
        drawRect(page, alpha = (DIM * deck.depth(index, opened())).coerceAtMost(1f))
    }
}

/** [shown] false: in a pile, where a tap brings its next three out instead of ticking what cannot be read. */
@Composable
private fun DeckCard(
    book: Book?,
    checked: Boolean?,
    shown: Boolean,
    onPick: (Boolean) -> Unit,
    onTurn: () -> Unit,
    touch: MutableInteractionSource,
    spine: Dp,
    modifier: Modifier = Modifier,
) {
    val action = when {
        !shown -> Modifier.clickable(onClick = onTurn).clearAndSetSemantics {}

        checked != null -> Modifier.toggleable(
            checked,
            interactionSource = touch,
            indication = LocalIndication.current,
            role = Role.Checkbox,
            onValueChange = onPick,
        )

        else -> Modifier.semantics(mergeDescendants = true) {}
    }
    Surface(modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.surfaceContainerLowest) {
        if (book == null) return@Surface
        Row(
            action.padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            MiniSpine(book.id, book.title, height = spine)
            Column(Modifier.weight(1f)) {
                Text(
                    book.title,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    bookByline(book.authors, book.year),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            AnimatedVisibility(checked != null) { Checkbox(checked = checked == true, onCheckedChange = null) }
        }
    }
}
