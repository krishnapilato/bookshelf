package it.biblioteca.bookshelf.ui.theme

import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MotionScheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import it.biblioteca.bookshelf.R

/**
 * Light blue scheme from seed #0B57D0, the way Google's own apps (Drive, Photos) use it. Dynamic colors are
 * off on purpose: the blue button has to be blue on every phone, so staff can be told "tap the blue button".
 */
private val BookshelfColors = lightColorScheme(
    primary = Color(0xFF0B57D0),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFD3E3FD),
    onPrimaryContainer = Color(0xFF041E49),
    inversePrimary = Color(0xFFA8C7FA),
    secondary = Color(0xFF00639B),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFC2E7FF),
    onSecondaryContainer = Color(0xFF001D35),
    tertiary = Color(0xFF146C2E),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFC4EED0),
    onTertiaryContainer = Color(0xFF072711),
    background = Color(0xFFF8FAFD),
    onBackground = Color(0xFF1F1F1F),
    surface = Color(0xFFF8FAFD),
    onSurface = Color(0xFF1F1F1F),
    surfaceVariant = Color(0xFFE1E3E1),
    // Secondary text stays dark enough for older eyes (about 9:1 on the background).
    onSurfaceVariant = Color(0xFF444746),
    surfaceTint = Color(0xFF0B57D0),
    inverseSurface = Color(0xFF303030),
    inverseOnSurface = Color(0xFFF2F2F2),
    error = Color(0xFFB3261E),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFF9DEDC),
    onErrorContainer = Color(0xFF410E0B),
    outline = Color(0xFF747775),
    outlineVariant = Color(0xFFC4C7C5),
    scrim = Color(0xFF000000),
    surfaceBright = Color(0xFFF8FAFD),
    surfaceDim = Color(0xFFD9DDE3),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF3F6FC),
    surfaceContainer = Color(0xFFF0F4F9),
    surfaceContainerHigh = Color(0xFFE9EEF6),
    surfaceContainerHighest = Color(0xFFDDE3EA),
)

/** Status colors Material does not have. Warning always carries dark text: amber with white is unreadable. */
@Immutable
data class StatusColors(
    val success: Color = Color(0xFF146C2E),
    val onSuccess: Color = Color(0xFFFFFFFF),
    val successContainer: Color = Color(0xFFC4EED0),
    val onSuccessContainer: Color = Color(0xFF072711),
    val warning: Color = Color(0xFFF9AB00),
    val onWarning: Color = Color(0xFF1F1F1F),
    val warningContainer: Color = Color(0xFFFEEFC3),
    val onWarningContainer: Color = Color(0xFF1F1F1F),
    /** Google's red, for the one button that cannot be undone (white on it: 4.8:1). */
    val danger: Color = Color(0xFFD93025),
    val onDanger: Color = Color(0xFFFFFFFF),
)

val LocalStatusColors = staticCompositionLocalOf { StatusColors() }

/**
 * Type one step larger than Material's defaults: body text at 18sp. Sizes are in sp, so the system font size
 * (up to 200%) scales everything; layouts never fix a height that text has to fit in.
 *
 * Roboto Flex, bundled (SIL Open Font License, see assets/licenses): one variable font, each style with its own
 * weight, width and optical size. Thin weights only where the text is big: ExtraLight 200 for display text,
 * slightly condensed 500 for headlines, 600 for titles, 400 for reading. Never light-grey thin text to read.
 */
private val Base = Typography()

/** Roboto Flex at one point of its design space, so each style looks drawn for its own size. */
private fun robotoFlex(weight: Int, size: Int, width: Float) = FontFamily(
    Font(
        R.font.roboto_flex,
        FontWeight(weight),
        variationSettings = FontVariation.Settings(
            FontVariation.weight(weight),
            FontVariation.width(width),
            FontVariation.opticalSizing(size.sp),
        ),
    ),
)

private fun TextStyle.flex(size: Int, line: Int, weight: Int, width: Float = 100f) = copy(
    fontFamily = robotoFlex(weight, size, width),
    fontWeight = FontWeight(weight),
    fontSize = size.sp,
    lineHeight = line.sp,
)

private const val EXTRA_LIGHT = 200
private const val REGULAR = 400
private const val MEDIUM = 500
private const val SEMI_BOLD = 600
private const val CONDENSED = 92f
private const val SLIGHTLY_CONDENSED = 96f

private val BookshelfTypography = Typography(
    displaySmall = Base.displaySmall.flex(40, 48, EXTRA_LIGHT),
    headlineLarge = Base.headlineLarge.flex(34, 42, MEDIUM, CONDENSED),
    headlineMedium = Base.headlineMedium.flex(30, 38, MEDIUM, CONDENSED),
    headlineSmall = Base.headlineSmall.flex(26, 34, MEDIUM, SLIGHTLY_CONDENSED),
    titleLarge = Base.titleLarge.flex(24, 32, SEMI_BOLD, SLIGHTLY_CONDENSED),
    titleMedium = Base.titleMedium.flex(20, 28, SEMI_BOLD),
    titleSmall = Base.titleSmall.flex(18, 24, SEMI_BOLD),
    bodyLarge = Base.bodyLarge.flex(18, 26, REGULAR),
    bodyMedium = Base.bodyMedium.flex(16, 24, REGULAR),
    bodySmall = Base.bodySmall.flex(14, 20, REGULAR),
    labelLarge = Base.labelLarge.flex(18, 24, SEMI_BOLD),
    labelMedium = Base.labelMedium.flex(16, 22, SEMI_BOLD),
    labelSmall = Base.labelSmall.flex(14, 20, SEMI_BOLD),
)

/** Very rounded corners, as in Material 3 Expressive. */
private val BookshelfShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(28.dp),
    extraLarge = RoundedCornerShape(36.dp),
)

/**
 * Springs for everything that moves: lively but brief, settled well under 400 ms.
 * The system "Remove animations" setting is respected: Compose scales every animation by it.
 */
object Motion {
    // Calm rather than snappy: the people using the app should see where things come from and go to.

    /** Position and size: soft, with only a hint of overshoot, settling in about seven tenths of a second. */
    fun <T> spatial(): FiniteAnimationSpec<T> = spring(dampingRatio = 0.9f, stiffness = 150f)

    /** Opacity and color: no bounce, about half a second. */
    fun <T> effects(): FiniteAnimationSpec<T> = spring(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = 280f)

    /** A row opening into its page (and the scan button into the camera): the one movement to follow with the eyes. */
    fun <T> container(): FiniteAnimationSpec<T> = spring(dampingRatio = 0.95f, stiffness = 110f)

    /** Delay between the items of a list entering one after the other. */
    const val CASCADE_STEP_MS = 70
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun BookshelfTheme(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalStatusColors provides StatusColors()) {
        MaterialExpressiveTheme(
            colorScheme = BookshelfColors,
            motionScheme = MotionScheme.expressive(),
            typography = BookshelfTypography,
            shapes = BookshelfShapes,
            content = content,
        )
    }
}
