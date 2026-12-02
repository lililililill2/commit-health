package com.commithealth.mobile

import java.time.LocalDate
import java.time.ZoneId

/** Commit Health days always follow Korean time, whatever the phone's time zone is. */
internal val KOREA: ZoneId = ZoneId.of("Asia/Seoul")

/** Today plus the previous 7 days; matches the server's upload window. */
internal const val SYNC_WINDOW_DAYS = 8L

/** null means Health Connect had no data for the day, which differs from 0. */
internal data class DailyMetric(val date: LocalDate, val steps: Long?, val distanceMeters: Long?)

/** Days to upload: never before the phone was linked, never older than the window. */
internal fun syncDays(today: LocalDate, connectedOn: LocalDate): List<LocalDate> {
    val first = maxOf(connectedOn, today.minusDays(SYNC_WINDOW_DAYS - 1))
    return generateSequence(first) { it.plusDays(1) }.takeWhile { !it.isAfter(today) }.toList()
}

internal fun metricsJson(days: List<DailyMetric>): String =
    days.joinToString(separator = ",", prefix = """{"days":[""", postfix = "]}") {
        """{"recordDate":"${it.date}","steps":${it.steps},"distanceMeters":${it.distanceMeters}}"""
    }

internal fun jsonString(value: String): String = buildString {
    append('"')
    for (char in value) {
        when {
            char == '"' -> append("\\\"")
            char == '\\' -> append("\\\\")
            char < ' ' -> append("\\u%04x".format(char.code))
            else -> append(char)
        }
    }
    append('"')
}
