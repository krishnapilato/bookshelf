package it.biblioteca.bookshelf

import android.animation.ValueAnimator
import android.graphics.Color
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.view.ViewTreeObserver
import android.view.animation.PathInterpolator
import android.window.SplashScreenView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalConfiguration
import androidx.lifecycle.lifecycleScope
import it.biblioteca.bookshelf.data.SpaceKind
import it.biblioteca.bookshelf.scan.ScanWarmup
import it.biblioteca.bookshelf.ui.BookshelfApp
import it.biblioteca.bookshelf.ui.components.RepaintHost
import it.biblioteca.bookshelf.ui.theme.BookshelfTheme
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** The splash stays at least until the Bookshelf mark has drawn itself (see `drawable/splash_icon.xml`)... */
private const val SPLASH_ICON_MS = 1_000L

/** ...and until the catalog has its books and the proxy answers, never longer: offline, the library says why. */
private const val SPLASH_MAX_MS = 8_000L

/** Between two knocks on a proxy that does not answer yet. */
private const val PING_RETRY_MS = 500L

/** Then it opens onto the library with a slow, soft fade: the mark grows a touch and dissolves, the paper after it. */
private const val SPLASH_MARK_EXIT_MS = 650L
private const val SPLASH_EXIT_MS = 900L
private const val SPLASH_PAPER_DELAY_MS = 120L
private const val SPLASH_ICON_GROWTH = 1.12f

class MainActivity : ComponentActivity() {
    /** The catalog has answered and so has the proxy (or the wait ran out): the library can show. */
    @Volatile private var libraryReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        drawBehindBars()
        super.onCreate(savedInstanceState)
        AppGraph.init(applicationContext)
        // The camera and the barcode model get ready in the background, so scanning starts at once.
        ScanWarmup.start(applicationContext, lifecycleScope)
        setContent {
            // Theme and language change in place (see the manifest): the screens redraw themselves, the window does it
            // here. After every change, not only of theme, and not in onConfigurationChanged: enableEdgeToEdge goes back
            // by itself to the style of the launch, right after it.
            DisposableEffect(LocalConfiguration.current) {
                drawBehindBars()
                window.setBackgroundDrawableResource(R.color.background)
                onDispose {}
            }
            BookshelfTheme {
                RepaintHost { repaint -> BookshelfApp(repaint = repaint) }
            }
        }
        // Only on a real launch: coming back from the background or rotating shows no splash at all.
        if (savedInstanceState == null) holdSplashUntilLibraryReady()
        splashScreen.setOnExitAnimationListener(::openOntoLibrary)
    }

    /** The app's own background behind the system bars, with icons that can be read on it. */
    private fun drawBehindBars() {
        val bars = if (resources.configuration.isNightModeActive) {
            SystemBarStyle.dark(Color.TRANSPARENT)
        } else {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        }
        enableEdgeToEdge(bars, bars)
    }

    /**
     * The splash is the loading screen: the first frame (and with it the end of the splash) waits until the
     * catalog has its books and the proxy answers, and in any case until the icon animation is complete, so it is
     * never cut short. With animations turned off in the system settings only the data are waited for.
     */
    private fun holdSplashUntilLibraryReady() {
        val start = SystemClock.uptimeMillis()
        val iconMs = if (ValueAnimator.areAnimatorsEnabled()) SPLASH_ICON_MS else 0L
        val content = findViewById<View>(android.R.id.content)
        lifecycleScope.launch {
            withTimeoutOrNull(SPLASH_MAX_MS) { waitForLibrary() }
            libraryReady = true
            // A frame refused by the listener is retried at once, but one that was never asked for is not.
            content.invalidate()
        }
        content.viewTreeObserver.addOnPreDrawListener(
            object : ViewTreeObserver.OnPreDrawListener {
                override fun onPreDraw(): Boolean {
                    val done = libraryReady && SystemClock.uptimeMillis() - start >= iconMs
                    if (done) content.viewTreeObserver.removeOnPreDrawListener(this)
                    return done
                }
            },
        )
    }

    /** The pages before the books need nothing. Otherwise the first read of the catalog and the proxy. */
    private suspend fun waitForLibrary() {
        val ready = when (AppGraph.choices.space.value) {
            SpaceKind.Library -> AppGraph.pairing.paired.value
            SpaceKind.Personal -> AppGraph.personal?.profile?.value != null
            null -> false
        }
        if (!ready) return
        coroutineScope {
            launch {
                // The books arrived, or the read failed and the library will say so itself.
                merge(AppGraph.catalog.count("").map { }, AppGraph.catalog.failed.filter { it }.map { }).first()
            }
            launch {
                while (true) {
                    try {
                        AppGraph.proxy.ping()
                        break
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        delay(PING_RETRY_MS)
                    }
                }
            }
        }
    }

    private fun openOntoLibrary(splash: SplashScreenView) {
        val icon = splash.iconView
        if (icon == null || !ValueAnimator.areAnimatorsEnabled()) {
            splash.remove()
            return
        }
        // Material "standard" easing: starts and ends gently, nothing snaps.
        val soft = PathInterpolator(0.4f, 0f, 0.2f, 1f)
        // The mark goes first and a little faster; the paper follows, so the library shows through gradually.
        icon.animate()
            .scaleX(SPLASH_ICON_GROWTH)
            .scaleY(SPLASH_ICON_GROWTH)
            .alpha(0f)
            .setDuration(SPLASH_MARK_EXIT_MS)
            .setInterpolator(soft)
            .start()
        splash.animate()
            .alpha(0f)
            .setStartDelay(SPLASH_PAPER_DELAY_MS)
            .setDuration(SPLASH_EXIT_MS)
            .setInterpolator(soft)
            .withEndAction(splash::remove)
            .start()
    }
}
