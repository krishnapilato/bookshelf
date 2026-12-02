package it.biblioteca.bookshelf.ui.scan

import it.biblioteca.bookshelf.mock.KNOWN_BY_ISBN
import it.biblioteca.bookshelf.mock.MockLibrary
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ScanViewModelTest {
    private val dispatcher = StandardTestDispatcher()

    @Before
    fun setUp() = Dispatchers.setMain(dispatcher)

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun TestScope.viewModel(): ScanViewModel {
        val library =
            MockLibrary(backgroundScope, size = 10, latencyMs = 10, completeAfterMs = 100, worker = dispatcher)
        return ScanViewModel(library, library)
    }

    private val ScanViewModel.step get() = state.value.step

    @Test
    fun barcodeToSavedToUndone() = runTest(dispatcher) {
        val vm = viewModel()
        vm.onIsbn(KNOWN_BY_ISBN.first().isbn!!)
        assertTrue(vm.step is ScanStep.Searching)

        advanceUntilIdle()
        val confirm = vm.step as ScanStep.Confirm
        assertEquals("Il nome della rosa", confirm.candidate.title)

        vm.register(confirm.candidate)
        advanceUntilIdle()
        assertTrue(vm.step is ScanStep.Saved)

        vm.undo()
        advanceUntilIdle()
        assertEquals(ScanStep.Undone, vm.step)

        vm.next()
        assertEquals(ScanStep.Aiming, vm.step)
    }

    @Test
    fun codesAreIgnoredWhileAResultIsOnScreen() = runTest(dispatcher) {
        val vm = viewModel()
        vm.onIsbn(KNOWN_BY_ISBN[0].isbn!!)
        advanceUntilIdle()
        val shown = vm.step
        vm.onIsbn(KNOWN_BY_ISBN[1].isbn!!)
        advanceUntilIdle()
        assertEquals(shown, vm.step)
    }

    @Test
    fun titlePageWithoutTextAsksToRetry() = runTest(dispatcher) {
        val vm = viewModel()
        vm.setMode(ScanMode.TitlePage)
        vm.onPhotoTaken()
        vm.onTitlePageText("   ")
        assertEquals(ScanStep.NoText, vm.step)
    }

    @Test
    fun titlePageTextOffersCandidatesToChooseFrom() = runTest(dispatcher) {
        val vm = viewModel()
        vm.setMode(ScanMode.TitlePage)
        vm.onPhotoTaken()
        vm.onTitlePageText("OMERO ODISSEA")
        advanceUntilIdle()
        val choose = vm.step as ScanStep.Choose
        assertEquals("Odissea", choose.candidates.first().title)
    }
}
