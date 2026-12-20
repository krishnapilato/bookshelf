package it.biblioteca.bookshelf.data

/**
 * What a private person is offered: the library's genres and more, like those always in Italian. Only suggestions, any
 * other word can be written.
 */
val GENRES = listOf(
    "Antropologia", "Archeologia", "Architettura", "Arte", "Astronomia", "Attualità", "Autobiografie", "Avventura",
    "Biografie", "Cinema", "Classici", "Crescita personale", "Cucina", "Design", "Diritto", "Distopia", "Dizionari",
    "Economia", "Educazione", "Fai da te", "Fantascienza", "Fantasy", "Favole", "Filosofia", "Fotografia", "Fumetti",
    "Geografia", "Gialli", "Giardinaggio", "Horror", "Informatica", "Letteratura", "Lingue", "Manga", "Matematica",
    "Medicina", "Mitologia", "Moda", "Musica", "Narrativa", "Natura", "Poesia", "Politica", "Psicologia", "Racconti",
    "Ragazzi", "Religione", "Romanzi rosa", "Romanzi storici", "Saggistica", "Salute", "Scienza", "Scuola",
    "Sociologia", "Sport", "Storia", "Teatro", "Tecnologia", "Thriller", "Tradizioni", "Umorismo", "Viaggi",
)

/** The genres in which [typed] appears, whatever the accents and the case. */
fun genresLike(typed: String): List<String> = searchKey(typed).let { key -> GENRES.filter { key in searchKey(it) } }
