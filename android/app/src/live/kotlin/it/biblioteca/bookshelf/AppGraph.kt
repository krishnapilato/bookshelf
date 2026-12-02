package it.biblioteca.bookshelf

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.DemoReadings
import it.biblioteca.bookshelf.data.Pairing
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.live.LiveCatalog
import it.biblioteca.bookshelf.live.LiveDemo
import it.biblioteca.bookshelf.live.LivePairing
import it.biblioteca.bookshelf.live.LiveProxy
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/**
 * Live flavor: the real catalog on Supabase and the Go proxy, reached with what the back office's QR said.
 * Nothing about the library is written into the app: no address, no key.
 */
object AppGraph {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private lateinit var livePairing: LivePairing
    private lateinit var liveProxy: LiveProxy
    private lateinit var liveCatalog: LiveCatalog
    private lateinit var liveDemo: LiveDemo

    val pairing: Pairing get() = livePairing
    val catalog: Catalog get() = liveCatalog
    val proxy: Proxy get() = liveProxy

    /** "Simula lettura" with a real book picked at random by the proxy: there may be no book at hand. */
    val demo: DemoReadings? get() = liveDemo

    /** Called once by the activity, before anything is drawn. */
    fun init(context: Context) {
        if (::livePairing.isInitialized) return
        livePairing = LivePairing(context.applicationContext)
        liveProxy = LiveProxy(livePairing)
        liveCatalog = LiveCatalog(livePairing.connection, livePairing::forget, scope, Dispatchers.Default)
        // The network is back: no need to wait for the next attempt.
        context.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) = liveCatalog.refresh()
            },
        )
        liveDemo = LiveDemo(liveProxy, scope)
    }
}
