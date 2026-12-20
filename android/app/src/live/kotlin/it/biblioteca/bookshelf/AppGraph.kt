package it.biblioteca.bookshelf

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import androidx.core.content.edit
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.Choices
import it.biblioteca.bookshelf.data.Pairing
import it.biblioteca.bookshelf.data.Personal
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.SpaceKind
import it.biblioteca.bookshelf.live.AndroidPasskeys
import it.biblioteca.bookshelf.live.LiveCatalog
import it.biblioteca.bookshelf.live.LivePairing
import it.biblioteca.bookshelf.live.LivePersonal
import it.biblioteca.bookshelf.live.LiveProxy
import it.biblioteca.bookshelf.live.OpenSources
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/** The personal space has one server for everyone; what each person sees, their own token decides. */
private const val PERSONAL_SERVER = "https://pstqftytewjxjzcdxpfg.supabase.co/functions/v1/personal"

/**
 * Live flavor: the real catalog on Supabase and the Go proxy, reached with what the back office's QR said.
 * Nothing about the library is written into the app: no address, no key.
 */
object AppGraph {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private lateinit var livePairing: LivePairing
    private lateinit var liveProxy: LiveProxy
    private lateinit var liveCatalog: LiveCatalog

    val pairing: Pairing get() = livePairing
    val catalog: Catalog get() = if (isPersonal) livePersonal.catalog else liveCatalog
    val proxy: Proxy get() = if (isPersonal) livePersonal.proxy else liveProxy
    private val isPersonal get() = choices.space.value == SpaceKind.Personal

    lateinit var choices: Choices
        private set

    private lateinit var livePersonal: LivePersonal
    val personal: Personal? get() = livePersonal

    /** Called once by the activity, before anything is drawn. */
    fun init(context: Context) {
        if (::livePairing.isInitialized) return
        livePairing = LivePairing(context.applicationContext)
        choices = Choices(context, usedAs = SpaceKind.Library.takeIf { livePairing.paired.value })
        liveProxy = LiveProxy(livePairing)
        liveCatalog = LiveCatalog(livePairing.connection, livePairing::forget, scope, Dispatchers.Default)
        val saved = context.getSharedPreferences("personal", Context.MODE_PRIVATE)
        livePersonal = LivePersonal(
            PERSONAL_SERVER,
            AndroidPasskeys(context.applicationContext as Application),
            OpenSources(),
            stored = saved.getString("session", null),
            store = { saved.edit { putString("session", it) } },
            scope,
            Dispatchers.Default,
        )
        // The network is back: no need to wait for the next attempt.
        context.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) = catalog.refresh()
            },
        )
    }
}
