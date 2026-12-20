package it.biblioteca.bookshelf.ui.welcome

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.data.SpineCloth
import it.biblioteca.bookshelf.ui.components.SpineColors
import it.biblioteca.bookshelf.ui.components.colors
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlin.math.cos
import kotlin.math.sin
import kotlinx.coroutines.delay

/** How a cover is printed: a frame around the title, a paper label, or a colored band at its foot. */
private enum class Print { Frame, Label, Band }

/** A book lying on the table: where its center is and how big it is, in a picture [PICTURE] units wide. */
private class Lying(
    val x: Int,
    val y: Int,
    val angle: Float,
    val cloth: SpineCloth,
    val print: Print,
    val title: String,
    val author: String,
    val width: Int = 116,
    val height: Int = 168,
)

private const val PICTURE = 400

/**
 * Dropped on the table without order, the first ones at the bottom; down to 1000 units, taller than any phone.
 * The ones under the clock and the battery are dark, with their titles out of the way: see [WelcomeScreen].
 * All of them old enough to belong to everyone.
 */
private val BOOKS = listOf(
    Lying(372, -14, -14f, SpineCloth.Slate, Print.Frame, "Moby Dick", "Melville"),
    Lying(32, -22, 11f, SpineCloth.Burgundy, Print.Frame, "Cuore", "De Amicis"),
    Lying(206, 18, 81f, SpineCloth.Mustard, Print.Band, "Pinocchio", "Collodi"),
    Lying(14, 352, -36f, SpineCloth.Navy, Print.Label, "Odissea", "Omero"),
    Lying(398, 408, 31f, SpineCloth.Bottle, Print.Frame, "Walden", "Thoreau"),
    Lying(212, 452, 68f, SpineCloth.Charcoal, Print.Band, "Dracula", "Stoker"),
    Lying(20, 620, -17f, SpineCloth.Burgundy, Print.Band, "Candido", "Voltaire"),
    Lying(388, 640, 22f, SpineCloth.Ivory, Print.Frame, "Faust", "Goethe"),
    Lying(200, 640, -78f, SpineCloth.Bottle, Print.Frame, "Persuasione", "Austen"),
    Lying(16, 860, 33f, SpineCloth.Paper, Print.Label, "Decameron", "Boccaccio"),
    Lying(392, 900, -28f, SpineCloth.Mustard, Print.Frame, "Germinal", "Zola"),
    Lying(210, 930, 12f, SpineCloth.Slate, Print.Band, "Iliade", "Omero"),
    Lying(108, 108, -13f, SpineCloth.Navy, Print.Frame, "I promessi sposi", "Manzoni", 124, 176),
    Lying(300, 128, 16f, SpineCloth.Ivory, Print.Frame, "Jane Eyre", "Brontë", 120, 172),
    Lying(36, 214, 27f, SpineCloth.Paper, Print.Band, "Il piacere", "D’Annunzio", 104, 152),
    Lying(384, 262, -19f, SpineCloth.Burgundy, Print.Label, "Middlemarch", "Eliot", 112, 164),
    Lying(118, 350, 14f, SpineCloth.Brick, Print.Frame, "I Malavoglia", "Verga", 118, 170),
    Lying(288, 350, -9f, SpineCloth.Bottle, Print.Label, "La divina commedia", "Dante", 126, 180),
    Lying(198, 226, -31f, SpineCloth.Mustard, Print.Frame, "Orlando furioso", "Ariosto", 112, 160),
    Lying(70, 492, -12f, SpineCloth.Sage, Print.Frame, "Emma", "Austen"),
    Lying(330, 520, 17f, SpineCloth.Brick, Print.Label, "Don Chisciotte", "Cervantes", 122, 176),
    Lying(122, 740, 24f, SpineCloth.Charcoal, Print.Frame, "Frankenstein", "Shelley", 120, 172),
    Lying(300, 760, -15f, SpineCloth.Navy, Print.Band, "Zanna Bianca", "London", 118, 170),
    Lying(204, 596, 9f, SpineCloth.Paper, Print.Frame, "Il fu Mattia Pascal", "Pirandello", 118, 168),
    Lying(96, 960, -21f, SpineCloth.Brick, Print.Frame, "Amleto", "Shakespeare", 116, 168),
    Lying(306, 960, 26f, SpineCloth.Sage, Print.Label, "Le Operette morali", "Leopardi", 122, 174),
)

/**
 * The first page's background: books on a table, seen from above, left as they fell. They land one after the other.
 * Purely decorative. The whole picture grows with the width, so there is never an empty corner, on a tablet or on its side.
 */
