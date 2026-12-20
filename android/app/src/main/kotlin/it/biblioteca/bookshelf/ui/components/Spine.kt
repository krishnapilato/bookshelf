package it.biblioteca.bookshelf.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.data.SpineCloth
import it.biblioteca.bookshelf.data.SpineStyle
import it.biblioteca.bookshelf.data.spineStyle

private val Gold = Color(0xFFC9A55A)
private val IvoryCloth = Color(0xFFEFE8D8)
private val NavyCloth = Color(0xFF1E3A5F)
private val BottleCloth = Color(0xFF1F4D3A)
private val BrickCloth = Color(0xFF9A3B26)

/** Cloth and rule of a spine: the colors of the readers' site (`--spine-*` in its `material.css`). */
internal class SpineColors(val cloth: Color, val accent: Color)

internal fun SpineCloth.colors(): SpineColors = when (this) {
    SpineCloth.Navy -> SpineColors(NavyCloth, Gold)
    SpineCloth.Bottle -> SpineColors(BottleCloth, Gold)
    SpineCloth.Burgundy -> SpineColors(Color(0xFF5E1F2B), Gold)
    SpineCloth.Brick -> SpineColors(BrickCloth, IvoryCloth)
    SpineCloth.Slate -> SpineColors(Color(0xFF4E5D6C), IvoryCloth)
    SpineCloth.Charcoal -> SpineColors(Color(0xFF2A2A2A), Gold)
    SpineCloth.Mustard -> SpineColors(Color(0xFFC79A2E), NavyCloth)
    SpineCloth.Sage -> SpineColors(Color(0xFFA8BCA1), BottleCloth)
    SpineCloth.Paper -> SpineColors(Color(0xFFCFDDE8), NavyCloth)
    SpineCloth.Ivory -> SpineColors(IvoryCloth, BrickCloth)
}

/** A spine is slightly round: darker at both edges, a glimmer near the first one. */
private val Roundness = arrayOf(
    0f to Color.Black.copy(alpha = 0.12f),
    0.12f to Color.White.copy(alpha = 0.09f),
    0.38f to Color.Transparent,
    0.7f to Color.Transparent,
    1f to Color.Black.copy(alpha = 0.12f),
)

private val MiniHeight = 64.dp

/** Spines have different thicknesses, titles still line up: every mini spine sits in a place this wide. */
val MiniSpinePlace = 16.dp

/** The book standing on the shelf, in miniature, before its title in a row. Purely decorative. */
@Composable
fun MiniSpine(id: Long, title: String, modifier: Modifier = Modifier, height: Dp = MiniHeight) {
    val style = remember(id, title) { spineStyle(id, title) }
    // A little thicker than on the site: on a phone, at arm's length, the real proportions are a thread.
    MiniSpineBox(style.cloth.colors(), style, style.width, modifier, height)
}

/** A book that is not in the library yet: it gets its cloth when it is registered. */
@Composable
fun UnboundSpine(modifier: Modifier = Modifier) {
    val scheme = MaterialTheme.colorScheme
    MiniSpineBox(
        colors = SpineColors(scheme.outlineVariant, scheme.onSurface),
        style = null,
        units = UNBOUND_WIDTH,
        modifier = modifier,
    )
}

@Composable
private fun MiniSpineBox(
    colors: SpineColors,
    style: SpineStyle?,
    units: Float,
    modifier: Modifier = Modifier,
    height: Dp = MiniHeight,
) {
    Box(modifier.width(MiniSpinePlace * (height / MiniHeight)), contentAlignment = Alignment.Center) {
        Box(
            Modifier
                .width(height * (units / SPINE_UNITS) * MINI_THICKNESS)
                .height(height)
                .clip(RoundedCornerShape(2.dp))
                .drawBehind {
                    drawRect(colors.cloth)
                    val unit = size.height / SPINE_UNITS
                    if (style?.band == true) {
                        val band = unit * BAND_UNITS
                        drawRect(colors.accent, Offset(0f, size.height - band), Size(size.width, band))
                    }
                    if (style?.rule == true) {
                        drawRect(colors.accent, Offset(0f, unit * RULE_INSET), Size(size.width, 2.dp.toPx()))
                    }
                    drawRect(Brush.horizontalGradient(*Roundness))
                },
        )
    }
}

private const val SPINE_UNITS = 30f
private const val MINI_THICKNESS = 1.35f
private const val UNBOUND_WIDTH = 3.6f
private const val BAND_UNITS = 2.6f
private const val RULE_INSET = 1.4f
