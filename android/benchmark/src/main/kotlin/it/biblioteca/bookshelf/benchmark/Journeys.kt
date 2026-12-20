package it.biblioteca.bookshelf.benchmark

import android.os.SystemClock
import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.test.uiautomator.By
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import java.util.regex.Pattern

const val PACKAGE = "it.biblioteca.bookshelf.mock"
const val TEN_THOUSAND = 10_000
const val HUNDRED_THOUSAND = 100_000

private const val FLING_STEPS = 8
private const val WAIT_MS = 15_000L

/** The halo of the scan button never rests, so waiting for a still screen has to end by itself. */
private const val SETTLE_MS = 1_000L
private val BOOK_YEAR: Pattern = Pattern.compile("(19|20)\\d\\d")

/** How many fake books the next launch has (read by the mock `AppGraph`). */
fun MacrobenchmarkScope.library(books: Int) {
    val level = if (books == HUNDRED_THOUSAND) "DEBUG" else "INFO"
    device.executeShellCommand("setprop log.tag.Bookshelf100k $level")
    // Straight to the library: the first page, which asks how Bookshelf is used, is not what is measured.
    device.executeShellCommand("setprop log.tag.BookshelfLibrary DEBUG")
}

/**
 * With animations off the app does not hold its splash for the drawing of the mark (one second, on purpose):
 * what is left is the real time to start. Frames are measured with animations on.
 */
fun MacrobenchmarkScope.animations(on: Boolean) {
    device.executeShellCommand("settings put global animator_duration_scale ${if (on) 1 else 0}")
}

fun MacrobenchmarkScope.waitForBooks() {
    check(device.wait(Until.hasObject(By.text(BOOK_YEAR)), WAIT_MS)) { "The list never showed a book" }
}

fun MacrobenchmarkScope.openLibrary() {
    startActivityAndWait()
    waitForBooks()
    device.waitForIdle(SETTLE_MS)
}

private fun MacrobenchmarkScope.need(text: String): UiObject2 =
    checkNotNull(device.wait(Until.findObject(By.text(text)), WAIT_MS)) { "«$text» never appeared" }

/** Three quick flings down, one up, as someone looking for a book. */
fun MacrobenchmarkScope.flingThroughTheList() {
    // Away from the edges: no system back gesture, no A–Z bar. Few steps make it a fling.
    val x = device.displayWidth / 2
    val low = device.displayHeight * 3 / 4
    val high = device.displayHeight / 4
    repeat(3) {
        device.swipe(x, low, x, high, FLING_STEPS)
        SystemClock.sleep(SETTLE_MS)
    }
    device.swipe(x, high, x, low, FLING_STEPS)
    SystemClock.sleep(SETTLE_MS)
}

fun MacrobenchmarkScope.search(text: String) {
    val field = checkNotNull(device.wait(Until.findObject(By.clazz("android.widget.EditText")), WAIT_MS))
    field.click()
    // One key at a time, as with a keyboard: every key redraws, only the pause asks the catalog.
    for (end in 1..text.length) {
        field.text = text.take(end)
    }
    check(device.wait(Until.hasObject(By.textContains("per «$text»")), WAIT_MS)) { "No results for $text" }
    waitForBooks()
    device.waitForIdle(SETTLE_MS)
}

fun MacrobenchmarkScope.openTheFirstBookAndGoBack() {
    // A row may be replaced between finding and tapping it while the list settles.
    try {
        checkNotNull(device.findObject(By.text(BOOK_YEAR))).click()
    } catch (_: StaleObjectException) {
        checkNotNull(device.findObject(By.text(BOOK_YEAR))).click()
    }
    need("Editore")
    device.waitForIdle(SETTLE_MS)
    device.pressBack()
    waitForBooks()
    device.waitForIdle(SETTLE_MS)
}

fun MacrobenchmarkScope.groupBy(label: String) {
    need(label).click()
    check(device.wait(Until.hasObject(By.textEndsWith(" libri")), WAIT_MS)) { "No sections" }
    device.waitForIdle(SETTLE_MS)
}
