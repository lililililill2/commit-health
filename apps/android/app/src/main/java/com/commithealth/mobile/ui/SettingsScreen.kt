package com.commithealth.mobile.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.commithealth.mobile.R
import com.commithealth.mobile.ui.theme.Fonts
import com.commithealth.mobile.ui.theme.Palette
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Whether steps are read automatically, and why not. */
enum class AutoSync { On, ForegroundOnly, Off, Unavailable }

private val SYNC_TIME = DateTimeFormatter.ofPattern("HH:mm")

@Composable
fun SettingsScreen(
    nickname: String?,
    face: ImageBitmap?,
    autoSync: AutoSync,
    lastSyncedAt: Instant?,
    zone: ZoneId,
    version: String,
    busy: Boolean,
    showWebLink: Boolean,
    onToggleAutoSync: () -> Unit,
    onPrivacy: () -> Unit,
    onOpenWeb: () -> Unit,
    onLogout: () -> Unit
) {
    val entrance = rememberEntrance(Unit, durationMs = 800)
    val progress = { entrance.value }
    MainCard {
        Text("설정", style = Fonts.bold(20), color = Palette.Text)
        Gap(18.dp)
        Row(
            Modifier.fillMaxWidth().riseIn(progress, 0, 2).panel().padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ProfileFace(nickname, face, 44)
            Column {
                Text(nickname ?: "Commit Health", style = Fonts.bold(15), color = Palette.Text)
                Text("웹과 연결되어 있어요", style = Fonts.regular(12), color = Palette.TextMuted)
            }
        }
        Gap(14.dp)
        Column(Modifier.fillMaxWidth().riseIn(progress, 1, 2).panel().padding(2.dp)) {
            val (subtitle, warn) = when (autoSync) {
                AutoSync.On -> (
                    lastSyncedAt?.let { "${it.atZone(zone).format(SYNC_TIME)}에 마지막으로 동기화했어요" }
                        ?: "앱을 닫아도 15분마다 걸음 수를 보내요"
                    ) to false
                AutoSync.ForegroundOnly -> "앱을 열 때만 걸음 수를 보내요" to true
                AutoSync.Off -> "걸음 수를 가져오지 않아요" to true
                AutoSync.Unavailable -> "이 폰에서는 Health Connect를 쓸 수 없어요" to true
            }
            SettingRow(
                "걸음 수 자동 기록",
                subtitle = subtitle,
                warn = warn,
                enabled = !busy && autoSync != AutoSync.Unavailable,
                onClick = onToggleAutoSync
            ) { Toggle(autoSync == AutoSync.On) }
            Divider()
            SettingRow("건강 데이터 사용 안내", onClick = onPrivacy) { RowIcon(R.drawable.ic_arrow) }
            if (showWebLink) {
                Divider()
                SettingRow("웹에서 Commit-Health 열기", onClick = onOpenWeb) { RowIcon(R.drawable.ic_external) }
            }
            Divider()
            SettingRow("로그아웃", enabled = !busy, onClick = onLogout) { RowIcon(R.drawable.ic_logout) }
            Divider()
            SettingRow("버전") { Text(version, style = Fonts.regular(13), color = Palette.TextMuted) }
        }
        AnimatedVisibility(
            autoSync == AutoSync.On,
            enter = fadeIn(tween(Motion.RISE_MS)) + expandVertically(tween(Motion.RISE_MS, easing = Motion.Rise)),
            exit = fadeOut(tween(200)) + shrinkVertically(tween(300, easing = Motion.Standard))
        ) {
            Text(
                "삼성 폰은 설정 → 애플리케이션 → Commit Health → 배터리를 '제한 없음'으로 두면 더 자주 보내요.",
                style = Fonts.regular(11),
                color = Palette.TextMuted,
                modifier = Modifier.padding(top = 12.dp)
            )
        }
    }
}

@Composable
private fun Divider() = Box(Modifier.fillMaxWidth().height(1.dp).background(Palette.Border))

@Composable
private fun RowIcon(icon: Int) = Icon(painterResource(icon), null, Modifier.size(16.dp), tint = Palette.TextMuted)

