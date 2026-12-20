package it.biblioteca.bookshelf.live

import android.app.Activity
import android.app.Application
import android.os.Bundle
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.GetPublicKeyCredentialDomException
import it.biblioteca.bookshelf.data.PasskeyException
import java.lang.ref.WeakReference
import kotlin.coroutines.cancellation.CancellationException

/** The phone's passkeys. Both take the server's options and return the signed answer, as WebAuthn's JSON. */
internal interface Passkeys {
    suspend fun create(options: String): String

    /** Null when this phone has none for Bookshelf. */
    suspend fun get(options: String): String?
}

/**
 * Android's own passkey sheet, opened over the activity on screen. Closing it just ends the request, like any
 * cancelled coroutine; a phone that cannot use passkeys throws [PasskeyException].
 */
internal class AndroidPasskeys(application: Application) : Passkeys {
    private val manager = CredentialManager.create(application)
    private var onScreen = WeakReference<Activity>(null)

    init {
        application.registerActivityLifecycleCallbacks(
            object : Application.ActivityLifecycleCallbacks {
                override fun onActivityResumed(activity: Activity) {
                    onScreen = WeakReference(activity)
                }

                override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit

                override fun onActivityStarted(activity: Activity) = Unit

                override fun onActivityPaused(activity: Activity) = Unit

                override fun onActivityStopped(activity: Activity) = Unit

                override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

                override fun onActivityDestroyed(activity: Activity) = Unit
            },
        )
    }

    /** Types are long names such as "androidx.credentials.TYPE_SECURITY_ERROR": the end says it all. */
    private fun refused(type: String, cause: Exception) = PasskeyException(type.substringAfterLast("TYPE_"), cause)

    private fun activity() = onScreen.get() ?: throw CancellationException("no activity on screen")

    override suspend fun create(options: String): String = try {
        val response = manager.createCredential(activity(), CreatePublicKeyCredentialRequest(options))
        (response as CreatePublicKeyCredentialResponse).registrationResponseJson
    } catch (_: CreateCredentialCancellationException) {
        throw CancellationException("closed by the person")
    } catch (e: CreateCredentialException) {
        throw refused((e as? CreatePublicKeyCredentialDomException)?.domError?.type ?: e.type, e)
    }

    override suspend fun get(options: String): String? = try {
        val request = GetCredentialRequest(listOf(GetPublicKeyCredentialOption(options)))
        (manager.getCredential(activity(), request).credential as PublicKeyCredential).authenticationResponseJson
    } catch (_: NoCredentialException) {
        null
    } catch (_: GetCredentialCancellationException) {
        throw CancellationException("closed by the person")
    } catch (e: GetCredentialException) {
        throw refused((e as? GetPublicKeyCredentialDomException)?.domError?.type ?: e.type, e)
    }
}
