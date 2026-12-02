package it.biblioteca.bookshelf.ui.library

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlin.math.abs
import kotlin.math.roundToInt

private val RAIL_WIDTH = 36.dp
private val EDGE_MARGIN = 12.dp
private val BUBBLE_SIZE = 64.dp

/** The book rows end 16 dp from the edge: the hidden bar overlaps them by a hair, not by a thumb. */
private val HIDDEN_TOUCH_WIDTH = 20.dp

/**
 * The A–Z bar on the right edge, as in Google Contacts: hidden until a finger touches the edge, then tap a letter
 * or slide along it and the list jumps there. A big bubble shows the letter, with a light tick at each change.
 */
@Composable
fun AlphabetRail(
    letters: List<Char>,
    shown: Boolean,
    onLetter: (Char) -> Unit,
    onDraggingChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptics = LocalHapticFeedback.current
    val density = LocalDensity.current
    val currentOnLetter by rememberUpdatedState(onLetter)
    val currentOnDragging by rememberUpdatedState(onDraggingChange)
    val currentShown by rememberUpdatedState(shown)
    var active by remember { mutableStateOf<Char?>(null) }
    // The bubble sits next to the chosen letter, not under the finger: the finger can slide past the bar.
    var letterCenterY by remember { mutableFloatStateOf(0f) }
    var railHeight by remember { mutableIntStateOf(0) }
    // Keeps the letter in the bubble while it fades out.
    var bubbleLetter by remember { mutableStateOf(' ') }
    // Invisible (but still listening) until a finger reaches the edge, like the letters in Contacts.
    val railAlpha by animateFloatAsState(if (shown || active != null) 1f else 0f, Motion.effects(), label = "rail")

    // Aligned to the end: the bubble never pushes the bar away from the screen edge.
    Box(modifier.fillMaxHeight(), contentAlignment = Alignment.TopEnd) {
        Column(
            modifier = Modifier
                .width(RAIL_WIDTH + EDGE_MARGIN)
                .fillMaxHeight()
                .padding(end = EDGE_MARGIN)
                .graphicsLayer { alpha = railAlpha }
                .background(MaterialTheme.colorScheme.surfaceContainer.copy(alpha = 0.95f), CircleShape),
        ) {
            letters.forEach { letter ->
                val description = stringResource(R.string.alphabet_jump, letter.toString())
                Text(
                    text = letter.toString(),
                    style = MaterialTheme.typography.labelSmall,
                    color = if (letter == active) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .semantics {
                            contentDescription = description
                            onClick {
                                onLetter(letter)
                                true
                            }
                        },
                )
            }
        }

        // Where the bar listens. While the letters are hidden only the thin margin at the screen edge does, so
        // the right end of a book row still takes taps and swipes; once they show, the whole bar does.
        val touchWidth = if (shown || active != null) RAIL_WIDTH + EDGE_MARGIN else HIDDEN_TOUCH_WIDTH
        Box(
            modifier = Modifier
                .width(touchWidth)
                .fillMaxHeight()
                .pointerInput(letters) {
                    fun pick(y: Float) {
                        // Above or below the bar the first or last letter stays chosen.
                        val slot = size.height.toFloat() / letters.size
                        val index = (y / slot).toInt().coerceIn(0, letters.lastIndex)
                        railHeight = size.height
                        letterCenterY = (index + 0.5f) * slot
                        val letter = letters[index]
                        if (letter != active) {
                            active = letter
                            bubbleLetter = letter
                            haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                            currentOnLetter(letter)
                        }
                    }
                    // Up or down along the edge picks letters; a sideways move is left alone (it may be the system
                    // back gesture), and a tap picks a letter only when the letters are showing.
                    val slop = viewConfiguration.touchSlop / 2
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false)
                        var dragging = false
                        // Even if the gesture is cancelled, the bar must be told the finger is gone.
                        try {
                            while (true) {
                                val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
                                if (!change.pressed) {
                                    if (!dragging && currentShown && !change.isConsumed) {
                                        change.consume()
                                        pick(down.position.y)
                                    }
                                    break
                                }
                                if (!dragging) {
                                    val moved = change.position - down.position
                                    val sideways = abs(moved.x) > slop && abs(moved.x) > abs(moved.y)
                                    // Sideways, or already taken by the row: not a gesture for the letters.
                                    if (sideways || change.isConsumed) break
                                    if (abs(moved.y) <= slop) continue
                                    dragging = true
                                    currentOnDragging(true)
                                }
                                change.consume()
                                pick(change.position.y)
                            }
                        } finally {
                            active = null
                            if (dragging) currentOnDragging(false)
                        }
                    }
                },
        )

        // The bubble floats to the left of the bar, level with the chosen letter, and never leaves the bar's height:
        // near A or Z it stops at the bar's ends instead of going off screen or under the scan button.
        val bubbleOffset = with(density) {
            val bubble = BUBBLE_SIZE.toPx()
            val top = (letterCenterY - bubble / 2).coerceIn(0f, (railHeight - bubble).coerceAtLeast(0f))
            IntOffset(-(RAIL_WIDTH + EDGE_MARGIN + 12.dp).roundToPx(), top.roundToInt())
        }
        AnimatedVisibility(
            visible = active != null,
            enter = scaleIn(Motion.spatial()) + fadeIn(Motion.effects()),
            exit = scaleOut(Motion.effects()) + fadeOut(Motion.effects()),
            modifier = Modifier.offset { bubbleOffset },
        ) {
            // Light blue with a soft shadow, like the selected chip and "Torna su"; the letter in the same style as
            // the big letters that open each group in the list, so the two always look like the same thing.
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.primaryContainer,
                contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                shadowElevation = 3.dp,
                modifier = Modifier.size(BUBBLE_SIZE),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Text(text = bubbleLetter.toString(), style = MaterialTheme.typography.headlineMedium)
                }
            }
        }
    }
}
