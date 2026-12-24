package it.biblioteca.bookshelf.ui.scan

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenu
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.data.Book
import it.biblioteca.bookshelf.data.Candidate
import it.biblioteca.bookshelf.data.YEARS
import it.biblioteca.bookshelf.data.genresLike
import it.biblioteca.bookshelf.data.typedBook
import it.biblioteca.bookshelf.ui.components.BigButton
import it.biblioteca.bookshelf.ui.components.SettingsPage

/**
 * A book typed by hand, for when neither the code nor the cover help. Only the title is needed; [isbn] is already
 * there when it was read but no source knew it. With a [book], it is that one being corrected.
 */
@Composable
internal fun ManualEntry(
    isbn: String?,
    onClose: () -> Unit,
    onSave: (Candidate) -> Unit,
    personal: Boolean = false,
    book: Book? = null,
) {
    val writtenAuthors = book?.authors.orEmpty().joinToString(", ")
    var title by rememberSaveable { mutableStateOf(book?.title.orEmpty()) }
    var authors by rememberSaveable { mutableStateOf(writtenAuthors) }
    var publisher by rememberSaveable { mutableStateOf(book?.publisher.orEmpty()) }
    var year by rememberSaveable { mutableStateOf(book?.year?.toString().orEmpty()) }
    var pages by rememberSaveable { mutableStateOf(book?.pages?.toString().orEmpty()) }
    var code by rememberSaveable { mutableStateOf((book?.isbn ?: isbn).orEmpty()) }
    var genre by rememberSaveable { mutableStateOf(book?.genre.orEmpty()) }
    BackHandler(onBack = onClose)

    val typed = typedBook(title, authors, publisher, year, pages, code, genre)
    // Left as they were, authors stay exactly so: a name can have a comma of its own ("King, Jr.").
    val candidate = typed.candidate?.let {
        if (book != null && authors == writtenAuthors) it.copy(authors = book.authors) else it
    }
    SettingsPage(
        stringResource(if (book == null) R.string.manual_title else R.string.edit_title),
        onClose,
        footer = {
            BigButton(
                stringResource(if (book == null) R.string.action_register else R.string.action_save),
                onClick = { candidate?.let(onSave) },
                enabled = candidate != null,
                icon = R.drawable.ic_check,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp),
            )
        },
    ) {
        Column(
            Modifier.padding(start = 24.dp, end = 24.dp, top = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Field(title, { title = it }, stringResource(R.string.manual_book_title))
            Field(
                authors,
                { authors = it },
                stringResource(R.string.manual_authors),
                capitalization = KeyboardCapitalization.Words,
                hint = stringResource(R.string.manual_authors_body),
            )
            Text(
                stringResource(R.string.manual_optional),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 16.dp).semantics { heading() },
            )
            // A library's genre is chosen in the back office.
            if (personal) GenreField(genre, onChange = { genre = it })
            Field(
                publisher,
                { publisher = it },
                stringResource(R.string.book_publisher),
                capitalization = KeyboardCapitalization.Words,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Field(
                    year,
                    { year = it },
                    stringResource(R.string.book_year),
                    Modifier.weight(1f),
                    keyboard = KeyboardType.Number,
                    wrong = typed.wrongYear,
                    hint = stringResource(R.string.manual_year_wrong, YEARS.first, YEARS.last)
                        .takeIf { typed.wrongYear },
                )
                Field(
                    pages,
                    { pages = it },
                    stringResource(R.string.book_pages),
                    Modifier.weight(1f),
                    keyboard = KeyboardType.Number,
                    wrong = typed.wrongPages,
                    hint = stringResource(R.string.manual_pages_wrong).takeIf { typed.wrongPages },
                )
            }
            Field(
                code,
                { code = it },
                stringResource(R.string.book_isbn),
                // Not the number pad: the old ten-digit codes can end with an X.
                keyboard = KeyboardType.Ascii,
                wrong = typed.wrongIsbn,
                hint = stringResource(R.string.manual_isbn_wrong).takeIf { typed.wrongIsbn },
                last = true,
            )
        }
    }
}

/** One genre: the list gets shorter while typing, and a word that is not in it is fine too. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun GenreField(genre: String, onChange: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    // Just opened it shows them all, not only those like the one already there.
    var filter by remember { mutableStateOf("") }
    val options = genresLike(filter)
    ExposedDropdownMenuBox(
        open,
        onExpandedChange = {
            filter = ""
            open = it
        },
    ) {
        Field(
            genre,
            {
                onChange(it)
                filter = it
                open = true
            },
            stringResource(R.string.grouping_genre),
            Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryEditable),
            menuOpen = open,
        )
        ExposedDropdownMenu(
            open && options.isNotEmpty(),
            onDismissRequest = { open = false },
            shape = MaterialTheme.shapes.medium,
        ) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(option, style = MaterialTheme.typography.bodyLarge) },
                    onClick = {
                        onChange(option)
                        open = false
                    },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Field(
    value: String,
    onChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    capitalization: KeyboardCapitalization = KeyboardCapitalization.Sentences,
    keyboard: KeyboardType = KeyboardType.Text,
    wrong: Boolean = false,
    hint: String? = null,
    last: Boolean = false,
    menuOpen: Boolean? = null,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label) },
        trailingIcon = menuOpen?.let { { ExposedDropdownMenuDefaults.TrailingIcon(it) } },
        singleLine = true,
        isError = wrong,
        supportingText = hint?.let { { Text(it) } },
        keyboardOptions = KeyboardOptions(
            capitalization = capitalization,
            keyboardType = keyboard,
            imeAction = if (last) ImeAction.Done else ImeAction.Next,
        ),
        shape = MaterialTheme.shapes.medium,
        modifier = modifier.fillMaxWidth(),
    )
}
