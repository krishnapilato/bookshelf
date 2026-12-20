package it.biblioteca.bookshelf.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color

/** The colors of a round tile, the same six as Plico's: by day a pale tint, by night a deep one. */
enum class Tone(private val pale: Color, private val full: Color, private val deep: Color, private val bright: Color) {
    Blue(Color(0xFFD8E2FF), Color(0xFF385284), Color(0xFF2B4678), Color(0xFFADC6FF)),
    Sage(Color(0xFFA9F2CC), Color(0xFF105E41), Color(0xFF005237), Color(0xFF8ED5B1)),
    Teal(Color(0xFFC1E8FF), Color(0xFF005977), Color(0xFF004D67), Color(0xFF8DCFF2)),
    Violet(Color(0xFFE7DEFF), Color(0xFF564A83), Color(0xFF4A3E76), Color(0xFFCCBDFF)),
    Ochre(Color(0xFFFFDDB8), Color(0xFF744906), Color(0xFF663E00), Color(0xFFF8BB71)),
    Rose(Color(0xFFFFD9DC), Color(0xFF803E47), Color(0xFF72333C), Color(0xFFFFB2BA)),
    ;

    val container: Color
        @Composable @ReadOnlyComposable
        get() = if (isSystemInDarkTheme()) deep else pale

    val content: Color
        @Composable @ReadOnlyComposable
        get() = if (isSystemInDarkTheme()) bright else full
}
