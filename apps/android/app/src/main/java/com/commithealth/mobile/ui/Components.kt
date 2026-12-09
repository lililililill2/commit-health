package com.commithealth.mobile.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.getValue
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.graphicsLayer
import kotlin.math.ceil
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.commithealth.mobile.R
import com.commithealth.mobile.ui.theme.Fonts
import com.commithealth.mobile.ui.theme.Palette

private val ShadowColor = Color(0x143A7FA8)

/**
 * The pale gradient behind every screen, with the drawn pattern rising slowly like the
 * web's pattern-rise: the tiles move up by exactly one tile per loop, so it never jumps.
 */
@Composable
fun Backdrop(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val clock = frameClock()
    BoxWithConstraints(modifier.fillMaxSize().background(Palette.Background).clipToBounds()) {
        val tile = maxWidth * (PATTERN_HEIGHT / PATTERN_WIDTH)
        val tiles = ceil(maxHeight / tile).toInt() + 1
        val pattern = painterResource(R.drawable.bg_pattern)
        Column(
            Modifier
                .fillMaxWidth()
                .wrapContentHeight(Alignment.Top, unbounded = true)
                .graphicsLayer {
                    val loop = (clock.value % Motion.PATTERN_MS).toFloat() / Motion.PATTERN_MS
                    translationY = -loop * tile.toPx()
                }
        ) {
            repeat(tiles) {
                Image(pattern, null, Modifier.fillMaxWidth().height(tile), contentScale = ContentScale.FillBounds)
            }
        }
        content()
    }
}

private const val PATTERN_WIDTH = 360f
private const val PATTERN_HEIGHT = 800f

/** The white rounded window that holds a screen's content. */
@Composable
fun MainCard(
    modifier: Modifier = Modifier,
    padding: Dp = 20.dp,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier
            .fillMaxWidth()
            .shadow(32.dp, RoundedCornerShape(28.dp), ambientColor = ShadowColor, spotColor = ShadowColor)
            .background(Color.White, RoundedCornerShape(28.dp))
            .padding(padding),
        content = content
    )
}

/** Pale bordered box used for summaries, lists and tiles. */
fun Modifier.panel(radius: Dp = 20.dp, color: Color = Palette.Surface): Modifier =
    clip(RoundedCornerShape(radius))
        .background(color)
        .border(1.dp, Palette.Border, RoundedCornerShape(radius))

@Composable
fun IconBadge(icon: Int, size: Dp = 32.dp, iconSize: Dp = 16.dp, color: Color = Color.White) {
    Box(
        Modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.36f))
            .background(color)
            .border(1.dp, Palette.BorderStrong, RoundedCornerShape(size * 0.36f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(painterResource(icon), null, Modifier.size(iconSize), tint = Palette.Primary)
    }
}

@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Box(
        modifier
            .fillMaxWidth()
            .height(52.dp)
            .pressable(enabled, onClick = onClick)
            .clip(RoundedCornerShape(16.dp))
            .background(if (enabled) Palette.Button else SolidBrush(Palette.TextFaint)),
        contentAlignment = Alignment.Center
    ) {
        Text(text, style = Fonts.bold(15), color = Color.White)
    }
}

@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Box(
        modifier
            .fillMaxWidth()
            .height(52.dp)
            .pressable(enabled, onClick = onClick)
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White)
            .border(BorderStroke(1.dp, Palette.BorderStrong), RoundedCornerShape(16.dp)),
        contentAlignment = Alignment.Center
    ) {
        Text(text, style = Fonts.bold(15), color = if (enabled) Palette.Text else Palette.TextFaint)
    }
}

private fun SolidBrush(color: Color) = androidx.compose.ui.graphics.SolidColor(color)

/** Orange notice with an optional action, e.g. "걸음 수 권한이 꺼져 있어요 · 켜기". */
@Composable
fun WarningBanner(text: String, modifier: Modifier = Modifier, action: String? = null, onAction: () -> Unit = {}) {
    Row(
        modifier
            .fillMaxWidth()
            .shadow(12.dp, RoundedCornerShape(14.dp), ambientColor = ShadowColor, spotColor = ShadowColor)
            .clip(RoundedCornerShape(14.dp))
            .background(Palette.WarningSurface)
            .border(1.dp, Palette.WarningBorder, RoundedCornerShape(14.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(painterResource(R.drawable.ic_alert), null, Modifier.size(16.dp), tint = Palette.Warning)
        Text(text, style = Fonts.medium(13), color = Palette.Warning, modifier = Modifier.weight(1f))
        if (action != null) {
            Text(
                action,
                style = Fonts.bold(13),
                color = Palette.Primary,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(role = Role.Button, onClick = onAction)
                    .padding(horizontal = 6.dp, vertical = 4.dp)
            )
        }
    }
}

enum class Tab(val label: String, val icon: Int) {
    Today("오늘", R.drawable.ic_home),
    Records("기록", R.drawable.ic_chart),
    Settings("설정", R.drawable.ic_cog)
}

@Composable
fun TabBar(selected: Tab, onSelect: (Tab) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .shadow(24.dp, RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp), ambientColor = ShadowColor, spotColor = ShadowColor)
            .background(Color.White.copy(alpha = 0.95f), RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp))
            .navigationBarsPadding()
            .padding(top = 12.dp, bottom = 12.dp)
    ) {
        for (tab in Tab.entries) {
            val active = tab == selected
            val color by animateColorAsState(
                if (active) Palette.Primary else Palette.TextFaint,
                tween(250, easing = Motion.Standard),
                label = "tab color"
            )
            val lift by animateFloatAsState(if (active) 1f else 0f, tween(350, easing = Motion.Pop), label = "tab lift")
            Column(
                Modifier
                    .weight(1f)
                    .pressable(role = Role.Tab, onClick = { onSelect(tab) }),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    painterResource(tab.icon),
                    null,
                    Modifier
                        .size(20.dp)
                        .graphicsLayer {
                            val scale = 1f + 0.12f * lift
                            scaleX = scale
                            scaleY = scale
                            translationY = -2.dp.toPx() * lift
                        },
                    tint = color
                )
                Text(tab.label, style = if (active) Fonts.bold(12) else Fonts.medium(12), color = color)
            }
        }
    }
}

/** Back arrow, optional icon badge and title at the top of a sub screen. */
@Composable
fun TopBar(title: String, onBack: () -> Unit, icon: Int? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(
            painterResource(R.drawable.ic_back),
            contentDescription = "뒤로",
            tint = Palette.Text,
            modifier = Modifier
                .clip(RoundedCornerShape(8.dp))
                .clickable(role = Role.Button, onClick = onBack)
                .size(24.dp)
        )
        if (icon != null) IconBadge(icon, iconSize = 15.dp, color = Palette.Surface)
        Text(title, style = Fonts.bold(18), color = Palette.Text)
    }
}

/** Centered title and body used by the start and connect screens. */
@Composable
fun Headline(title: String, body: String, center: Boolean = false) {
    val align = if (center) TextAlign.Center else TextAlign.Start
    Text(title, style = Fonts.bold(22), color = Palette.Text, textAlign = align, modifier = Modifier.fillMaxWidth())
    Spacer(Modifier.height(8.dp))
    Text(body, style = Fonts.regular(14), color = Palette.TextMuted, textAlign = align, modifier = Modifier.fillMaxWidth())
}

@Composable
fun Gap(height: Dp) = Spacer(Modifier.height(height))

@Composable
fun HGap(width: Dp) = Spacer(Modifier.width(width))
