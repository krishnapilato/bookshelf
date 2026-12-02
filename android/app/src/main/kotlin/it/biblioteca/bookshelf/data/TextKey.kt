package it.biblioteca.bookshelf.data

import java.text.Normalizer
import java.util.Locale

private val MARKS = Regex("""\p{M}+""")
private val NOT_ALPHANUMERIC = Regex("""[^\p{L}\p{N}]+""")

/**
 * "L’Amica  geniale!" and "l'amica geniale" give the same key: no accents, case, punctuation or extra spaces.
 * The same rule as the accent-insensitive Postgres indexes used for search.
 */
fun searchKey(text: String): String = Normalizer.normalize(text, Normalizer.Form.NFD)
    .replace(MARKS, "")
    .lowercase(Locale.ITALIAN)
    .replace(NOT_ALPHANUMERIC, " ")
    .trim()

private val LEADING_ARTICLE = Regex("""^(il|lo|la|i|gli|le|un|uno|una)\s+|^(l|un)['’]\s*""", RegexOption.IGNORE_CASE)

/**
 * How a title is filed, as in a library catalog: without the leading article and ignoring accents and case,
 * so "Il nome della rosa" sorts under N. On the server it is a generated column with its own index.
 */
fun sortKey(title: String): String = searchKey(title.trim().replace(LEADING_ARTICLE, ""))

/** The letter a title is filed under: A–Z, or "#" for titles starting with a digit or a symbol. */
fun indexLetter(title: String): Char = sortKey(title).firstOrNull()?.uppercaseChar()?.takeIf { it in 'A'..'Z' } ?: '#'
