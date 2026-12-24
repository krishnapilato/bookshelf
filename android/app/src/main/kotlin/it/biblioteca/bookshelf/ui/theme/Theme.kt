package it.biblioteca.bookshelf.ui.theme

import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MotionScheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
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
 * Plico's palette, its sister app: everything from the blue #4C8DFF, at Material's tones. Plico is only dark, so by day
 * these are the light tones of the same colors; the primary alone is a little more saturated, because the button has to
 * look blue: dynamic colors are off for the same reason, so staff can be told "tap the blue button" on every phone.
 */
private val LightColors = lightColorScheme(
    primary = Color(0xFF325DA8),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFD8E2FF),
    onPrimaryContainer = Color(0xFF2B4678),
    inversePrimary = Color(0xFFADC6FF),
    secondary = Color(0xFF575E71),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFDBE2F9),
    onSecondaryContainer = Color(0xFF3F4759),
    tertiary = Color(0xFF625690),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFE7DEFF),
    onTertiaryContainer = Color(0xFF4A3E76),
    background = Color(0xFFF3F3FA),
    onBackground = Color(0xFF1A1B20),
    surface = Color(0xFFF3F3FA),
    onSurface = Color(0xFF1A1B20),
    surfaceVariant = Color(0xFFE1E2EC),
    onSurfaceVariant = Color(0xFF44474F),
    surfaceTint = Color(0xFF325DA8),
    inverseSurface = Color(0xFF2F3036),
    inverseOnSurface = Color(0xFFF0F0F7),
    error = Color(0xFFBA1A1A),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFFFDAD6),
    onErrorContainer = Color(0xFF93000A),
    outline = Color(0xFF75777F),
    outlineVariant = Color(0xFFC5C6D0),
    scrim = Color(0xFF000000),
    surfaceBright = Color(0xFFF9F9FF),
    surfaceDim = Color(0xFFDAD9E0),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF9F9FF),
    surfaceContainer = Color(0xFFEEEDF4),
    surfaceContainerHigh = Color(0xFFE8E7EF),
    surfaceContainerHighest = Color(0xFFE2E2E9),
)

/**
 * Plico's own scheme. "surfaceContainerLowest" is what the app draws its cards with: white on grey by day, so by night
 * it is the grey Plico raises its cards with, not Material's near black.
 */
private val DarkColors = darkColorScheme(
    primary = Color(0xFFADC6FF),
    onPrimary = Color(0xFF102F60),
    primaryContainer = Color(0xFF2B4678),
    onPrimaryContainer = Color(0xFFD8E2FF),
    inversePrimary = Color(0xFF325DA8),
    secondary = Color(0xFFBFC6DC),
    onSecondary = Color(0xFF293041),
    secondaryContainer = Color(0xFF3F4759),
    onSecondaryContainer = Color(0xFFDBE2F9),
    tertiary = Color(0xFFCCBDFF),
    onTertiary = Color(0xFF33275E),
    tertiaryContainer = Color(0xFF4A3E76),
    onTertiaryContainer = Color(0xFFE8DEFF),
    background = Color(0xFF111318),
    onBackground = Color(0xFFE2E2E9),
    surface = Color(0xFF111318),
    onSurface = Color(0xFFE2E2E9),
    surfaceVariant = Color(0xFF44474F),
    onSurfaceVariant = Color(0xFFC4C6D0),
    surfaceTint = Color(0xFFADC6FF),
    inverseSurface = Color(0xFFE2E2E9),
    inverseOnSurface = Color(0xFF2F3036),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
    errorContainer = Color(0xFF93000A),
    onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF8E9099),
    outlineVariant = Color(0xFF44474F),
    scrim = Color(0xFF000000),
    surfaceBright = Color(0xFF37393E),
    surfaceDim = Color(0xFF111318),
    surfaceContainerLowest = Color(0xFF1E1F25),
    surfaceContainerLow = Color(0xFF1A1B20),
    surfaceContainer = Color(0xFF282A2F),
    surfaceContainerHigh = Color(0xFF282A2F),
    surfaceContainerHighest = Color(0xFF33353A),
)

