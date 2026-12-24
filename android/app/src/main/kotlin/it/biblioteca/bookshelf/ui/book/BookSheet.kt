package it.biblioteca.bookshelf.ui.book

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import it.biblioteca.bookshelf.AppGraph
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.BookStatus
import it.biblioteca.bookshelf.ui.components.DeleteDialog
import it.biblioteca.bookshelf.ui.components.MiniSpine
import it.biblioteca.bookshelf.ui.components.Placeholder
import it.biblioteca.bookshelf.ui.components.StatusBadge
import it.biblioteca.bookshelf.ui.components.rememberFeedback
import it.biblioteca.bookshelf.ui.theme.LocalStatusColors
import it.biblioteca.bookshelf.ui.theme.Motion
import java.time.format.DateTimeFormatter
import java.util.Locale

private val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.ITALIAN)

/**
 * A book's card, in a sheet over the list it was opened from: as tall as what it says, never more than most of the
 * screen. A library's data are corrected in the back office; a private person's own books with [onEdit].
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BookSheet(
    id: Long,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    personal: Boolean = false,
    onEdit: ((Book) -> Unit)? = null,
    viewModel: BookViewModel = viewModel(key = "book-$personal-$id") { BookViewModel(AppGraph.proxy) },
) {
    val flow = remember(id) { AppGraph.catalog.book(id) }
    // Starts as "loading" (Unit), then the book or null when it is gone.
    val loaded by flow.collectAsStateWithLifecycle<Any?>(initialValue = Unit)
    val deleting by viewModel.deleting.collectAsStateWithLifecycle()
    val busy by viewModel.busy.collectAsStateWithLifecycle()
    var confirmDelete by remember { mutableStateOf<Book?>(null) }
    confirmDelete?.let { book ->
        DeleteDialog(
            title = book.title,
            personal = personal,
            onDelete = {
                confirmDelete = null
                viewModel.delete(book)
            },
            onDismiss = { confirmDelete = null },
        )
    }

    val sheet = rememberBottomSheetState(
        initialValue = SheetValue.Hidden,
        enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded),
    )
    val closed by rememberUpdatedState(onClose)
    val snackbar = remember { SnackbarHostState() }
    val feedback = rememberFeedback()
    val resources = LocalResources.current
    val shownTitle by rememberUpdatedState((loaded as? Book)?.title.orEmpty())
    LaunchedEffect(viewModel) {
        viewModel.actions.collect { result ->
            if (result == BookActionResult.Failed) feedback.failure() else feedback.success()
            when (result) {
                BookActionResult.Deleted -> {
                    sheet.hide()
                    closed()
                }

                BookActionResult.Failed ->
                    snackbar.showSnackbar(resources.getString(R.string.quick_failed, shownTitle))
            }
        }
    }

    ModalBottomSheet(
        onDismissRequest = onClose,
        modifier = modifier,
        sheetState = sheet,
        sheetMaxWidth = SHEET_MAX_WIDTH,
        // The grey of every page, so that the facts are white on it like any other group of rows.
        containerColor = MaterialTheme.colorScheme.background,
        // Closer than Material's own: right below it there are two buttons with their own room.
        dragHandle = {
            Surface(
                color = MaterialTheme.colorScheme.outlineVariant,
                shape = CircleShape,
                modifier = Modifier.padding(top = 12.dp, bottom = 4.dp).size(width = 32.dp, height = 4.dp),
            ) {}
        },
    ) {
        val tallest = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() }
        Box(Modifier.heightIn(max = tallest * SHEET_MAX_HEIGHT)) {
            BookCard(deleting ?: loaded, onDelete = { confirmDelete = it }, busy = busy, onEdit = onEdit)
            SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(8.dp))
        }
    }
}

/** Wide enough for two columns on a tablet or a phone on its side. */
private val SHEET_MAX_WIDTH = 840.dp
private const val SHEET_MAX_HEIGHT = 0.8f

