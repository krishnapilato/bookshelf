package it.biblioteca.bookshelf.live

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

private const val TIMEOUT_MS = 10_000
private const val MAX_RESPONSE_BYTES = 8 shl 20

/**
 * What every response parser in the live build uses: unknown fields are fine (the servers may add some), and an
 * unexpected null where the app has a default (an empty author list) takes the default instead of failing.
 */
internal val json = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
}

/** An HTTP answer: the status, the body and the headers the app reads. */
internal class HttpResponse(val status: Int, val body: String, val headers: Map<String, String>) {
    val ok get() = status in 200..299
}

/**
 * The JSON of an answer. Anything else (the sign-in page of a public Wi-Fi, a truncated answer) counts as a network
 * error, like no answer at all.
 */
internal inline fun <reified T> decode(body: String): T = try {
    json.decodeFromString<T>(body)
} catch (e: SerializationException) {
    throw IOException("unexpected answer", e)
}

/** A server answered with an error status; [status] tells the screens what to say. */
internal class HttpException(val status: Int, val body: String) : IOException("HTTP $status")

/**
 * A plain HTTPS call on the IO dispatcher, with the platform's own client: no extra library for a handful of
 * small JSON requests. Throws [IOException] on network errors.
 */
internal suspend fun http(
    method: String,
    url: String,
    headers: Map<String, String> = emptyMap(),
    body: String? = null,
): HttpResponse = withContext(Dispatchers.IO) {
    val connection = URL(url).openConnection() as HttpURLConnection
    try {
        connection.requestMethod = method
        connection.connectTimeout = TIMEOUT_MS
        connection.readTimeout = TIMEOUT_MS
        connection.setRequestProperty("Accept", "application/json")
        headers.forEach(connection::setRequestProperty)
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toByteArray()) }
        }
        val status = connection.responseCode
        val stream = if (status >=
            HttpURLConnection.HTTP_BAD_REQUEST
        ) {
            connection.errorStream
        } else {
            connection.inputStream
        }
        // Mai più di qualche MB: una risposta enorme è un errore, non un catalogo.
        val text = stream?.use { input ->
            val buffer = java.io.ByteArrayOutputStream()
            val chunk = ByteArray(DEFAULT_BUFFER_SIZE)
            while (buffer.size() < MAX_RESPONSE_BYTES) {
                val read = input.read(chunk)
                if (read < 0) break
                buffer.write(chunk, 0, read)
            }
            buffer.toString(Charsets.UTF_8.name())
        }.orEmpty()
        val names = connection.headerFields.keys.filterNotNull()
        HttpResponse(status, text, names.associate { it.lowercase() to connection.getHeaderField(it) })
    } finally {
        connection.disconnect()
    }
}
