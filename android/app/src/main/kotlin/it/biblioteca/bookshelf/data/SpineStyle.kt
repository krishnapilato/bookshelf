package it.biblioteca.bookshelf.data

/** The ten binding cloths of the readers' site, in its order: the order decides which book gets which cloth. */
enum class SpineCloth { Navy, Bottle, Burgundy, Brick, Slate, Charcoal, Mustard, Sage, Paper, Ivory }

/** How a spine looks. [width] is in thirtieths of its height, as on the site. */
data class SpineStyle(val cloth: SpineCloth, val width: Float, val band: Boolean, val rule: Boolean)

/**
 * The same spine the readers' site draws for this book (`public/src/lib/catalog/spine.ts`): only the book decides
 * it, so a blue book is blue on the shelf, at the desk and on the phone.
 */
fun spineStyle(id: Long, title: String): SpineStyle {
    val random = seededRandom(hash(id.toString()))
    val cloth = SpineCloth.entries[(random() * SpineCloth.entries.size).toInt()]
    val width = MIN_WIDTH + random() * RANDOM_WIDTH +
        minOf(title.length, LONG_TITLE) / LONG_TITLE.toDouble() * TITLE_WIDTH
    val variant = (random() * VARIANTS).toInt()
    return SpineStyle(cloth, width.toFloat(), band = variant == BAND, rule = variant == RULE)
}

private const val MIN_WIDTH = 2.9
private const val RANDOM_WIDTH = 1.4
private const val TITLE_WIDTH = 1.3
private const val LONG_TITLE = 34
private const val VARIANTS = 3
private const val BAND = 1
private const val RULE = 2

/** FNV-1a. */
private fun hash(text: String): Int = text.fold(0x811c9dc5.toInt()) { h, char -> (h xor char.code) * 0x01000193 }

/** mulberry32, bit for bit as in JavaScript. */
private fun seededRandom(seed: Int): () -> Double {
    var state = seed
    return {
        state += 0x6d2b79f5
        var t = (state xor (state ushr 15)) * (1 or state)
        t = (t + (t xor (t ushr 7)) * (61 or t)) xor t
        (t xor (t ushr 14)).toUInt().toDouble() / 4294967296.0
    }
}
