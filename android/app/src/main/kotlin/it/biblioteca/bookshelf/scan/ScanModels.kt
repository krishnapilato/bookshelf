package it.biblioteca.bookshelf.scan

import android.content.Context
import com.google.android.gms.common.api.OptionalModuleApi
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.tasks.Task
import java.util.concurrent.ConcurrentHashMap
import kotlin.coroutines.resume
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine

private const val RETRY_MS = 1_500L

/**
 * The reading models (barcodes, Latin text) come from Google Play services, not from the APK: about 18 MB less
 * to download. A Play Store install fetches them with the app (see the manifest); installed by hand, or with no
 * network at the time, they can still be missing, and until they arrive a reader finds nothing at all.
 *
 * Returns once every reader in [apis] can work. If one is missing it asks Play services for it once, calls
 * [onMissing] so the camera can say what it is waiting for, and keeps checking (the network may come back).
 */
suspend fun awaitScanModels(context: Context, vararg apis: OptionalModuleApi, onMissing: () -> Unit) {
    // Once there, a model stays: no need to ask Play services again at every scan.
    val names = apis.map { it.javaClass.name }
    if (ready.containsAll(names)) return
    val client = ModuleInstall.getClient(context)
    var asked = false
    while (client.areModulesAvailable(*apis).awaitOrNull()?.areModulesAvailable() != true) {
        if (!asked) {
            onMissing()
            val request = ModuleInstallRequest.newBuilder().apply { apis.forEach { addApi(it) } }.build()
            asked = client.installModules(request).awaitOrNull() != null
        }
        delay(RETRY_MS)
    }
    ready.addAll(names)
}

/** The readers whose models are known to be on the phone. */
private val ready: MutableSet<String> = ConcurrentHashMap.newKeySet()

/** The task's result, or null if it failed or was cancelled: here a failure only means "try again later". */
internal suspend fun <T : Any> Task<T>.awaitOrNull(): T? = suspendCancellableCoroutine { continuation ->
    addOnCompleteListener { task -> continuation.resume(if (task.isSuccessful) task.result else null) }
}
