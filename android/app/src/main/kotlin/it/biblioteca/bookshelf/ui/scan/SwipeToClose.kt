package it.biblioteca.bookshelf.ui.scan

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.CornerBasedShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlinx.coroutines.delay

/** Pulled down this far (a share of the screen), or flicked down this fast, the camera closes. */
private const val CLOSE_AT = 0.22f
private val CLOSE_FLING = 1_200.dp

/** The corners are fully round once the camera has been pulled this far. */
private val ROUND_BY = 24.dp

/** Back in place when let go too early: critically damped, it slows down into place and never overshoots. */
private val SETTLE = spring<Float>(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = Spring.StiffnessMediumLow)

/** The words under the handle say what it does, then step aside: the handle stays. */
private const val HINT_MS = 4_000L

/**
 * A full-screen camera that closes with a swipe down, as on the phone's own camera and photo viewers.
 *
 * While pulled it follows the finger one to one and its corners round at once to the scan button's own, so when it
 * is let go it goes back into the button from exactly where it is: [containerModifier] (the shared element) sits under
 * the pull, and the container transform starts from the pulled position with nothing to undo first. Let go too
 * early, it slides back up carrying the finger's speed. Nothing overshoots: it lands and stays.
 */
@Composable
internal fun SwipeDownToClose(
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    containerModifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    val close by rememberUpdatedState(onClose)
    var pulled by remember { mutableFloatStateOf(0f) }
    var height by remember { mutableIntStateOf(0) }
    var closing by remember { mutableStateOf(false) }
    val density = LocalDensity.current
    val fling = with(density) { CLOSE_FLING.toPx() }
    val roundBy = with(density) { ROUND_BY.toPx() }
    val shape = MaterialTheme.shapes.large
    Box(
        modifier
            .fillMaxSize()
            .onSizeChanged { height = it.height }
            .draggable(
                state = rememberDraggableState { delta -> pulled = (pulled + delta).coerceAtLeast(0f) },
                orientation = Orientation.Vertical,
                enabled = !closing,
                onDragStopped = { velocity ->
                    if (pulled > height * CLOSE_AT || velocity > fling) {
                        // Stays where the finger left it: the way back into the button starts right here.
                        closing = true
                        close()
                    } else {
                        animate(pulled, 0f, initialVelocity = velocity, animationSpec = SETTLE) { value, _ ->
                            pulled = value
                        }
                    }
                },
            )
            // The pull moves the shared element itself, so the container transform knows where it starts.
            .graphicsLayer { translationY = pulled }
            .then(containerModifier)
            .graphicsLayer {
                // Fully rounded after the first few millimetres, to the very corners of the button it goes into.
                val round = (pulled / roundBy).coerceIn(0f, 1f)
                this.shape = if (round > 0f) RoundedShapeFraction(shape, round) else RectangleShape
                clip = round > 0f
            },
        content = content,
    )
}

/** [shape]'s corners, grown in by [fraction]: square at 0, the full shape at 1. */
private class RoundedShapeFraction(private val shape: CornerBasedShape, private val fraction: Float) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val full = shape.createOutline(size, layoutDirection, density)
        if (fraction >= 1f || full !is Outline.Rounded) return full
        val radius = full.roundRect.topLeftCornerRadius.x * fraction
        return Outline.Rounded(
            RoundRect(
                full.roundRect.left,
                full.roundRect.top,
                full.roundRect.right,
                full.roundRect.bottom,
                CornerRadius(radius),
            ),
        )
    }
}

/**
 * At the top of the camera, instead of a "Chiudi" button: a handle, and for a few seconds "Scorri giù per chiudere"
 * under it. Tapping the handle closes too, and TalkBack reads it as "Chiudi"; the Back gesture still works.
 */
@Composable
internal fun CloseHandle(onClose: () -> Unit, modifier: Modifier = Modifier) {
    var hint by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        delay(HINT_MS)
        hint = false
    }
    val label = stringResource(R.string.action_close)
    Column(
        modifier
            .statusBarsPadding()
            .padding(top = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // A small bar with 48 dp of touch area around it; TalkBack reads it as "Chiudi".
        Box(
            Modifier
                .size(width = 96.dp, height = 48.dp)
                .clickable(onClickLabel = label, role = Role.Button, onClick = onClose)
                .semantics { contentDescription = label },
            contentAlignment = Alignment.Center,
        ) {
            Box(
                Modifier
                    .size(width = 44.dp, height = 5.dp)
                    .background(Color.White.copy(alpha = 0.85f), CircleShape),
            )
        }
        AnimatedVisibility(visible = hint, exit = fadeOut(Motion.effects())) {
            Surface(color = Color.Black.copy(alpha = 0.55f), contentColor = Color.White, shape = CircleShape) {
                Text(
                    stringResource(R.string.scan_swipe_to_close),
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
        }
    }
}