/** Status colors Material does not have. Warning always carries dark text: amber with white is unreadable. */
@Immutable
data class StatusColors(
    val success: Color = Color(0xFF216A4D),
    val onSuccess: Color = Color(0xFFFFFFFF),
    val successContainer: Color = Color(0xFFA9F2CC),
    val onSuccessContainer: Color = Color(0xFF002114),
    val warning: Color = Color(0xFFF9AB00),
    val onWarning: Color = Color(0xFF1A1B20),
    val warningContainer: Color = Color(0xFFFFDDB8),
    val onWarningContainer: Color = Color(0xFF2B1700),
    /** Red, for the one button that cannot be undone. */
    val danger: Color = Color(0xFFBA1A1A),
    val onDanger: Color = Color(0xFFFFFFFF),
    /** A pale red with a dark red that reads well on it: clearly the dangerous button, not the loudest one. */
    val dangerContainer: Color = Color(0xFFFFDAD6),
    val onDangerContainer: Color = Color(0xFF93000A),
)

private val DarkStatusColors = StatusColors(
    success = Color(0xFF8ED5B1),
    onSuccess = Color(0xFF003825),
    successContainer = Color(0xFF005237),
    onSuccessContainer = Color(0xFFA9F2CC),
    warningContainer = Color(0xFF653E00),
    onWarningContainer = Color(0xFFFFDDB8),
    danger = Color(0xFFFFB4AB),
    onDanger = Color(0xFF690005),
    dangerContainer = Color(0xFF72333C),
    onDangerContainer = Color(0xFFFFD9DC),
)

val LocalStatusColors = staticCompositionLocalOf { StatusColors() }

/**
 * Type one step larger than Material's defaults: body text at 18sp. Sizes are in sp, so the system font size
 * (up to 200%) scales everything; layouts never fix a height that text has to fit in.
 *
 * Roboto Flex, bundled (SIL Open Font License, see assets/licenses): one variable font, each style with its own
 * weight, width and optical size. As in Plico, titles are wide, medium and slightly tight; everything else is medium
 * for names and labels, regular for reading. Never light-grey thin text to read.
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

private fun TextStyle.flex(size: Int, line: Int, weight: Int = MEDIUM, width: Float = 100f) = copy(
    fontFamily = robotoFlex(weight, size, width),
    fontWeight = FontWeight(weight),
    fontSize = size.sp,
    lineHeight = line.sp,
    // Material spaces letters for its own smaller sizes: at these ones the words would come apart.
    letterSpacing = if (size <= SMALL) 0.1.sp else 0.sp,
)

private fun TextStyle.display(size: Int, line: Int) =
    flex(size, line, width = DISPLAY_WIDTH).copy(letterSpacing = (-0.4).sp)

private const val REGULAR = 400
private const val MEDIUM = 500
private const val SMALL = 14
private const val DISPLAY_WIDTH = 112f

private val BookshelfTypography = Typography(
    displaySmall = Base.displaySmall.display(38, 46),
    headlineLarge = Base.headlineLarge.display(32, 40),
    headlineMedium = Base.headlineMedium.display(28, 36),
    headlineSmall = Base.headlineSmall.display(24, 32),
    titleLarge = Base.titleLarge.display(22, 30),
    titleMedium = Base.titleMedium.flex(20, 28),
    titleSmall = Base.titleSmall.flex(18, 24),
    bodyLarge = Base.bodyLarge.flex(18, 26, REGULAR),
    bodyMedium = Base.bodyMedium.flex(16, 24, REGULAR),
    bodySmall = Base.bodySmall.flex(14, 20, REGULAR),
    labelLarge = Base.labelLarge.flex(18, 24),
    labelMedium = Base.labelMedium.flex(16, 22),
    labelSmall = Base.labelSmall.flex(14, 20),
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

    /**
     * The scan button growing into the camera and the camera going back into it: the one movement to follow with
     * the eyes. Critically damped, so it lands exactly on its place and stays, with no bounce.
     */
    fun <T> container(): FiniteAnimationSpec<T> = spring(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = 110f)

    /** Delay between the items of a list entering one after the other. */
    const val CASCADE_STEP_MS = 70
}

/** Light or dark as the app's own night mode says: the phone's, unless the settings chose otherwise. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun BookshelfTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalStatusColors provides if (dark) DarkStatusColors else StatusColors()) {
        MaterialExpressiveTheme(
            colorScheme = if (dark) DarkColors else LightColors,
            motionScheme = MotionScheme.expressive(),
            typography = BookshelfTypography,
            shapes = BookshelfShapes,
        ) {
            // Pages draw their own background, not a Surface: without this, icons on them would be black at night too.
            CompositionLocalProvider(
                LocalContentColor provides MaterialTheme.colorScheme.onBackground,
                content = content,
            )
        }
    }
}
