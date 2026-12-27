package com.commithealth.mobile.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import kotlin.math.roundToLong
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.commithealth.mobile.HomeData
import com.commithealth.mobile.R
import com.commithealth.mobile.RecordKind
import com.commithealth.mobile.heatLevel
import com.commithealth.mobile.heatWeeks
import com.commithealth.mobile.number
import com.commithealth.mobile.progressText
import com.commithealth.mobile.todayValue
import com.commithealth.mobile.ui.theme.Fonts
import com.commithealth.mobile.ui.theme.Palette
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Steps come from the phone, not from the server, so they are passed separately. */
data class StepsInfo(
    val steps: Long?,
    val distanceMeters: Long?,
    val syncedAt: Instant?,
    val permissionOff: Boolean,
    val unavailable: Boolean
)

private val DATE = DateTimeFormatter.ofPattern("M월 d일 EEEE", Locale.KOREAN)
private val TIME = DateTimeFormatter.ofPattern("HH:mm")

@Composable
internal fun TodayScreen(
    home: HomeData?,
    face: ImageBitmap?,
    today: LocalDate,
    zone: ZoneId,
    steps: StepsInfo,
    refreshing: Boolean,
    onOpen: (RecordKind) -> Unit,
    onQuickRecord: () -> Unit
) {
    MainCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(today.format(DATE), style = Fonts.regular(12), color = Palette.TextMuted)
                Text(
                    home?.nickname?.let { "안녕하세요, ${it}님" } ?: "안녕하세요!",
                    style = Fonts.bold(19),
                    color = Palette.Text
                )
            }
            ProfileFace(home?.nickname, face, 40)
        }
        AnimatedVisibility(
            refreshing,
            Modifier.align(Alignment.CenterHorizontally),
            enter = fadeIn(tween(Motion.RISE_MS)) + expandVertically(tween(Motion.RISE_MS, easing = Motion.Rise)),
            exit = fadeOut(tween(250)) + shrinkVertically(tween(350, easing = Motion.Standard))
        ) {
            RefreshingChip(Modifier.padding(top = 12.dp))
        }
        Gap(16.dp)
        if (home == null) {
            IndeterminateBar()
            return@MainCard
        }
        // One clock for the whole screen; each part takes its own slice of it.
        val entrance = rememberEntrance(Unit, durationMs = 1_100)
        val progress = { entrance.value }
        val parts = 7
        val done = home.counts[home.today] ?: 0
        val target = home.goals?.dailyRecordTarget ?: 4
        ProgressCard(done, target, Modifier.riseIn(progress, 0, parts))
        Gap(12.dp)
        HeatmapCard(home, progress, Modifier.riseIn(progress, 1, parts))
        Gap(24.dp)
        Text("오늘 기록", style = Fonts.bold(16), color = Palette.Text, modifier = Modifier.riseIn(progress, 2, parts))
        Gap(10.dp)
        QuickRecordEntry(Modifier.riseIn(progress, 2, parts), onQuickRecord)
        Gap(10.dp)
        val kinds = RecordKind.entries.filter { it != RecordKind.Steps }
        kinds.chunked(2).forEachIndexed { index, row ->
            Row(Modifier.riseIn(progress, 3 + index, parts), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (kind in row) {
                    RecordTile(kind, todayValue(kind, home.records), Modifier.weight(1f)) { onOpen(kind) }
                }
            }
            Gap(10.dp)
        }
        StepsTile(steps, zone, Modifier.riseIn(progress, 6, parts)) { onOpen(RecordKind.Steps) }
    }
}

/** The character's face, or the name's first letter until it is drawn. */
@Composable
fun ProfileFace(nickname: String?, face: ImageBitmap?, size: Int) {
    Box(
        Modifier
            .size(size.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (face != null) Palette.FaceBackground else if (size > 40) Color.White else Palette.Surface)
            .border(1.dp, Palette.BorderStrong, RoundedCornerShape(12.dp)),
        contentAlignment = Alignment.Center
    ) {
        if (face != null) Image(face, null, Modifier.fillMaxSize())
        else Text(nickname?.take(1) ?: "C", style = Fonts.bold(if (size > 40) 17 else 15), color = Palette.Primary)
    }
}

