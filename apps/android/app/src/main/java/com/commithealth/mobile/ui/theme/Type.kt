package com.commithealth.mobile.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

val Typography = Typography()

/** Text styles of the app design: line height 1.4 everywhere. */
object Fonts {
    private fun style(size: TextUnit, weight: FontWeight) =
        TextStyle(fontSize = size, fontWeight = weight, lineHeight = 1.4.em)

    fun regular(size: Int) = style(size.sp, FontWeight.Normal)
    fun medium(size: Int) = style(size.sp, FontWeight.Medium)
    fun bold(size: Int) = style(size.sp, FontWeight.Bold)
}
