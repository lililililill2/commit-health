package com.commithealth.mobile

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class SyncPlanTest {
    private val today = LocalDate.of(2026, 11, 30)

    @Test
    fun linkedTodayUploadsOnlyToday() {
        assertEquals(listOf(today), syncDays(today, today))
    }

    @Test
    fun neverUploadsDaysBeforeTheLink() {
        assertEquals(
            listOf(today.minusDays(2), today.minusDays(1), today),
            syncDays(today, today.minusDays(2))
        )
    }

    @Test
    fun longLinksUploadTheEightDayServerWindow() {
        val days = syncDays(today, LocalDate.of(2026, 1, 1))
        assertEquals(8, days.size)
        assertEquals(today.minusDays(7), days.first())
        assertEquals(today, days.last())
    }

    @Test
    fun linkDateAfterTodayUploadsNothing() {
        assertEquals(emptyList<LocalDate>(), syncDays(today, today.plusDays(1)))
    }

    @Test
    fun metricsJsonKeepsNoDataAsNullAndRealZero() {
        val json = metricsJson(
            listOf(
                DailyMetric(today.minusDays(1), null, null),
                DailyMetric(today, 0, 1234)
            )
        )
        assertEquals(
            """{"days":[{"recordDate":"2026-11-29","steps":null,"distanceMeters":null},""" +
                """{"recordDate":"2026-11-30","steps":0,"distanceMeters":1234}]}""",
            json
        )
    }

    @Test
    fun jsonStringEscapesDeviceNames() {
        assertEquals("\"Galaxy \\\"S\\\" \\\\ \\u000a\"", jsonString("Galaxy \"S\" \\ \n"))
    }
}