/** [book] is the book, null when it is gone, anything else while it loads. */
@Composable
internal fun BookCard(
    book: Any?,
    onDelete: (Book) -> Unit,
    modifier: Modifier = Modifier,
    busy: Boolean = false,
    onEdit: ((Book) -> Unit)? = null,
) {
    // Right below the drag handle: no buttons up here, the card starts with the book.
    Column(modifier.fillMaxWidth().padding(top = 16.dp)) {
        when (book) {
            is Book -> BookDetails(book, onDelete = {
                onDelete(book)
            }, busy = busy, onEdit = onEdit?.let { { it(book) } })

            null -> Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.book_gone_title), style = MaterialTheme.typography.headlineSmall)
                Text(stringResource(R.string.book_gone_body), style = MaterialTheme.typography.bodyLarge)
            }

            // About the height of a card, so that the sheet does not jump when the book arrives.
            else -> Spacer(Modifier.height(LOADING_HEIGHT))
        }
    }
}

private val LOADING_HEIGHT = 420.dp
private val CARD_BUTTON_HEIGHT = 48.dp

/**
 * "Modifica", for one's own books, takes the room; "Elimina" only what its name needs, at the edge. One above the
 * other with large text.
 */
@Composable
private fun BookActions(onEdit: (() -> Unit)?, onDelete: () -> Unit, busy: Boolean, modifier: Modifier = Modifier) {
    val edit = @Composable { place: Modifier ->
        if (onEdit != null) {
            CardButton(
                stringResource(R.string.action_edit),
                R.drawable.ic_edit,
                with(MaterialTheme.colorScheme) { ButtonDefaults.buttonColors(primaryContainer, onPrimaryContainer) },
                onEdit,
                busy,
                place,
            )
        }
    }
    val delete = @Composable { place: Modifier ->
        // Red words on the white of the facts: clearly the dangerous one, never the one the eye goes to first.
        CardButton(
            stringResource(R.string.action_delete),
            R.drawable.ic_delete,
            ButtonDefaults.buttonColors(
                MaterialTheme.colorScheme.surfaceContainerLowest,
                LocalStatusColors.current.danger,
            ),
            onDelete,
            busy,
            place,
        )
    }
    if (onEdit != null && LocalDensity.current.fontScale <= MAX_PAIRED_FONT_SCALE) {
        Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            edit(Modifier.weight(1f))
            delete(Modifier)
        }
    } else {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            edit(Modifier.fillMaxWidth())
            delete(Modifier.fillMaxWidth())
        }
    }
}

/**
 * What can be done with the book, after everything there is to read about it, with its icon and its
 * name. The sheet closes by pulling it down, tapping outside it or going back, so no close button.
 */
@Composable
private fun CardButton(
    label: String,
    @DrawableRes icon: Int,
    colors: ButtonColors,
    onClick: () -> Unit,
    busy: Boolean,
    modifier: Modifier = Modifier,
) {
    Button(
        onClick = onClick,
        shapes = ButtonDefaults.shapesFor(CARD_BUTTON_HEIGHT),
        enabled = !busy,
        colors = colors,
        contentPadding = PaddingValues(horizontal = 20.dp),
        modifier = modifier.heightIn(min = CARD_BUTTON_HEIGHT),
    ) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(20.dp))
        Text(
            label,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.padding(start = 8.dp),
        )
    }
}

/**
 * One column; from a tablet or a phone on its side, the book on the left and its facts on the right. "Elimina"
 * comes last, so with large text it shows only once the facts have been scrolled past.
 */
