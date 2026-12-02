package it.biblioteca.bookshelf.ui.scan

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors
import it.biblioteca.bookshelf.ui.theme.Motion

private val BLUR = 20.dp
private val CORNER = 32.dp
private val STROKE = 4.dp
private const val DIM = 0.35f
private const val LOCKED_SCALE = 0.92f

/**
 * The camera ([content]) sharp only inside the frame to aim with; all around it is blurred and a little darker, so
 * it is clear where the code goes. When the code is read ([locked]) the frame snaps tighter and turns green.
 * The frame sits in the middle of what is left above [bottomInset], where the sheet is.
 */
@Composable
internal fun FocusFrame(
    width: Dp,
    height: Dp,
    locked: Boolean,
    bottomInset: Dp,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val success = LocalStatusColors.current.success
    val color by animateColorAsState(if (locked) success else Color.White, Motion.effects(), label = "color")
    val scale by animateFloatAsState(if (locked) LOCKED_SCALE else 1f, Motion.spatial(), label = "scale")
    val frameWidth by animateDpAsState(width, Motion.spatial(), label = "w")
    val frameHeight by animateDpAsState(height, Motion.spatial(), label = "h")
    val sharp = rememberGraphicsLayer()
    val blurred = rememberGraphicsLayer()
    val hole = remember { Path() }
    Box(
        modifier.drawWithContent {
            sharp.record { this@drawWithContent.drawContent() }
            blurred.renderEffect = BlurEffect(BLUR.toPx(), BLUR.toPx(), TileMode.Clamp)
            blurred.record { drawLayer(sharp) }
            drawLayer(blurred)
            drawRect(Color.Black, alpha = DIM)

            val frame = Size(frameWidth.toPx() * scale, frameHeight.toPx() * scale)
            val topLeft = Offset(
                (size.width - frame.width) / 2,
                (size.height - bottomInset.toPx() - frame.height) / 2,
            )
            val corner = CornerRadius(CORNER.toPx() * scale)
            hole.rewind()
            hole.addRoundRect(RoundRect(Rect(topLeft, frame), corner))
            clipPath(hole) { drawLayer(sharp) }
            drawRoundRect(color, topLeft, frame, corner, style = Stroke(STROKE.toPx()))
        },
    ) {
        content()
    }
}
