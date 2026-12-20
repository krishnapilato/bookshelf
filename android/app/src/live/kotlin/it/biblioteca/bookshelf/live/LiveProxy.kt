package it.biblioteca.bookshelf.live

import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.Registration
import java.io.IOException
import kotlinx.serialization.Serializable

/** A candidate as the Go proxy sends it (see proxy/sources.go). */
@Serializable
private data class ProxyCandidate(
    val key: String,
    val isbn: String? = null,
    val title: String,
    val authors: List<String> = emptyList(),
    val publisher: String? = null,
    val year: Int? = null,
    val pages: Int? = null,
    val subjects: List<String> = emptyList(),
    val copiesInLibrary: Int = 0,
    val sources: List<String> = emptyList(),
    val agree: Boolean = false,
)

@Serializable
private data class Candidates(val candidates: List<ProxyCandidate>)

@Serializable
private data class ProxyRegistration(val bookId: Long, val addedCopy: Boolean)

/**
 * The Go proxy over HTTPS, with this phone's token. The candidates it returns are kept until registration, so
 * what is written is exactly what the sources said (the proxy cleans it again anyway).
 */
internal class LiveProxy(private val pairing: LivePairing) : Proxy {
    private val seen = java.util.concurrent.ConcurrentHashMap<String, ProxyCandidate>()

    private suspend fun call(method: String, path: String, body: String? = null): HttpResponse {
        val connection = pairing.connection.value ?: throw IOException("telefono non associato")
        val response =
            http(method, connection.proxy + path, mapOf("Authorization" to "Bearer ${connection.token}"), body)
        if (response.status == 401) pairing.forget()
        if (!response.ok) throw HttpException(response.status, response.body)
        return response
    }

    private fun remember(list: List<ProxyCandidate>): List<Candidate> = list.map { candidate ->
        seen[candidate.key] = candidate
        Candidate(
            key = candidate.key,
            isbn = candidate.isbn,
            title = candidate.title,
            authors = candidate.authors,
            publisher = candidate.publisher,
            year = candidate.year,
            copiesInLibrary = candidate.copiesInLibrary,
        )
    }

    /** The proxy's front door: it only says it is alive. */
    override suspend fun ping() {
        call("GET", "/")
    }

    override suspend fun findByIsbn(isbn: String): List<Candidate> =
        remember(decode<Candidates>(call("GET", "/v1/isbn/$isbn").body).candidates)

    override suspend fun findByText(text: String): List<Candidate> {
        val body = """{"text":${json.encodeToString(text)}}"""
        return remember(decode<Candidates>(call("POST", "/v1/text", body).body).candidates)
    }

    override suspend fun register(candidate: Candidate): Registration {
        val original = seen[candidate.key] ?: ProxyCandidate(
            key = candidate.key,
            isbn = candidate.isbn,
            title = candidate.title,
            authors = candidate.authors,
            publisher = candidate.publisher,
            year = candidate.year,
            pages = candidate.pages,
        )
        val saved = decode<ProxyRegistration>(
            call("POST", "/v1/books", json.encodeToString(ProxyCandidate.serializer(), original)).body,
        )
        return Registration(saved.bookId, saved.addedCopy)
    }

    override suspend fun undo(registration: Registration) {
        call("POST", "/v1/books/${registration.bookId}/undo", """{"addedCopy":${registration.addedCopy}}""")
    }

    override suspend fun remove(bookId: Long) {
        call("DELETE", "/v1/books/$bookId")
    }
}
