package it.biblioteca.bookshelf.benchmark

import androidx.benchmark.macro.BaselineProfileMode
import androidx.benchmark.macro.CompilationMode
import androidx.benchmark.macro.ExperimentalMetricApi
import androidx.benchmark.macro.FrameTimingMetric
import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.benchmark.macro.MemoryUsageMetric
import androidx.benchmark.macro.Metric
import androidx.benchmark.macro.StartupMode
import androidx.benchmark.macro.StartupTimingMetric
import androidx.benchmark.macro.TraceSectionMetric
import androidx.benchmark.macro.junit4.MacrobenchmarkRule
import androidx.test.uiautomator.Configurator
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

/**
 * Starting, scrolling and searching, in about five minutes: with 10.000 and 100.000 books, without any ahead-of-time compilation (a fresh install without the
 * Baseline Profile) and with it: the difference is what the profile is worth.
 */
@OptIn(ExperimentalMetricApi::class)
@RunWith(Parameterized::class)
class LibraryBenchmark(private val books: Int, private val profile: Boolean) {
    @get:Rule
    val rule = MacrobenchmarkRule()

    /** The halo of the scan button never rests: without this every lookup waits ten seconds for a still screen. */
    @Before
    fun doNotWaitForAStillScreen() {
        Configurator.getInstance().waitForIdleTimeout = IDLE_MS
    }

    private fun measure(
        metrics: List<Metric>,
        animations: Boolean,
        startup: StartupMode? = null,
        setup: MacrobenchmarkScope.() -> Unit = {},
        journey: MacrobenchmarkScope.() -> Unit,
    ) = rule.measureRepeated(
        packageName = PACKAGE,
        metrics = metrics,
        compilationMode = if (profile) {
            CompilationMode.Partial(BaselineProfileMode.Require)
        } else {
            CompilationMode.None()
        },
        startupMode = startup,
        iterations = if (startup != null) START_ITERATIONS else ITERATIONS,
        setupBlock = {
            library(books)
            animations(animations)
            setup()
        },
        measureBlock = journey,
    )

    /** From the tap on the icon to the books on screen. */
    @Test
    fun start() = measure(
        listOf(StartupTimingMetric(), MemoryUsageMetric(MemoryUsageMetric.Mode.Max)),
        animations = false,
        startup = StartupMode.COLD,
    ) {
        pressHome()
        openLibrary()
    }

    @Test
    fun scroll() = measure(listOf(FrameTimingMetric()), animations = true, setup = ::relaunch) {
        flingThroughTheList()
    }

    @Test
    fun search() = measure(
        listOf(FrameTimingMetric(), TraceSectionMetric("Bookshelf.select", TraceSectionMetric.Mode.Max)),
        animations = true,
        setup = ::relaunch,
    ) {
        search("mulino")
    }

    /** A fresh process each time, so what the last iteration warmed up does not count. */
    private fun relaunch(scope: MacrobenchmarkScope) = with(scope) {
        killProcess()
        pressHome()
        openLibrary()
    }

    companion object {
        private const val START_ITERATIONS = 5
        private const val ITERATIONS = 3
        private const val IDLE_MS = 300L

        @JvmStatic
        @Parameterized.Parameters(name = "{0},profile={1}")
        fun parameters(): List<Array<Any>> = listOf(TEN_THOUSAND, HUNDRED_THOUSAND).flatMap { books ->
            listOf(false, true).map { profile -> arrayOf(books, profile) }
        }
    }
}
