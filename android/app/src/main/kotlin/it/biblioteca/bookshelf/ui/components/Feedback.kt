package it.biblioteca.bookshelf.ui.components

import android.media.AudioManager
import android.media.ToneGenerator
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback

private const val TAG = "Feedback"
private const val VOLUME = 70
private const val TONE_MS = 150

/**
 * Confirms what happened with a vibration and a short sound, not only on screen: people looking at the book
 * rather than the phone still know the code was read or the book was saved.
 */
class Feedback internal constructor(private val haptics: HapticFeedback) {
    // Some phones have no tone generator available: then only the vibration is used.
    private val tones: ToneGenerator? = try {
        ToneGenerator(AudioManager.STREAM_NOTIFICATION, VOLUME)
    } catch (e: RuntimeException) {
        Log.w(TAG, "No tone generator", e)
        null
    }

    fun success() {
        haptics.performHapticFeedback(HapticFeedbackType.Confirm)
        tones?.startTone(ToneGenerator.TONE_PROP_ACK, TONE_MS)
    }

    fun failure() {
        haptics.performHapticFeedback(HapticFeedbackType.Reject)
        tones?.startTone(ToneGenerator.TONE_PROP_NACK, TONE_MS)
    }

    internal fun release() = tones?.release()
}

@Composable
fun rememberFeedback(): Feedback {
    val haptics = LocalHapticFeedback.current
    val feedback = remember(haptics) { Feedback(haptics) }
    DisposableEffect(feedback) { onDispose { feedback.release() } }
    return feedback
}
