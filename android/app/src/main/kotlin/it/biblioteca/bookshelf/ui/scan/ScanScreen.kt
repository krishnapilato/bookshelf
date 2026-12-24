package it.biblioteca.bookshelf.ui.scan

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import it.biblioteca.bookshelf.AppGraph
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.bookByline
import it.biblioteca.bookshelf.ui.SharedKeys
import it.biblioteca.bookshelf.ui.book.BookFacts
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.BigOutlinedButton
import it.biblioteca.bookshelf.ui.components.MiniSpine
import it.biblioteca.bookshelf.ui.components.StatusBadge
import it.biblioteca.bookshelf.ui.components.UnboundSpine
import it.biblioteca.bookshelf.ui.components.givesWay
import it.biblioteca.bookshelf.ui.components.rememberFeedback
import it.biblioteca.bookshelf.ui.sharedElement
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors
import it.biblioteca.bookshelf.ui.theme.Motion

/** What the sheet can ask for: plain callbacks, so its panels never see the ViewModel. */
internal class ScanActions(
    val next: () -> Unit,
    val retry: () -> Unit,
    val setMode: (ScanMode) -> Unit,
    val register: (Candidate) -> Unit,
    val undo: () -> Unit,
    val takePhoto: () -> Unit,
    val typeIt: () -> Unit,
)

/** Frames the scan button's growth runs alone before the camera starts opening. */
private const val CAMERA_START_FRAMES = 2

/** Full-screen camera with the current step in a sheet at the bottom. */
@Composable
fun ScanScreen(
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    personal: Boolean = false,
    viewModel: ScanViewModel = viewModel { ScanViewModel(AppGraph.proxy, AppGraph.catalog) },
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val feedback = rememberFeedback()
    val photo = remember { PhotoTrigger() }
    val camera = rememberCameraPermission()
    val step = state.step
    val savedBook by viewModel.savedBook.collectAsStateWithLifecycle()
    // The page to type a book in, over the camera.
    var typing by rememberSaveable { mutableStateOf(false) }
    val actions = remember(viewModel, photo) {
        ScanActions(
            next = viewModel::next,
            retry = viewModel::retry,
            setMode = viewModel::setMode,
            register = viewModel::register,
            undo = viewModel::undo,
            takePhoto = {
                viewModel.onPhotoTaken()
                if (!photo.take()) viewModel.onTitlePageText("")
            },
            typeIt = { typing = true },
        )
    }

    // Vibration and sound for what matters: the code was read, the book was saved, something went wrong.
    LaunchedEffect(step) {
        when (step) {
            is ScanStep.Searching -> if (step.isbn != null) feedback.success()
            is ScanStep.Saved -> feedback.success()
            is ScanStep.NotFound, ScanStep.NoText, ScanStep.Failed -> feedback.failure()
            else -> Unit
        }
    }
    BackHandler(enabled = step != ScanStep.Aiming && step !is ScanStep.Saved) { viewModel.next() }

    // The camera opens while the button is still growing into this screen, a couple of frames in (so the growth
    // has started smoothly): everything slow was done at launch (ScanWarmup). The picture fades in on its first frame.
    var started by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        repeat(CAMERA_START_FRAMES) { withFrameNanos { } }
        started = true
    }

    // The camera follows a swipe down and closes; behind it, the app's own background shows through.
    Box(modifier) {
        SwipeDownToClose(
            onClose = onClose,
            containerModifier = Modifier.sharedElement(SharedKeys.SCAN),
        ) {
            Box(Modifier.fillMaxSize().background(Color.Black)) {
                if (camera.granted) {
                    FocusFrame(
                        width = if (state.mode == ScanMode.Barcode) 300.dp else 260.dp,
                        height = if (state.mode == ScanMode.Barcode) 170.dp else 340.dp,
                        locked = step is ScanStep.Searching || step is ScanStep.Confirm,
                        bottomInset = if (state.mode == ScanMode.Barcode) 292.dp else 220.dp,
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        if (started) {
                            CameraPreview(
                                mode = state.mode,
                                analyzing = !typing &&
                                    (
                                        step == ScanStep.Aiming ||
                                            (
                                                state.mode == ScanMode.TitlePage && step == ScanStep.Searching(
                                                    isbn = null,
                                                )
                                                )
                                        ),
                                photo = photo,
                                onIsbn = viewModel::onIsbn,
                                onText = viewModel::onTitlePageText,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    }
                }

                CloseHandle(onClose = onClose, modifier = Modifier.align(Alignment.TopCenter))

                Sheet(Modifier.align(Alignment.BottomCenter)) {
                    if (!camera.granted && step == ScanStep.Aiming) {
                        CameraPermissionPanel(camera)
                        SecondaryButton(stringResource(R.string.action_type_it), R.drawable.ic_edit, actions.typeIt)
                    } else {
                        StepPanel(state = state, savedBook = savedBook, actions = actions)
                    }
                }
            }
        }
        AnimatedVisibility(
            visible = typing,
            enter = slideInVertically(Motion.spatial()) { it } + fadeIn(Motion.effects()),
            exit = slideOutVertically(Motion.effects()) { it } + fadeOut(Motion.effects()),
        ) {
            ManualEntry(
                isbn = (step as? ScanStep.NotFound)?.isbn,
                onClose = { typing = false },
                onSave = { book ->
                    typing = false
                    viewModel.register(book)
                },
                personal = personal,
            )
        }
    }
}

@Composable
internal fun Sheet(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(topStart = 36.dp, topEnd = 36.dp),
        color = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            modifier = Modifier
                .navigationBarsPadding()
                .padding(start = 24.dp, end = 24.dp, top = 28.dp, bottom = 16.dp),
            content = content,
        )
    }
}

