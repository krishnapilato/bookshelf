package it.biblioteca.bookshelf.ui.components

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LargeFlexibleTopAppBar
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberTopAppBarState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import it.biblioteca.bookshelf.R
import it.biblioteca.bookshelf.ui.theme.Motion
import it.biblioteca.bookshelf.ui.theme.Tone

/**
 * A page of settings, as in Google's apps: a way back and a big title that shrinks into the bar while scrolling, then
 * groups of rows. [footer] stays in view at the bottom, and the keyboard goes over it.
 */
@Composable
fun SettingsPage(
    title: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    footer: @Composable () -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    val scroll = rememberScrollState()
    val bar = rememberTopAppBarState()
    // A page that fits has nothing to make room for; once small, the title can always grow back.
    val shrinking = TopAppBarDefaults.exitUntilCollapsedScrollBehavior(
        bar,
        canScroll = { scroll.maxValue > 0 || bar.heightOffset < 0f },
    )
    val background = MaterialTheme.colorScheme.background
    Column(
        modifier
            .fillMaxSize()
            .background(background)
            .statusBarsPadding()
            .navigationBarsPadding()
            .nestedScroll(shrinking.nestedScrollConnection),
    ) {
        LargeFlexibleTopAppBar(
            title = {
                // One line however large the text: it gets smaller rather than cut.
                Text(
                    title,
                    maxLines = 1,
                    autoSize = TextAutoSize.StepBased(12.sp, LocalTextStyle.current.fontSize),
                    modifier = Modifier.padding(horizontal = 8.dp).semantics { heading() },
                )
            },
            navigationIcon = { BackButton(onBack, Modifier.padding(start = 8.dp)) },
            windowInsets = WindowInsets(0),
            colors = TopAppBarDefaults.topAppBarColors(background, scrolledContainerColor = background),
            scrollBehavior = shrinking,
        )
        var footerHeight by remember { mutableIntStateOf(0) }
        Column(
            Modifier
                .weight(1f)
                // The keyboard goes over the footer, which stays where it is, and takes room only from the page.
                .consumeWindowInsets(PaddingValues(bottom = with(LocalDensity.current) { footerHeight.toDp() }))
                .imePadding()
                .verticalScroll(scroll)
                .padding(top = 8.dp, bottom = 32.dp),
            content = content,
        )
        Box(Modifier.onSizeChanged { footerHeight = it.height }) { footer() }
    }
}

/** The way back on its own disc, as in Google's apps: it stands out on any page, light or dark. */
@Composable
fun BackButton(onBack: () -> Unit, modifier: Modifier = Modifier) {
    FilledTonalIconButton(
        onClick = onBack,
        shapes = IconButtonDefaults.shapes(),
        modifier = modifier,
        colors = IconButtonDefaults.filledTonalIconButtonColors(
            MaterialTheme.colorScheme.surfaceContainerHighest,
            MaterialTheme.colorScheme.onSurface,
        ),
    ) {
        Icon(painterResource(R.drawable.ic_arrow_back), contentDescription = stringResource(R.string.action_back))
    }
}

/** A small quiet label, if it needs one, then its rows, a hair apart: the first and the last round off the group. */
@Composable
internal fun Section(@StringRes title: Int? = null, content: @Composable ColumnScope.() -> Unit) {
    Column {
        if (title != null) {
            Text(
                stringResource(title),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier
                    .padding(start = 32.dp, end = 32.dp, top = 24.dp, bottom = 8.dp)
                    .semantics { heading() },
            )
        }
        Column(
            Modifier
                .padding(horizontal = 16.dp)
                .clip(RoundedCornerShape(GROUP_OUTER)),
            verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
            content = content,
        )
    }
}

/** Who is using the app, large: the same when choosing the name and in the settings. */
internal val ProfilePicture = 80.dp

private val GROUP_OUTER = 24.dp

/** Material's "off": tile and title fade to this, so an off row reads apart at a glance. */
private const val DISABLED_ALPHA = 0.38f

/**
 * One setting: its icon on a colored tile, title, a line under it, a switch when it is one. Off ([enabled] false):
 * tile and title fade and the row does nothing, but the line under the title stays readable, since it says why.
 */
