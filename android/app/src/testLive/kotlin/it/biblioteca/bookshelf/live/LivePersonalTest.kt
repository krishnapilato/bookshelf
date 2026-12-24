package it.biblioteca.bookshelf.live

import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Profile
import it.biblioteca.bookshelf.data.Share
import it.biblioteca.bookshelf.data.Showing
import it.biblioteca.bookshelf.data.TYPED_BY_HAND
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Collections
import kotlin.concurrent.thread
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val LONG_MS = 20_000L

private const val SPACE = """{"profile":{"username":"annab","discoverable":true,"email":null},"books":[
{"id":1,"isbn":"9788807900389","title":"Mio","authors":["A"],"publisher":null,"year":null,"pages":null,"genre":null,
"copies":2,"addedAt":"2026-12-20T10:00:00.123456+00:00","owner":null},
{"id":2,"isbn":null,"title":"Suo","authors":[],"publisher":null,"year":1999,"pages":null,"genre":null,"copies":1,
"addedAt":"2026-12-20T10:00:00+00:00","owner":"lucab"}],
"shares":[{"id":7,"person":"lucab","given":false,"books":null}]}"""

/** The personal space and the book sources against a small server on this computer. */
class LivePersonalTest {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val server = ServerSocket(0, 50, InetAddress.getLoopbackAddress())
    private val asked: MutableList<String> = Collections.synchronizedList(mutableListOf())

    /** "METHOD /path" to what it answers; everything else is a 204. */
    private val answers = Collections.synchronizedMap(
        mutableMapOf(
            "POST /passkey" to (200 to """{"challenge":"c"}"""),
            "POST /profile" to (200 to """{"token":"t"}"""),
            "POST /session" to (200 to """{"token":"t"}"""),
            "GET /space" to (200 to SPACE),
        ),
    )

    @Volatile private var stored: String? = null

    @Volatile private var signed: String? = """{"id":"k"}"""

    private val passkeys = object : Passkeys {
        override suspend fun create(options: String) = signed!!

        override suspend fun get(options: String) = signed
    }

    init {
        thread(isDaemon = true) {
            while (!server.isClosed) {
                try {
                    server.accept().use { socket ->
                        val lines = socket.getInputStream().bufferedReader()
                        val whole = lines.readLine().orEmpty().substringBeforeLast(' ')
                        val request = whole.substringBefore('?')
                        var length = 0
                        while (true) {
                            val line = lines.readLine().orEmpty()
                            if (line.isEmpty()) break
                            if (line.startsWith("Content-Length", true)) {
                                length =
                                    line.substringAfter(':').trim().toInt()
                            }
                        }
                        val sent = String(CharArray(length) { lines.read().toChar() })
                        asked += "$request $sent".trim()
                        val (status, body) = answers[whole] ?: answers[request] ?: (204 to "")
                        val bytes = body.toByteArray()
                        val head = "HTTP/1.1 $status X\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
                        socket.getOutputStream().write(head.toByteArray() + bytes)
                    }
                } catch (_: IOException) {
                    // The client went away, or the test is over.
                }
            }
        }
    }

    @After
    fun close() {
        scope.cancel()
        server.close()
    }

    private val address = "http://127.0.0.1:${server.localPort}"

    private fun personal() = LivePersonal(address, passkeys, OpenSources(address, address, address), stored, {
        stored = it
    }, scope, Dispatchers.Default)

    private fun <T> soon(block: suspend () -> T): T = runBlocking { withTimeout(LONG_MS) { block() } }

