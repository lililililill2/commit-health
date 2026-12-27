package com.commithealth.mobile.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.commithealth.mobile.MEAL_KINDS
import com.commithealth.mobile.QuickDraft
import com.commithealth.mobile.QuickSleep
import com.commithealth.mobile.R
import com.commithealth.mobile.RecordKind
import com.commithealth.mobile.amount
import com.commithealth.mobile.shiftTime
import com.commithealth.mobile.sleepLength
import com.commithealth.mobile.ui.theme.Fonts
import com.commithealth.mobile.ui.theme.Palette
import kotlin.math.roundToInt

internal data class QuickUi(
    val text: String = "",
    val drafting: Boolean = false,
    val saving: Boolean = false,
    val draft: QuickDraft? = null,
    val message: String? = null
) {
    val busy get() = drafting || saving
}

private const val MAX_TEXT = 500

/** Say or type the day, check what the AI understood, then save it all at once. */
@Composable
internal fun QuickRecordScreen(
    state: QuickUi,
    onBack: () -> Unit,
    onText: (String) -> Unit,
    /** True adds the answer to what was said; false starts over. */
    onSpeak: (add: Boolean) -> Unit,
    onDraft: () -> Unit,
    onEdit: (QuickDraft) -> Unit,
    onSave: () -> Unit
) {
    val focus = LocalFocusManager.current
    val draft = state.draft
    MainCard {
        TopBar("말로 기록하기", onBack)
        Gap(16.dp)
        Input(
            state.text,
            onChange = { onText(it.take(MAX_TEXT)) },
            placeholder = "예) 어제 12시에 자서 7시에 일어났고, 점심에 김치찌개 먹고 아메리카노 한 잔 마셨어",
            enabled = !state.busy,
            singleLine = false,
            modifier = Modifier.heightIn(min = 96.dp)
        )
        Gap(10.dp)
        if (draft == null) {
            PrimaryButton("말하기", { focus.clearFocus(); onSpeak(false) }, enabled = !state.busy)
            Gap(8.dp)
            SecondaryButton(
                "적은 글로 정리하기",
                { focus.clearFocus(); onDraft() },
                enabled = !state.busy && state.text.isNotBlank()
            )
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton("다시 말하기", { focus.clearFocus(); onSpeak(false) }, Modifier.weight(1f), !state.busy)
                SecondaryButton(
                    "글로 다시 정리",
                    { focus.clearFocus(); onDraft() },
                    Modifier.weight(1f),
                    !state.busy && state.text.isNotBlank()
                )
            }
        }
        AnimatedVisibility(state.drafting) {
            Column(Modifier.fillMaxWidth().padding(top = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("정리하고 있어요", style = Fonts.medium(13), color = Palette.TextMuted)
                Gap(8.dp)
                IndeterminateBar()
            }
        }
        if (state.message != null) {
            Gap(14.dp)
            WarningBanner(state.message)
        }
        if (draft != null && !state.drafting) DraftCard(draft, state.saving, onSpeak, onEdit, onSave)
        Gap(16.dp)
        Text(
            "말한 내용은 Google AI가 정리해요. '맞아요'를 눌러야 저장되고, 더 자세한 기록은 웹에서 할 수 있어요.",
            style = Fonts.regular(11),
            color = Palette.TextMuted
        )
    }
}

