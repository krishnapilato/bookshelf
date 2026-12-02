package it.biblioteca.bookshelf.ui.scan

import android.util.Size
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import it.biblioteca.bookshelf.scan.IsbnAnalyzer
import it.biblioteca.bookshelf.scan.QrAnalyzer
import it.biblioteca.bookshelf.scan.TitlePageAnalyzer
import java.util.concurrent.Executors

// The 640x480 default is too coarse for the thin bars of a book's EAN-13 and for small title-page text.
private val ANALYSIS_RESOLUTION = Size(1920, 1080)

/** Lets the screen ask for one title-page reading; null while the text reader is not running. */
class PhotoTrigger internal constructor() {
    internal var analyzer: TitlePageAnalyzer? = null

    fun take(): Boolean = analyzer?.also { it.capture() } != null
}

/**
 * Full-screen camera with on-phone reading. Analysis runs only while [analyzing] is true (the camera idles
 * while a result is on screen), with one reader at a time: barcodes continuously, or one title-page frame
 * on [PhotoTrigger.take].
 */
@Composable
fun CameraPreview(
    mode: ScanMode,
    analyzing: Boolean,
    photo: PhotoTrigger,
    onIsbn: (String) -> Unit,
    onText: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val currentOnIsbn by rememberUpdatedState(onIsbn)
    val currentOnText by rememberUpdatedState(onText)
    val controller = remember {
        LifecycleCameraController(context).apply {
            setEnabledUseCases(CameraController.IMAGE_ANALYSIS)
            imageAnalysisBackpressureStrategy = ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST
            imageAnalysisResolutionSelector = ResolutionSelector.Builder()
                .setResolutionStrategy(
                    ResolutionStrategy(ANALYSIS_RESOLUTION, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER),
                )
                .build()
        }
    }
    DisposableEffect(controller, lifecycleOwner) {
        controller.bindToLifecycle(lifecycleOwner)
        onDispose { controller.unbind() }
    }
    DisposableEffect(controller, mode, analyzing) {
        if (!analyzing) return@DisposableEffect onDispose {}
        val executor = Executors.newSingleThreadExecutor()
        val release: () -> Unit = when (mode) {
            ScanMode.Barcode -> {
                // Books carry EAN-13 only: other formats are not even looked for.
                val scanner = BarcodeScanning.getClient(
                    BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_EAN_13).build(),
                )
                controller.setImageAnalysisAnalyzer(executor, IsbnAnalyzer(scanner) { currentOnIsbn(it) })
                scanner::close
            }

            ScanMode.TitlePage -> {
                val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                val analyzer = TitlePageAnalyzer(recognizer) { currentOnText(it) }
                photo.analyzer = analyzer
                controller.setImageAnalysisAnalyzer(executor, analyzer)
                recognizer::close
            }
        }
        onDispose {
            controller.clearImageAnalysisAnalyzer()
            photo.analyzer = null
            release()
            executor.shutdown()
        }
    }
    PreviewSurface(controller, modifier)
}

/** Camera reading QR codes only: the one-time code the back office shows to pair this phone. */
@Composable
fun QrPreview(onQr: (String) -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val currentOnQr by rememberUpdatedState(onQr)
    val controller = remember {
        LifecycleCameraController(context).apply {
            setEnabledUseCases(CameraController.IMAGE_ANALYSIS)
            imageAnalysisBackpressureStrategy = ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST
        }
    }
    DisposableEffect(controller, lifecycleOwner) {
        controller.bindToLifecycle(lifecycleOwner)
        val executor = Executors.newSingleThreadExecutor()
        val scanner = BarcodeScanning.getClient(
            BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build(),
        )
        controller.setImageAnalysisAnalyzer(executor, QrAnalyzer(scanner) { currentOnQr(it) })
        onDispose {
            controller.clearImageAnalysisAnalyzer()
            scanner.close()
            executor.shutdown()
            controller.unbind()
        }
    }
    PreviewSurface(controller, modifier)
}

@Composable
private fun PreviewSurface(controller: CameraController, modifier: Modifier = Modifier) {
    AndroidView(
        factory = { viewContext ->
            PreviewView(viewContext).apply {
                // TextureView, so the preview can grow out of the scan button with the rest of the screen.
                implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                scaleType = PreviewView.ScaleType.FILL_CENTER
                this.controller = controller
            }
        },
        modifier = modifier,
    )
}
