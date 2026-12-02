package it.biblioteca.bookshelf.mock

import it.biblioteca.bookshelf.data.Isbn
import kotlin.random.Random

/** A book as the fake sources know it. [isbn] is null for old editions without a code. */
internal data class SourceBook(
    val isbn: String?,
    val title: String,
    val authors: List<String>,
    val publisher: String?,
    val year: Int?,
    val pages: Int?,
    val genre: String?,
)

/** A valid ISBN-13 from its first 12 digits. */
internal fun isbn(first12: String): String = first12 + Isbn.checkDigit13(first12)

/** Books the fake proxy finds by ISBN: the demo readings cycle through these. */
internal val KNOWN_BY_ISBN: List<SourceBook> = listOf(
    SourceBook(
        isbn("978880621045"),
        "Il nome della rosa",
        listOf("Umberto Eco"),
        "Bompiani",
        1980,
        624,
        "Romanzo storico",
    ),
    SourceBook(
        isbn("978880622197"),
        "Se questo è un uomo",
        listOf("Primo Levi"),
        "Einaudi",
        1958,
        214,
        "Memorialistica",
    ),
    SourceBook(
        isbn("978880623385"),
        "Il barone rampante",
        listOf("Italo Calvino"),
        "Mondadori",
        1957,
        288,
        "Narrativa italiana",
    ),
    SourceBook(
        isbn("978880624012"),
        "Lessico famigliare",
        listOf("Natalia Ginzburg"),
        "Einaudi",
        1963,
        240,
        "Narrativa italiana",
    ),
    SourceBook(
        isbn("978880625733"),
        "L'amica geniale",
        listOf("Elena Ferrante"),
        "E/O",
        2011,
        336,
        "Narrativa italiana",
    ),
    SourceBook(
        isbn("978880626219"),
        "La luna e i falò",
        listOf("Cesare Pavese"),
        "Einaudi",
        1950,
        180,
        "Narrativa italiana",
    ),
    SourceBook(
        isbn("978880627568"),
        "Il sentiero dei nidi di ragno",
        listOf("Italo Calvino"),
        "Einaudi",
        1947,
        200,
        "Resistenza",
    ),
    SourceBook(
        isbn("978880628830"),
        "Cristo si è fermato a Eboli",
        listOf("Carlo Levi"),
        "Einaudi",
        1945,
        256,
        "Memorialistica",
    ),
)

/** Old editions without ISBN, found only from the text of the title page. */
internal val TITLE_PAGE_WORKS: List<SourceBook> = listOf(
    SourceBook(
        null,
        "La Divina Commedia",
        listOf("Dante Alighieri"),
        "Salani",
        1955,
        798,
        "Poesia",
    ),
    SourceBook(
        null,
        "La Divina Commedia. Inferno",
        listOf("Dante Alighieri"),
        "Le Monnier",
        1962,
        412,
        "Poesia",
    ),
    SourceBook(null, "Odissea", listOf("Omero"), "Einaudi", 1963, 690, "Epica"),
    SourceBook(null, "Iliade", listOf("Omero"), "Einaudi", 1950, 720, "Epica"),
    SourceBook(null, "Eneide", listOf("Virgilio"), "Zanichelli", 1958, 520, "Epica"),
    SourceBook(
        null,
        "I promessi sposi",
        listOf("Alessandro Manzoni"),
        "Hoepli",
        1938,
        704,
        "Romanzo storico",
    ),
    SourceBook(null, "Decameron", listOf("Giovanni Boccaccio"), "Utet", 1956, 980, "Novelle"),
    SourceBook(
        null,
        "Orlando furioso",
        listOf("Ludovico Ariosto"),
        "Rizzoli",
        1964,
        1150,
        "Poesia",
    ),
)

/** Text the demo "title page" readings return, as ML Kit would: big lines, some noise. */
internal val DEMO_TITLE_PAGES = listOf(
    "DANTE ALIGHIERI LA DIVINA COMMEDIA con note",
    "OMERO ODISSEA versione di",
    "ALESSANDRO MANZONI I PROMESSI SPOSI storia milanese",
)

