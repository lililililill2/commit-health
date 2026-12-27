package com.commithealth.mobile

import java.text.NumberFormat
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters
import kotlin.math.abs
import kotlin.math.roundToInt

/** Pure text and layout rules for the today and records screens (unit-tested). */

internal fun number(value: Number): String = NumberFormat.getIntegerInstance().format(value)

internal fun formatMinutes(minutes: Int): String {
    val hours = minutes / 60
    val rest = minutes % 60
    return when {
        hours == 0 -> "${rest}분"
        rest == 0 -> "${hours}시간"
        else -> "${hours}시간 ${rest}분"
    }
}

private val MEAL_NAMES = linkedMapOf("BREAKFAST" to "아침", "LUNCH" to "점심", "DINNER" to "저녁")

/** "아침만", "아침·저녁", "세 끼 다"; null when no meal was eaten yet. */
internal fun mealLabel(kinds: List<String>): String? {
    val eaten = MEAL_NAMES.filterKeys { it in kinds }.values.toList()
    return when (eaten.size) {
        0 -> null
        1 -> "${eaten[0]}만"
        3 -> "세 끼 다"
        else -> eaten.joinToString("·")
    }
}

/** Today's tile value for each hand-entered record; null shows "오늘은 아직". */
internal fun todayValue(kind: RecordKind, records: TodayRecords): String? = when (kind) {
    RecordKind.Sleep -> records.sleepMinutes?.let(::formatMinutes)
    RecordKind.Condition -> records.conditionScore?.let { "${it}점" }
    RecordKind.Meal -> mealLabel(records.meals)
    RecordKind.Caffeine -> records.caffeineMg?.let { if (it == 0) "안 마셨어요" else "${number(it)}mg" }
    RecordKind.Stretching -> records.stretching?.let { "${it}번 했어요" }
    RecordKind.Meditation -> records.meditationMinutes?.let { if (it == 0) "했어요" else "${it}분" }
    RecordKind.Steps -> null
}

/** Value shown for one day or an average: "7시간 12분", "70점", "6,663보". */
internal fun valueText(kind: RecordKind, value: Int): String = when (kind) {
    RecordKind.Sleep -> formatMinutes(value)
    RecordKind.Condition -> "${value}점"
    RecordKind.Meal -> "${value}끼"
    RecordKind.Caffeine -> "${number(value)}mg"
    RecordKind.Stretching -> "${value}번"
    RecordKind.Meditation -> "${value}분"
    RecordKind.Steps -> "${number(value)}보"
}

/** Stretching and meditation count the days done; the others average the recorded days. */
internal fun countsDays(kind: RecordKind) =
    kind == RecordKind.Stretching || kind == RecordKind.Meditation

internal enum class Period { Week, Month }

/** Days of the current week (Monday first) or month that include [today]. */
internal fun periodDays(period: Period, today: LocalDate): List<LocalDate> = when (period) {
    Period.Week -> {
        val monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        (0L until 7L).map { monday.plusDays(it) }
    }
    Period.Month -> (1..today.lengthOfMonth()).map { today.withDayOfMonth(it) }
}

/** The same days of the previous week or month, up to today's place in it, so both sides are equally long. */
internal fun previousPeriodDays(period: Period, today: LocalDate): List<LocalDate> = when (period) {
    Period.Week -> periodDays(period, today).filter { it <= today }.map { it.minusWeeks(1) }
    Period.Month -> periodDays(period, today.minusMonths(1)).filter { it.dayOfMonth <= today.dayOfMonth }
}

/** Average of recorded days (or the number of days done); null when nothing was recorded. */
internal fun summaryValue(kind: RecordKind, days: List<LocalDate>, values: Map<LocalDate, Int>): Int? {
    val recorded = days.mapNotNull { values[it] }
    if (recorded.isEmpty()) return null
    if (countsDays(kind)) return recorded.count { it > 0 }
    return (recorded.sum().toDouble() / recorded.size).roundToInt()
}

/** "평균 7시간 12분" for the records list; days are counted for stretching and meditation. */
internal fun summaryText(kind: RecordKind, value: Int?): String = when {
    value == null -> "아직 기록이 없어요"
    countsDays(kind) -> if (value == 0) "아직 안 했어요" else "${value}일 했어요"
    kind == RecordKind.Meal -> "하루 ${value}끼"
    kind == RecordKind.Caffeine || kind == RecordKind.Steps -> "하루 ${valueText(kind, value)}"
    else -> "평균 ${valueText(kind, value)}"
}