@Composable
private fun DraftCard(
    draft: QuickDraft,
    saving: Boolean,
    onSpeak: (Boolean) -> Unit,
    onEdit: (QuickDraft) -> Unit,
    onSave: () -> Unit
) {
    /** The line being changed; one at a time. */
    var open by remember { mutableStateOf<String?>(null) }
    val toggle = { key: String -> open = if (open == key) null else key }
    Gap(24.dp)
    if (!draft.isEmpty) {
        Text("이렇게 했는데 맞아요?", style = Fonts.bold(17), color = Palette.Text)
        Text("틀린 줄은 눌러서 고칠 수 있어요", style = Fonts.regular(12), color = Palette.TextMuted)
        Gap(10.dp)
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        draft.sleep?.let { sleep ->
            val (bed, wake) = sleep
            Line(
                RecordKind.Sleep,
                "수면",
                "${bed ?: "?"} ~ ${wake ?: "?"}",
                if (bed != null && wake != null) "${sleepLength(bed, wake)} · 저장하면 못 고쳐요" else null,
                open == "sleep",
                onClick = { toggle("sleep") },
                onRemove = { onEdit(draft.copy(sleep = null, question = null)) }
            ) {
                val change = { next: QuickSleep ->
                    onEdit(
                        draft.copy(
                            sleep = next,
                            question = draft.question.takeIf { next.bedtime == null || next.wakeTime == null }
                        )
                    )
                }
                Stepper("잠든 시간", bed ?: "몰라요") {
                    change(sleep.copy(bedtime = if (bed == null) "23:00" else shiftTime(bed, it * 15)))
                }
                Stepper("일어난 시간", wake ?: "몰라요") {
                    change(sleep.copy(wakeTime = if (wake == null) "07:00" else shiftTime(wake, it * 15)))
                }
            }
        }
        draft.meals.forEachIndexed { index, meal ->
            val change = { next: com.commithealth.mobile.QuickMeal ->
                onEdit(draft.copy(meals = draft.meals.mapIndexed { at, old -> if (at == index) next else old }))
            }
            val serving = if (meal.portions == 1.0) "" else "${amount(meal.portions)}인분 · "
            Line(
                RecordKind.Meal,
                MEAL_KINDS.firstOrNull { it.first == meal.kind }?.second ?: "식사",
                meal.name,
                serving + (meal.kcal?.let { "약 ${(it * meal.portions).roundToInt()}kcal" } ?: "칼로리는 몰라요"),
                open == "meal$index",
                onClick = { toggle("meal$index") },
                onRemove = {
                    open = null
                    onEdit(draft.copy(meals = draft.meals.filterIndexed { at, _ -> at != index }))
                }
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for ((kind, label) in MEAL_KINDS) Choice(label, kind == meal.kind) { change(meal.copy(kind = kind)) }
                }
                Field("음식") { Input(meal.name, { change(meal.copy(name = it.take(60))) }) }
                Stepper("먹은 양", "${amount(meal.portions)}인분") {
                    change(meal.copy(portions = (meal.portions + it * 0.5).coerceIn(0.5, 20.0)))
                }
                Field("1인분 칼로리") {
                    Input(
                        meal.kcal?.toString().orEmpty(),
                        { change(meal.copy(kcal = digits(it, 5_000))) },
                        numeric = true
                    )
                }
            }
        }
        draft.drinks.forEachIndexed { index, drink ->
            val change = { next: com.commithealth.mobile.QuickDrink ->
                onEdit(draft.copy(drinks = draft.drinks.mapIndexed { at, old -> if (at == index) next else old }))
            }
            Line(
                RecordKind.Caffeine,
                "카페인 · ${drink.time}",
                drink.name,
                (if (drink.catalogId == null) "약 " else "") + "${amount(drink.caffeineMg)}mg",
                open == "drink$index",
                onClick = { toggle("drink$index") },
                onRemove = {
                    open = null
                    onEdit(draft.copy(drinks = draft.drinks.filterIndexed { at, _ -> at != index }))
                }
            ) {
                Field("음료") { Input(drink.name, { change(drink.copy(catalogId = null, name = it.take(60))) }) }
                Field("카페인(mg)") {
                    Input(
                        if (drink.caffeineMg == 0.0) "" else amount(drink.caffeineMg),
                        { change(drink.copy(catalogId = null, caffeineMg = (digits(it, 1_000) ?: 0).toDouble())) },
                        numeric = true
                    )
                }
            }
        }
        if (draft.caffeineFree) {
            Line(
                RecordKind.Caffeine,
                "카페인",
                "오늘은 안 마셨어요",
                null,
                false,
                onClick = null,
                onRemove = { onEdit(draft.copy(caffeineFree = false)) }
            )
        }
        draft.condition?.let { condition ->
            Line(
                RecordKind.Condition,
                "컨디션",
                "${condition.score}점",
                condition.note.ifBlank { null },
                open == "condition",
                onClick = { toggle("condition") },
                onRemove = { onEdit(draft.copy(condition = null)) }
            ) {
                Slider(
                    condition.score.toFloat(),
                    { onEdit(draft.copy(condition = condition.copy(score = it.roundToInt()))) },
                    valueRange = 0f..100f
                )
                Field("한마디") {
                    Input(condition.note, { onEdit(draft.copy(condition = condition.copy(note = it.take(60)))) })
                }
            }
        }
    }
    if (draft.already.isNotEmpty()) {
        Gap(10.dp)
        Text(
            "오늘 이미 기록해서 뺐어요: ${draft.already.joinToString(", ")}",
            style = Fonts.regular(12),
            color = Palette.TextMuted
        )
    }
    if (draft.isEmpty) {
        if (draft.already.isEmpty()) {
            Text(
                "기록할 내용을 못 찾았어요. 오늘 잔 시간, 먹은 것, 마신 카페인, 컨디션을 말해 주세요.",
                style = Fonts.medium(13),
                color = Palette.TextMuted
            )
        }
        return
    }
    Gap(14.dp)
    if (draft.question != null) {
        Column(Modifier.fillMaxWidth().panel(16.dp, Palette.Chip).padding(14.dp)) {
            Text(draft.question, style = Fonts.bold(15), color = Palette.Text)
            Gap(10.dp)
            PrimaryButton("말로 대답하기", { onSpeak(true) }, enabled = !saving)
        }
        Gap(10.dp)
    }
    PrimaryButton(if (saving) "저장하고 있어요" else "맞아요, 기록할게요", onSave, enabled = !saving && draft.ready)
}

