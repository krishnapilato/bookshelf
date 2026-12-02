package it.biblioteca.bookshelf.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import it.biblioteca.bookshelf.mock.MockLibrary
import it.biblioteca.bookshelf.ui.theme.BookshelfTheme
import java.time.Duration
import java.time.LocalDate
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.After
import org.junit.Rule
import org.junit.rules.ExternalResource
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.GraphicsMode

/** The app's real screens over a small fake library, on the computer, drawn by Android's own graphics code. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
abstract class UiTest {
    /**
     * Compose's main dispatcher lives as long as the process: a frame it still waits for when a test ends would
     * never come, and the next test would hang. So the main thread is drained after everything is torn down.
     */
    @get:Rule(order = 0)
    val drainMainThread = object : ExternalResource() {
        override fun after() = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1))
    }

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)

    protected val library =
        MockLibrary(
            scope,
            size = 60,
            latencyMs = 0,
            completeAfterMs = 0,
            today = TODAY,
            worker = Dispatchers.Unconfined,
        )

    @After
    fun stopLibrary() = scope.cancel()

    protected fun show(fontScale: Float = 1f, content: @Composable () -> Unit) {
        compose.setContent {
            BookshelfTheme {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, fontScale)) {
                    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) { content() }
                }
            }
        }
        compose.waitForIdle()
    }

    /** Compares with (or, when recording, replaces) `src/testMock/screenshots/<name>.png`. */
    protected fun screenshot(name: String) {
        compose.mainClock.advanceTimeBy(SETTLE_MS)
        compose.waitForIdle()
        capture(name).captureRoboImage("src/testMock/screenshots/$name.png", OPTIONS)
    }

    /**
     * What is on screen. Now and then the renderer hands over a window it has not drawn yet (one flat color): that
     * is not the app, so it is asked again. A screen that stays empty still fails.
     */
    @OptIn(ExperimentalRoborazziApi::class)
    private fun capture(name: String): Bitmap {
        val file = "build/tmp/screenshots/$name.png"
        repeat(MAX_CAPTURES) {
            compose.onRoot().captureRoboImage(file, RoborazziOptions(taskType = RoborazziTaskType.Record))
            val picture = checkNotNull(BitmapFactory.decodeFile(file)) { "$file cannot be read" }
            if (!picture.isBlank()) return picture
            compose.runOnUiThread { compose.activity.window.decorView.invalidate() }
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(SETTLE_MS))
        }
        error("$name is blank")
    }

    private fun Bitmap.isBlank(): Boolean {
        val pixels = IntArray(width * height)
        getPixels(pixels, 0, width, 0, 0, width, height)
        return pixels.all { it == pixels[0] }
    }

    private companion object {
        const val SETTLE_MS = 1_000L
        const val MAX_CAPTURES = 5

        val TODAY: LocalDate = LocalDate.of(2026, 11, 29)

        val OPTIONS = RoborazziOptions(
            recordOptions = RoborazziOptions.RecordOptions(
                resizeScale = 0.5,
                pixelBitConfig = RoborazziOptions.PixelBitConfig.Argb8888,
            ),
        )
    }
}