/** One friendly sentence comparing this period with the previous one. */
internal fun insight(kind: RecordKind, period: Period, current: Int?, previous: Int?, goals: Goals?): String {
    val week = period == Period.Week
    val before = if (week) "지난주 이맘때" else "지난달 이맘때"
    val alike = "${before}와"
    if (current == null) return "아직 기록이 없어요. 웹에서 기록하면 여기에 보여요."
    if (previous == null) return "기록이 쌓이면 ${if (week) "지난주와" else "지난달과"} 비교해 줄게요."
    val diff = current - previous
    return when (kind) {
        RecordKind.Sleep -> when {
            abs(diff) < 10 -> "${alike} 비슷하게 잤어요. 이대로 쭉 가 봐요!"
            diff > 0 -> "${before}보다 ${formatMinutes(diff)} 더 잤어요!"
            else -> "${before}보다 ${formatMinutes(-diff)} 덜 잤어요. 오늘은 일찍 자 봐요."
        }
        RecordKind.Condition -> when {
            diff == 0 -> "${alike} 컨디션이 비슷해요."
            diff > 0 -> "${before}보다 평균 ${diff}점 올랐어요!"
            else -> "${before}보다 평균 ${-diff}점 내려갔어요. 푹 쉬어 가요."
        }
        RecordKind.Meal -> when {
            diff == 0 -> "${before}처럼 하루 ${current}끼 먹었어요."
            diff > 0 -> "${before}보다 끼니를 잘 챙겼어요!"
            else -> "${before}보다 끼니를 덜 챙겼어요. 한 끼 더 챙겨 봐요."
        }
        RecordKind.Caffeine -> {
            val limit = goals?.caffeineLimitMg
            when {
                limit != null && current > limit -> "하루 평균이 목표 ${number(limit)}mg보다 많아요."
                diff < 0 -> "${before}보다 하루 ${number(-diff)}mg 덜 마셨어요!"
                diff > 0 -> "${before}보다 하루 ${number(diff)}mg 더 마셨어요."
                else -> "${alike} 비슷하게 마셨어요."
            }
        }
        RecordKind.Stretching, RecordKind.Meditation -> when {
            diff > 0 -> "${before}보다 ${diff}일 더 했어요!"
            diff < 0 -> "${before}는 ${previous}일 했어요. 조금만 더 해 봐요."
            else -> "${before}처럼 ${current}일 했어요."
        }
        RecordKind.Steps -> when {
            abs(diff) < 100 -> "${alike} 비슷하게 걸었어요."
            diff > 0 -> "${before}보다 하루 ${number(diff)}보 더 걸었어요!"
            else -> "${before}보다 하루 ${number(-diff)}보 덜 걸었어요."
        }
    }
}

/** The goal line on a record's graph, when the user has one for it. */
internal fun goalOf(kind: RecordKind, goals: Goals?): Int? = when (kind) {
    RecordKind.Sleep -> goals?.sleepGoalMinutes
    RecordKind.Caffeine -> goals?.caffeineLimitMg
    RecordKind.Steps -> goals?.stepsGoal
    else -> null
}

/** 0 = no record, then four shades for 1, 2–3, 4–5 and all six records. */
internal fun heatLevel(count: Int): Int = when {
    count <= 0 -> 0
    count == 1 -> 1
    count <= 3 -> 2
    count <= 5 -> 3
    else -> 4
}

internal data class HeatWeek(val month: String?, val days: List<LocalDate>)

/** The last [weeks] Monday-to-Sunday weeks up to [today]; a week starting a month is labeled. */
internal fun heatWeeks(today: LocalDate, weeks: Int = 13): List<HeatWeek> {
    val thisMonday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    return (weeks - 1 downTo 0).map { back ->
        val monday = thisMonday.minusWeeks(back.toLong())
        val days = (0L until 7L).map { monday.plusDays(it) }
        val first = days.firstOrNull { it.dayOfMonth == 1 }
        HeatWeek(first?.let { "${it.monthValue}월" }, days)
    }
}

/** "오늘 2개 했어요!" headline and the line below it. */
internal fun progressText(done: Int, target: Int): Pair<String, String> = when {
    done == 0 -> "오늘은 아직 시작 전이에요" to "첫 기록을 남기러 가 볼까요?"
    done >= target -> "오늘 ${done}개 했어요!" to "오늘 목표 끝! 잘했어요"
    else -> "오늘 ${done}개 했어요!" to "${target - done}개만 더 하면 오늘 목표 끝"
}