    @Test
    fun aProfileIsMadeItsBooksAreReadAndItIsStillThereNextTime() {
        val personal = personal()
        assertTrue(soon { personal.create(Profile("annab")) })
        assertEquals(1, soon { personal.catalog.count("").first { it == 1 } })
        assertEquals(listOf(Share(7, "lucab", given = false, books = null)), personal.shares.value)
        assertEquals(Profile("annab", discoverable = true), personal.profile.value)
        assertTrue(""""username":"annab"""" in asked.single { it.startsWith("POST /profile") })

        personal.show(Showing.Of("lucab"))
        assertEquals("lucab", soon { personal.catalog.book(2).first { it != null } }?.owner)
        assertNull(soon { personal.mine.book(2).first() })

        assertEquals("annab", personal().profile.value?.username)
    }

    @Test
    fun aTakenNameAndAMissingPasskeyAreAnswersNotErrors() {
        answers["POST /passkey"] = 409 to """{"error":"taken"}"""
        assertFalse(soon { personal().create(Profile("annab")) })
        answers["POST /passkey"] = 200 to "{}"
        signed = null
        assertFalse(soon { personal().signIn() })
        assertNull(stored)
    }

    @Test
    fun aRefusedTokenSignsOutAndLeavesNoBooksBehind() {
        val personal = personal()
        assertTrue(soon { personal.signIn() })
        soon { personal.catalog.count("").first { it == 1 } }
        answers["GET /space"] = 401 to """{"error":"signed_out"}"""
        personal.refresh()
        soon { personal.profile.first { it == null } }
        assertNull(stored)
        assertEquals(emptyList<Share>(), personal.shares.value)
    }

    @Test
    fun theWholeCatalogIsSharedOnlyWithAnExplicitNull() {
        val personal = personal()
        soon {
            personal.signIn()
            personal.share("lucab", null)
            personal.share("lucab", setOf(1))
        }
        assertEquals(
            listOf("""{"person":"lucab","books":null}""", """{"person":"lucab","books":[1]}"""),
            asked.filter { it.startsWith("PUT /shares") }.map { it.substringAfter("shares ") },
        )
    }

    @Test
    fun aBookSavedStaysSavedEvenIfReadingAgainFails() {
        val personal = personal()
        soon { personal.signIn() }
        soon { personal.catalog.count("").first { it == 1 } }
        answers["GET /space"] = 502 to "{}"
        answers["POST /books"] = 200 to """{"bookId":9,"addedCopy":false}"""
        val candidate = soon {
            answers["GET /search.json"] = 200 to """{"docs":[{"title":" Mio ","author_name":["A"]}]}"""
            answers["GET /books/v1/volumes"] =
                200 to """{"items":[{"volumeInfo":{"title":"Mio","publishedDate":"1980-05","pageCount":0}}]}"""
            personal.proxy.findByIsbn("9788807900389").single()
        }
        assertEquals(listOf("Mio", 1980, null, 2), candidate.run { listOf(title, year, pages, copiesInLibrary) })
        assertEquals(9L, soon { personal.proxy.register(candidate) }.bookId)
    }

    @Test
    fun aCorrectedBookIsSentWholeAndATakenIsbnIsAnAnswer() {
        val personal = personal()
        soon { personal.signIn() }
        val data =
            Candidate(TYPED_BY_HAND, isbn = null, title = "Mio", authors = listOf("A"), publisher = null, year = 1980)
        assertTrue(soon { personal.edit(1, data.copy(genre = "Gialli")) })
        assertEquals(
            """PUT /books/1 {"isbn":null,"title":"Mio","authors":["A"],"publisher":null,"year":1980,"pages":null,"genre":"Gialli"}""",
            asked.single { it.startsWith("PUT /books") },
        )
        answers["PUT /books/1"] = 409 to """{"error":"same_isbn"}"""
        assertFalse(soon { personal.edit(1, data) })
    }

    @Test
    fun oneSourceIsEnoughAndNoneIsAnError() {
        answers["GET /search.json"] = 500 to ""
        answers["GET /books/v1/volumes"] = 200 to """{"items":[{"volumeInfo":{"title":"Uno"}}]}"""
        val sources = OpenSources(address, address, address)
        assertEquals(listOf("Uno"), soon { sources.byText("uno") }.map { it.title })
        answers["GET /books/v1/volumes"] = 429 to ""
        assertTrue(runCatching { soon { sources.byText("uno") } }.exceptionOrNull() is IOException)
    }

    @Test
    fun anOldBookIsAlsoLookedUpByItsTenDigits() {
        answers["GET /opacmobilegw/search.json"] = 200 to """{"briefRecords":[]}"""
        answers["GET /opacmobilegw/search.json?isbn=880781028X"] =
            200 to """{"briefRecords":[{"codiceIdentificativo":"1","isbn":"88-07-81028-X","tipo":"Testo a stampa",
            "titolo":"Vecchio","autorePrincipale":"Levi, Primo","pubblicazione":"Milano : Feltrinelli, 1988",
            "descrizioneFisica":"200 p."}]}"""
        val book = soon { OpenSources(address, address, address).byIsbn("9788807810282") }.single()
        assertEquals("Vecchio" to "9788807810282", book.title to book.isbn)
    }

    @Test
    fun italysCatalogComesFirstAndTheOthersFillItsGaps() {
        fun card(id: Int, year: Int, author: String = "Levi, Primo <1919-1987>") =
            """{"codiceIdentificativo":"$id","isbn":"978-88-07-90038-9","tipo":"Testo a stampa",
            "titolo":"\u00881: \u0089Se questo è un uomo : romanzo / P. Levi","autorePrincipale":"$author",
            "pubblicazione":"Torino : Einaudi, $year"}"""
        answers["GET /opacmobilegw/search.json"] =
            200 to
            """{"briefRecords":[${card(
                1,
                2019,
            )},${card(2, 2016)},${card(3, 1914)},${card(4, 2017, "Primo, Levi")}]}"""
        answers["GET /opacmobilegw/full.json"] =
            200 to card(2, 2016).replace("}", ""","descrizioneFisica":"XII, 300 p. ; 21 cm"}""")
        assertEquals(300, soon { OpenSources(address, address, address).byIsbn("9788807900389") }.single().pages)
        // Nothing was missing, so nobody else was asked.
        assertEquals(listOf("GET /opacmobilegw/search.json", "GET /opacmobilegw/full.json"), asked.toList())

        answers["GET /opacmobilegw/full.json"] = 500 to ""
        answers["GET /search.json"] =
            200 to """{"docs":[{"title":"Altro","first_publish_year":1947,"number_of_pages_median":219}]}"""
        val book = soon { OpenSources(address, address, address).byIsbn("9788807900389") }.single()
        assertEquals(
            listOf("Se questo è un uomo", listOf("Primo Levi"), "Einaudi", 2016, 219),
            book.run { listOf(title, authors, publisher, year, pages) },
        )
    }
}