@Composable
internal fun StepPanel(state: ScanUiState, savedBook: Book?, actions: ScanActions) {
    AnimatedContent(
        targetState = state,
        contentKey = { it.mode to it.step::class },
        transitionSpec = {
            (fadeIn(Motion.effects()) + slideInVertically(Motion.spatial()) { it / 4 })
                .togetherWith(fadeOut(Motion.effects()))
                .using(SizeTransform(clip = false) { _, _ -> Motion.spatial() })
        },
        label = "step",
    ) { current ->
        Column(
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        ) {
            when (val step = current.step) {
                ScanStep.Aiming -> when (current.mode) {
                    ScanMode.Barcode -> {
                        Heading(stringResource(R.string.scan_barcode_title), stringResource(R.string.scan_barcode_body))
                        BigOutlinedButton(
                            stringResource(R.string.action_no_barcode),
                            onClick = { actions.setMode(ScanMode.TitlePage) },
                            icon = R.drawable.ic_photo_camera,
                        )
                        SecondaryButton(stringResource(R.string.action_type_it), R.drawable.ic_edit, actions.typeIt)
                    }

                    ScanMode.TitlePage -> {
                        Heading(
                            stringResource(R.string.scan_title_page_title),
                            stringResource(R.string.scan_title_page_body),
                        )
                        BigButton(
                            stringResource(R.string.action_take_photo),
                            onClick = actions.takePhoto,
                            icon = R.drawable.ic_photo_camera,
                        )
                        SecondaryButton(stringResource(R.string.action_back_to_barcode)) {
                            actions.setMode(ScanMode.Barcode)
                        }
                    }
                }

                is ScanStep.Searching -> Busy(
                    text = stringResource(
                        if (step.isbn == null &&
                            current.mode == ScanMode.TitlePage
                        ) {
                            R.string.scan_reading_text
                        } else {
                            R.string.scan_searching
                        },
                    ),
                    detail = step.isbn?.let { stringResource(R.string.scan_isbn, it) },
                )

                is ScanStep.Confirm -> {
                    CandidateCard(step.candidate)
                    if (step.candidate.copiesInLibrary > 0) {
                        Text(
                            pluralStringResource(
                                R.plurals.scan_already_in_library,
                                step.candidate.copiesInLibrary,
                                step.candidate.copiesInLibrary,
                            ),
                            style = MaterialTheme.typography.bodyLarge,
                        )
                    }
                    BigButton(
                        stringResource(
                            if (step.candidate.copiesInLibrary >
                                0
                            ) {
                                R.string.action_add_copy
                            } else {
                                R.string.action_register
                            },
                        ),
                        onClick = { actions.register(step.candidate) },
                        icon = R.drawable.ic_check,
                    )
                    SecondaryButton(stringResource(R.string.action_not_this), onClick = actions.next)
                }

                is ScanStep.Choose -> {
                    Heading(stringResource(R.string.scan_choose_title), stringResource(R.string.scan_choose_body))
                    Column(
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier
                            .heightIn(max = 380.dp)
                            .verticalScroll(rememberScrollState()),
                    ) {
                        step.candidates.forEach { candidate ->
                            CandidateCard(candidate, onClick = { actions.register(candidate) })
                        }
                    }
                    BigOutlinedButton(stringResource(R.string.action_none_of_these), onClick = actions.next)
                }

                is ScanStep.NotFound -> {
                    Heading(
                        stringResource(R.string.scan_not_found_title),
                        stringResource(
                            if (step.isbn !=
                                null
                            ) {
                                R.string.scan_not_found_body
                            } else {
                                R.string.scan_text_not_found_body
                            },
                        ),
                    )
                    if (current.mode == ScanMode.Barcode) {
                        BigButton(
                            stringResource(R.string.action_photo_title_page),
                            onClick = { actions.setMode(ScanMode.TitlePage) },
                            icon = R.drawable.ic_photo_camera,
                        )
                        SecondaryButton(stringResource(R.string.action_retry), onClick = actions.next)
                    } else {
                        BigButton(stringResource(R.string.action_retry), onClick = actions.next)
                    }
                    SecondaryButton(stringResource(R.string.action_type_it), R.drawable.ic_edit, actions.typeIt)
                }

                ScanStep.NoText -> {
                    Heading(stringResource(R.string.scan_no_text_title), stringResource(R.string.scan_no_text_body))
                    BigButton(stringResource(R.string.action_retry), onClick = actions.next)
                    SecondaryButton(stringResource(R.string.action_type_it), R.drawable.ic_edit, actions.typeIt)
                }

                ScanStep.Failed -> {
                    Heading(stringResource(R.string.scan_failed_title), stringResource(R.string.scan_failed_body))
                    BigButton(stringResource(R.string.action_retry), onClick = actions.retry)
                    SecondaryButton(stringResource(R.string.action_scan_next), onClick = actions.next)
                }

                is ScanStep.Saving -> {
                    CandidateCard(step.candidate)
                    Busy(stringResource(R.string.scan_saving))
                }

                is ScanStep.Saved -> SavedPanel(step, savedBook, actions)

                ScanStep.Undoing -> Busy(stringResource(R.string.scan_saving))

                ScanStep.Undone -> {
                    Heading(stringResource(R.string.scan_undone), body = null)
                    BigButton(
                        stringResource(R.string.action_scan_next),
                        onClick = actions.next,
                        icon = R.drawable.ic_barcode_scanner,
                    )
                }
            }
        }
    }
}

