package com.commithealth.mobile

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import java.time.ZonedDateTime
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException

internal object HealthReadPermissions {
    val steps = HealthPermission.getReadPermission(StepsRecord::class)
    val distance = HealthPermission.getReadPermission(DistanceRecord::class)
    val exercise = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    val all = setOf(steps, distance, exercise)
}

internal sealed interface HealthReadResult<out T> {
    data object NotRead : HealthReadResult<Nothing>
    data object PermissionRequired : HealthReadResult<Nothing>
    data class Success<T>(val value: T?) : HealthReadResult<T>
    data class Failure(val permissionGranted: Boolean?) : HealthReadResult<Nothing>
}

/** Permission state is checked live for each feature, never used as cached authorization. */
internal suspend fun <T> readWithHealthPermission(
    permission: String,
    grantedPermissions: suspend () -> Set<String>,
    read: suspend () -> T?
): HealthReadResult<T> {
    var granted: Boolean? = null
    return try {
        granted = permission in grantedPermissions()
        if (granted) HealthReadResult.Success(read()) else HealthReadResult.PermissionRequired
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (_: SecurityException) {
        HealthReadResult.PermissionRequired
    } catch (_: Exception) {
        HealthReadResult.Failure(granted)
    }
}

internal enum class RunDistanceSource { LAPS, SESSION_INTERVAL }

internal data class RunDistance(val kilometers: Double, val source: RunDistanceSource)

internal data class RunningSummary(
    val start: Instant,
    val end: Instant,
    val duration: Duration,
    val treadmill: Boolean,
    val distance: HealthReadResult<RunDistance>
)

/** All methods are called on Dispatchers.IO while the existing Activity is visible. */
internal class HealthDataReader(private val client: HealthConnectClient) {
    suspend fun readSteps(now: ZonedDateTime): HealthReadResult<Long> =
        readWithHealthPermission(HealthReadPermissions.steps, ::grantedPermissions) {
            client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                    timeRangeFilter = todayRange(now)
                    // No origin filter: preserve built-in steps and system deduplication.
                )
            )[StepsRecord.COUNT_TOTAL]
        }

    suspend fun readDistance(now: ZonedDateTime): HealthReadResult<Double> =
        readWithHealthPermission(HealthReadPermissions.distance, ::grantedPermissions) {
            client.aggregate(
                AggregateRequest(
                    metrics = setOf(DistanceRecord.DISTANCE_TOTAL),
                    timeRangeFilter = todayRange(now)
                )
            )[DistanceRecord.DISTANCE_TOTAL]?.inKilometers
        }

    suspend fun readRunning(now: ZonedDateTime): HealthReadResult<RunningSummary> =
        readWithHealthPermission(HealthReadPermissions.exercise, ::grantedPermissions) {
            val end = now.toInstant()
            val from = end.minus(Duration.ofDays(30))
            val exercises = readAllRecords(ExerciseSessionRecord::class, from, end)
            val latest = latestRunningSession(exercises, from, end)
                ?: return@readWithHealthPermission null
            val lapKm = lapDistanceKm(latest)
            val distance = if (lapKm != null) {
                // Laps are part of the exercise record, covered by READ_EXERCISE.
                HealthReadResult.Success(RunDistance(lapKm, RunDistanceSource.LAPS))
            } else {
                // Missing READ_DISTANCE must not hide an otherwise readable running session.
                readWithHealthPermission(HealthReadPermissions.distance, ::grantedPermissions) {
                    val distances = readAllRecords(
                        DistanceRecord::class,
                        latest.startTime,
                        latest.endTime,
                        setOf(latest.metadata.dataOrigin)
                    )
                    associatedRunningDistanceKm(latest, exercises, distances)?.let {
                        RunDistance(it, RunDistanceSource.SESSION_INTERVAL)
                    }
                }
            }
            RunningSummary(
                start = latest.startTime,
                end = latest.endTime,
                duration = runningDuration(latest),
                treadmill =
                    latest.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL,
                distance = distance
            )
        }

    private suspend fun grantedPermissions(): Set<String> =
        client.permissionController.getGrantedPermissions()

    private fun todayRange(now: ZonedDateTime): TimeRangeFilter =
        TimeRangeFilter.between(
            now.toLocalDate().atStartOfDay(now.zone).toInstant(),
            now.toInstant()
        )

    private suspend fun <T : Record> readAllRecords(
        type: KClass<T>,
        from: Instant,
        to: Instant,
        origins: Set<DataOrigin> = emptySet()
    ): List<T> {
        val records = mutableListOf<T>()
        var token: String? = null
        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = type,
                    timeRangeFilter = TimeRangeFilter.between(from, to),
                    dataOriginFilter = origins,
                    pageSize = 1000,
                    pageToken = token
                )
            )
            records.addAll(response.records)
            token = response.pageToken
        } while (token != null)
        return records
    }
}
