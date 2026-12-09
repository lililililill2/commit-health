package com.commithealth.mobile.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.commithealth.mobile.DailyRecords
import com.commithealth.mobile.Goals
import com.commithealth.mobile.Period
import com.commithealth.mobile.R
import com.commithealth.mobile.RecordKind
import com.commithealth.mobile.countsDays
import com.commithealth.mobile.goalOf
import com.commithealth.mobile.insight
import com.commithealth.mobile.periodDays
import com.commithealth.mobile.previousPeriodDays
import com.commithealth.mobile.summaryText
import com.commithealth.mobile.summaryValue
import com.commithealth.mobile.ui.theme.Fonts
import com.commithealth.mobile.ui.theme.Palette
import com.commithealth.mobile.valueText
import java.time.LocalDate

private val WEEKDAYS = listOf("월", "화", "수", "목", "금", "토", "일")

/** 기록 tab: one row per record with this week's summary and a small graph. */
@Composable
internal fun RecordsScreen(dailies: Map<RecordKind, DailyRecords>, today: LocalDate, failed: Boolean, onOpen: (RecordKind) -> Unit) {
    MainCard {
        Text("기록", style = Fonts.bold(20), color = Palette.Text)
        Text("이번 주", style = Fonts.medium(12), color = Palette.TextMuted)
        Gap(14.dp)
        if (dailies.isEmpty()) {
            if (failed) {
                Text("기록을 불러오지 못했어요. 당겨서 다시 시도해 주세요.", style = Fonts.regular(13), color = Palette.TextMuted)
            } else {
                IndeterminateBar()
            }
            return@MainCard
        }
        val entrance = rememberEntrance(Unit, durationMs = 1_000)
        val progress = { entrance.value }
        val count = RecordKind.entries.size
        Column(Modifier.fillMaxWidth().panel().padding(4.dp)) {
            RecordKind.entries.forEachIndexed { index, kind ->
                val values = dailies[kind]?.values.orEmpty()
                val week = periodDays(Period.Week, today)
                Row(
                    Modifier
                        .fillMaxWidth()
                        .riseIn(progress, index, count, distance = 16f)
                        .clip(RoundedCornerShape(16.dp))
                        .clickable(role = Role.Button) { onOpen(kind) }
                        .padding(10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconBadge(kind.icon, size = 34.dp, iconSize = 16.dp, color = Palette.Surface)
                    Column(Modifier.weight(1f)) {
                        Text(kind.label, style = Fonts.bold(14), color = Palette.Text)
                        Text(
                            summaryText(kind, summaryValue(kind, week, values)),
                            style = Fonts.regular(12),
                            color = Palette.TextMuted
                        )
                    }
                    MiniBars(
                        week.map { values[it] },
                        week.indexOf(today),
                        { Motion.Rise.transform(stagger(progress(), index, count)) },
                        Modifier.size(48.dp, 22.dp)
                    )
                    Icon(painterResource(R.drawable.ic_chevron), null, Modifier.size(14.dp), tint = Palette.TextFaint)
                }
            }
        }
    }
}

@Composable
private fun MiniBars(values: List<Int?>, todayIndex: Int, grow: () -> Float, modifier: Modifier) {
    val max = values.maxOf { it ?: 0 }.coerceAtLeast(1)
    Canvas(modifier) {
        val width = 4.dp.toPx()
        val step = (size.width - width) / (values.size - 1)
        val scale = grow()
        values.forEachIndexed { index, value ->
            val full = if (value == null) 0f else (value.toFloat() / max * size.height).coerceAtLeast(5.dp.toPx())
            val height = full * scale
            if (height > 0f) {
                drawRoundRect(
                    color = if (index == todayIndex) Palette.Primary else Palette.BarMuted,
                    topLeft = Offset(index * step, size.height - height),
                    size = Size(width, height),
                    cornerRadius = CornerRadius(2.dp.toPx())
                )
            }
        }
    }
}

@Composable
internal fun RecordDetailScreen(
    kind: RecordKind,
    daily: DailyRecords?,
    goals: Goals?,
    today: LocalDate,
    onBack: () -> Unit
) {
    var period by rememberSaveable { mutableStateOf(Period.Week) }
    MainCard {
        TopBar(kind.label, onBack, kind.icon)
        Gap(16.dp)
        Row(
            Modifier
                .clip(RoundedCornerShape(12.dp))
                .background(Palette.Segment)
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            for ((value, label) in listOf(Period.Week to "이번 주", Period.Month to "이번 달")) {
                val active = period == value
                val background by animateColorAsState(
                    if (active) Color.White else Color.White.copy(alpha = 0f),
                    tween(250, easing = Motion.Standard),
                    label = "segment"
                )
                val color by animateColorAsState(
                    if (active) Palette.PrimaryDark else Palette.TextMuted,
                    tween(250, easing = Motion.Standard),
                    label = "segment text"
                )
                Text(
                    label,
                    style = if (active) Fonts.bold(13) else Fonts.medium(13),
                    color = color,
                    modifier = Modifier
                        .clip(RoundedCornerShape(9.dp))
                        .background(background)
                        .clickable(role = Role.Tab) { period = value }
                        .padding(horizontal = 14.dp, vertical = 7.dp)
                )
            }
        }
        Gap(16.dp)
        if (daily == null) {
            IndeterminateBar()
            return@MainCard
        }
        val days = periodDays(period, today)
        val current = summaryValue(kind, days, daily.values)
        val previous = summaryValue(kind, previousPeriodDays(period, today), daily.values)
        // Replays when the period changes, so the new bars grow in again.
        val entrance = rememberEntrance(period, durationMs = 900)
        val progress = { entrance.value }
        Column(Modifier.fillMaxWidth().riseIn(progress, 0, 3).panel().padding(18.dp)) {
            Text(if (countsDays(kind)) "한 날" else "평균", style = Fonts.medium(12), color = Palette.TextMuted)
            AnimatedContent(
                current,
                transitionSpec = { fadeIn(tween(Motion.RISE_MS)).togetherWith(fadeOut(tween(200))) },
                label = "summary"
            ) { shown ->
                Text(
                    when {
                        shown == null -> "기록 없음"
                        countsDays(kind) -> "${shown}일"
                        else -> valueText(kind, shown)
                    },
                    style = Fonts.bold(26),
                    color = if (shown == null) Palette.TextFaint else Palette.Primary
                )
            }
            Gap(14.dp)
            if (countsDays(kind)) {
                DoneDays(days, daily.values, today, progress)
            } else {
                Bars(kind, days, daily.values, today, goalOf(kind, goals), period, progress)
            }
        }
        Gap(16.dp)
        AnimatedContent(
            insight(kind, period, current, previous, goals),
            Modifier.riseIn(progress, 2, 3),
            transitionSpec = { fadeIn(tween(Motion.RISE_MS)).togetherWith(fadeOut(tween(200))) },
            label = "insight"
        ) { text ->
            Text(
                text,
                style = Fonts.medium(13),
                color = Palette.Text,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomEnd = 18.dp, bottomStart = 6.dp))
                    .background(Palette.Bubble)
                    .padding(14.dp)
            )
        }
        Gap(16.dp)
        Text(
            "기록 수정은 웹에서 할 수 있어요",
            style = Fonts.regular(12),
            color = Palette.TextMuted,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun Bars(
    kind: RecordKind,
    days: List<LocalDate>,
    values: Map<LocalDate, Int>,
    today: LocalDate,
    goal: Int?,
    period: Period,
    entrance: () -> Float
) {
    val max = (days.maxOf { values[it] ?: 0 }.coerceAtLeast(goal ?: 0) * 1.15f).coerceAtLeast(1f)
    Box(Modifier.fillMaxWidth().height(140.dp)) {
        Canvas(Modifier.fillMaxWidth().height(140.dp)) {
            val slot = size.width / days.size
            val barWidth = if (period == Period.Week) 20.dp.toPx() else (slot * 0.6f)
            days.forEachIndexed { index, day ->
                val value = values[day] ?: return@forEachIndexed
                // bar-grow: each bar rises from the baseline a little after the one before.
                val grow = Motion.Rise.transform(stagger(entrance(), index, days.size, spread = 0.4f))
                val height = (value / max * size.height).coerceAtLeast(4.dp.toPx()) * grow
                if (height <= 0f) return@forEachIndexed
                val left = index * slot + (slot - barWidth) / 2
                drawRoundRect(
                    brush = if (day == today) Palette.BarToday else Palette.Bar,
                    topLeft = Offset(left, size.height - height),
                    size = Size(barWidth, height),
                    cornerRadius = CornerRadius(minOf(7.dp.toPx(), barWidth / 2))
                )
            }
            if (goal != null) {
                val y = size.height - goal / max * size.height
                // line-draw: the goal line runs across from the left.
                val reach = Motion.Rise.transform(entrance())
                drawLine(
                    color = Palette.PrimaryLight,
                    start = Offset(0f, y),
                    end = Offset(size.width * reach, y),
                    strokeWidth = 1.5.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))
                )
            }
        }
        if (goal != null) {
            Text(
                "목표 ${valueText(kind, goal)}",
                style = Fonts.medium(11),
                color = Palette.PrimaryLight,
                modifier = Modifier.align(Alignment.TopEnd)
            )
        }
    }
    Gap(6.dp)
    if (period == Period.Week) {
        Row(Modifier.fillMaxWidth()) {
            days.forEachIndexed { index, day ->
                Text(
                    WEEKDAYS[index],
                    style = if (day == today) Fonts.bold(11) else Fonts.regular(11),
                    color = if (day == today) Palette.Primary else Palette.TextMuted,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    } else {
        Row(Modifier.fillMaxWidth()) {
            Text("1일", style = Fonts.regular(11), color = Palette.TextMuted, modifier = Modifier.weight(1f))
            Text("${days.size}일", style = Fonts.regular(11), color = Palette.TextMuted)
        }
    }
}

/** Stretching and meditation: one square per day, filled when done. */
@Composable
private fun DoneDays(days: List<LocalDate>, values: Map<LocalDate, Int>, today: LocalDate, entrance: () -> Float) {
    val columns = 7
    days.chunked(columns).forEachIndexed { row, week ->
        Row(Modifier.fillMaxWidth()) {
            for (index in 0 until columns) {
                val day = week.getOrNull(index)
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    if (day != null) {
                        val done = (values[day] ?: 0) > 0
                        val order = row * columns + index
                        Box(
                            Modifier
                                .size(26.dp)
                                .graphicsLayer {
                                    val local = stagger(entrance(), order, days.size, spread = 0.6f)
                                    val eased = Motion.Pop.transform(local)
                                    alpha = local
                                    scaleX = 0.6f + 0.4f * eased
                                    scaleY = 0.6f + 0.4f * eased
                                }
                                .clip(RoundedCornerShape(8.dp))
                                .background(
                                    when {
                                        done && day == today -> Palette.Primary
                                        done -> Palette.PrimaryLight
                                        else -> Palette.Heat[0]
                                    }
                                )
                        )
                        Gap(4.dp)
                        Text(
                            if (days.size == columns) WEEKDAYS[index] else "${day.dayOfMonth}",
                            style = if (day == today) Fonts.bold(11) else Fonts.regular(11),
                            color = if (day == today) Palette.Primary else Palette.TextMuted
                        )
                    } else {
                        Box(Modifier.width(26.dp))
                    }
                }
            }
        }
        Gap(8.dp)
    }
}
