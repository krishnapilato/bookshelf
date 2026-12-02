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
import it.biblioteca.bookshelf.ui.BookshelfApp
import it.biblioteca.bookshelf.ui.theme.BookshelfTheme

/** The splash stays until the Bookshelf mark has drawn itself (see `drawable/splash_icon.xml`). */
private const val SPLASH_ICON_MS = 1_000L

/** Then it opens onto the library with a slow, soft fade: the mark grows a touch and dissolves, the paper after it. */
private const val SPLASH_MARK_EXIT_MS = 650L
private const val SPLASH_EXIT_MS = 900L
private const val SPLASH_PAPER_DELAY_MS = 120L
private const val SPLASH_ICON_GROWTH = 1.12f

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Light theme only: dark system-bar icons over the app's own background.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        AppGraph.init(applicationContext)
        setContent {
            BookshelfTheme {
                BookshelfApp()
            }
        }
        // Only on a real launch: coming back from the background or rotating shows no splash at all.
        if (savedInstanceState == null) holdSplashUntilIconDrawn()
        splashScreen.setOnExitAnimationListener(::openOntoLibrary)
    }

    /**
     * The library is ready in well under a second, so the system would cut the icon animation short. The first
     * frame waits until it is complete; with animations turned off in the system settings, nothing waits.
     */
    private fun holdSplashUntilIconDrawn() {
        if (!ValueAnimator.areAnimatorsEnabled()) return
        val start = SystemClock.uptimeMillis()
        val content = findViewById<View>(android.R.id.content)
        content.viewTreeObserver.addOnPreDrawListener(
            object : ViewTreeObserver.OnPreDrawListener {
                override fun onPreDraw(): Boolean {
                    val done = SystemClock.uptimeMillis() - start >= SPLASH_ICON_MS
                    if (done) content.viewTreeObserver.removeOnPreDrawListener(this)
                    return done
                }
            },
        )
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
