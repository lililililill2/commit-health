package com.commithealth.mobile

import java.time.LocalDate
import org.json.JSONObject

/** Records the web keeps; the phone only reads them (steps come from the phone itself). */
internal enum class RecordKind(val key: String, val label: String, val icon: Int) {
    Sleep("sleep", "수면", R.drawable.ic_sleep),
    Condition("condition", "컨디션", R.drawable.ic_condition),
    Meal("meal", "식사", R.drawable.ic_meal),
    Caffeine("caffeine", "카페인", R.drawable.ic_caffeine),
    Stretching("stretching", "스트레칭", R.drawable.ic_stretching),
    Meditation("meditation", "명상", R.drawable.ic_meditation),
    Steps("steps", "걸음 수", R.drawable.ic_steps)
}

internal data class Goals(
    val dailyRecordTarget: Int,
    val sleepGoalMinutes: Int,
    val caffeineLimitMg: Int,
    val stepsGoal: Int
)

/** Today's hand-entered records; null means not recorded yet. */
internal data class TodayRecords(
    val sleepMinutes: Int? = null,
    val conditionScore: Int? = null,
    /** BREAKFAST, LUNCH or DINNER for each main meal with food in it. */
    val meals: List<String> = emptyList(),
    /** 0 on a caffeine-free day. */
    val caffeineMg: Int? = null,
    val stretching: Int? = null,
    val meditationMinutes: Int? = null
)

internal data class HomeData(
    val nickname: String?,
    /** The character's look as JSON, passed on as it is to the page that draws the face. */
    val avatar: String?,
    val goals: Goals?,
    val today: LocalDate,
    /** How many of the six hand-entered records were made on each day. */
    val counts: Map<LocalDate, Int>,
    val streak: Int,
    val records: TodayRecords
)

/** One record's value per day; days without a record are missing. */
internal data class DailyRecords(val today: LocalDate, val values: Map<LocalDate, Int>)

private fun JSONObject.intOrNull(name: String): Int? = if (isNull(name)) null else getInt(name)

internal fun parseHome(json: String): HomeData {
    val root = JSONObject(json)
    val profile = root.optJSONObject("profile")
    val goals = profile?.getJSONObject("goals")
    val days = root.getJSONArray("days")
    val records = root.getJSONObject("records")
    val meals = records.getJSONArray("meals")
    return HomeData(
        nickname = profile?.getString("nickname"),
        avatar = profile?.optJSONObject("avatar")?.toString(),
        goals = goals?.let {
            Goals(
                dailyRecordTarget = it.getInt("dailyRecordTarget"),
                sleepGoalMinutes = it.getInt("sleepGoalMinutes"),
                caffeineLimitMg = it.getInt("caffeineLimitMg"),
                stepsGoal = it.getInt("stepsGoal")
            )
        },
        today = LocalDate.parse(root.getString("today")),
        counts = (0 until days.length()).associate {
            val day = days.getJSONObject(it)
            LocalDate.parse(day.getString("date")) to day.getInt("count")
        },
        streak = root.getInt("streak"),
        records = TodayRecords(
            sleepMinutes = records.intOrNull("sleepMinutes"),
            conditionScore = records.intOrNull("conditionScore"),
            meals = (0 until meals.length()).map { meals.getString(it) },
            caffeineMg = records.intOrNull("caffeineMg"),
            stretching = records.intOrNull("stretching"),
            meditationMinutes = records.intOrNull("meditationMinutes")
        )
    )
}

internal fun parseDaily(json: String): DailyRecords {
    val root = JSONObject(json)
    val days = root.getJSONArray("days")
    return DailyRecords(
        today = LocalDate.parse(root.getString("today")),
        values = (0 until days.length()).associate {
            val day = days.getJSONObject(it)
            LocalDate.parse(day.getString("date")) to day.getInt("value")
        }
    )
}
