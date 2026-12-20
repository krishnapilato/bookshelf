package it.biblioteca.bookshelf.ui.components

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.net.toUri

/**
 * Opens a web page in a Chrome tab inside the app (whoever taps a link stays in Bookshelf), an email address in the
 * mail app. With nothing on the phone that can open it, nothing happens.
 */
fun Context.openLink(url: String) {
    try {
        if (url.startsWith("mailto:")) {
            startActivity(Intent(Intent.ACTION_SENDTO, url.toUri()))
        } else {
            CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, url.toUri())
        }
    } catch (_: ActivityNotFoundException) {
        // No browser, no mail app.
    }
}