@Composable
private fun RefreshingChip(modifier: Modifier) {
    val spin by rememberInfiniteTransition(label = "sync").animateFloat(
        0f,
        360f,
        infiniteRepeatable(tween(1_000, easing = LinearEasing)),
        label = "sync spin"
    )
    Row(
        modifier
            .clip(RoundedCornerShape(10.dp))
            .background(Palette.Chip)
            .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(R.drawable.ic_sync),
            null,
            Modifier.size(14.dp).graphicsLayer { rotationZ = spin },
            tint = Palette.Primary
        )
        Text("새로 고치는 중", style = Fonts.medium(12), color = Palette.Primary)
    }
}

@Composable
private fun ProgressCard(done: Int, target: Int, modifier: Modifier) {
    val (title, body) = progressText(done, target)
    val fraction = (done.toFloat() / target).coerceIn(0f, 1f)
    val fill = remember { Animatable(0f) }
    LaunchedEffect(fraction) {
        fill.animateTo(fraction, tween(Motion.GROW_MS, delayMillis = 250, easing = Motion.Rise))
    }
    Column(modifier.fillMaxWidth().panel().padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, style = Fonts.bold(15), color = Palette.Text)
                Text(body, style = Fonts.regular(12), color = Palette.TextMuted)
            }
            AnimatedContent(
                done,
                transitionSpec = {
                    (slideInVertically(tween(Motion.RISE_MS, easing = Motion.Rise)) { it } + fadeIn())
                        .togetherWith(slideOutVertically(tween(300)) { -it } + fadeOut(tween(200)))
                },
                label = "done"
            ) { count ->
                Text("$count / $target", style = Fonts.bold(17), color = Palette.Primary)
            }
        }
        Gap(10.dp)
        Box(
            Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(RoundedCornerShape(4.dp))
                .background(Palette.Track)
                .drawBehind {
                    val width = size.width * fill.value
                    if (width > 0f) {
                        drawRoundRect(
                            Palette.Progress,
                            size = Size(width, size.height),
                            cornerRadius = CornerRadius(4.dp.toPx())
                        )
                    }
                }
        )
    }
}

private const val CELL = 14
private const val GAP = 3

@Composable
private fun HeatmapCard(home: HomeData, entrance: () -> Float, modifier: Modifier) {
    val weeks = heatWeeks(home.today)
    val shown = weeks.flatMap { it.days }.count { (home.counts[it] ?: 0) > 0 }
    Column(modifier.fillMaxWidth().panel().padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("커밋 기록", style = Fonts.bold(15), color = Palette.Text)
                Text("최근 3개월 · ${shown}일 기록", style = Fonts.regular(12), color = Palette.TextMuted)
            }
            if (home.streak > 0) {
                Text(
                    "연속 ${home.streak}일째",
                    style = Fonts.bold(12),
                    color = Palette.Primary,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(Palette.Chip)
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                )
            }
        }
        Gap(12.dp)
        Row(Modifier.align(Alignment.CenterHorizontally)) {
            Column(Modifier.width(20.dp)) {
                Gap(16.dp)
                for (index in 0 until 7) {
                    Box(Modifier.height((CELL + GAP).dp)) {
                        val label = when (index) { 0 -> "월"; 2 -> "수"; 4 -> "금"; else -> null }
                        if (label != null) Text(label, style = Fonts.regular(11), color = Palette.TextMuted)
                    }
                }
            }
            weeks.forEachIndexed { column, week ->
                Column(Modifier.width((CELL + GAP).dp)) {
                    Box(Modifier.height(16.dp)) {
                        if (week.month != null) {
                            Text(
                                week.month,
                                style = Fonts.regular(11),
                                color = Palette.TextMuted,
                                softWrap = false,
                                modifier = Modifier.wrapContentWidth(Alignment.Start, unbounded = true)
                            )
                        }
                    }
                    for (day in week.days) {
                        val future = day.isAfter(home.today)
                        Box(
                            Modifier
                                .padding(bottom = GAP.dp)
                                .size(CELL.dp)
                                .graphicsLayer {
                                    // cell-pop: columns pop in from left to right after the card rises.
                                    val local = stagger(entrance(), column + 2, weeks.size + 2, spread = 0.75f)
                                    val eased = Motion.Pop.transform(local)
                                    alpha = local
                                    scaleX = 0.6f + 0.4f * eased
                                    scaleY = 0.6f + 0.4f * eased
                                }
                                .clip(RoundedCornerShape(4.dp))
                                .background(
                                    if (future) Color.Transparent
                                    else Palette.Heat[heatLevel(home.counts[day] ?: 0)]
                                )
                                .then(
                                    if (day == home.today) {
                                        Modifier.border(1.5.dp, Palette.Primary, RoundedCornerShape(4.dp))
                                    } else Modifier
                                )
                        )
                    }
                }
            }
        }
        Gap(8.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("적음", style = Fonts.regular(11), color = Palette.TextMuted)
            for (color in Palette.Heat) {
                Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(color))
            }
            Text("많음", style = Fonts.regular(11), color = Palette.TextMuted)
        }
    }
}

