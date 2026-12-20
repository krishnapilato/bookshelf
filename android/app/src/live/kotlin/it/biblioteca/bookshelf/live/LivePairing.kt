package it.biblioteca.bookshelf.live

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import it.biblioteca.bookshelf.data.PairResult
import it.biblioteca.bookshelf.data.Pairing
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException

/** Where this phone talks to, as the back office's QR said, and its own token from the proxy. */
internal data class Connection(val proxy: String, val supabase: String, val key: String, val token: String)

/** The QR shown by the back office ("Telefoni" → "Associa un telefono"). */
@Serializable
private data class PairingQr(val v: Int, val proxy: String, val url: String, val key: String, val code: String)

@Serializable
private data class Paired(val token: String)

/**
 * The stored pairing. It lives in the app's private preferences only (backups are off for the whole app), so
 * uninstalling the app forgets it; the back office can also revoke it at any time.
 */
internal class LivePairing(context: Context) : Pairing {
    private val prefs: SharedPreferences = context.getSharedPreferences("pairing", Context.MODE_PRIVATE)
    private val state = MutableStateFlow(load())

    val connection: StateFlow<Connection?> = state.asStateFlow()
    private val pairedState = MutableStateFlow(state.value != null)
    override val paired: StateFlow<Boolean> = pairedState.asStateFlow()

    private fun load(): Connection? {
        val values = listOf("proxy", "supabase", "key", "token").map { prefs.getString(it, null) ?: return null }
        return Connection(values[0], values[1], values[2], values[3])
    }

    override suspend fun pair(qr: String): PairResult {
        val code = try {
            json.decodeFromString<PairingQr>(qr)
        } catch (_: SerializationException) {
            return PairResult.NotBookshelf
        } catch (_: IllegalArgumentException) {
            return PairResult.NotBookshelf
        }
        val valid = code.v == 1 && listOf(code.proxy, code.url).all { it.startsWith("https://") } &&
            code.key.startsWith("sb_publishable_")
        if (!valid) return PairResult.NotBookshelf
        val response = try {
            http("POST", "${code.proxy.trimEnd('/')}/v1/pair", body = """{"code":${json.encodeToString(code.code)}}""")
        } catch (_: IOException) {
            return PairResult.Offline
        }
        if (response.status == 403 || response.status == 400) return PairResult.Expired
        if (!response.ok) return PairResult.Offline
        val token = try {
            decode<Paired>(response.body).token
        } catch (_: IOException) {
            return PairResult.Offline
        }
        val connection = Connection(code.proxy.trimEnd('/'), code.url.trimEnd('/'), code.key, token)
        prefs.edit {
            putString("proxy", connection.proxy)
            putString("supabase", connection.supabase)
            putString("key", connection.key)
            putString("token", connection.token)
        }
        state.value = connection
        pairedState.value = true
        return PairResult.Paired
    }

    /**
     * Asked in the settings, or the proxy no longer knows this phone (revoked in the back office).
     * shortcut: the back office still lists a phone that left by itself, until someone revokes it there.
     */
    override fun forget() {
        prefs.edit { clear() }
        state.value = null
        pairedState.value = false
    }
}
