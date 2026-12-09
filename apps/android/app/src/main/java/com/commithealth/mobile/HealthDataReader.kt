package com.commithealth.mobile

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByDurationRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import kotlin.math.roundToLong

internal object HealthReadPermissions {
    val steps = HealthPermission.getReadPermission(StepsRecord::class)
    val distance = HealthPermission.getReadPermission(DistanceRecord::class)
    val all = setOf(steps, distance)
    /** Lets the periodic worker read while the app is closed (Android 14+ Health Connect). */
    const val background = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
}

/** All methods are called on Dispatchers.IO. */
internal class HealthDataReader(private val client: HealthConnectClient) {
    suspend fun missingPermissions(): Set<String> =
        HealthReadPermissions.all - client.permissionController.getGrantedPermissions()

    fun backgroundReadSupported(): Boolean =
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    suspend fun canReadInBackground(): Boolean =
        backgroundReadSupported() &&
            HealthReadPermissions.background in client.permissionController.getGrantedPermissions()

    /**
     * Daily totals per Korean day. Aggregation keeps Health Connect's deduplication and
     * data-source priority, so a phone and a watch recording the same walk count once.
     */
    suspend fun readDailyMetrics(days: List<LocalDate>, now: Instant): List<DailyMetric> {
        if (days.isEmpty()) return emptyList()
        val start = days.first().atStartOfDay(KOREA).toInstant()
        val end = minOf(now, days.last().plusDays(1).atStartOfDay(KOREA).toInstant())
        if (!end.isAfter(start)) return days.map { DailyMetric(it, null, null) }
        // Korea has no daylight saving time, so fixed 24-hour slices are Korean days.
        val groups = client.aggregateGroupByDuration(
            AggregateGroupByDurationRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL, DistanceRecord.DISTANCE_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(start, end),
                timeRangeSlicer = Duration.ofDays(1)
            )
        )
        val byDay = groups.associateBy { it.startTime.atZone(KOREA).toLocalDate() }
        return days.map { day ->
            val result = byDay[day]?.result
            DailyMetric(
                date = day,
                steps = result?.get(StepsRecord.COUNT_TOTAL),
                distanceMeters = result?.get(DistanceRecord.DISTANCE_TOTAL)?.inMeters?.roundToLong()
            )
        }
    }
}