@Composable
private fun RecordTile(kind: RecordKind, value: String?, modifier: Modifier, onClick: () -> Unit) {
    Row(
        modifier
            .height(66.dp)
            .pressable(onClick = onClick)
            .panel(16.dp, if (value == null) Palette.SurfaceFaint else Palette.Surface)
            .padding(10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconBadge(kind.icon)
        Column {
            Text(kind.label, style = Fonts.medium(12), color = Palette.TextMuted)
            Text(
                value ?: "오늘은 아직",
                style = Fonts.bold(14),
                color = if (value == null) Palette.TextFaint else Palette.Text,
                maxLines = 1
            )
        }
    }
}

@Composable
private fun StepsTile(steps: StepsInfo, zone: ZoneId, modifier: Modifier, onClick: () -> Unit) {
    val note = when {
        steps.unavailable -> "Health Connect 없음"
        steps.permissionOff -> "권한이 꺼져 있어요"
        steps.syncedAt != null -> "자동 · ${steps.syncedAt.atZone(zone).format(TIME)}"
        else -> "자동"
    }
    val counted = rememberCountUp(steps.steps)
    Row(
        modifier
            .fillMaxWidth()
            .height(84.dp)
            .pressable(onClick = onClick)
            .panel(16.dp)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconBadge(RecordKind.Steps.icon, size = 40.dp, iconSize = 20.dp)
        HGap(12.dp)
        Column(Modifier.weight(1f)) {
            Text("걸음 수", style = Fonts.medium(12), color = Palette.TextMuted)
            Text(
                counted?.let { "${number(it)}보" } ?: "—",
                style = Fonts.bold(18),
                color = if (steps.steps == null) Palette.TextFaint else Palette.Text
            )
            Text(note, style = Fonts.regular(11), color = Palette.TextMuted)
        }
        Column(horizontalAlignment = Alignment.End) {
            Text("이동 거리", style = Fonts.medium(12), color = Palette.TextMuted)
            Text(
                steps.distanceMeters?.let { "%.1f km".format(it / 1_000.0) } ?: "—",
                style = Fonts.bold(18),
                color = if (steps.distanceMeters == null) Palette.TextFaint else Palette.Text
            )
            Text(" ", style = Fonts.regular(11))
        }
    }
}

/** Counts up to [target] when it first arrives or changes, so new numbers roll in. */
@Composable
private fun rememberCountUp(target: Long?): Long? {
    if (target == null) return null
    val value = remember { Animatable(0f) }
    LaunchedEffect(target) {
        value.animateTo(target.toFloat(), tween(900, easing = Motion.Rise))
    }
    return value.value.roundToLong()
}
