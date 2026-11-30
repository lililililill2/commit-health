package com.commithealth.mobile

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class HealthPermissionReadTest {
    @Test
    fun deniedPermissionNeverInvokesDataRead() = runBlocking {
        var accessed = false
        val result = readWithHealthPermission("distance", { setOf("steps") }) {
            accessed = true
            1.0
        }
        assertEquals(HealthReadResult.PermissionRequired, result)
        assertFalse(accessed)
    }

    @Test
    fun partialGrantStillReadsStepsAndPreservesRealZero() = runBlocking {
        val grants: suspend () -> Set<String> = { setOf("steps") }
        val distance = readWithHealthPermission("distance", grants) { 3.0 }
        val steps = readWithHealthPermission("steps", grants) { 0L }
        assertEquals(HealthReadResult.PermissionRequired, distance)
        assertEquals(HealthReadResult.Success(0L), steps)
    }

    @Test
    fun emptyAggregateRemainsNullInsteadOfZero() = runBlocking {
        val result = readWithHealthPermission<Long>("steps", { setOf("steps") }) { null }
        assertEquals(HealthReadResult.Success<Long>(null), result)
    }

    @Test
    fun permissionIsRecheckedAtEachInvocation() = runBlocking {
        var grants = setOf("distance")
        val first = readWithHealthPermission("distance", { grants }) { "session" }
        grants = emptySet()
        val second = readWithHealthPermission("distance", { grants }) {
            error("A revoked permission must not reach the reader")
        }
        assertEquals(HealthReadResult.Success("session"), first)
        assertEquals(HealthReadResult.PermissionRequired, second)
    }

    @Test
    fun permissionRevokedDuringReadIsHandled() = runBlocking {
        val result = readWithHealthPermission<Long>("steps", { setOf("steps") }) {
            throw SecurityException("revoked")
        }
        assertEquals(HealthReadResult.PermissionRequired, result)
    }

    @Test
    fun failureInOneFeatureDoesNotPreventAnotherRead() = runBlocking {
        val grants: suspend () -> Set<String> = { setOf("distance", "steps") }
        val distance = readWithHealthPermission<Long>("distance", grants) {
            throw java.io.IOException("unavailable")
        }
        val steps = readWithHealthPermission("steps", grants) { 42L }
        assertEquals(HealthReadResult.Failure(true), distance)
        assertEquals(HealthReadResult.Success(42L), steps)
    }

    @Test
    fun permissionQueryFailureDoesNotClaimPermissionIsGranted() = runBlocking {
        val result = readWithHealthPermission<Long>(
            "steps", { throw java.io.IOException("unavailable") }
        ) { error("No authorization") }
        assertEquals(HealthReadResult.Failure(null), result)
    }

    @Test(expected = CancellationException::class)
    fun screenExitCancellationIsNotConvertedIntoAnError() {
        runBlocking {
            readWithHealthPermission<Long>("steps", { setOf("steps") }) {
                throw CancellationException("screen left")
            }
        }
    }
}
