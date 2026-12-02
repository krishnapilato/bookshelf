package it.biblioteca.bookshelf.benchmark

import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.Configurator
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Records which code the app runs on its main paths. Android compiles it when the app is installed, so the first
 * launch is already fast. Recorded on the "profile" build (no R8, original names) and never includes fake data.
 */
@RunWith(AndroidJUnit4::class)
class ProfileGenerator {
    @get:Rule
    val rule = BaselineProfileRule()

    @Before
    fun doNotWaitForAStillScreen() {
        Configurator.getInstance().waitForIdleTimeout = 300L
    }

    /** What runs before the books are on screen: also decides how R8 lays out the code in the APK. */
    @Test
    fun startup() = rule.collect(
        packageName = PACKAGE,
        maxIterations = 8,
        includeInStartupProfile = true,
        filterPredicate = ::isRealCode,
    ) {
        library(TEN_THOUSAND)
        pressHome()
        openLibrary()
    }

    @Test
    fun journeys() = rule.collect(packageName = PACKAGE, maxIterations = 8, filterPredicate = ::isRealCode) {
        library(TEN_THOUSAND)
        device.executeShellCommand("pm grant $PACKAGE android.permission.CAMERA")
        pressHome()
        openLibrary()
        flingThroughTheList()
        openLibrary()
        openTheFirstBookAndGoBack()
        search("mulino")
        killProcess()
        openLibrary()
        groupBy("Autore")
    }

    private fun isRealCode(rule: String) = "it/biblioteca/bookshelf/mock/" !in rule
}
