package it.biblioteca.bookshelf.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType

private const val PRESSED = 0.97f
private const val LANDING_FROM = 0.5f

/** Quick under the finger, with a small bounce when it lets go. */
private val Touch = spring<Float>(Spring.DampingRatioMediumBouncy, Spring.StiffnessMedium)

/** A card that gives a little under the finger and springs back; [source] is the one of what gets pressed. */
@Composable
internal fun Modifier.givesWay(source: InteractionSource): Modifier {
    val pressed by source.collectIsPressedAsState()
    val size by animateFloatAsState(if (pressed) PRESSED else 1f, Touch, label = "pressed")
    return graphicsLayer {
        scaleX = size
        scaleY = size
    }
}

/** Something that has just become true, like a free name: it lands with a small bounce. */
@Composable
internal fun PopIn(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val size = remember { Animatable(LANDING_FROM) }
    LaunchedEffect(Unit) { size.animateTo(1f, Touch) }
    Box(
        modifier.graphicsLayer {
            scaleX = size.value
            scaleY = size.value
        },
    ) { content() }
}

/** On and off feel different under the finger. */
internal fun HapticFeedback.toggled(on: Boolean) =
    performHapticFeedback(if (on) HapticFeedbackType.ToggleOn else HapticFeedbackType.ToggleOff)

/** One of a few picked: a light tick, like the notch of a wheel. */
internal fun HapticFeedback.picked() = performHapticFeedback(HapticFeedbackType.SegmentTick)

/** Done, or not: for what people do while looking at the phone, where the sound of [Feedback] would be too much. */
internal fun HapticFeedback.answered(done: Boolean) =
    performHapticFeedback(if (done) HapticFeedbackType.Confirm else HapticFeedbackType.Reject)