private fun digits(value: String, max: Int): Int? =
    value.filter(Char::isDigit).take(5).toIntOrNull()?.coerceAtMost(max)

/** One record; tapping it opens [editor] underneath. */
@Composable
private fun Line(
    kind: RecordKind,
    label: String,
    value: String,
    note: String?,
    open: Boolean,
    onClick: (() -> Unit)?,
    onRemove: () -> Unit,
    editor: @Composable () -> Unit = {}
) {
    Column(Modifier.fillMaxWidth().panel(16.dp)) {
        Row(
            Modifier
                .fillMaxWidth()
                .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
                .padding(start = 12.dp, top = 10.dp, bottom = 10.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconBadge(kind.icon)
            HGap(10.dp)
            Column(Modifier.weight(1f)) {
                Text(label, style = Fonts.medium(12), color = Palette.TextMuted)
                Text(value, style = Fonts.bold(15), color = Palette.Text)
                if (note != null) Text(note, style = Fonts.regular(12), color = Palette.TextMuted)
            }
            Box(
                Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(role = Role.Button, onClick = onRemove)
                    .semantics { contentDescription = "$label 빼기" },
                contentAlignment = Alignment.Center
            ) {
                Text("✕", style = Fonts.medium(14), color = Palette.TextFaint)
            }
        }
        AnimatedVisibility(open) {
            Column(
                Modifier.fillMaxWidth().background(Color.White).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) { editor() }
        }
    }
}

@Composable
private fun Field(label: String, content: @Composable () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = Fonts.medium(13), color = Palette.TextMuted, modifier = Modifier.weight(0.4f))
        Box(Modifier.weight(0.6f)) { content() }
    }
}

@Composable
private fun Stepper(label: String, value: String, onStep: (Int) -> Unit) {
    Field(label) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            StepButton("−", "$label 줄이기") { onStep(-1) }
            Text(
                value,
                style = Fonts.bold(15),
                color = Palette.Text,
                textAlign = TextAlign.Center,
                modifier = Modifier.weight(1f)
            )
            StepButton("+", "$label 늘리기") { onStep(1) }
        }
    }
}

@Composable
private fun StepButton(sign: String, description: String, onClick: () -> Unit) {
    Box(
        Modifier
            .size(44.dp)
            .panel(12.dp)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Text(sign, style = Fonts.bold(18), color = Palette.Primary)
    }
}

@Composable
private fun Choice(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        label,
        style = if (selected) Fonts.bold(13) else Fonts.medium(13),
        color = if (selected) Color.White else Palette.TextMuted,
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) Palette.Primary else Palette.Segment)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp)
    )
}

@Composable
private fun Input(
    value: String,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    enabled: Boolean = true,
    singleLine: Boolean = true,
    numeric: Boolean = false
) {
    BasicTextField(
        value,
        onChange,
        modifier.fillMaxWidth(),
        enabled = enabled,
        singleLine = singleLine,
        textStyle = Fonts.medium(14).copy(color = Palette.Text),
        cursorBrush = SolidColor(Palette.Primary),
        keyboardOptions = if (numeric) KeyboardOptions(keyboardType = KeyboardType.Number) else KeyboardOptions.Default
    ) { field ->
        Box(
            Modifier
                .clip(RoundedCornerShape(14.dp))
                .background(Palette.SurfaceFaint)
                .border(1.dp, Palette.BorderStrong, RoundedCornerShape(14.dp))
                .padding(12.dp)
        ) {
            if (value.isEmpty()) Text(placeholder, style = Fonts.regular(14), color = Palette.TextFaint)
            field()
        }
    }
}

/** The way in from the today screen. */
@Composable
internal fun QuickRecordEntry(modifier: Modifier, onClick: () -> Unit) {
    Row(
        modifier
            .fillMaxWidth()
            .pressable(onClick = onClick)
            .clip(RoundedCornerShape(16.dp))
            .background(Palette.Button)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Icon(painterResource(R.drawable.ic_mic), null, Modifier.size(24.dp), tint = Color.White)
        Column {
            Text("말로 기록하기", style = Fonts.bold(15), color = Color.White)
            Text("오늘 한 일을 말하면 정리해 줘요", style = Fonts.regular(12), color = Color.White)
        }
    }
}