@Composable
internal fun SettingRow(
    @DrawableRes icon: Int,
    tone: Tone,
    title: String,
    body: String? = null,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    checked: Boolean? = null,
    onCheckedChange: (Boolean) -> Unit = {},
) {
    val scheme = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    GroupRow(
        title,
        body,
        // A switch is pressed like any other row, and read out as a switch.
        modifier = if (checked == null) {
            Modifier
        } else {
            Modifier.semantics {
                role = Role.Switch
                toggleableState = ToggleableState(checked)
            }
        },
        enabled = enabled,
        onClick = if (checked == null) {
            onClick
        } else {
            {
                haptics.toggled(!checked)
                onCheckedChange(!checked)
            }
        },
        leading = {
            Box(
                Modifier
                    .size(40.dp)
                    .alpha(if (enabled) 1f else DISABLED_ALPHA)
                    .background(if (enabled) tone.container else scheme.surfaceContainerHigh, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(icon),
                    contentDescription = null,
                    tint = if (enabled) tone.content else scheme.onSurfaceVariant,
                    modifier = Modifier.size(24.dp),
                )
            }
        },
        trailing = checked?.let {
            {
                Switch(
                    checked = it,
                    onCheckedChange = null,
                    thumbContent = if (it) {
                        { Icon(painterResource(R.drawable.ic_check), null, Modifier.size(SwitchDefaults.IconSize)) }
                    } else {
                        null
                    },
                )
            }
        },
    )
}

/**
 * A row of a [Section]: what it is about, its name and, if needed, a line under it. One that can be tapped rounds off
 * under the finger, as Google's do.
 */
@Composable
internal fun GroupRow(
    title: String,
    body: String?,
    leading: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
) {
    val scheme = MaterialTheme.colorScheme
    val colors = ListItemDefaults.segmentedColors(
        containerColor = scheme.surfaceContainerLowest,
        disabledContainerColor = scheme.surfaceContainerLowest,
        disabledSupportingContentColor = scheme.onSurfaceVariant,
    )
    // Always as one in the middle: the group rounds off its own ends.
    val shapes = ListItemDefaults.segmentedShapes(index = 1, count = 3)
    val supporting: (@Composable () -> Unit)? = body?.let { { Text(it) } }
    if (onClick == null) {
        SegmentedListItem(
            shapes,
            modifier,
            enabled,
            leadingContent = leading,
            trailingContent = trailing,
            supportingContent = supporting,
            verticalAlignment = Alignment.CenterVertically,
            colors = colors,
        ) { Text(title) }
    } else {
        SegmentedListItem(
            onClick,
            shapes,
            modifier.semantics { role = Role.Button },
            enabled,
            leadingContent = leading,
            trailingContent = trailing,
            supportingContent = supporting,
            verticalAlignment = Alignment.CenterVertically,
            colors = colors,
        ) { Text(title) }
    }
}

/** A person's own color, always the same for that name. */
internal fun toneOf(username: String): Tone = Tone.entries[username.hashCode().mod(Tone.entries.size)]

/** A person, as their initial on their color. */
@Composable
fun Avatar(username: String, modifier: Modifier = Modifier, size: Dp = 40.dp) {
    val tone = toneOf(username)
    // It changes while a new name is being typed.
    val container by animateColorAsState(tone.container, Motion.effects(), label = "avatar")
    Box(modifier.size(size).background(container, CircleShape), contentAlignment = Alignment.Center) {
        Text(
            username.take(1).uppercase(),
            style = when {
                size < 32.dp -> MaterialTheme.typography.labelSmall
                size < 64.dp -> MaterialTheme.typography.titleSmall
                else -> MaterialTheme.typography.headlineLarge
            },
            color = tone.content,
        )
    }
}

/** One choice among a few: a tap applies it at once and closes. */
@Composable
internal fun ChoiceDialog(
    title: String,
    options: List<String>,
    selected: Int,
    onSelect: (Int) -> Unit,
    onClose: () -> Unit,
) {
    val haptics = LocalHapticFeedback.current
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(title) },
        text = {
            Column(Modifier.selectableGroup()) {
                options.forEachIndexed { index, option ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = 56.dp)
                            .selectable(index == selected, role = Role.RadioButton) {
                                haptics.picked()
                                onClose()
                                onSelect(index)
                            },
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        RadioButton(selected = index == selected, onClick = null)
                        Text(option, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.action_close)) } },
    )
}
