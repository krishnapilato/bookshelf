package it.biblioteca.bookshelf.ui.book

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
        containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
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

/** "Modifica", for one's own books, and "Elimina": side by side, or one above the other with large text. */
@Composable
private fun BookActions(onEdit: (() -> Unit)?, onDelete: () -> Unit, busy: Boolean, modifier: Modifier = Modifier) {
    val edit = @Composable { place: Modifier ->
        if (onEdit != null) {
            CardButton(
                stringResource(R.string.action_edit),
                R.drawable.ic_edit,
                ButtonDefaults.filledTonalButtonColors(),
                onEdit,
                busy,
                place,
            )
        }
    }
    val delete = @Composable { place: Modifier ->
        // A soft red, not the full one: clearly the dangerous button, without being the loudest thing here.
        val status = LocalStatusColors.current
        CardButton(
            stringResource(R.string.action_delete),
            R.drawable.ic_delete,
            ButtonDefaults.buttonColors(status.dangerContainer, status.onDangerContainer),
            onDelete,
            busy,
            place,
        )
    }
    if (onEdit != null && LocalDensity.current.fontScale <= MAX_PAIRED_FONT_SCALE) {
        Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            edit(Modifier.weight(1f))
            delete(Modifier.weight(1f))
        }
    } else {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            edit(Modifier)
            delete(Modifier)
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
        enabled = !busy,
        colors = colors,
        contentPadding = PaddingValues(horizontal = 28.dp),
        modifier = modifier.fillMaxWidth().heightIn(min = 56.dp),
    ) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(20.dp))
        Text(
            label,
            style = MaterialTheme.typography.labelLarge,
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
        Column(Modifier.padding(start = 24.dp, end = 24.dp, bottom = 8.dp)) {
            if (twoColumns) {
                Row(horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                        BookHeading(book)
                        BookNumbers(book)
                    }
                    BookFactList(book, Modifier.weight(1f))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    BookHeading(book)
                    BookFacts(book)
                }
            }
            // Someone else's books are only there to be looked at.
            if (book.owner == null) {
                BookActions(onEdit, onDelete, busy, Modifier.padding(top = 24.dp))
            } else {
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun BookHeading(book: Book) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            MiniSpine(book.id, book.title)
            Column(Modifier.weight(1f)) {
                OneLine(
                    book.title,
                    MaterialTheme.typography.titleMedium,
                    MaterialTheme.colorScheme.onSurface,
                    Modifier.semantics { heading() },
                )
                if (book.authors.isNotEmpty()) {
                    OneLine(
                        book.authors.joinToString(", "),
                        MaterialTheme.typography.bodyMedium,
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

/** The facts the server fills in; while it is still working they pulse, then appear. Short numbers first. */
@Composable
fun BookFacts(book: Book, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        BookNumbers(book)
        BookFactList(book)
    }
}

/** Year, pages and copies: three small tiles to take in at a glance. */
@Composable
private fun BookNumbers(book: Book, modifier: Modifier = Modifier) {
    val completing = book.status == BookStatus.Completing
    val numbers = listOf(
        stringResource(R.string.book_year) to book.year?.toString(),
        stringResource(R.string.book_pages) to book.pages?.toString(),
        stringResource(R.string.book_copies) to book.copies.toString(),
    )
    Row(modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        numbers.forEach { (label, value) ->
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = MaterialTheme.shapes.small,
                modifier = Modifier.weight(1f).fillMaxHeight(),
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                    // Read together by TalkBack: "1980, Anno".
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp).semantics(mergeDescendants = true) {
                    },
                ) {
                    FactValue(label, value, completing, MaterialTheme.typography.bodyMedium)
                    Text(
                        label,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}

/** The rest, one per line: what it is on the left, its value on the right (below it with large text). */
@Composable
private fun BookFactList(book: Book, modifier: Modifier = Modifier) {
    val completing = book.status == BookStatus.Completing
    val facts = listOfNotNull(
        stringResource(R.string.grouping_genre) to book.genre,
        stringResource(R.string.book_publisher) to book.publisher,
        stringResource(R.string.book_isbn) to (book.isbn ?: stringResource(R.string.book_no_isbn)),
        stringResource(R.string.book_added_on) to book.addedOn.format(DATE),
        book.owner?.let { stringResource(R.string.book_owner) to "@$it" },
    )
    val sideBySide = LocalDensity.current.fontScale <= MAX_PAIRED_FONT_SCALE
    Surface(
        color = MaterialTheme.colorScheme.surfaceContainer,
        shape = MaterialTheme.shapes.medium,
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
            facts.forEachIndexed { index, (label, value) ->
                if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                FactLine(label, value, completing, sideBySide)
            }
        }
    }
}

@Composable
private fun FactLine(label: String, value: String?, completing: Boolean, sideBySide: Boolean) {
    val name = @Composable {
        Text(
            label,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    // Read together by TalkBack: "Editore, Einaudi".
    val line = Modifier.fillMaxWidth().padding(vertical = 14.dp).semantics(mergeDescendants = true) {}
    if (sideBySide) {
        Row(line, horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            name()
            Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                FactValue(label, value, completing, MaterialTheme.typography.bodyMedium, TextAlign.End)
            }
        }
    } else {
        Column(line) {
            name()
            FactValue(label, value, completing, MaterialTheme.typography.bodyLarge)
        }
    }
}

/** A value, its pulsing place while the server completes it, or "N.D." when nobody knows it. */
@Composable
private fun FactValue(
    label: String,
    value: String?,
    completing: Boolean,
    style: TextStyle,
    align: TextAlign = TextAlign.Start,
) {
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
                textAlign = align,
                modifier = Modifier.semantics { contentDescription = unknownSpoken },
            )

            else -> Text(shown, style = style.copy(fontWeight = FontWeight.SemiBold), textAlign = align)
        }
    }
}
