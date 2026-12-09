package com.commithealth.mobile.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.commithealth.mobile.R
import com.commithealth.mobile.ui.theme.Fonts
import com.commithealth.mobile.ui.theme.Palette

/** Layout shared by the start screens: a card in the middle and optional bottom actions. */
@Composable
private fun StartLayout(
    bottom: (@Composable ColumnScope.() -> Unit)? = null,
    card: @Composable ColumnScope.() -> Unit
) {
    val entrance = rememberEntrance(Unit, durationMs = 900)
    val progress = { entrance.value }
    Backdrop {
        Column(
            Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 24.dp)
        ) {
            Column(
                Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.Center
            ) {
                MainCard(Modifier.riseIn(progress, 0, 2, distance = 32f), content = card)
            }
            if (bottom != null) {
                Gap(16.dp)
                Column(
                    Modifier.fillMaxWidth().riseIn(progress, 1, 2, distance = 32f),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    content = bottom
                )
            }
        }
    }
}

@Composable
fun SplashScreen(message: String? = null) {
    val entrance = rememberEntrance(Unit, durationMs = 900)
    val progress = { entrance.value }
    Backdrop {
        Box(Modifier.fillMaxSize().padding(horizontal = 20.dp), contentAlignment = Alignment.Center) {
            MainCard(Modifier.riseIn(progress, 0, 2, distance = 32f), padding = 40.dp) {
                Image(
                    painterResource(R.drawable.logo_commit_health),
                    contentDescription = "Commit Health",
                    modifier = Modifier
                        .align(Alignment.CenterHorizontally)
                        .size(180.dp, 116.dp)
                        .graphicsLayer {
                            val pop = Motion.Pop.transform(stagger(progress(), 1, 2))
                            scaleX = 0.85f + 0.15f * pop
                            scaleY = 0.85f + 0.15f * pop
                        }
                )
                if (message != null) {
                    Gap(16.dp)
                    Text(message, style = Fonts.regular(13), color = Palette.TextMuted, textAlign = TextAlign.Center)
                }
            }
        }
        Text(
            "웹에서 쌓은 기록을 폰에서도",
            style = Fonts.regular(13),
            color = Palette.TextMuted,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 40.dp)
                .riseIn(progress, 1, 2)
        )
    }
}

@Composable
fun GoogleButton(busy: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .height(60.dp)
            .pressable(!busy, onClick = onClick)
            .shadow(4.dp, RoundedCornerShape(16.dp), ambientColor = Color(0x0F1B2A31), spotColor = Color(0x0F1B2A31))
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White)
            .border(1.dp, Color(0xFFC9D7DB), RoundedCornerShape(16.dp)),
        horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (busy) {
            CircularProgressIndicator(Modifier.size(18.dp), color = Palette.TextMuted, strokeWidth = 2.dp)
        } else {
            Image(painterResource(R.drawable.ic_google), null, Modifier.size(17.dp))
        }
        Text("Google 계정으로 시작하기", style = Fonts.medium(17), color = Color(0xFF1B2A31))
    }
}

enum class LoginProblem { Failed, NoAccount, Revoked, Offline, Rejected }

@Composable
fun StartScreen(
    busy: Boolean,
    problem: LoginProblem?,
    notConfigured: Boolean,
    onSignIn: () -> Unit,
    onAddAccount: () -> Unit
) {
    when (problem) {
        LoginProblem.NoAccount -> StartLayout(bottom = {
            PrimaryButton("Google 계정 추가하기", onAddAccount)
            Text("웹에 가입한 Google 계정으로 로그인해 주세요", style = Fonts.regular(12), color = Palette.TextMuted)
        }) {
            Headline(
                "이 휴대폰에\nGoogle 계정이 없어요",
                "휴대폰 설정에서 Google 계정을 추가한 뒤 다시 시도해 주세요. 웹에서 쓰는 계정과 같아야 해요."
            )
        }
        LoginProblem.Revoked -> StartLayout(bottom = { SignInActions(busy, onSignIn) }) {
            Headline(
                "다시 로그인해 주세요",
                "웹에서 이 휴대폰의 로그인이 해제됐어요. 같은 Google 계정으로 다시 로그인하면 기록을 이어서 볼 수 있어요."
            )
        }
        else -> StartLayout(bottom = {
            val notice = when {
                notConfigured -> "이 앱에는 서버 주소나 Google 로그인 설정이 없어요."
                problem == LoginProblem.Failed -> "앗, 로그인이 안 됐어요. 다시 해 볼까요?"
                problem == LoginProblem.Offline -> "서버에 연결하지 못했어요. 인터넷을 확인해 주세요."
                problem == LoginProblem.Rejected -> "서버가 로그인을 확인하지 못했어요. 다시 해 볼까요?"
                else -> null
            }
            if (notice != null) WarningBanner(notice)
            SignInActions(busy || notConfigured, onSignIn)
        }) {
            Text("웹에서 남긴 기록,\n폰에서도 봐요", style = Fonts.bold(24), color = Palette.Text)
            Gap(8.dp)
            Text(
                "오늘 기록과 주간 그래프를 언제든 확인하고, 걸음 수는 폰이 알아서 채워요.",
                style = Fonts.regular(14),
                color = Palette.TextMuted
            )
            Gap(18.dp)
            Column(Modifier.fillMaxWidth().panel().padding(4.dp)) {
                FeatureRow(R.drawable.ic_sleep, "오늘 기록 한눈에 보기", "7가지 기록이 얼마나 채워졌는지")
                FeatureRow(R.drawable.ic_condition, "기록별 그래프", "이번 주 흐름과 한 줄 해석")
                FeatureRow(R.drawable.ic_steps, "걸음 수 자동 기록", "웹 방의 운동화에 바로 반영")
            }
        }
    }
}