@Composable
private fun BookDetails(book: Book, onDelete: () -> Unit, busy: Boolean, onEdit: (() -> Unit)?) {
    BoxWithConstraints(Modifier.verticalScroll(rememberScrollState())) {
        val twoColumns = maxWidth >= TWO_COLUMNS_FROM
        Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 8.dp)) {
            if (twoColumns) {
                Row(horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                    BookHeading(book, Modifier.weight(1f))
                    BookFacts(book, Modifier.weight(1f))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    BookHeading(book)
                    BookFacts(book)
                }
            }
            // Someone else's books are only there to be looked at.
            if (book.owner == null) {
                BookActions(onEdit, onDelete, busy, Modifier.padding(top = 16.dp))
            } else {
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun BookHeading(book: Book, modifier: Modifier = Modifier) {
    // In line with the text of the facts below.
    Column(modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            MiniSpine(book.id, book.title, height = 88.dp)
            Column(Modifier.weight(1f)) {
                OneLine(
                    book.title,
                    MaterialTheme.typography.headlineSmall,
                    MaterialTheme.colorScheme.onSurface,
                    Modifier.semantics { heading() },
                )
                if (book.authors.isNotEmpty()) {
                    OneLine(
                        book.authors.joinToString(", "),
                        MaterialTheme.typography.bodyLarge,
                        MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        StatusBadge(book.status)
    }
}

/** A text on one line; when it does not fit, the finger scrolls it and its end fades to say there is more. */
@Composable
private fun OneLine(text: String, style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    val scroll = rememberScrollState()
    Text(
        text,
        style = style,
        color = color,
        maxLines = 1,
        softWrap = false,
        modifier = modifier
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithContent {
                drawContent()
                val fade = FADE.toPx()
                if (scroll.canScrollForward) {
                    drawRect(
                        Brush.horizontalGradient(
                            listOf(Color.Black, Color.Transparent),
                            startX = size.width - fade,
                            endX = size.width,
                        ),
                        blendMode = BlendMode.DstIn,
                    )
                }
                if (scroll.canScrollBackward) {
                    drawRect(
                        Brush.horizontalGradient(listOf(Color.Transparent, Color.Black), startX = 0f, endX = fade),
                        blendMode = BlendMode.DstIn,
                    )
                }
            }
            .horizontalScroll(scroll),
    )
}

private val FADE = 32.dp
private val TWO_COLUMNS_FROM = 600.dp

/** Above this system font size two facts no longer fit side by side. */
private const val MAX_PAIRED_FONT_SCALE = 1.3f

/**
 * What there is to know about the book, as a group of the settings: white tiles a hair apart, rounded only at its ends.
 * Those that belong together share a line, and every line is full (one by one with large text). While the server is
 * still working the missing ones pulse, then appear.
 */
@Composable
fun BookFacts(book: Book, modifier: Modifier = Modifier) {
    val completing = book.status == BookStatus.Completing
    val lines = listOfNotNull(
        listOf(
            stringResource(R.string.grouping_genre) to book.genre,
            stringResource(R.string.book_publisher) to book.publisher,
        ),
        listOf(
            stringResource(R.string.book_year) to book.year?.toString(),
            stringResource(R.string.book_pages) to book.pages?.toString(),
            stringResource(R.string.book_copies) to book.copies.toString(),
        ),
        listOf(
            stringResource(R.string.book_isbn) to (book.isbn ?: stringResource(R.string.book_no_isbn)),
            stringResource(R.string.book_added_on) to book.addedOn.format(DATE),
        ),
        book.owner?.let { listOf(stringResource(R.string.book_owner) to "@$it") },
    )
    val paired = LocalDensity.current.fontScale <= MAX_PAIRED_FONT_SCALE
    Column(
        modifier.fillMaxWidth().clip(MaterialTheme.shapes.large),
        verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
    ) {
        (if (paired) lines else lines.flatten().map { listOf(it) }).forEach { line ->
            // As tall as its tallest tile, when a long publisher takes two lines.
            Row(
                Modifier.height(IntrinsicSize.Min),
                horizontalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
            ) {
                line.forEach { (label, value) ->
                    Fact(label, value, completing, Modifier.weight(1f).fillMaxHeight())
                }
            }
        }
    }
}

@Composable
private fun Fact(label: String, value: String?, completing: Boolean, modifier: Modifier = Modifier) {
    // Read together by TalkBack: "Editore, Einaudi".
    Column(
        modifier
            .background(MaterialTheme.colorScheme.surfaceContainerLowest, MaterialTheme.shapes.extraSmall)
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(
            label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        FactValue(label, value, completing)
    }
}

/** A value, its pulsing place while the server completes it, or "N.D." when nobody knows it. */
@Composable
private fun FactValue(label: String, value: String?, completing: Boolean) {
    val style = MaterialTheme.typography.labelMedium
    val unknown = stringResource(R.string.book_unknown)
    val unknownSpoken = stringResource(R.string.book_unknown_spoken)
    AnimatedContent(
        targetState = if (completing) value else value ?: unknown,
        transitionSpec = {
            (fadeIn(Motion.effects()) + slideInVertically(Motion.spatial()) { it / 2 })
                .togetherWith(fadeOut(Motion.effects()))
        },
        label = label,
    ) { shown ->
        when (shown) {
            null -> Placeholder(width = 0.6f, modifier = Modifier.padding(vertical = 4.dp))

            unknown -> Text(
                shown,
                style = style,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.semantics { contentDescription = unknownSpoken },
            )

            else -> Text(shown, style = style)
        }
    }
}
