package it.biblioteca.bookshelf.data

import android.app.UiModeManager
import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Light or dark: as the phone, unless someone chose. */
enum class ThemeChoice(internal val night: Int) {
    System(UiModeManager.MODE_NIGHT_AUTO),
    Light(UiModeManager.MODE_NIGHT_NO),
    Dark(UiModeManager.MODE_NIGHT_YES),
}

/**
 * What was chosen on this phone: how Bookshelf is used ([space], null until the first page asked) and the theme.
 * [usedAs] is what to assume when nothing is stored: a phone paired before this choice existed is a library's.
 */
class Choices(context: Context, usedAs: SpaceKind? = null) {
    private val uiMode = context.applicationContext.getSystemService(UiModeManager::class.java)
    private val prefs = context.getSharedPreferences("choices", Context.MODE_PRIVATE)
    private val mutableSpace = MutableStateFlow(stored(SpaceKind.entries, "space") ?: usedAs)
    val space: StateFlow<SpaceKind?> = mutableSpace.asStateFlow()

    private val mutableTheme = MutableStateFlow(stored(ThemeChoice.entries, "theme") ?: ThemeChoice.System)
    val theme: StateFlow<ThemeChoice> = mutableTheme.asStateFlow()

    private fun <T : Enum<T>> stored(all: List<T>, key: String): T? =
        prefs.getString(key, null)?.let { name -> all.firstOrNull { it.name == name } }

    /** Null goes back to the first page; nothing else is forgotten. */
    fun use(space: SpaceKind?) {
        prefs.edit { putString("space", space?.name) }
        mutableSpace.value = space
    }

    /** Android keeps the app's night mode by itself, splash included, and redraws what is on screen. */
    fun use(theme: ThemeChoice) {
        prefs.edit { putString("theme", theme.name) }
        mutableTheme.value = theme
        uiMode.setApplicationNightMode(theme.night)
    }
}
