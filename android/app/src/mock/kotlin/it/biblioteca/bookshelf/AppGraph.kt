package it.biblioteca.bookshelf

import android.content.Context
import android.util.Log
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.Choices
import it.biblioteca.bookshelf.data.PairResult
import it.biblioteca.bookshelf.data.Pairing
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.SpaceKind
import it.biblioteca.bookshelf.mock.MockLibrary
import it.biblioteca.bookshelf.mock.MockPersonal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow

/**
 * Mock flavor: everything in memory, and a library phone counts as already paired (a fake librarian association,
 * so there is no QR to read). Never part of a release build.
 */
object AppGraph {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    /** 10.000 books, or 100.000 after `adb shell setprop log.tag.Bookshelf100k DEBUG` (the benchmarks do it). */
    private val size = if (Log.isLoggable("Bookshelf100k", Log.DEBUG)) 100_000 else 10_000
    private val library by lazy { MockLibrary(scope, size) }

    lateinit var choices: Choices
        private set
    private lateinit var mockPersonal: MockPersonal

    val personal: Personal? get() = mockPersonal
    val catalog: Catalog get() = if (isPersonal) mockPersonal.catalog else library
    val proxy: Proxy get() = if (isPersonal) mockPersonal.proxy else library
    private val isPersonal get() = choices.space.value == SpaceKind.Personal

    val pairing: Pairing = object : Pairing {
        override val paired = MutableStateFlow(true)

        override suspend fun pair(qr: String): PairResult {
            paired.value = true
            return PairResult.Paired
        }

        // Until the app is closed: at the next launch it is paired again, or any QR does it.
        override fun forget() {
            paired.value = false
        }
    }

    /** Called once by the activity, before anything is drawn. */
    fun init(context: Context) {
        if (::choices.isInitialized) return
        // The benchmarks go straight to the library: `adb shell setprop log.tag.BookshelfLibrary DEBUG`.
        val usedAs = SpaceKind.Library.takeIf { Log.isLoggable("BookshelfLibrary", Log.DEBUG) }
        choices = Choices(context, usedAs)
        mockPersonal = MockPersonal(context.getSharedPreferences("personal", Context.MODE_PRIVATE), scope)
    }
}