/** The saved book's card, live: its data fills in as the server completes it. */
@Composable
private fun ColumnScope.SavedPanel(step: ScanStep.Saved, book: Book?, actions: ScanActions) {
    val status = LocalStatusColors.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        val tick = remember { mutableStateOf(false) }
        LaunchedEffect(Unit) { tick.value = true }
        val tickScale by animateFloatAsState(if (tick.value) 1f else 0.3f, Motion.spatial(), label = "tick")
        Box(
            modifier = Modifier
                .size(56.dp)
                .graphicsLayer {
                    scaleX = tickScale
                    scaleY = tickScale
                }
                .background(status.success, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                painterResource(R.drawable.ic_check),
                contentDescription = null,
                tint = status.onSuccess,
                modifier = Modifier.size(32.dp),
            )
        }
        Text(
            stringResource(if (step.registration.addedCopy) R.string.scan_copy_saved else R.string.scan_saved),
            style = MaterialTheme.typography.headlineSmall,
            modifier = Modifier.semantics { heading() },
        )
    }
    book?.let { saved ->
        Column(
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .heightIn(max = 364.dp)
                .verticalScroll(rememberScrollState()),
        ) {
            BookSummary(saved)
            BookFacts(saved)
        }
    }
    BigButton(stringResource(R.string.action_scan_next), onClick = actions.next, icon = R.drawable.ic_barcode_scanner)
    SecondaryButton(stringResource(R.string.action_undo), icon = R.drawable.ic_undo, onClick = actions.undo)
}

