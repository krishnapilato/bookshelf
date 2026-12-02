package it.biblioteca.bookshelf.data

/** How the library list can be split into sections that open and close. */
enum class Grouping { None, Genre, Author, Decade }

/**
 * One section of the list: [key] identifies it (also to ask for its books), [count] is how many books match.
 * Sections and counts come from the server, so they stay cheap with 100.000 books.
 */
data class BookGroup(val key: String, val label: GroupLabel, val count: Int)

/** Section titles are turned into text by the UI, so they stay translatable resources there. */
sealed interface GroupLabel {
    data class Text(val value: String) : GroupLabel

    data class Decade(val startYear: Int) : GroupLabel

    data object NoGenre : GroupLabel

    data object NoAuthor : GroupLabel

    data object NoYear : GroupLabel
}

/** Where the books filed under [letter] start in the alphabetical list (0-based). */
data class LetterStart(val letter: Char, val position: Int)
