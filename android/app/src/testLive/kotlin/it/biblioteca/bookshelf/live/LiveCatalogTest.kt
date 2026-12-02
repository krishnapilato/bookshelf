package it.biblioteca.bookshelf.live

import java.net.InetAddress
import java.net.ServerSocket
import java.util.Collections
import kotlin.concurrent.thread
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val SIGN_IN_PAGE = "<html><body>Wi-Fi ospiti</body></html>"
private const val LONG_MS = 20_000L

/** Less than the pause before the next attempt: only [LiveCatalog.refresh] can be this quick. */
private const val QUICK_MS = 3_000L

/** The real catalog against a small server on this computer, when the network does not behave. */
class LiveCatalogTest {
    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val before = Thread.getDefaultUncaughtExceptionHandler()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @Volatile private var answer: (String) -> String = ::books
    private val server = ServerSocket(0, 50, InetAddress.getLoopbackAddress())

    @Volatile private var forgotten = false

    init {
        Thread.setDefaultUncaughtExceptionHandler { _, e -> uncaught += e }
        thread(isDaemon = true) {
            while (!server.isClosed) {
                try {
                    server.accept().use { socket ->
                        val lines = socket.getInputStream().bufferedReader()
                        val path = lines.readLine().orEmpty()
                        var length = 0
                        while (true) {
                            val line = lines.readLine().orEmpty()
                            if (line.isEmpty()) break
                            if (line.startsWith("Content-Length", true)) {
                                length =
                                    line.substringAfter(':').trim().toInt()
                            }
                        }
                        repeat(length) { lines.read() }
                        val body = answer(path).toByteArray()
                        val head = "HTTP/1.1 200 OK\r\nContent-Length: ${body.size}\r\n" +
                            "Content-Range: 0-0/1\r\nConnection: close\r\n\r\n"
                        socket.getOutputStream().write(head.toByteArray() + body)
                    }
                } catch (_: java.io.IOException) {
                    // The client went away, or the test is over.
                }
            }
        }
    }

    @After
    fun close() {
        scope.cancel()
        server.close()
        Thread.setDefaultUncaughtExceptionHandler(before)
        assertEquals(emptyList<Throwable>(), uncaught)
    }

    private fun books(path: String) = when {
        "device_active" in path -> "true"

        "select=updated_at" in path -> """[{"updated_at":"2026-11-20T10:00:00+00:00"}]"""

        else ->
            """[{"id":1,"title":"Il Gattopardo","status":"ready","added_at":"2026-11-20T23:30:00.123456+00:00"}]"""
    }

    private fun catalog() = LiveCatalog(
        MutableStateFlow(Connection("", "http://127.0.0.1:${server.localPort}", "k", "t")),
        { forgotten = true },
        scope,
        Dispatchers.Default,
    )

    private fun <T> within(millis: Long, block: suspend () -> T): T = runBlocking { withTimeout(millis) { block() } }

    @Test
    fun readsTheBooksAndTheirDayInItaly() {
        val book = within(LONG_MS) { catalog().book(1).first() }!!
        assertEquals("Il Gattopardo", book.title)
        assertEquals("2026-11-21", book.addedOn.toString())
    }

    @Test
    fun anUnexpectedAnswerIsAFailureAndTheNextAttemptIsImmediateOnRequest() {
        answer = { SIGN_IN_PAGE }
        val catalog = catalog()
        val watching = scope.launchCount(catalog)
        within(LONG_MS) { catalog.failed.first { it } }
        assertFalse(forgotten)

        answer = ::books
        catalog.refresh()
        assertEquals(1, within(QUICK_MS) { catalog.count("").first() })
        assertFalse(catalog.failed.value)
        watching.cancel()
    }

    @Test
    fun itTriesAgainByItself() {
        answer = { SIGN_IN_PAGE }
        val catalog = catalog()
        val watching = scope.launchCount(catalog)
        within(LONG_MS) { catalog.failed.first { it } }
        answer = ::books
        assertEquals(1, within(LONG_MS) { catalog.count("").first() })
        watching.cancel()
    }

    @Test
    fun aRevokedPhoneIsForgotten() {
        answer = { "false" }
        val watching = scope.launchCount(catalog())
        val end = System.currentTimeMillis() + LONG_MS
        while (!forgotten && System.currentTimeMillis() < end) Thread.sleep(20)
        assertTrue(forgotten)
        watching.cancel()
    }

    /** Someone is looking at the list. */
    private fun CoroutineScope.launchCount(catalog: LiveCatalog) = launch { catalog.count("").collect {} }
}
