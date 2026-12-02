package it.biblioteca.bookshelf.ui.scan

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.data.Registration
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

private const val STOP_TIMEOUT_MS = 5_000L

/** How the book is recognised: its barcode, or the text of its title page for books without one. */
enum class ScanMode { Barcode, TitlePage }

/** One step of the scan, each with a single main action. */
sealed interface ScanStep {
    /** Camera on, waiting for a barcode or for "Fotografa". */
    data object Aiming : ScanStep

    /** Code read (or photo taken, [isbn] null): asking the proxy. */
    data class Searching(val isbn: String?) : ScanStep

    /** One book for the scanned code: shown already filled in, waiting for confirmation. */
    data class Confirm(val candidate: Candidate) : ScanStep

    /** A few books for the title-page text: the person taps the right one. */
    data class Choose(val candidates: List<Candidate>) : ScanStep

    data class NotFound(val isbn: String?) : ScanStep

    /** The photo had no readable text. */
    data object NoText : ScanStep

    /** Network or server error; "Riprova" repeats the last request. */
    data object Failed : ScanStep

    data class Saving(val candidate: Candidate) : ScanStep

    data class Saved(val registration: Registration) : ScanStep

    data object Undoing : ScanStep

    data object Undone : ScanStep
}

data class ScanUiState(val mode: ScanMode = ScanMode.Barcode, val step: ScanStep = ScanStep.Aiming)

class ScanViewModel(private val proxy: Proxy, private val catalog: Catalog) : ViewModel() {
    private val mutableState = MutableStateFlow(ScanUiState())
    val state: StateFlow<ScanUiState> = mutableState.asStateFlow()

    private var lastRequest: (() -> Unit)? = null
    private var job: Job? = null

    /** A valid ISBN-13 from the camera. Ignored unless the scanner is waiting for one. */
    fun onIsbn(isbn: String) {
        val current = mutableState.value
        if (current.mode != ScanMode.Barcode || current.step != ScanStep.Aiming) return
        launchStep(ScanStep.Searching(isbn)) { isbnResult(isbn, proxy.findByIsbn(isbn)) }
    }

    /** "Fotografa" was tapped: the next frame is being read on the phone. */
    fun onPhotoTaken() {
        if (mutableState.value.step == ScanStep.Aiming) setStep(ScanStep.Searching(isbn = null))
    }

    /** The text read from the title page ("" when there was none). */
    fun onTitlePageText(text: String) {
        if (mutableState.value.step != ScanStep.Searching(isbn = null)) return
        if (text.isBlank()) {
            setStep(ScanStep.NoText)
            return
        }
        launchStep(ScanStep.Searching(isbn = null)) {
            val candidates = proxy.findByText(text)
            if (candidates.isEmpty()) ScanStep.NotFound(isbn = null) else ScanStep.Choose(candidates)
        }
    }

    fun register(candidate: Candidate) {
        launchStep(ScanStep.Saving(candidate)) { ScanStep.Saved(proxy.register(candidate)) }
    }

    /** "Annulla" right after saving: no "Are you sure?" before, an easy way back after. */
    fun undo() {
        val saved = mutableState.value.step as? ScanStep.Saved ?: return
        launchStep(ScanStep.Undoing) {
            proxy.undo(saved.registration)
            ScanStep.Undone
        }
    }

    fun retry() {
        lastRequest?.invoke() ?: next()
    }

    /** Back to the camera, ready for the next book. */
    fun next() {
        job?.cancel()
        setStep(ScanStep.Aiming)
    }

    fun setMode(mode: ScanMode) {
        job?.cancel()
        mutableState.value = ScanUiState(mode = mode, step = ScanStep.Aiming)
    }

    /** The book just registered, live: its card fills in while the server completes it. */
    @OptIn(ExperimentalCoroutinesApi::class)
    val savedBook: StateFlow<Book?> = mutableState
        .map { (it.step as? ScanStep.Saved)?.registration?.bookId }
        .distinctUntilChanged()
        .flatMapLatest { id -> if (id == null) flowOf(null) else catalog.book(id) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), null)

    private fun isbnResult(isbn: String, candidates: List<Candidate>): ScanStep = when (candidates.size) {
        0 -> ScanStep.NotFound(isbn)
        1 -> ScanStep.Confirm(candidates.single())
        else -> ScanStep.Choose(candidates)
    }

    /** Shows [during] while [request] runs, then its result; "Riprova" after a failure runs it again. */
    private fun launchStep(during: ScanStep, request: suspend () -> ScanStep) {
        lastRequest = { launchStep(during, request) }
        job?.cancel()
        setStep(during)
        job = viewModelScope.launch {
            val next = try {
                request()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                ScanStep.Failed
            }
            setStep(next)
        }
    }

    private fun setStep(step: ScanStep) = mutableState.update { it.copy(step = step) }
}