@Composable
private fun SignInActions(busy: Boolean, onSignIn: () -> Unit) {
    GoogleButton(busy, onSignIn)
    Text("웹에 가입한 Google 계정으로 로그인해 주세요", style = Fonts.regular(12), color = Palette.TextMuted)
}

@Composable
private fun FeatureRow(icon: Int, title: String, body: String) {
    Row(
        Modifier.fillMaxWidth().padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconBadge(icon, size = 36.dp, iconSize = 17.dp, color = Palette.Surface)
        Column {
            Text(title, style = Fonts.bold(14), color = Palette.Text)
            Text(body, style = Fonts.regular(12), color = Palette.TextMuted)
        }
    }
}

/** 걸음 수 연결: why the two read permissions are needed. */
@Composable
fun PermissionGuideScreen(onAllow: () -> Unit, onLater: () -> Unit) {
    StartLayout {
        IconBadge(R.drawable.ic_steps, size = 56.dp, iconSize = 22.dp, color = Palette.Surface)
        Gap(20.dp)
        Headline(
            "걸음 수는 자동으로 채워요",
            "걸음 수만큼은 직접 적지 않아도 돼요. Health Connect에서 아래 두 가지만 가져와요."
        )
        Gap(20.dp)
        Column(Modifier.fillMaxWidth().panel()) {
            CheckRow("걸음 수", "오늘 + 지난 7일")
            Box(Modifier.fillMaxWidth().height(1.dp).background(Palette.Border))
            CheckRow("거리", "km로 표시")
        }
        Gap(20.dp)
        Text(
            "나중에 설정에서 켜도 돼요. 꺼 두면 걸음 수만 빼고 그대로 쓸 수 있어요.",
            style = Fonts.regular(12),
            color = Palette.TextMuted
        )
        Gap(20.dp)
        PrimaryButton("허용하기", onAllow)
        Gap(10.dp)
        SecondaryButton("나중에 할게요", onLater)
    }
}

@Composable
private fun CheckRow(title: String, body: String) {
    Row(
        Modifier.fillMaxWidth().padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconBadge(R.drawable.ic_check, size = 28.dp, iconSize = 16.dp)
        Column {
            Text(title, style = Fonts.bold(14), color = Palette.Text)
            Text(body, style = Fonts.regular(12), color = Palette.TextMuted)
        }
    }
}

@Composable
fun HealthConnectMissingScreen(updateRequired: Boolean, onInstall: () -> Unit, onSkip: () -> Unit) {
    StartLayout {
        Icon(painterResource(R.drawable.ic_alert), null, Modifier.size(28.dp), tint = Palette.Warning)
        Gap(20.dp)
        Headline(
            if (updateRequired) "Health Connect를 업데이트해 주세요" else "Health Connect가 필요해요",
            "걸음 수는 Google의 Health Connect 앱을 통해 가져와요. 설치한 뒤 돌아오거나, 걸음 수 없이 먼저 시작해도 돼요."
        )
        Gap(24.dp)
        PrimaryButton(if (updateRequired) "Play 스토어에서 업데이트" else "Play 스토어에서 설치", onInstall)
        Gap(10.dp)
        SecondaryButton("걸음 수 없이 시작", onSkip)
    }
}

@Composable
fun LoadingScreen() {
    StartLayout {
        Gap(40.dp)
        Text("기록을 챙겨 오는 중이에요", style = Fonts.bold(18), color = Palette.Text, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        Gap(16.dp)
        IndeterminateBar()
        Gap(12.dp)
        Text(
            "수면 · 식사 · 컨디션 기록과 걸음 수를 가져오는 중",
            style = Fonts.regular(12),
            color = Palette.TextMuted,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
        Gap(16.dp)
    }
}

@Composable
fun ReadyScreen(recordSummary: String, stepsOn: Boolean, onStart: () -> Unit) {
    StartLayout {
        Gap(24.dp)
        Headline("준비 끝!", "반가워요! 웹에서 남긴 기록을 다 가져왔어요.", center = true)
        Gap(20.dp)
        Column(Modifier.fillMaxWidth().panel().padding(horizontal = 18.dp, vertical = 6.dp)) {
            SummaryLine("기록", recordSummary)
            SummaryLine("걸음 수", if (stepsOn) "자동 기록 켜짐" else "자동 기록 꺼짐")
        }
        Gap(24.dp)
        PrimaryButton("시작하기", onStart)
    }
}

@Composable
private fun SummaryLine(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = Fonts.regular(13), color = Palette.TextMuted, modifier = Modifier.weight(1f))
        Text(value, style = Fonts.bold(14), color = Palette.Text)
    }
}

/** Thin bar with a moving highlight, like the design's loading bar. */
@Composable
fun IndeterminateBar() {
    androidx.compose.material3.LinearProgressIndicator(
        modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)),
        color = Palette.Primary,
        trackColor = Palette.Track,
        gapSize = 0.dp
    )
}
