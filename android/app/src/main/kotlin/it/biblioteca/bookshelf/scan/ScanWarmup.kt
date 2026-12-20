package it.biblioteca.bookshelf.scan

import android.content.Context
import android.graphics.Bitmap
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.graphics.createBitmap
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** A blank frame, just big enough for the barcode model to load and run once. */
private const val WARMUP_SIDE = 64

/**
 * Everything slow about the camera, done once at launch, in the background, so tapping "Scansiona libro" only has
 * to open the camera itself:
 * - CameraX looks up the phone's cameras (the first time it takes a moment);
 * - the barcode model is checked (and fetched if missing: on a phone installed by hand it is not there yet);
 * - the model is loaded by reading one blank frame, so the first real book is read at once.
 *
 * The barcode reader for books is made once and kept for the whole life of the app.
 */
object ScanWarmup {
    val isbnScanner: BarcodeScanner by lazy {
        // Books carry EAN-13 only: other formats are not even looked for.
        BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_EAN_13).build())
    }

    fun start(context: Context, scope: CoroutineScope) {
        val app = context.applicationContext
        scope.launch(Dispatchers.Default) {
            ProcessCameraProvider.getInstance(app)
            awaitScanModels(app, isbnScanner) {}
            val blank = createBitmap(WARMUP_SIDE, WARMUP_SIDE)
            isbnScanner.process(InputImage.fromBitmap(blank, 0)).awaitOrNull()
        }
    }
}
