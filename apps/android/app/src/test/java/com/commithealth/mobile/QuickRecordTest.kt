package com.commithealth.mobile

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QuickRecordTest {
    private val draft = QuickDraft(
        recordDate = "2026-12-27",
        sleep = QuickSleep("00:00", "07:00"),
        meals = listOf(QuickMeal("LUNCH", "김치찌개", 1.0, 400)),
        drinks = listOf(QuickDrink(null, "아메리카노", 150.0, "13:00"))
    )

    @Test
    fun movesTimesAcrossMidnight() {
        assertEquals("23:45", shiftTime("00:00", -15))
        assertEquals("00:00", shiftTime("23:45", 15))
        assertEquals("7시간 30분", sleepLength("23:30", "07:00"))
    }

    @Test
    fun waitsForBothSleepTimes() {
        assertTrue(draft.ready)
        assertFalse(draft.copy(sleep = QuickSleep("00:00", null)).ready)
        assertFalse(draft.copy(meals = listOf(QuickMeal("LUNCH", " ", 1.0, null))).ready)
        assertFalse(QuickDraft("2026-12-27").ready)
    }

    @Test
    fun keepsOnlyWhatWasNotSaved() {
        val left = draft.without(setOf("meals", "drinks"))
        assertEquals(draft.sleep, left.sleep)
        assertTrue(left.meals.isEmpty() && left.drinks.isEmpty())
        assertTrue(draft.without(setOf("sleep", "meals", "drinks")).isEmpty)
    }
}
