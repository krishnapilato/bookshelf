package it.biblioteca.bookshelf.ui.scan

import android.util.Size
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.android.gms.common.api.OptionalModuleApi
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.scan.IsbnAnalyzer
import it.biblioteca.bookshelf.scan.QrAnalyzer
import it.biblioteca.bookshelf.scan.ScanWarmup
import it.biblioteca.bookshelf.scan.TitlePageAnalyzer
import it.biblioteca.bookshelf.scan.awaitScanModels
import it.biblioteca.bookshelf.ui.theme.Motion
import java.io.Closeable
import java.util.concurrent.Executors
import kotlinx.coroutines.awaitCancellation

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
    var preparing by remember { mutableStateOf(false) }
    LaunchedEffect(controller, mode, analyzing) {
        if (!analyzing) return@LaunchedEffect
        val executor = Executors.newSingleThreadExecutor()
        // The barcode reader is kept for the life of the app, already warm (see ScanWarmup); the text one is rarer.
        val reader: OptionalModuleApi = when (mode) {
            ScanMode.Barcode -> ScanWarmup.isbnScanner
            ScanMode.TitlePage -> TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        }
        try {
            awaitScanModels(context, reader) { preparing = true }
            preparing = false
            when (reader) {
                is BarcodeScanner -> controller.setImageAnalysisAnalyzer(
                    executor,
                    IsbnAnalyzer(reader) { currentOnIsbn(it) },
                )

                is TextRecognizer -> TitlePageAnalyzer(reader) { currentOnText(it) }.also { analyzer ->
                    photo.analyzer = analyzer
                    controller.setImageAnalysisAnalyzer(executor, analyzer)
                }
            }
            awaitCancellation()
        } finally {
            controller.clearImageAnalysisAnalyzer()
            photo.analyzer = null
            if (reader !== ScanWarmup.isbnScanner) (reader as Closeable).close()
            executor.shutdown()
        }
    }
    PreviewSurface(controller, preparing, modifier)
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
        onDispose { controller.unbind() }
    }
    var preparing by remember { mutableStateOf(false) }
    LaunchedEffect(controller) {
        val executor = Executors.newSingleThreadExecutor()
        val scanner = BarcodeScanning.getClient(
            BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build(),
        )
        try {
            awaitScanModels(context, scanner) { preparing = true }
            preparing = false
            controller.setImageAnalysisAnalyzer(executor, QrAnalyzer(scanner) { currentOnQr(it) })
            awaitCancellation()
        } finally {
            controller.clearImageAnalysisAnalyzer()
            scanner.close()
            executor.shutdown()
        }
    }
    PreviewSurface(controller, preparing, modifier)
}

/** The camera picture; while the reading models are still arriving, a note over it says why nothing is read. */
@Composable
private fun PreviewSurface(controller: CameraController, preparing: Boolean, modifier: Modifier = Modifier) {
    val lifecycleOwner = LocalLifecycleOwner.current
    // Black until the first real frame, then the picture fades in: never a frozen or half-drawn frame.
    var streaming by remember { mutableStateOf(false) }
    val shown by animateFloatAsState(if (streaming) 1f else 0f, Motion.effects(), label = "preview")
    Box(modifier) {
        AndroidView(
            factory = { viewContext ->
                PreviewView(viewContext).apply {
                    // TextureView, so the preview can grow out of the scan button with the rest of the screen.
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                    this.controller = controller
                    previewStreamState.observe(lifecycleOwner) { streaming = it == PreviewView.StreamState.STREAMING }
                }
            },
            modifier = Modifier.fillMaxSize().graphicsLayer { alpha = shown },
        )
        AnimatedVisibility(
            visible = preparing,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.Center).padding(32.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(28.dp),
                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            ) {
                Text(
                    stringResource(R.string.scan_preparing),
                    style = MaterialTheme.typography.bodyLarge,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp),
                )
            }
        }
    }
}
