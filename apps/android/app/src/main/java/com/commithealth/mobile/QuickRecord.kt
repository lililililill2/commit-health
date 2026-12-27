package com.commithealth.mobile

import org.json.JSONArray
import org.json.JSONObject

/** Times are "HH:mm"; a missing one still has to be asked for. */
internal data class QuickSleep(val bedtime: String?, val wakeTime: String?)

internal data class QuickMeal(val kind: String, val name: String, val portions: Double, val kcal: Int?)

/** [catalogId] is set when the server knows the product; editing the drink drops it. */
internal data class QuickDrink(val catalogId: String?, val name: String, val caffeineMg: Double, val time: String)

internal data class QuickCondition(val score: Int, val note: String)

/** What the AI understood; nothing is saved until the user confirms it. */
internal data class QuickDraft(
    val recordDate: String,
    val sleep: QuickSleep? = null,
    val meals: List<QuickMeal> = emptyList(),
    val drinks: List<QuickDrink> = emptyList(),
    val caffeineFree: Boolean = false,
    val condition: QuickCondition? = null,
    /** Said but already recorded today, so left out. */
    val already: List<String> = emptyList(),
    val question: String? = null
) {
    val isEmpty
        get() = sleep == null && meals.isEmpty() && drinks.isEmpty() && !caffeineFree && condition == null
    val ready
        get() = !isEmpty &&
            (sleep == null || (sleep.bedtime != null && sleep.wakeTime != null)) &&
            meals.all { it.name.isNotBlank() } && drinks.all { it.name.isNotBlank() }

    /** Keeps only what could not be saved. */
    fun without(saved: Set<String>) = copy(
        sleep = sleep.takeIf { "sleep" !in saved },
        meals = if ("meals" in saved) emptyList() else meals,
        drinks = if ("drinks" in saved) emptyList() else drinks,
        caffeineFree = caffeineFree && "drinks" !in saved,
        condition = condition.takeIf { "condition" !in saved },
        already = emptyList(),
        question = null
    )
}

internal data class QuickSaved(val saved: Set<String>, val problems: List<String>)

internal val MEAL_KINDS = listOf("BREAKFAST" to "아침", "LUNCH" to "점심", "DINNER" to "저녁", "SNACK" to "간식")

/** Moves "HH:mm" by [minutes], wrapping around midnight. */
internal fun shiftTime(time: String, minutes: Int): String {
    val (hour, minute) = time.split(":").map(String::toInt)
    val total = Math.floorMod(hour * 60 + minute + minutes, 24 * 60)
    return "%02d:%02d".format(total / 60, total % 60)
}

/** "7시간 30분" between two "HH:mm" times. */
internal fun sleepLength(bedtime: String, wakeTime: String): String {
    val (bed, wake) = listOf(bedtime, wakeTime).map { time ->
        time.split(":").map(String::toInt).let { (hour, minute) -> hour * 60 + minute }
    }
    return formatMinutes(Math.floorMod(wake - bed, 24 * 60))
}

/** 1.0 is "1", 0.5 stays "0.5". */
internal fun amount(value: Double): String =
    if (value % 1.0 == 0.0) value.toLong().toString() else value.toString()

private fun JSONObject.text(name: String): String? = if (isNull(name)) null else getString(name)

private fun <T> JSONArray.objects(read: (JSONObject) -> T): List<T> =
    (0 until length()).map { read(getJSONObject(it)) }

private fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }

internal fun parseQuickDraft(json: String): QuickDraft {
    val root = JSONObject(json)
    return QuickDraft(
        recordDate = root.getString("recordDate"),
        sleep = root.optJSONObject("sleep")?.let { QuickSleep(it.text("bedtime"), it.text("wakeTime")) },
        meals = root.getJSONArray("meals").objects {
            QuickMeal(
                kind = it.getString("kind"),
                name = it.getString("name"),
                portions = it.getDouble("portions"),
                kcal = if (it.isNull("kcal")) null else it.getDouble("kcal").toInt()
            )
        },
        drinks = root.getJSONArray("drinks").objects {
            QuickDrink(it.text("catalogId"), it.getString("name"), it.getDouble("caffeineMg"), it.getString("time"))
        },
        caffeineFree = root.getBoolean("caffeineFree"),
        condition = root.optJSONObject("condition")?.let { QuickCondition(it.getInt("score"), it.getString("note")) },
        already = root.getJSONArray("already").strings(),
        question = root.text("question")
    )
}

internal fun parseQuickSaved(json: String): QuickSaved {
    val root = JSONObject(json)
    return QuickSaved(
        saved = root.getJSONArray("saved").strings().toSet(),
        problems = root.getJSONArray("failed").objects { it.getString("message") }
    )
}

internal fun quickRecordJson(draft: QuickDraft, requestId: String): String = JSONObject().apply {
    put("recordDate", draft.recordDate)
    put("requestId", requestId)
    draft.sleep?.let { sleep ->
        put(
            "sleep",
            JSONObject()
                .put("recordDate", draft.recordDate)
                .put("bedtime", sleep.bedtime)
                .put("wakeTime", sleep.wakeTime)
        )
    }
    put(
        "meals",
        JSONArray(
            draft.meals.map {
                JSONObject()
                    .put("kind", it.kind)
                    .put("name", it.name.trim())
                    .put("portions", it.portions)
                    .put("kcal", it.kcal ?: JSONObject.NULL)
            }
        )
    )
    put(
        "drinks",
        JSONArray(
            draft.drinks.map {
                JSONObject()
                    .put("catalogId", it.catalogId ?: JSONObject.NULL)
                    .put("name", it.name.trim())
                    .put("caffeineMg", it.caffeineMg)
                    .put("time", it.time)
            }
        )
    )
    put("caffeineFree", draft.caffeineFree)
    draft.condition?.let { condition ->
        put(
            "condition",
            JSONObject().put("recordDate", draft.recordDate).put("score", condition.score).apply {
                // Without a note the one already saved stays.
                if (condition.note.isNotBlank()) put("note", condition.note.trim())
            }
        )
    }
}.toString()
