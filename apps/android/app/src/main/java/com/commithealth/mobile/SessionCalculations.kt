package com.commithealth.mobile

import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSegment
import androidx.health.connect.client.records.ExerciseSessionRecord
import java.time.Duration
import java.time.Instant

internal fun latestRunningSession(
    records: List<ExerciseSessionRecord>,
    from: Instant,
    now: Instant
): ExerciseSessionRecord? = records
    .filter {
        it.isRunning() && !it.startTime.isBefore(from) && !it.endTime.isAfter(now)
    }
    .maxWithOrNull(compareBy(
        { it.endTime }, { it.startTime }, { it.metadata.lastModifiedTime },
        { it.metadata.dataOrigin.packageName }
    ))

private fun ExerciseSessionRecord.isRunning(): Boolean =
    exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING ||
        exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL

internal fun runningDuration(session: ExerciseSessionRecord): Duration {
    // Subtract only explicitly recorded pause/rest periods, never other sessions.
    val pauses = session.segments
        .filter {
            it.segmentType == ExerciseSegment.EXERCISE_SEGMENT_TYPE_PAUSE ||
                it.segmentType == ExerciseSegment.EXERCISE_SEGMENT_TYPE_REST
        }
        .map { maxOf(it.startTime, session.startTime) to minOf(it.endTime, session.endTime) }
        .filter { (start, end) -> start < end }
        .sortedBy { it.first }
    var paused = Duration.ZERO
    var coveredUntil = session.startTime
    for ((start, end) in pauses) {
        val uncoveredStart = maxOf(start, coveredUntil)
        if (end > uncoveredStart) paused = paused.plus(Duration.between(uncoveredStart, end))
        coveredUntil = maxOf(coveredUntil, end)
    }
    return Duration.between(session.startTime, session.endTime).minus(paused)
}

/** A lap belongs directly to its parent exercise session; missing lengths stay unknown. */
internal fun lapDistanceKm(session: ExerciseSessionRecord): Double? {
    if (session.laps.isEmpty() || session.laps.any { it.length == null }) return null
    return session.laps.sumOf { requireNotNull(it.length).inKilometers }
}

/**
 * DistanceRecord has no exercise-session foreign key. Accept only unambiguous data from
 * the same writer/device, wholly inside this session. Do not apportion all-day distance.
 */
internal fun associatedRunningDistanceKm(
    session: ExerciseSessionRecord,
    exercises: List<ExerciseSessionRecord>,
    distances: List<DistanceRecord>
): Double? {
    // Two absent device descriptions do not establish that records share a device.
    val device = session.metadata.device ?: return null
    val conflictingSession = exercises.any {
        it.metadata.dataOrigin == session.metadata.dataOrigin &&
            (it.metadata.device == null || it.metadata.device == device) &&
            it.startTime < session.endTime && it.endTime > session.startTime &&
            (it.startTime != session.startTime || it.endTime != session.endTime ||
                it.exerciseType != session.exerciseType)
    }
    if (conflictingSession) return null

    val matching = distances.filter {
        it.metadata.dataOrigin == session.metadata.dataOrigin &&
            it.metadata.device == device &&
            it.startTime < session.endTime && it.endTime > session.startTime
    }
    if (matching.isEmpty()) return null
    if (matching.any { it.startTime < session.startTime || it.endTime > session.endTime }) {
        return null
    }

    val unique = matching
        .distinctBy { Triple(it.startTime, it.endTime, it.distance.inMeters) }
        .sortedBy { it.startTime }
    // Non-identical overlapping records are ambiguous; do not double count them.
    if (unique.zipWithNext().any { (a, b) -> a.endTime > b.startTime }) return null
    return unique.sumOf { it.distance.inKilometers }
}
