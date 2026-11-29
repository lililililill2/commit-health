package com.commithealth.mobile

import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseLap
import androidx.health.connect.client.records.ExerciseSegment
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Length
import java.time.Duration
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

class SessionCalculationsTest {
    private val now = Instant.parse("2026-11-09T03:00:00Z")
    private val from = now.minus(Duration.ofDays(30))
    private val start = now.minus(Duration.ofHours(2))
    private val end = now.minus(Duration.ofHours(1))

    @Test
    fun latestRunningIgnoresWalkingAndIncludesTreadmill() {
        val run = exercise()
        val treadmill = exercise(
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL,
            sessionStart = end, sessionEnd = now.minusSeconds(60)
        )
        val walking = exercise(
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_WALKING,
            sessionStart = now.minusSeconds(50), sessionEnd = now.minusSeconds(1)
        )
        assertSame(treadmill, latestRunningSession(listOf(run, walking, treadmill), from, now))
        assertNull(latestRunningSession(listOf(walking), from, now))
    }

    @Test
    fun futureOrOutOfWindowRunningIsNotDisplayed() {
        val future = exercise(sessionEnd = now.plusSeconds(60))
        val old = exercise(sessionStart = from.minusSeconds(3600), sessionEnd = from.minusSeconds(1))
        assertNull(latestRunningSession(listOf(future, old), from, now))
    }

    @Test
    fun exerciseTimeSubtractsRecordedPauseAndRest() {
        val session = exercise(segments = listOf(
            ExerciseSegment(start.plusSeconds(600), start.plusSeconds(900),
                ExerciseSegment.EXERCISE_SEGMENT_TYPE_PAUSE),
            ExerciseSegment(start.plusSeconds(1200), start.plusSeconds(1260),
                ExerciseSegment.EXERCISE_SEGMENT_TYPE_REST)
        ))
        assertEquals(Duration.ofMinutes(54), runningDuration(session))
        assertEquals(Duration.ofHours(1), runningDuration(exercise()))
    }

    @Test
    fun lapDistanceDistinguishesMissingLengthsFromRealZero() {
        assertNull(lapDistanceKm(exercise()))
        assertNull(lapDistanceKm(exercise(laps = listOf(ExerciseLap(start, end)))))
        assertEquals(0.0, lapDistanceKm(exercise(laps = listOf(
            ExerciseLap(start, end, Length.meters(0.0))
        )))!!, 0.000001)
        assertEquals(1.0, lapDistanceKm(exercise(laps = listOf(
            ExerciseLap(start, start.plusSeconds(1800), Length.meters(400.0)),
            ExerciseLap(start.plusSeconds(1800), end, Length.meters(600.0))
        )))!!, 0.000001)
    }

    @Test
    fun associatedDistancesDeduplicateIdenticalRecordsWithinTheSession() {
        val run = exercise()
        val first = distance(start, start.plusSeconds(1800), 1000.0)
        val duplicate = distance(start, start.plusSeconds(1800), 1000.0)
        val second = distance(start.plusSeconds(1800), end, 1500.0)
        assertEquals(2.5, associatedRunningDistanceKm(
            run, listOf(run), listOf(first, duplicate, second)
        )!!, 0.000001)
    }

    @Test
    fun allDayDistanceIsNotApportionedToRunning() {
        val run = exercise()
        val allDay = distance(start.minusSeconds(3600), end.plusSeconds(3600), 8000.0)
        assertNull(associatedRunningDistanceKm(run, listOf(run), listOf(allDay)))
    }

    @Test
    fun ambiguousOverlappingDistanceRecordsAreNotAdded() {
        val run = exercise()
        assertNull(associatedRunningDistanceKm(run, listOf(run), listOf(
            distance(start, start.plusSeconds(2400), 1000.0),
            distance(start.plusSeconds(1200), end, 1500.0)
        )))
    }

    @Test
    fun distanceFromOverlappingWalkingWorkoutIsNotUsedForRunning() {
        val run = exercise()
        val walking = exercise(
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_WALKING,
            sessionStart = start.plusSeconds(1200), sessionEnd = end
        )
        assertNull(associatedRunningDistanceKm(
            run, listOf(run, walking), listOf(distance(start, end, 5000.0))
        ))
    }

    @Test
    fun duplicateRunningSessionsDoNotInvalidateTheirDistance() {
        val run = exercise()
        assertEquals(1.0, associatedRunningDistanceKm(
            run, listOf(run, exercise()), listOf(distance(start, end, 1000.0))
        )!!, 0.000001)
    }

    @Test
    fun distanceFromAnotherDeviceIsNotUsed() {
        val run = exercise()
        val watch = Device(type = Device.TYPE_WATCH)
        val distance = DistanceRecord(
            start, null, end, null, Length.meters(1000.0), Metadata.manualEntry(watch)
        )
        assertNull(associatedRunningDistanceKm(run, listOf(run), listOf(distance)))
    }

    @Test
    fun missingRunningDistanceAndZeroAreDifferent() {
        val run = exercise()
        assertNull(associatedRunningDistanceKm(run, listOf(run), emptyList()))
        assertEquals(0.0, associatedRunningDistanceKm(
            run, listOf(run), listOf(distance(start, end, 0.0))
        )!!, 0.000001)
    }

    @Test
    fun absentDeviceDoesNotEstablishAnAssociation() {
        val run = exercise(metadata = Metadata.manualEntry())
        assertNull(associatedRunningDistanceKm(
            run, listOf(run), listOf(distance(start, end, 1000.0))
        ))
    }

    @Test
    fun overlappingWorkoutWithUnknownDeviceMakesDistanceAmbiguous() {
        val run = exercise()
        val walking = exercise(
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_WALKING,
            metadata = Metadata.manualEntry()
        )
        assertNull(associatedRunningDistanceKm(
            run, listOf(run, walking), listOf(distance(start, end, 1000.0))
        ))
    }

    private fun exercise(
        exerciseType: Int = ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
        sessionStart: Instant = start,
        sessionEnd: Instant = end,
        segments: List<ExerciseSegment> = emptyList(),
        laps: List<ExerciseLap> = emptyList(),
        metadata: Metadata = Metadata.manualEntry(Device(type = Device.TYPE_PHONE))
    ) = ExerciseSessionRecord(
        startTime = sessionStart,
        startZoneOffset = null,
        endTime = sessionEnd,
        endZoneOffset = null,
        metadata = metadata,
        exerciseType = exerciseType,
        segments = segments,
        laps = laps
    )

    private fun distance(start: Instant, end: Instant, meters: Double) = DistanceRecord(
        startTime = start,
        startZoneOffset = null,
        endTime = end,
        endZoneOffset = null,
        distance = Length.meters(meters),
        metadata = Metadata.manualEntry(Device(type = Device.TYPE_PHONE))
    )
}