private val TITLE_START = listOf(
    "La casa", "Il giardino", "Le voci", "L'inverno", "Il silenzio", "La strada", "Il ritorno", "Le stagioni",
    "La memoria", "Il viaggio", "La notte", "Il fiume", "Le lettere", "Il segreto", "La luce", "Il sentiero",
    "La pianura", "Il ponte", "La collina", "Il paese", "Il mulino", "La cascina", "Le campane", "Il raccolto",
    "L'albero", "La bottega", "Il dottore", "L'erba", "L'orto", "Il treno", "L'uliveto", "La zia", "Il quaderno",
    "La valigia", "Il bosco", "La donna", "L'estate", "L'osteria", "Il tempo", "Gli anni", "Hotel", "Jazz",
    "Kilometri", "Yoga", "Xenia", "Una domenica", "Un amore", "Racconti", "Diario", "Quaderni", "Ombre",
    "Acqua", "L'argine", "Le api", "Il battello", "La biblioteca", "Il campanile", "La corriera", "Il cortile",
    "La fiera", "La fornace", "Il granaio", "L'inverno", "Il lago", "La lanterna", "Il mercato", "La nebbia",
    "Le nuvole", "L'orologio", "Il pane", "La piazza", "Il pozzo", "La risaia", "Il sentiero", "Il silenzio",
    "La stazione", "La stufa", "Il telaio", "La torre", "Il vento", "Le vigne", "Lo zio", "Il notaio", "La sarta",
    "Il maestro", "La farmacia", "Le rondini", "Il fienile", "La merceria", "Il barbiere", "Le lucciole",
)
private val TITLE_END = listOf(
    "del Po", "di Pavia", "sul fiume", "d'inverno", "delle risaie", "dei nonni", "nella nebbia", "di campagna",
    "del mugnaio", "di Lomellina", "senza nome", "di Mede", "d'estate", "della sera", "di ieri", "di Sannazzaro",
    "di Voghera", "sull'argine", "del maestro", "di confine",
    "di Mortara", "di Vigevano", "a Garlasco", "sul Ticino", "d'autunno", "di primavera", "del 1951",
    "della domenica", "di provincia", "senza tempo", "in bicicletta", "dopo la guerra", "della nonna",
    "del borgo", "di via Roma", "sotto la neve", "nel cassetto", "di mezzanotte", "al tramonto", "del fiume",
)
private val FIRST_NAMES = listOf(
    "Giovanni", "Maria", "Giuseppe", "Anna", "Luigi", "Rosa", "Carlo", "Teresa", "Francesco", "Lucia", "Antonio",
    "Giulia", "Pietro", "Elena", "Paolo", "Franca", "Marco", "Silvia", "Andrea", "Laura", "Stefano", "Clara",
)
private val LAST_NAMES = listOf(
    "Rossi", "Bianchi", "Ferrari", "Colombo", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "Conti", "Costa",
    "Fontana", "Moretti", "Barbieri", "Lombardi", "Galli", "Mariani", "Rinaldi", "Ferri", "Bassi", "Sacchi",
    "Bergamaschi", "Pozzi", "Cattaneo",
)
private val PUBLISHERS = listOf(
    "Einaudi", "Mondadori", "Feltrinelli", "Garzanti", "Rizzoli", "Bompiani", "Adelphi", "Sellerio", "Guanda",
    "Marsilio", "Neri Pozza", "Fabbri", "Utet", "Interlinea",
)
private val SUBJECTS = listOf(
    "Narrativa italiana", "Storia locale", "Poesia", "Racconti", "Saggistica", "Cucina", "Agricoltura",
    "Ragazzi", "Biografie", "Viaggi", "Arte", "Religione",
)

/** "Il fiume di Pavia", or two nouns joined: "La bottega e il treno". Varied enough to rarely repeat. */
private fun fakeTitle(random: Random): String = if (random.nextBoolean()) {
    "${TITLE_START.random(random)} ${TITLE_END.random(random)}"
} else {
    val first = TITLE_START.random(random)
    val second = TITLE_START.filter { it != first && it.first().isUpperCase() }.random(random)
    "$first e ${second.replaceFirstChar(Char::lowercaseChar)}"
}