@Composable
private fun SettingRow(
    title: String,
    subtitle: String? = null,
    warn: Boolean = false,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    trailing: @Composable () -> Unit
) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .then(if (onClick != null) Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onClick) else Modifier)
            .padding(13.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = Fonts.medium(14), color = Palette.Text)
            if (subtitle != null) {
                val color by animateColorAsState(if (warn) Palette.Warning else Palette.TextMuted, label = "subtitle")
                AnimatedContent(
                    subtitle,
                    transitionSpec = { fadeIn(tween(300)).togetherWith(fadeOut(tween(150))) },
                    label = "subtitle"
                ) { text -> Text(text, style = Fonts.regular(11), color = color) }
            }
        }
        trailing()
    }
}

@Composable
private fun Toggle(on: Boolean) {
    val offset by animateDpAsState(if (on) 20.dp else 2.dp, tween(300, easing = Motion.Rise), label = "toggle")
    val track by animateColorAsState(if (on) Palette.Primary else Color(0xFFD5DFE3), tween(250), label = "toggle track")
    Box(
        Modifier
            .semantics { contentDescription = if (on) "켜짐" else "꺼짐" }
            .size(44.dp, 26.dp)
            .clip(RoundedCornerShape(13.dp))
            .background(track)
    ) {
        Box(
            Modifier
                .offset { IntOffset(offset.roundToPx(), 2.dp.roundToPx()) }
                .size(22.dp)
                .shadow(2.dp, CircleShape)
                .background(Color.White, CircleShape)
        )
    }
}

@Composable
fun LogoutDialog(onCancel: () -> Unit, onConfirm: () -> Unit) {
    Dialog(onDismissRequest = onCancel) {
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(Color.White)
                .padding(22.dp)
        ) {
            Text("로그아웃할까요?", style = Fonts.bold(18), color = Palette.Text)
            Gap(8.dp)
            Text(
                "로그아웃하면 이 폰에서 기록을 볼 수 없고, 걸음 수도 동기화되지 않아요. 이미 보낸 기록은 웹에 남아요.",
                style = Fonts.regular(13),
                color = Palette.TextMuted
            )
            Gap(20.dp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton("취소", onCancel, Modifier.weight(1f))
                PrimaryButton("로그아웃", onConfirm, Modifier.weight(1f))
            }
        }
    }
}

/** 건강 데이터 사용 안내; also opened by Health Connect from its permission screen. */
@Composable
fun PrivacyScreen(onBack: () -> Unit, onManagePermissions: () -> Unit) {
    val entrance = rememberEntrance(Unit, durationMs = 800)
    val progress = { entrance.value }
    MainCard {
        TopBar("건강 데이터 사용 안내", onBack)
        Gap(16.dp)
        Text(
            "Commit-Health는 Health Connect에서 걸음 수와 거리만 읽어요.",
            style = Fonts.bold(14),
            color = Palette.Text
        )
        Gap(14.dp)
        Column(Modifier.fillMaxWidth().riseIn(progress).panel()) {
            val blocks = listOf(
                "읽는 데이터" to "걸음 수, 거리 · 오늘과 지난 7일",
                "쓰는 곳" to "오늘 화면, 걸음 수 그래프, 웹 방의 운동화",
                "보내는 곳" to "내 Commit-Health 계정에 날짜별 합계만 저장해요",
                "끄는 법" to "설정에서 걸음 수 자동 기록을 끄거나, Health Connect 앱에서 권한을 해제해요"
            )
            blocks.forEachIndexed { index, (label, body) ->
                if (index > 0) Divider()
                Column(Modifier.fillMaxWidth().padding(16.dp)) {
                    Text(label, style = Fonts.regular(11), color = Palette.TextMuted)
                    Text(body, style = Fonts.medium(13), color = Palette.Text)
                }
            }
        }
        Gap(12.dp)
        Text(
            "위치, 심박, 수면 같은 다른 건강 데이터는 읽지 않고, 건강 기록을 고치거나 새로 쓰지 않아요.",
            style = Fonts.regular(11),
            color = Palette.TextMuted
        )
        Gap(16.dp)
        SecondaryButton("Health Connect에서 권한 관리", onManagePermissions)
    }
}