@Composable
private fun BookSummary(book: Book) {
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        MiniSpine(book.id, book.title)
        Column(Modifier.weight(1f)) {
            Text(book.title, style = MaterialTheme.typography.titleLarge)
            Text(
                bookByline(book.authors, book.year),
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            StatusBadge(book.status, Modifier.padding(top = 8.dp))
        }
    }
}

/** A found book, already filled in. Tappable (to pick it) when [onClick] is given. */
@Composable
private fun CandidateCard(candidate: Candidate, onClick: (() -> Unit)? = null) {
    val content: @Composable () -> Unit = {
        Row(
            modifier = Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            UnboundSpine()
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    candidate.title,
                    style = MaterialTheme.typography.titleLarge,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    bookByline(candidate.authors, candidate.year),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                candidate.publisher?.let {
                    Text(
                        it,
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
    val shape = MaterialTheme.shapes.large
    val color = MaterialTheme.colorScheme.surfaceContainer
    if (onClick != null) {
        val touch = remember { MutableInteractionSource() }
        Surface(
            onClick = onClick,
            interactionSource = touch,
            shape = shape,
            color = color,
            modifier = Modifier.givesWay(touch).fillMaxWidth(),
            content = content,
        )
    } else {
        Surface(shape = shape, color = color, modifier = Modifier.fillMaxWidth(), content = content)
    }
}

@Composable
internal fun Heading(title: String, body: String?) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
        if (body != null) {
            Text(body, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun Busy(text: String, detail: String? = null) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        LoadingIndicator(Modifier.size(56.dp))
        Column {
            Text(text, style = MaterialTheme.typography.titleLarge)
            if (detail != null) {
                Text(
                    detail,
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun SecondaryButton(text: String, icon: Int? = null, onClick: () -> Unit) {
    TextButton(
        onClick = onClick,
        shapes = ButtonDefaults.shapes(),
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp),
    ) {
        if (icon != null) {
            Icon(painterResource(icon), contentDescription = null, modifier = Modifier.padding(end = 8.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

internal class CameraPermission(val granted: Boolean, val blocked: Boolean, val request: () -> Unit)

@Composable
internal fun rememberCameraPermission(): CameraPermission {
    val context = LocalContext.current
    var granted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED,
        )
    }
    // After a refusal Android may stop showing its dialog: then only the system settings can grant it.
    var blocked by rememberSaveable { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        granted = ok
        val activity = context as? Activity
        blocked = !ok && activity?.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) == false
    }
    LaunchedEffect(Unit) { if (!granted) launcher.launch(Manifest.permission.CAMERA) }
    // Back from the system settings: the permission may have been granted there.
    LifecycleResumeEffect(Unit) {
        granted =
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (granted) blocked = false
        onPauseOrDispose {}
    }
    return CameraPermission(granted, blocked) { launcher.launch(Manifest.permission.CAMERA) }
}

@Composable
internal fun CameraPermissionPanel(camera: CameraPermission) {
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Heading(
            stringResource(R.string.camera_title),
            stringResource(if (camera.blocked) R.string.camera_settings_body else R.string.camera_body),
        )
        if (camera.blocked) {
            BigButton(stringResource(R.string.action_open_settings), onClick = {
                context.startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", context.packageName, null),
                    ),
                )
            })
        } else {
            BigButton(
                stringResource(R.string.action_allow_camera),
                onClick = camera.request,
                icon = R.drawable.ic_photo_camera,
            )
        }
    }
}
