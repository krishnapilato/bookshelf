package it.biblioteca.bookshelf.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.BookStatus

private val BIG_BUTTON_HEIGHT = 64.dp

/** The one main action of a screen: full width, at least 64dp tall, always with a label. */
@Composable
fun BigButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
) {
    Button(
        onClick = onClick,
        shapes = ButtonDefaults.shapesFor(BIG_BUTTON_HEIGHT),
        enabled = enabled,
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = BIG_BUTTON_HEIGHT),
        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 14.dp),
    ) {
        ButtonContent(text, icon)
    }
}

/** A secondary action next to [BigButton]: same size, outlined. */
@Composable
fun BigOutlinedButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    @DrawableRes icon: Int? = null,
    colors: androidx.compose.material3.ButtonColors = ButtonDefaults.outlinedButtonColors(),
) {
    OutlinedButton(
        onClick = onClick,
        shapes = ButtonDefaults.shapesFor(BIG_BUTTON_HEIGHT),
        colors = colors,
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = BIG_BUTTON_HEIGHT),
        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 14.dp),
    ) {
        ButtonContent(text, icon)
    }
}

@Composable
private fun RowScope.ButtonContent(text: String, @DrawableRes icon: Int?) {
    if (icon != null) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(24.dp))
        Box(Modifier.size(12.dp))
    }
    AnimatedContent(
        text,
        transitionSpec = {
            (fadeIn() + slideInVertically { it / 2 }) togetherWith (fadeOut() + slideOutVertically { -it / 2 })
        },
        label = "button text",
    ) { Text(it, style = MaterialTheme.typography.labelLarge) }
}

/** "Sto completando i dati" next to a book the server is still working on; nothing when it is ready. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun StatusBadge(status: BookStatus, modifier: Modifier = Modifier) {
    when (status) {
        BookStatus.Ready -> Unit

        BookStatus.Completing -> Badge(
            text = stringResource(R.string.status_completing),
            container = MaterialTheme.colorScheme.primaryContainer,
            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
            modifier = modifier,
        ) { LoadingIndicator(Modifier.size(20.dp), color = MaterialTheme.colorScheme.primary) }
    }
}

@Composable
private fun Badge(
    text: String,
    container: Color,
    contentColor: Color,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Surface(color = container, contentColor = contentColor, shape = CircleShape, modifier = modifier) {
        Row(
            modifier = Modifier.padding(start = 10.dp, end = 14.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            content()
            Text(text, style = MaterialTheme.typography.labelMedium)
        }
    }
}

/** A pulsing grey bar where text is about to appear. */
@Composable
fun Placeholder(width: Float, modifier: Modifier = Modifier, height: Dp = 20.dp) {
    val pulse by rememberInfiniteTransition(label = "placeholder").animateFloat(
        initialValue = 0.45f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(durationMillis = 700), RepeatMode.Reverse),
        label = "pulse",
    )
    Box(
        modifier
            .fillMaxWidth(width)
            .heightIn(min = height)
            .graphicsLayer { alpha = pulse }
            .background(MaterialTheme.colorScheme.surfaceContainerHighest, MaterialTheme.shapes.small),
    )
}
