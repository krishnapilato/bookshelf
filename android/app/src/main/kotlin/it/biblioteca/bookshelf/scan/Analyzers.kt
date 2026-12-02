package it.biblioteca.bookshelf.scan

import android.util.Log
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognizer
import it.biblioteca.bookshelf.data.Isbn
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "Analyzers"
private const val MIN_LETTERS = 3
private const val MAX_LINES = 4

/**
 * Feeds camera frames to ML Kit (on the phone, bundled model) and reports valid ISBNs as ISBN-13.
 * Frames are analysed in memory and dropped: nothing is saved or sent. [onIsbn] runs on the main thread.
 */
class IsbnAnalyzer(private val scanner: BarcodeScanner, private val onIsbn: (String) -> Unit) : ImageAnalysis.Analyzer {
    @OptIn(markerClass = [ExperimentalGetImage::class])
    override fun analyze(image: ImageProxy) {
        val mediaImage = image.image
        if (mediaImage == null) {
            image.close()
            return
        }
        scanner.process(InputImage.fromMediaImage(mediaImage, image.imageInfo.rotationDegrees))
            .addOnSuccessListener { barcodes ->
                barcodes.firstNotNullOfOrNull { barcode -> barcode.rawValue?.let(Isbn::normalize) }?.let(onIsbn)
            }
            .addOnFailureListener { error -> Log.w(TAG, "Barcode scan failed", error) }
            .addOnCompleteListener { image.close() }
    }
}

/**
 * Builds the search text from the lines of a title page: title and author are printed biggest, so the tallest
 * lines with real words win. [lines] pairs each line's text with its height in pixels.
 */
fun titlePageQuery(lines: List<Pair<String, Int>>): String = lines
    .filter { (text, _) -> text.count(Char::isLetter) >= MIN_LETTERS }
    .sortedByDescending { (_, height) -> height }
    .map { (text, _) -> text.trim() }
    .distinct()
    .take(MAX_LINES)
    .joinToString(" ")

/**
 * Reads the text of a single frame, on the phone, only after [capture]: other frames are dropped untouched.
 * Only the text reaches [onText] (on the main thread), "" when nothing readable was found.
 */
class TitlePageAnalyzer(private val recognizer: TextRecognizer, private val onText: (String) -> Unit) :
    ImageAnalysis.Analyzer {
    private val requested = AtomicBoolean(false)

    fun capture() = requested.set(true)

    @OptIn(markerClass = [ExperimentalGetImage::class])
    override fun analyze(image: ImageProxy) {
        val mediaImage = image.image
        if (mediaImage == null || !requested.getAndSet(false)) {
            image.close()
            return
        }
        recognizer.process(InputImage.fromMediaImage(mediaImage, image.imageInfo.rotationDegrees))
            .addOnSuccessListener { text ->
                val lines = text.textBlocks.flatMap { block ->
                    block.lines.map { it.text to (it.boundingBox?.height() ?: 0) }
                }
                onText(titlePageQuery(lines))
            }
            .addOnFailureListener { error ->
                Log.w(TAG, "Text recognition failed", error)
                onText("")
            }
            .addOnCompleteListener { image.close() }
    }
}

/** Reports the text of the first QR code in view ([onQr] on the main thread). Frames are dropped right away. */
class QrAnalyzer(private val scanner: BarcodeScanner, private val onQr: (String) -> Unit) : ImageAnalysis.Analyzer {
    @OptIn(markerClass = [ExperimentalGetImage::class])
    override fun analyze(image: ImageProxy) {
        val mediaImage = image.image
        if (mediaImage == null) {
            image.close()
            return
        }
        scanner.process(InputImage.fromMediaImage(mediaImage, image.imageInfo.rotationDegrees))
            .addOnSuccessListener { codes -> codes.firstNotNullOfOrNull { it.rawValue }?.let(onQr) }
            .addOnFailureListener { error -> Log.w(TAG, "QR scan failed", error) }
            .addOnCompleteListener { image.close() }
    }
}
