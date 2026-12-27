package com.commithealth.mobile

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RecordTextTest {
    // A Wednesday.
    private val today = LocalDate.of(2026, 12, 9)

    @Test
    fun formatsSleepLikeTheDesign() {
        assertEquals("7시간 45분", formatMinutes(465))
        assertEquals("45분", formatMinutes(45))
        assertEquals("8시간", formatMinutes(480))
    }

    @Test
    fun namesTheMealsEaten() {
        assertNull(mealLabel(emptyList()))
        assertEquals("아침만", mealLabel(listOf("BREAKFAST")))
        assertEquals("아침·저녁", mealLabel(listOf("DINNER", "BREAKFAST")))
        assertEquals("세 끼 다", mealLabel(listOf("LUNCH", "DINNER", "BREAKFAST")))
    }

    @Test
    fun keepsNotYetApartFromZero() {
        val empty = TodayRecords()
        for (kind in RecordKind.entries) assertNull(todayValue(kind, empty))
        assertEquals("안 마셨어요", todayValue(RecordKind.Caffeine, TodayRecords(caffeineMg = 0)))
        assertEquals("1,200mg", todayValue(RecordKind.Caffeine, TodayRecords(caffeineMg = 1200)))
    }

    @Test
    fun weekRunsMondayToSunday() {
        val week = periodDays(Period.Week, today)
        assertEquals(LocalDate.of(2026, 12, 7), week.first())
        assertEquals(LocalDate.of(2026, 12, 13), week.last())
    }

    @Test
    fun previousPeriodStopsAtTheSameDay() {
        val week = previousPeriodDays(Period.Week, today)
        assertEquals(LocalDate.of(2026, 11, 30), week.first())
        assertEquals(LocalDate.of(2026, 12, 2), week.last())
        val month = previousPeriodDays(Period.Month, today)
        assertEquals(LocalDate.of(2026, 11, 1), month.first())
        assertEquals(LocalDate.of(2026, 11, 9), month.last())
        // A shorter month has no 31st to compare with.
        assertEquals(30, previousPeriodDays(Period.Month, LocalDate.of(2026, 12, 31)).size)
    }

    @Test
    fun averagesRecordedDaysButCountsDoneDays() {
        val week = periodDays(Period.Week, today)
        val values = mapOf(week[0] to 400, week[1] to 500, week[2] to 0)
        assertEquals(300, summaryValue(RecordKind.Sleep, week, values))
        assertEquals(2, summaryValue(RecordKind.Stretching, week, values))
        assertNull(summaryValue(RecordKind.Sleep, week, emptyMap()))
        assertEquals("2일 했어요", summaryText(RecordKind.Stretching, 2))
        assertEquals("하루 6,663보", summaryText(RecordKind.Steps, 6663))
    }

    @Test
    fun comparesWithTheLastPeriod() {
        assertEquals("지난주 이맘때보다 25분 더 잤어요!", insight(RecordKind.Sleep, Period.Week, 450, 425, null))
        assertEquals("기록이 쌓이면 지난달과 비교해 줄게요.", insight(RecordKind.Sleep, Period.Month, 450, null, null))
        assertEquals(
            "지난달 이맘때는 3일 했어요. 조금만 더 해 봐요.",
            insight(RecordKind.Meditation, Period.Month, 1, 3, null)
        )
    }

    @Test
    fun laysOutThirteenWeeksEndingThisWeek() {
        val weeks = heatWeeks(today)
        assertEquals(13, weeks.size)
        assertEquals(LocalDate.of(2026, 12, 7), weeks.last().days.first())
        assertEquals("12월", weeks.single { it.days.contains(LocalDate.of(2026, 12, 1)) }.month)
        assertEquals(listOf(0, 1, 2, 2, 3, 3, 4), (0..6).map(::heatLevel))
    }

    @Test
    fun cheersTowardTheDailyTarget() {
        assertEquals("오늘은 아직 시작 전이에요", progressText(0, 4).first)
        assertEquals("2개만 더 하면 오늘 목표 끝", progressText(2, 4).second)
        assertEquals("오늘 목표 끝! 잘했어요", progressText(5, 4).second)
    }
}
