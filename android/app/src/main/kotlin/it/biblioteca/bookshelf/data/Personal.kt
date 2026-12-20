package it.biblioteca.bookshelf.data

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** A private person. Others only ever see [username]; [email] is optional, theirs alone, to get back in. */
data class Profile(val username: String, val discoverable: Boolean = false, val email: String? = null)

/**
 * Books one person lets another look at, never change. [given] by me to [person], or by [person] to me. [books] null
 * is the whole catalog, with what will be added to it too.
 */
data class Share(val id: Long, val person: String, val given: Boolean, val books: Set<Long>?)

/** Whose books are on screen: catalogs stay separate, and can be looked at all together. */
sealed interface Showing {
    data object Mine : Showing

    data object Everyone : Showing

    data class Of(val person: String) : Showing
}

/** The phone refused to make or use a passkey; [reason] is its own short code for why. */
class PasskeyException(val reason: String, cause: Throwable) : Exception(cause)

/**
 * The personal space: a profile, its books, and the catalogs people open to each other. It never touches a library's.
 * All suspending functions throw on network errors.
 */
interface Personal {
    /** Null until someone creates a profile or gets back into theirs. */
    val profile: StateFlow<Profile?>

    /** Nobody has this name yet. It can still be taken before [create], which then says so. */
    suspend fun isFree(username: String): Boolean

    /** Makes the profile and its passkey on this phone; false when someone took the name in the meantime. */
    suspend fun create(profile: Profile): Boolean

    /** With the passkey this phone already has; false when it has none. */
    suspend fun signIn(): Boolean

    fun signOut()

    /** Changes who finds me and the e-mail; the name goes through [rename]. */
    suspend fun update(profile: Profile)

    /** Same person, books and shares under a new name; false when someone took it in the meantime. */
    suspend fun rename(username: String): Boolean

    val shares: StateFlow<List<Share>>

    /** People who let themselves be found and whose name starts like this; never me. */
    suspend fun find(username: String): List<String>

    /** Opens [books] (null: everything) to [person], replacing what they could see before; false if nobody has that name. */
    suspend fun share(person: String, books: Set<Long>?): Boolean

    /** Either side can end it. */
    suspend fun stop(share: Share)

    val showing: StateFlow<Showing>

    fun show(showing: Showing)

    /** The books of [showing]; [Book.owner] tells whose they are. */
    val catalog: Catalog

    /** My books alone, whatever is on screen: the ones to choose from when sharing. */
    val mine: Catalog

    /** Finds books and writes mine, never anyone else's. */
    val proxy: Proxy

    /** Corrects one of my books; false when another of mine already has that ISBN. */
    suspend fun edit(bookId: Long, data: Candidate): Boolean
}

private val USERNAME = Regex("[a-z]{3,20}")
const val USERNAME_MIN = 3
const val USERNAME_MAX = 20

/** What someone typed, as a username can be written: small plain letters and nothing else. */
fun usernameFrom(typed: String): String = typed.lowercase().filter { it in 'a'..'z' }.take(USERNAME_MAX)

fun isUsername(text: String): Boolean = USERNAME.matches(text)

/** Digits and dots stay: real addresses have them. */
private val EMAIL = Regex("""[a-z0-9._%+-]+@([a-z0-9-]+\.)+[a-z]{2,}""")
private const val EMAIL_MAX = 254

/** What someone typed, as an address is written: small letters, no spaces. */
fun emailFrom(typed: String): String = typed.lowercase().filterNot(Char::isWhitespace).take(EMAIL_MAX)

fun isEmail(text: String): Boolean = EMAIL.matches(text)

/** A catalog made of books that live elsewhere: several together, or part of one. */
class CatalogView(scope: CoroutineScope, worker: CoroutineDispatcher, books: Flow<List<Book>>) :
    MemoryCatalog(worker) {
    init {
        scope.launch(worker) { books.collect { publish(it.map(::Entry)) } }
    }
}
