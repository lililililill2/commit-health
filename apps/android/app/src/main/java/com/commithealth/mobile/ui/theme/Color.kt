package com.commithealth.mobile.ui.theme

import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

/** Colors from the app design in Figma (mobile page); the web uses the same palette. */
object Palette {
    val Primary = Color(0xFF397EA9)
    val PrimaryDark = Color(0xFF2F6F98)
    val PrimaryLight = Color(0xFF5AA6CC)
    val Text = Color(0xFF2C3E4A)
    val TextMuted = Color(0xFF6B7C85)
    val TextFaint = Color(0xFF9AABB4)
    val Surface = Color(0xFFF5F9FA)
    val SurfaceFaint = Color(0xFFFAFCFC)
    val Border = Color(0xFFE8F0F3)
    val BorderStrong = Color(0xFFE3EDF1)
    val Track = Color(0xFFE3EFF3)
    val Segment = Color(0xFFEEF4F6)
    val Chip = Color(0xFFE3F6F9)
    /** Behind the character's face, as on the web. */
    val FaceBackground = Color(0xFFD4E8ED)
    val Bubble = Color(0xFFE6F7FA)
    val Warning = Color(0xFFC0582B)
    val WarningSurface = Color(0xFFFDF1EA)
    val WarningBorder = Color(0xFFF6DCCD)
    val Scrim = Color(0x592C3E4A)

    /** Heatmap levels: none, then light to dark. */
    val Heat = listOf(
        Color(0xFFEEF3F5),
        Color(0xFFCDEAF0),
        Color(0xFF97DCE7),
        Color(0xFF5AA6CC),
        Color(0xFF397EA9)
    )
    val BarMuted = Color(0xFFB4DDE7)

    val Background = Brush.verticalGradient(listOf(Color(0xFFF8FBFA), Color(0xFFDCEBEE)))
    val Button = Brush.horizontalGradient(listOf(Color(0xFF5AA6CC), Color(0xFF397EA9)))
    val Progress = Brush.horizontalGradient(listOf(Color(0xFF97DCE7), Color(0xFF397EA9)))
    val BarToday = Brush.verticalGradient(listOf(Color(0xFF7CC3DA), Color(0xFF397EA9)))
    val Bar = Brush.verticalGradient(listOf(Color(0xFFD9EFF4), Color(0xFFB4DDE7)))
}
