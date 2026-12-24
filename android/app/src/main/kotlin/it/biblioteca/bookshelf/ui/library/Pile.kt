package it.biblioteca.bookshelf.ui.library

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.snapping.SnapPosition
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListItemInfo
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.GraphicsLayerScope
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.ui.share.DIM
import it.biblioteca.bookshelf.ui.share.PASSED
import it.biblioteca.bookshelf.ui.share.PEEKING
import it.biblioteca.bookshelf.ui.share.SHRINK
import kotlin.math.abs
import kotlin.math.roundToInt

/** How much of each card sticks out of the two piles. */
private val PEEK = 10.dp

/** Room for the pile of the ones gone by, above the first row. */
internal val PileRoom = PEEK * PASSED + 4.dp

/** Lower than any row: in the piles only edges can be seen, never a card longer than the one it lies under. */
private val EDGE_CARD = 72.dp

/** A letter leans on the top edge of its card, over the margin that every card leaves empty: it takes no room. */
private val LETTER_TOP = (-10).dp
private val LETTER_SIZE = 22.dp

/**
 * How far into a pile a row is, as it scrolls between [top] and [bottom]: 0 lying open, -1 all the way behind the first
 * row, 1 all the way under the last. Where not even two rows fit there are no piles.
 */
internal fun pileDepth(y: Float, height: Float, gap: Float, top: Float, bottom: Float): Float = when {
    bottom - top < 2 * height -> 0f
    y < top -> ((y - top) / (height + gap)).coerceAtLeast(-1f)
    y + height > bottom -> ((y + height - bottom) / (height + gap)).coerceAtMost(1f)
    else -> 0f
}

/**
 * The list of books as the carousel of the sharing page, but free to scroll: rows lie open between two lines, the ones
 * gone by tuck in behind the first and the next ones come out from under the last. [top] and [bottom] are those lines,
 * in pixels on the screen, and [restingTop] is where [top] will be once the search has finished moving. [flat]: no
 * piles, for whoever does not look at the list but hears it.
 */
@Stable
internal class Pile(
    private val list: LazyListState,
    private val gap: Float,
    private val flat: Boolean,
    val top: () -> Float,
    private val restingTop: () -> Float,
    private val bottom: () -> Float,
) {
    private val rows get() = list.layoutInfo.visibleItemsInfo.filter { it.index > 0 }

    /** On the screen; the list counts from the end of its padding. */
    private val LazyListItemInfo.y get() = (offset + list.layoutInfo.beforeContentPadding).toFloat()

    private fun find(key: Any) = list.layoutInfo.visibleItemsInfo.find { it.key == key }

    private fun depth(row: LazyListItemInfo): Float =
        if (flat || row.index == 0) 0f else pileDepth(row.y, row.size.toFloat(), gap, top(), bottom())

    fun depth(key: Any): Float = find(key)?.let(::depth) ?: 0f

    /** The first row open, or just tucking in: its letter is the one to keep in sight. */
    fun firstOpen(): LazyListItemInfo? = rows.lastOrNull { it.y <= top() + 1 }

    /** The next row that [starts] a letter, as far as it has come: from here up it pushes the one in sight away. */
    fun GraphicsLayerScope.pushed(starts: (Int) -> Boolean) {
        val next = rows.firstOrNull { it.y > top() + 1 && starts(it.index) }
        translationY = top() + LETTER_TOP.toPx() +
            (if (next == null) 0f else (next.y - top() - LETTER_SIZE.toPx()).coerceAtMost(0f))
    }

    /** A letter goes with its card, until at the first place it leaves room to the one that stays. */
    fun GraphicsLayerScope.letterOf(key: Any) {
        val row = find(key) ?: return
        translationY = LETTER_TOP.toPx() + moved(row)
        alpha = if (row.y <= top() + 1) 0f else fade(depth(row))
    }

    /** A row fades once covered: from there on its edge is one of the pile's. */
    private fun fade(depth: Float) = (2 - 2 * abs(depth)).coerceIn(0f, 1f)

    /** From where the list puts a row to the line that holds it, if it has gone past one. */
    private fun moved(row: LazyListItemInfo): Float {
        val depth = depth(row)
        return when {
            depth < 0f -> top() - row.y
            depth > 0f -> bottom() - row.size - row.y
            else -> 0f
        }
    }

    fun GraphicsLayerScope.arrange(key: Any) {
        val row = find(key) ?: return
        val depth = depth(row)
        val step = row.size + gap
        translationY = moved(row)
        tuck(depth)
        alpha = fade(depth)
        val onGone = if (row.index > 1) 1f - (row.y - top()) / step else 0f
        val onNext = if (row.index < list.layoutInfo.totalItemsCount - 1) {
            1f - (bottom() - row.y - row.size) / step
        } else {
            0f
        }
        spotShadowColor = SHADOW
        if (!flat) shadowElevation = LIFT.toPx() * maxOf(onGone, onNext).coerceIn(0f, 1f) * alpha
    }

    /** The edge of the pile [order] places behind the row that is tucking in, if there is a row for it. */
    fun GraphicsLayerScope.edge(above: Boolean, order: Int) {
        alpha = 0f
        if (flat) return
        val sign = if (above) -1f else 1f
        val front = rows.firstOrNull { if (above) depth(it) > -1f else depth(it) > 0f } ?: return
        val depth = (depth(front) * sign).coerceAtLeast(0f) + order
        val index = if (above) front.index - order else front.index + order
        if (depth == 0f || index !in 1 until list.layoutInfo.totalItemsCount) return
        val last = if (above) PASSED else PEEKING
        translationY = if (above) top() else bottom() - size.height
        tuck(depth * sign, last)
        alpha = (last + 1 - depth).coerceIn(0f, 1f)
        spotShadowColor = SHADOW
        shadowElevation = LIFT.toPx() * alpha
    }

    /** Each one a little smaller and a little further out than the one that covers it. */
    private fun GraphicsLayerScope.tuck(depth: Float, last: Int = 1) {
        translationY += PEEK.toPx() * depth.coerceIn(-last.toFloat(), last.toFloat())
        transformOrigin = TransformOrigin(0.5f, if (depth < 0f) 0f else 1f)
        scaleX = 1f - SHRINK * abs(depth)
        scaleY = scaleX
    }

    /** Rows come to rest with the first one in its place, never half covered. */
    val seat = object : SnapPosition {
        override fun position(
            layoutSize: Int,
            itemSize: Int,
            beforeContentPadding: Int,
            afterContentPadding: Int,
            itemIndex: Int,
            itemCount: Int,
        ) = restingTop().roundToInt() - beforeContentPadding
    }

    /** Brings the row at [index] to the first place. */
    suspend fun show(index: Int, animated: Boolean = false) {
        val place = if (index == 0) 0 else list.layoutInfo.beforeContentPadding - restingTop().roundToInt()
        if (animated) list.animateScrollToItem(index, place) else list.scrollToItem(index, place)
    }
}

