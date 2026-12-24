package it.biblioteca.bookshelf.data

/** ISBN checks, the same the Go proxy does: the phone never sends a code that cannot be a book. */
object Isbn {
    private val BOOKLAND = setOf("978", "979")
    private val SEPARATORS = Regex("""[\s-]""")

    /**
     * Returns the ISBN-13 for [raw] (an ISBN-13 or ISBN-10, with or without dashes), or null if it is not a
     * valid ISBN. EAN-13 codes of other products (a different prefix) are rejected too.
     */
    fun normalize(raw: String): String? {
        val code = raw.replace(SEPARATORS, "").uppercase()
        return when (code.length) {
            13 -> code.takeIf { it.all(Char::isDigit) && it.take(3) in BOOKLAND && checkDigit13(it) == it.last() }
            10 -> code.takeIf(::isValid10)?.let { "978" + it.take(9) }?.let { it + checkDigit13(it) }
            else -> null
        }
    }

    /** The ten digits printed on a book until 2006, for a valid ISBN-13; null for a 979, which has none. */
    fun ten(isbn: String): String? {
        val body = isbn.takeIf { it.startsWith("978") }?.substring(3, 12) ?: return null
        return "0123456789X".map { body + it }.first(::isValid10)
    }

    private fun isValid10(code: String): Boolean {
        if (!code.take(9).all(Char::isDigit) || !(code.last().isDigit() || code.last() == 'X')) return false
        val sum = code.withIndex().sumOf { (index, char) ->
            (10 - index) * if (char == 'X') 10 else char.digitToInt()
        }
        return sum % 11 == 0
    }

    /** Check digit of the first 12 digits of [code]. */
    internal fun checkDigit13(code: String): Char {
        val sum = code.take(12).withIndex().sumOf { (index, char) ->
            char.digitToInt() * if (index % 2 == 0) 1 else 3
        }
        return '0' + (10 - sum % 10) % 10
    }
}
