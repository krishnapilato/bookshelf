package it.biblioteca.bookshelf.ui.components

import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.Window
import androidx.activity.compose.LocalActivity
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.core.graphics.createBitmap
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlin.coroutines.resume
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

/** Android takes a moment to hand out a new theme or language; when nothing changes, it never does. */
private const val CHANGE_MAX_MS = 500L

/**
 * Everything on screen changes at once, and the first frame of it is slow. So a picture of the old screen covers it,
 * the new one is drawn behind, and only when it is ready it opens up from the middle, where the choice was made.
 * [content] gets the function that runs such a change (theme, language).
 */
@Composable
fun RepaintHost(modifier: Modifier = Modifier, content: @Composable (repaint: (() -> Unit) -> Unit) -> Unit) {
    val window = LocalActivity.current?.window
    val configuration by rememberUpdatedState(LocalConfiguration.current)
    val scope = rememberCoroutineScope()
    var before by remember { mutableStateOf<ImageBitmap?>(null) }
    val opened = remember { Animatable(0f) }
    val repaint: (() -> Unit) -> Unit = remember(window, scope) {
        { change ->
            scope.launch {
                val old = configuration
                opened.snapTo(0f)
                before = window?.picture()
                nextFrame()
                change()
                withTimeoutOrNull(CHANGE_MAX_MS) { snapshotFlow { configuration }.first { it != old } }
                nextFrame()
                opened.animateTo(1f, Motion.container())
                before = null
            }
        }
    }
    Box(modifier.fillMaxSize()) {
        content(repaint)
        before?.let { picture ->
            Image(
                picture,
                contentDescription = null,
                Modifier.fillMaxSize().drawWithContent {
                    val hole = Path().apply { addOval(Rect(center, radius = opened.value * center.getDistance())) }
                    clipPath(hole, ClipOp.Difference) { this@drawWithContent.drawContent() }
                },
                contentScale = ContentScale.FillBounds,
            )
        }
    }
}

/** What was just asked for has been drawn: the second frame starts after the first one is done. */
private suspend fun nextFrame() = repeat(2) { withFrameNanos { } }

/** The window as it is now, or null when Android cannot copy it: then the change simply shows at once. */
private suspend fun Window.picture(): ImageBitmap? {
    val view = decorView
    if (view.width == 0 || view.height == 0) return null
    val bitmap = createBitmap(view.width, view.height)
    val result = suspendCancellableCoroutine { done ->
        PixelCopy.request(this, bitmap, { done.resume(it) }, Handler(Looper.getMainLooper()))
    }
    return bitmap.asImageBitmap().takeIf { result == PixelCopy.SUCCESS }
}