private val LIFT = 3.dp

/** Android's full black draws a hard line under every card: at half strength the pile still reads as one. */
internal val SHADOW = Color.Black.copy(alpha = 0.5f)

/**
 * For the whole row: the ones under the last go below it, the deepest lowest, while the list would put them above. It
 * is not only looks: a tap goes to the highest one, even when it cannot be seen.
 */
internal fun Modifier.underTheLast(pile: Pile, key: Any) = layout { measurable, constraints ->
    val row = measurable.measure(constraints)
    layout(row.width, row.height) { row.place(0, 0, zIndex = -pile.depth(key).coerceAtLeast(0f)) }
}

/** For the card of a row. */
@Composable
internal fun Modifier.inPile(pile: Pile, key: Any): Modifier {
    val corners = MaterialTheme.shapes.large
    val page = MaterialTheme.colorScheme.background
    return graphicsLayer {
        shape = corners
        clip = true
        with(pile) { arrange(key) }
    }.drawWithContent {
        drawContent()
        drawRect(page, alpha = DIM * abs(pile.depth(key)))
    }
}

/** What can be seen of the two piles besides the rows of the list: only their edges. It goes behind the list. */
@Composable
internal fun PileEdges(pile: Pile, color: Color, modifier: Modifier = Modifier) {
    Box(modifier) {
        for (order in PASSED downTo 0) EdgeCard(pile, above = true, order, color)
        for (order in PEEKING downTo 0) EdgeCard(pile, above = false, order, color)
    }
}

@Composable
private fun EdgeCard(pile: Pile, above: Boolean, order: Int, color: Color) {
    val corners = MaterialTheme.shapes.large
    val page = MaterialTheme.colorScheme.background
    Box(
        Modifier
            .fillMaxWidth()
            .height(EDGE_CARD)
            .graphicsLayer {
                shape = corners
                clip = true
                with(pile) { edge(above, order) }
            }
            .background(color)
            .drawWithContent { drawRect(page, alpha = DIM * order) },
    )
}

/** A letter of the alphabet on the first of its books: small, like the tab of a card index. */
@Composable
internal fun Letter(letter: Char, modifier: Modifier = Modifier) {
    Box(
        modifier
            .padding(start = 16.dp)
            .defaultMinSize(LETTER_SIZE, LETTER_SIZE)
            .background(MaterialTheme.colorScheme.primaryContainer, CircleShape)
            .padding(horizontal = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            letter.toString(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
        )
    }
}