private const val FIRST_YEAR = 1900
private const val LAST_YEAR = 2026
private const val FIRST_ISBN_YEAR = 1970

/** A plausible fake book; the same [random] seed always gives the same catalog. */
internal fun fakeBook(random: Random): SourceBook {
    val year = random.nextInt(FIRST_YEAR, LAST_YEAR + 1)
    val authorCount = if (random.nextInt(10) == 0) 2 else 1
    return SourceBook(
        isbn = if (year >=
            FIRST_ISBN_YEAR
        ) {
            isbn("97888" + random.nextInt(10_000_000).toString().padStart(7, '0'))
        } else {
            null
        },
        title = fakeTitle(random),
        authors = List(authorCount) { "${FIRST_NAMES.random(random)} ${LAST_NAMES.random(random)}" },
        publisher = PUBLISHERS.random(random),
        year = year,
        pages = random.nextInt(80, 640),
        genre = SUBJECTS.random(random),
    )
}

/** Real books every Italian library has: they make the demo catalog look like a real one. */
internal val CLASSICS: List<SourceBook> = listOf(
    "Il Gattopardo" to "Giuseppe Tomasi di Lampedusa",
    "La coscienza di Zeno" to "Italo Svevo",
    "Il fu Mattia Pascal" to "Luigi Pirandello",
    "Uno, nessuno e centomila" to "Luigi Pirandello",
    "Le città invisibili" to "Italo Calvino",
    "Il visconte dimezzato" to "Italo Calvino",
    "Marcovaldo" to "Italo Calvino",
    "La storia" to "Elsa Morante",
    "L'isola di Arturo" to "Elsa Morante",
    "Il giardino dei Finzi-Contini" to "Giorgio Bassani",
    "Il deserto dei Tartari" to "Dino Buzzati",
    "La tregua" to "Primo Levi",
    "Il sistema periodico" to "Primo Levi",
    "Fontamara" to "Ignazio Silone",
    "Gli indifferenti" to "Alberto Moravia",
    "La noia" to "Alberto Moravia",
    "Il partigiano Johnny" to "Beppe Fenoglio",
    "Una questione privata" to "Beppe Fenoglio",
    "Il Novecento" to "Alessandro Baricco",
    "Seta" to "Alessandro Baricco",
    "Va' dove ti porta il cuore" to "Susanna Tamaro",
    "Io non ho paura" to "Niccolò Ammaniti",
    "La solitudine dei numeri primi" to "Paolo Giordano",
    "Il cavaliere inesistente" to "Italo Calvino",
    "Cuore" to "Edmondo De Amicis",
    "Le avventure di Pinocchio" to "Carlo Collodi",
    "I Malavoglia" to "Giovanni Verga",
    "Mastro-don Gesualdo" to "Giovanni Verga",
    "Il piacere" to "Gabriele D'Annunzio",
    "Senilità" to "Italo Svevo",
    "Ossi di seppia" to "Eugenio Montale",
    "Canti" to "Giacomo Leopardi",
    "Il conte di Montecristo" to "Alexandre Dumas",
    "Orgoglio e pregiudizio" to "Jane Austen",
    "Delitto e castigo" to "Fëdor Dostoevskij",
    "Anna Karenina" to "Lev Tolstoj",
    "Madame Bovary" to "Gustave Flaubert",
    "Zanna Bianca" to "Jack London",
    "Il piccolo principe" to "Antoine de Saint-Exupéry",
    "Il vecchio e il mare" to "Ernest Hemingway",
).mapIndexed { index, (title, author) ->
    SourceBook(
        isbn = isbn("97888" + (4_500_000 + index * 137).toString().padStart(7, '0')),
        title = title,
        authors = listOf(author),
        publisher = listOf("Einaudi", "Mondadori", "Feltrinelli", "Garzanti", "Rizzoli", "Adelphi")[index % 6],
        year = 1950 + index * 2,
        pages = 160 + index * 11,
        genre = if (index < 32) "Narrativa italiana" else "Narrativa straniera",
    )
} + KNOWN_BY_ISBN.drop(1) + TITLE_PAGE_WORKS.filterNot { it.title.startsWith("La Divina Commedia") }
