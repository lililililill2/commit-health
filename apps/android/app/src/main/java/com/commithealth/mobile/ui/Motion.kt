package com.commithealth.mobile.ui

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.AnimationVector1D
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

/** Motion shared with the web (globals.css): things rise from below, bars grow, cells pop. */
object Motion {
    /** cubic-bezier(0.22, 1, 0.36, 1): quick start, soft landing. */
    val Rise = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    /** cubic-bezier(0.34, 1.56, 0.64, 1): a small overshoot for heatmap cells. */
    val Pop = CubicBezierEasing(0.34f, 1.56f, 0.64f, 1f)
    val Standard: Easing = FastOutSlowInEasing
    const val RISE_MS = 600
    const val GROW_MS = 700
    /** One background tile rises in this time, like the web's pattern-rise. */
    const val PATTERN_MS = 45_000
}

/** False when the user turned animations off in the system settings. */
@Composable
fun motionEnabled(): Boolean {
    val resolver = LocalContext.current.contentResolver
    return remember(resolver) {
        Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
    }
}

/**
 * Runs 0 → 1 once, linearly, when [key] first appears or changes. Items read it inside
 * graphicsLayer or draw blocks and apply their own easing, so the frames do not recompose.
 */
@Composable
fun rememberEntrance(key: Any?, durationMs: Int = Motion.GROW_MS, delayMs: Int = 0): Animatable<Float, AnimationVector1D> {
    val enabled = motionEnabled()
    val progress = remember(key) { Animatable(if (enabled) 0f else 1f) }
    LaunchedEffect(key) {
        progress.animateTo(1f, tween(durationMs, delayMs, LinearEasing))
    }
    return progress
}

/** The part of a shared 0 → 1 [progress] that belongs to item [index] of [count]. */
fun stagger(progress: Float, index: Int, count: Int, spread: Float = 0.5f): Float {
    if (count <= 1) return progress
    val start = spread * index / (count - 1)
    return ((progress - start) / (1f - spread)).coerceIn(0f, 1f)
}

/** Fades and lifts item [index] of [count] in, like the web's graph-rise. */
fun Modifier.riseIn(progress: () -> Float, index: Int = 0, count: Int = 1, distance: Float = 24f): Modifier =
    graphicsLayer {
        val local = Motion.Rise.transform(stagger(progress(), index, count))
        alpha = local
        translationY = (1f - local) * distance.dp.toPx()
    }

/**
 * A clock in milliseconds shared by every screen, so the background pattern keeps its
 * place when one screen replaces another. Stays at 0 when animations are off.
 */
@Composable
fun frameClock(): State<Long> {
    val enabled = motionEnabled()
    return produceState(0L, enabled) {
        if (!enabled) return@produceState
        while (true) withFrameMillis { value = it }
    }
}

/** Clickable that shrinks slightly while pressed. */
@Composable
fun Modifier.pressable(enabled: Boolean = true, role: Role = Role.Button, onClick: () -> Unit): Modifier {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        if (pressed) 0.97f else 1f,
        tween(if (pressed) 100 else 250, easing = Motion.Standard),
        label = "press"
    )
    return graphicsLayer {
        scaleX = scale
        scaleY = scale
    }.clickable(interaction, indication = null, enabled = enabled, role = role, onClick = onClick)
}
