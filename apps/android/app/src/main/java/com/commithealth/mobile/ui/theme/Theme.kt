package com.commithealth.mobile.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/** The design has one light look; system dark mode and wallpaper colors are not applied. */
private val ColorScheme = lightColorScheme(
    primary = Palette.Primary,
    onPrimary = Color.White,
    background = Palette.Surface,
    onBackground = Palette.Text,
    surface = Color.White,
    onSurface = Palette.Text,
    onSurfaceVariant = Palette.TextMuted,
    outline = Palette.Border
)

@Composable
fun CommitHealthTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = ColorScheme, typography = Typography, content = content)
}
