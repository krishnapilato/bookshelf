package it.biblioteca.bookshelf.ui.pair

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.PairResult
import it.biblioteca.bookshelf.data.Pairing
import it.biblioteca.bookshelf.ui.components.BackButton
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.rememberFeedback
import it.biblioteca.bookshelf.ui.scan.Busy
import it.biblioteca.bookshelf.ui.scan.CameraPermissionPanel
import it.biblioteca.bookshelf.ui.scan.CloseHandle
import it.biblioteca.bookshelf.ui.scan.FocusFrame
import it.biblioteca.bookshelf.ui.scan.Heading
import it.biblioteca.bookshelf.ui.scan.QrPreview
import it.biblioteca.bookshelf.ui.scan.Sheet
import it.biblioteca.bookshelf.ui.scan.SwipeDownToClose
import it.biblioteca.bookshelf.ui.scan.rememberCameraPermission
import it.biblioteca.bookshelf.ui.theme.Motion
import kotlinx.coroutines.launch

/**
 * First run: the phone is not paired yet. The librarian opens "Telefoni" in the back office and shows a QR;
 * the phone reads it and is ready. Nothing to type. First what to do, in three steps; then the camera, only once
 * asked for, looking exactly like the one that scans books.
 */
@Composable
fun PairScreen(pairing: Pairing, onBack: () -> Unit, modifier: Modifier = Modifier) {
    var scanning by rememberSaveable { mutableStateOf(false) }
    AnimatedContent(
        targetState = scanning,
        transitionSpec = { fadeIn(Motion.effects()) togetherWith fadeOut(Motion.effects()) },
        label = "pair",
        modifier = modifier.fillMaxSize(),
    ) { camera ->
        if (camera) {
            PairCamera(pairing, onClose = { scanning = false })
        } else {
            PairSteps(onBack, onStart = { scanning = true })
        }
    }
}

@Composable
private fun PairSteps(onBack: () -> Unit, onStart: () -> Unit) {
    BackHandler(onBack = onBack)
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .safeDrawingPadding()
            .padding(start = 24.dp, end = 24.dp, top = 8.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        // The arrow lines up with the text below; the room around it goes into the margin.
        BackButton(onBack, Modifier.offset(x = (-12).dp))
        // The steps scroll with large text; the button always stays in view.
        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(24.dp, Alignment.CenterVertically),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(R.string.pair_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.semantics { heading() },
                )
                Text(
                    stringResource(R.string.pair_body),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surfaceContainerLowest,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    Step(1, stringResource(R.string.pair_step_profile))
                    Step(2, stringResource(R.string.pair_step_add))
                    Step(3, stringResource(R.string.pair_step_scan))
                }
            }
        }
        BigButton(stringResource(R.string.pair_start), onClick = onStart, icon = R.drawable.ic_qr_code)
    }
}

@Composable
private fun Step(number: Int, text: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        modifier = Modifier.semantics(mergeDescendants = true) {},
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(40.dp)
                .background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
        ) {
            Text(
                number.toString(),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
            )
        }
        Text(text, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
    }
}

/** What the camera is doing with the code. */
private sealed interface PairStep {
    data object Aiming : PairStep

    data object Connecting : PairStep

    data class Failed(val result: PairResult) : PairStep
}

@Composable
private fun PairCamera(pairing: Pairing, onClose: () -> Unit) {
    val camera = rememberCameraPermission()
    val feedback = rememberFeedback()
    val scope = rememberCoroutineScope()
    var step by remember { mutableStateOf<PairStep>(PairStep.Aiming) }
    BackHandler { onClose() }

    SwipeDownToClose(onClose = onClose) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            if (camera.granted) {
                FocusFrame(
                    width = 260.dp,
                    height = 260.dp,
                    locked = step == PairStep.Connecting,
                    bottomInset = 180.dp,
                    modifier = Modifier.fillMaxSize(),
                ) {
                    QrPreview(
                        onQr = { code ->
                            // The same code stays in view: it is tried once, then only after "Riprova".
                            if (step == PairStep.Aiming) {
                                step = PairStep.Connecting
                                feedback.success()
                                scope.launch {
                                    val result = pairing.pair(code)
                                    // Once paired this screen gives way to the library by itself.
                                    if (result != PairResult.Paired) {
                                        feedback.failure()
                                        step = PairStep.Failed(result)
                                    }
                                }
                            }
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
            CloseHandle(onClose = onClose, modifier = Modifier.align(Alignment.TopCenter))
            Sheet(Modifier.align(Alignment.BottomCenter)) {
                if (camera.granted) {
                    PairPanel(step, onRetry = { step = PairStep.Aiming })
                } else {
                    CameraPermissionPanel(camera)
                }
            }
        }
    }
}

@Composable
private fun PairPanel(step: PairStep, onRetry: () -> Unit) {
    AnimatedContent(
        targetState = step,
        transitionSpec = {
            (fadeIn(Motion.effects()) + slideInVertically(Motion.spatial()) { it / 4 })
                .togetherWith(fadeOut(Motion.effects()))
                .using(SizeTransform(clip = false) { _, _ -> Motion.spatial() })
        },
        label = "pairStep",
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    ) { current ->
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            when (current) {
                PairStep.Aiming -> Heading(
                    stringResource(R.string.pair_aim_title),
                    stringResource(R.string.pair_aim_body),
                )

                PairStep.Connecting -> Busy(stringResource(R.string.pair_connecting))

                is PairStep.Failed -> {
                    val (title, body) = when (current.result) {
                        PairResult.NotBookshelf -> R.string.pair_not_bookshelf_title to R.string.pair_not_bookshelf
                        PairResult.Expired -> R.string.pair_expired_title to R.string.pair_expired
                        else -> R.string.pair_offline_title to R.string.pair_offline
                    }
                    Heading(stringResource(title), stringResource(body))
                    BigButton(stringResource(R.string.action_retry), onClick = onRetry)
                }
            }
        }
    }
}
