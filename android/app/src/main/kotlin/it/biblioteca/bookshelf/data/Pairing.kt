package it.biblioteca.bookshelf.data

import kotlinx.coroutines.flow.StateFlow

/** How pairing with the back office went. */
enum class PairResult {
    Paired,

    /** The QR is not one of Bookshelf's (another code in view). */
    NotBookshelf,

    /** Already used, or older than ten minutes: the librarian makes a new one. */
    Expired,

    /** No network or the proxy did not answer: try again. */
    Offline,
}

/**
 * The phone's association with the library. A librarian shows a one-time QR in the back office ("Telefoni");
 * the phone reads it and receives its own token from the proxy. No password, no key typed by anyone.
 */
interface Pairing {
    val paired: StateFlow<Boolean>

    /** Pairs with the [qr] text read by the camera. */
    suspend fun pair(qr: String): PairResult

    /** This phone stops being the library's; getting back in takes a new QR. */
    fun forget()
}