@Composable
internal fun BooksFromAbove(modifier: Modifier = Modifier) {
    BoxWithConstraints(modifier.fillMaxSize().clipToBounds().clearAndSetSemantics {}) {
        val unit = maxWidth / PICTURE
        BOOKS.forEachIndexed { index, book ->
            val landing = remember { Animatable(0f) }
            // The light comes from above the picture, however the book is turned.
            val shadow = remember(book) {
                val turned = Math.toRadians(book.angle.toDouble())
                Shadow(10.dp, Color.Black, offset = DpOffset((sin(turned) * 4).dp, (cos(turned) * 4).dp), alpha = 0.38f)
            }
            LaunchedEffect(Unit) {
                delay(index * Motion.CASCADE_STEP_MS / 3L)
                landing.animateTo(1f, Motion.spatial())
            }
            Cover(
                book,
                unit,
                Modifier
                    .offset(unit * (book.x - book.width / 2), unit * (book.y - book.height / 2))
                    .size(unit * book.width, unit * book.height)
                    .graphicsLayer {
                        val height = 1f - landing.value
                        // Higher up it is closer to the eye, and a little more turned.
                        scaleX = 1f + height * 0.25f
                        scaleY = scaleX
                        rotationZ = book.angle + height * 12f
                        alpha = landing.value.coerceIn(0f, 1f)
                        // The shadow falls outside the cover, so the fading must not cut at its edges.
                        compositingStrategy = CompositingStrategy.ModulateAlpha
                    }.dropShadow(CoverShape, shadow)
                    .clip(CoverShape),
            )
        }
    }
}

private val CoverShape = RoundedCornerShape(topStart = 2.dp, topEnd = 5.dp, bottomEnd = 5.dp, bottomStart = 2.dp)

/** Where the cover bends, next to the spine: what makes a colored rectangle a bound book. */
private const val HINGE = 0.1f
private const val MARGIN = 0.07f
private const val BAND = 0.2f

@Composable
private fun Cover(book: Lying, unit: Dp, modifier: Modifier = Modifier) {
    val colors = remember(book) { book.cloth.colors() }
    val paper = remember { SpineCloth.Ivory.colors() }
    val ink = if (book.print == Print.Label) paper.accent else colors.accent
    Box(modifier.drawBehind { drawCover(colors, paper.cloth, book.print) }) {
        Column(
            Modifier
                .align(if (book.print == Print.Label) Alignment.TopCenter else Alignment.Center)
                .padding(start = unit * 20, end = unit * 12, top = unit * if (book.print == Print.Label) 30 else 0),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Long words get smaller letters rather than a break in the middle.
            Print(book.title, if (book.title.split(' ').maxOf(String::length) > 9) 11 else 14, unit, ink)
            Print(book.author, 9, unit, ink)
        }
    }
}

/** Letters printed on a cover: they grow with the picture, not with the size of the system's text. */
@Composable
private fun Print(text: String, size: Int, unit: Dp, color: Color) {
    val density = LocalDensity.current
    Text(
        text,
        color = color,
        style = with(density) {
            TextStyle(
                fontFamily = FontFamily.Serif,
                fontSize = (unit * size).toSp(),
                lineHeight = (unit * size * 1.2f).toSp(),
                textAlign = TextAlign.Center,
            )
        },
    )
}

private fun DrawScope.drawCover(colors: SpineColors, paper: Color, print: Print) {
    drawRect(colors.cloth)
    val hinge = size.width * HINGE
    val margin = size.width * MARGIN
    val inner = Size(size.width - hinge - margin * 2, size.height - margin * 2)
    when (print) {
        Print.Frame -> drawRect(
            colors.accent,
            Offset(hinge + margin, margin),
            inner,
            style = Stroke(size.width * 0.012f),
        )

        Print.Label -> {
            val label = Size(inner.width * 0.94f, size.height * 0.34f)
            drawRect(paper, Offset(hinge + (size.width - hinge - label.width) / 2, size.height * 0.13f), label)
        }

        Print.Band -> {
            val band = size.height * BAND
            drawRect(colors.accent, Offset(0f, size.height - band), Size(size.width, band))
        }
    }
    // The groove, then the light: it comes from the top left, like the shadows Android draws below.
    drawRect(Color.Black.copy(alpha = 0.22f), Offset(hinge, 0f), Size(size.width * 0.015f, size.height))
    drawRect(
        Color.White.copy(alpha = 0.14f),
        Offset(hinge + size.width * 0.015f, 0f),
        Size(size.width * 0.01f, size.height),
    )
    drawRect(
        Brush.linearGradient(
            0f to Color.White.copy(alpha = 0.10f),
            0.5f to Color.Transparent,
            1f to Color.Black.copy(alpha = 0.10f),
        ),
    )
}
