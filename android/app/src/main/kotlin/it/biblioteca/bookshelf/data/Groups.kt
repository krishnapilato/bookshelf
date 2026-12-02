package it.biblioteca.bookshelf.data

import java.text.Collator
import java.util.Locale

private const val DECADE = 10

private val italian: Collator = Collator.getInstance(Locale.ITALIAN).apply { strength = Collator.PRIMARY }

/**
 * The sections [book] belongs to, as the server's SQL would compute them: case and accents never split a
 * section ("narrativa" and "Narrativa" are one genre), and a book with two authors is in both sections.
 */
fun sectionsOf(book: Book, grouping: Grouping): List<Pair<String, GroupLabel>> = when (grouping) {
    Grouping.None -> emptyList()

    Grouping.Genre -> book.genre?.trim()?.takeIf(String::isNotEmpty)
        ?.let { listOf("genre-${searchKey(it)}" to GroupLabel.Text(it)) }
        ?: listOf("genre-none" to GroupLabel.NoGenre)

    Grouping.Author -> book.authors.map(String::trim).filter(String::isNotEmpty).distinctBy(::searchKey)
        .map { "author-${searchKey(it)}" to GroupLabel.Text(it) }
        .ifEmpty { listOf("author-none" to GroupLabel.NoAuthor) }

    Grouping.Decade -> listOf(
        book.year?.let { year -> (year / DECADE * DECADE).let { "decade-$it" to GroupLabel.Decade(it) } }
            ?: ("decade-none" to GroupLabel.NoYear),
    )
}

/** Counts per section ([sections] has each book's sections), sorted alphabetically (decades by year), "unknown" last. */
fun countSections(sections: Sequence<List<Pair<String, GroupLabel>>>): List<BookGroup> {
    val counts = linkedMapOf<String, Pair<GroupLabel, Int>>()
    for (bookSections in sections) {
        for ((key, label) in bookSections) {
            counts[key] = label to (counts[key]?.second ?: 0) + 1
        }
    }
    return counts.map { (key, value) -> BookGroup(key, value.first, value.second) }
        .sortedWith(
            compareBy<BookGroup> { it.label !is GroupLabel.Text && it.label !is GroupLabel.Decade }
                .thenBy { (it.label as? GroupLabel.Decade)?.startYear ?: 0 }
                .thenComparing({ (it.label as? GroupLabel.Text)?.value.orEmpty() }, italian),
        )
}
