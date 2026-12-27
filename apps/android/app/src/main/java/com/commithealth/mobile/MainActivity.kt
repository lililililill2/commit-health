package com.commithealth.mobile

import android.content.ActivityNotFoundException
import android.content.Intent
import android.health.connect.HealthConnectManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.unit.IntOffset
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import com.commithealth.mobile.ui.AutoSync
import com.commithealth.mobile.ui.Backdrop
import com.commithealth.mobile.ui.HealthConnectMissingScreen
import com.commithealth.mobile.ui.LoadingScreen
import com.commithealth.mobile.ui.LoginProblem
import com.commithealth.mobile.ui.LogoutDialog
import com.commithealth.mobile.ui.Motion
import com.commithealth.mobile.ui.PermissionGuideScreen
import com.commithealth.mobile.ui.PrivacyScreen
import com.commithealth.mobile.ui.QuickRecordScreen
import com.commithealth.mobile.ui.QuickUi
import com.commithealth.mobile.ui.ReadyScreen
import com.commithealth.mobile.ui.RecordDetailScreen
import com.commithealth.mobile.ui.RecordsScreen
import com.commithealth.mobile.ui.SettingsScreen
import com.commithealth.mobile.ui.SplashScreen
import com.commithealth.mobile.ui.StartScreen
import com.commithealth.mobile.ui.StepsInfo
import com.commithealth.mobile.ui.Tab
import com.commithealth.mobile.ui.TabBar
import com.commithealth.mobile.ui.TodayScreen
import com.commithealth.mobile.ui.WarningBanner
import com.commithealth.mobile.ui.theme.CommitHealthTheme
import java.io.IOException
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import android.widget.Toast
import java.util.UUID

/** Problems shown as a banner above the tab bar; the first one that applies wins. */
private enum class Notice { Offline, StepsPermission, StepsFailed, Unexpected, DisconnectFailed }

/** The one-time steps setup after signing in. */
private enum class Setup { Guide, Missing, Loading, Ready }

private data class UiState(
    /** False until the first refresh finished; the splash shows meanwhile. */
    val started: Boolean = false,
    val linked: Boolean = false,
    val healthAvailable: Boolean? = null,
    val healthUpdateRequired: Boolean = false,
    val permissionsMissing: Boolean = false,
    /** Health Connect supports background reads but the user has not allowed them yet. */
    val backgroundMissing: Boolean = false,
    val today: DailyMetric? = null,
    val lastSyncedAt: Instant? = null,
    val busy: Boolean = false,
    val signingIn: Boolean = false,
    val loginProblem: LoginProblem? = null,
    val notice: Notice? = null,
    val home: HomeData? = null,
    val face: ImageBitmap? = null,
    val dailies: Map<RecordKind, DailyRecords> = emptyMap(),
    val dailiesFailed: Boolean = false,
    val setup: Setup? = null
)

/** The top-level screens, in the order a new user meets them. */
private enum class Screen { Splash, Start, Guide, Missing, Loading, Ready, Main }

/** What the main area shows; detail, privacy and quick record sit one level above the tabs. */
private data class Page(val tab: Tab, val detail: RecordKind?, val privacy: Boolean, val quick: Boolean) {
    val depth get() = if (detail != null || privacy || quick) 1 else 0
}

/** Deeper pages slide in from the right; tabs slide toward the side they sit on. */
private fun pageTransition(from: Page, to: Page): ContentTransform {
    val direction = when {
        to.depth != from.depth -> to.depth - from.depth
        else -> to.tab.ordinal.compareTo(from.tab.ordinal)
    }
    val enter = tween<IntOffset>(Motion.RISE_MS, easing = Motion.Rise)
    val exit = tween<IntOffset>(300, easing = Motion.Standard)
    return (slideInHorizontally(enter) { it / 6 * direction } + fadeIn(tween(Motion.RISE_MS, delayMillis = 60)))
        .togetherWith(slideOutHorizontally(exit) { -it / 10 * direction } + fadeOut(tween(200)))
}

private const val TAG = "CommitHealth"
private const val HEALTH_CONNECT_PACKAGE = "com.google.android.apps.healthdata"

class MainActivity : ComponentActivity() {
    private val configured =
        BuildConfig.API_BASE_URL.isNotBlank() && BuildConfig.GOOGLE_WEB_CLIENT_ID.isNotBlank()
    private val api = CommitHealthApi(BuildConfig.API_BASE_URL)
    private lateinit var store: LinkStore
    private lateinit var cache: HomeCache
    private var uiState by mutableStateOf(UiState())
    private var tab by mutableStateOf(Tab.Today)
    private var detail by mutableStateOf<RecordKind?>(null)
    private var privacy by mutableStateOf(false)
    private var quickOpen by mutableStateOf(false)
    private var quick by mutableStateOf(QuickUi())
    private var confirmLogout by mutableStateOf(false)
    private var job: Job? = null
    private var dailiesJob: Job? = null
    private var quickJob: Job? = null
    private var faceJob: Job? = null
    /** The look the shown face was drawn from. */
    private var faceAvatar: String? = null
    /** Names one confirmed set of records, so sending it twice cannot add the meals twice. */
    private var quickRequestId = UUID.randomUUID().toString()
    /** Whether the next spoken words answer the question instead of starting over. */
    private var speechAdds = false
    /** The Google account sheet pauses this activity; sign-in must survive that. */
    private var signingIn = false
    private var backgroundSupported = false

    private val permissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) {
        if (uiState.setup == Setup.Guide) uiState = uiState.copy(setup = Setup.Loading)
        refresh()
    }

    /** Android's own speech screen listens, so the app needs no microphone permission. */
    private val speechLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val said = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
        if (quickOpen && !said.isNullOrEmpty()) {
            val text = if (speechAdds) "${quick.text.trim()}\n$said" else said
            quick = quick.copy(text = text.take(500))
            draftQuick()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        store = LinkStore(applicationContext)
        cache = HomeCache(applicationContext)
        setContent { CommitHealthTheme { App() } }
    }

    override fun onResume() {
        super.onResume()
        // Sync whenever the app is opened or comes back to the foreground.
        // Coming back from the speech screen keeps the draft in front; saving refreshes later.
        if (!signingIn && !quickOpen) refresh()
    }

    override fun onPause() {
        if (!signingIn) job?.cancel()
        super.onPause()
    }

    private fun screenOf(state: UiState) = when {
        !state.started -> Screen.Splash
        !state.linked -> Screen.Start
        state.setup == Setup.Guide -> Screen.Guide
        state.setup == Setup.Missing -> Screen.Missing
        state.setup == Setup.Loading -> Screen.Loading
        state.setup == Setup.Ready -> Screen.Ready
        else -> Screen.Main
    }

    @Composable
    private fun App() {
        // Every screen draws the same rising pattern, so a crossfade only changes the content.
        AnimatedContent(
            screenOf(uiState),
            transitionSpec = {
                fadeIn(tween(Motion.RISE_MS, delayMillis = 100)).togetherWith(fadeOut(tween(250)))
            },
            label = "screen"
        ) { screen -> ScreenContent(screen) }
    }

    @Composable
    private fun ScreenContent(screen: Screen) {
        val state = uiState
        when (screen) {
            Screen.Splash -> SplashScreen()
            Screen.Start -> StartScreen(
                busy = state.signingIn,
                problem = state.loginProblem,
                notConfigured = !configured,
                onSignIn = ::signIn,
                onAddAccount = ::openAddAccount
            )
            Screen.Guide -> PermissionGuideScreen(
                onAllow = ::launchPermissionRequest,
                onLater = { finishSetupStep() }
            )
            Screen.Missing -> HealthConnectMissingScreen(
                updateRequired = state.healthUpdateRequired,
                onInstall = ::openHealthConnectStore,
                onSkip = { finishSetupStep() }
            )
            Screen.Loading -> LoadingScreen()
            Screen.Ready -> {
                val home = state.home
                val recorded = home?.let { data -> data.counts.filterKeys { it > data.today.minusDays(30) } }
                ReadyScreen(
                    recordSummary = recorded?.let { "지난 30일 · ${it.values.sum()}개" } ?: "아직 없어요",
                    stepsOn = autoSync(state) == AutoSync.On,
                    onStart = { uiState = uiState.copy(setup = null) }
                )
            }
            Screen.Main -> Main(state)
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun Main(state: UiState) {
        val kind = detail
        BackHandler(enabled = kind != null || privacy || quickOpen || tab != Tab.Today) {
            when {
                kind != null -> detail = null
                privacy -> privacy = false
                quickOpen -> closeQuick()
                else -> tab = Tab.Today
            }
        }
        val home = state.home
        val today = home?.today ?: LocalDate.now(KOREA)
        val page = Page(tab, kind, privacy, quickOpen)
        Backdrop {
            Column(Modifier.fillMaxSize()) {
                PullToRefreshBox(
                    isRefreshing = state.busy,
                    onRefresh = ::refresh,
                    modifier = Modifier.weight(1f)
                ) {
                    AnimatedContent(
                        page,
                        transitionSpec = { pageTransition(initialState, targetState) },
                        label = "page"
                    ) { shown ->
                    Column(
                        Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState())
                            .statusBarsPadding()
                            .navigationBarsPadding()
                            .imePadding()
                            .padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 88.dp)
                    ) {
                        when {
                            shown.privacy -> PrivacyScreen(onBack = { privacy = false }, onManagePermissions = ::openHealthPermissions)
                            shown.quick -> QuickRecordScreen(
                                state = quick,
                                onBack = ::closeQuick,
                                onText = { quick = quick.copy(text = it) },
                                onSpeak = ::listen,
                                onDraft = ::draftQuick,
                                onEdit = {
                                    quickRequestId = UUID.randomUUID().toString()
                                    quick = quick.copy(draft = it)
                                },
                                onSave = ::saveQuick
                            )
                            shown.detail != null -> RecordDetailScreen(
                                kind = shown.detail,
                                daily = state.dailies[shown.detail],
                                goals = home?.goals,
                                today = today,
                                onBack = { detail = null }
                            )
                            shown.tab == Tab.Today -> TodayScreen(
                                home = home,
                                face = state.face,
                                today = today,
                                zone = KOREA,
                                steps = StepsInfo(
                                    steps = state.today?.steps,
                                    distanceMeters = state.today?.distanceMeters,
                                    syncedAt = state.lastSyncedAt,
                                    permissionOff = state.permissionsMissing,
                                    unavailable = state.healthAvailable == false
                                ),
                                refreshing = state.busy,
                                onOpen = ::openRecord,
                                onQuickRecord = {
                                    quick = QuickUi()
                                    quickOpen = true
                                }
                            )
                            shown.tab == Tab.Records -> RecordsScreen(state.dailies, today, state.dailiesFailed, ::openRecord)
                            else -> SettingsScreen(
                                nickname = home?.nickname,
                                face = state.face,
                                autoSync = autoSync(state),
                                lastSyncedAt = state.lastSyncedAt,
                                zone = KOREA,
                                version = BuildConfig.VERSION_NAME,
                                busy = state.busy,
                                showWebLink = BuildConfig.WEB_URL.isNotBlank(),
                                onToggleAutoSync = ::toggleAutoSync,
                                onPrivacy = { privacy = true },
                                onOpenWeb = ::openWeb,
                                onLogout = { confirmLogout = true }
                            )
                        }
                    }
                    }
                    NoticeBanner(state.notice.takeIf { !quickOpen }, Modifier.align(Alignment.BottomCenter))
                }
            }
            AnimatedVisibility(
                kind == null && !privacy && !quickOpen,
                Modifier.align(Alignment.BottomCenter),
                enter = slideInVertically(tween(Motion.RISE_MS, easing = Motion.Rise)) { it } + fadeIn(),
                exit = slideOutVertically(tween(300, easing = Motion.Standard)) { it } + fadeOut(tween(200))
            ) {
                TabBar(tab, onSelect = ::selectTab)
            }
        }
        if (confirmLogout) {
            LogoutDialog(
                onCancel = { confirmLogout = false },
                onConfirm = {
                    confirmLogout = false
                    disconnect()
                }
            )
        }
    }

    @Composable
    private fun NoticeBanner(notice: Notice?, modifier: Modifier) {
        // Keep the last notice while it slides away.
        var last by remember { mutableStateOf(notice) }
        if (notice != null) last = notice
        AnimatedVisibility(
            notice != null,
            modifier,
            enter = slideInVertically(tween(Motion.RISE_MS, easing = Motion.Rise)) { it / 2 } + fadeIn(tween(Motion.RISE_MS)),
            exit = slideOutVertically(tween(300)) { it / 2 } + fadeOut(tween(250))
        ) {
            last?.let { NoticeContent(it) }
        }
    }

    @Composable
    private fun NoticeContent(notice: Notice) {
        val (text, action, onAction) = when (notice) {
            Notice.Offline -> Triple("인터넷이 끊겼어요 · 저장된 기록을 보여줄게요", null, {})
            Notice.StepsPermission -> Triple("걸음 수 권한이 꺼져 있어요", "켜기", ::launchPermissionRequest)
            Notice.StepsFailed -> Triple("앗, 걸음 수를 못 가져왔어요", "다시 시도", ::refresh)
            Notice.Unexpected -> Triple("문제가 생겼어요. 잠시 후 다시 시도해 주세요.", "다시 시도", ::refresh)
            Notice.DisconnectFailed -> Triple("로그아웃하지 못했어요. 다시 시도해 주세요.", null, {})
        }
        WarningBanner(
            text,
            modifier = Modifier
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = 92.dp),
            action = action,
            onAction = onAction
        )
    }

    private fun autoSync(state: UiState) = when {
        state.healthAvailable == false -> AutoSync.Unavailable
        state.permissionsMissing -> AutoSync.Off
        state.backgroundMissing -> AutoSync.ForegroundOnly
        else -> AutoSync.On
    }

    private fun selectTab(next: Tab) {
        tab = next
        if (next == Tab.Records && uiState.dailies.isEmpty()) loadDailiesSoon()
    }

    private fun openRecord(kind: RecordKind) {
        detail = kind
        if (kind !in uiState.dailies) loadDailiesSoon()
    }

    /** Graph data loads beside a running refresh instead of cancelling it. */
    private fun loadDailiesSoon() {
        if (dailiesJob?.isActive == true) return
        dailiesJob = lifecycleScope.launch {
            try {
                loadDailies()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                Log.w(TAG, "Could not load graphs: ${error.javaClass.simpleName}")
                uiState = uiState.copy(dailiesFailed = true)
            }
        }
    }

    private fun refresh() = launchExclusive {
        syncNow()
        if (uiState.linked) {
            loadHome()
            if (tab == Tab.Records || detail != null || uiState.dailies.isNotEmpty()) loadDailies()
        }
        if (uiState.setup == Setup.Loading) uiState = uiState.copy(setup = Setup.Ready)
        uiState = uiState.copy(started = true)
    }

    /** Reads today's and recent days' steps and uploads them when linked. */
    private suspend fun syncNow() {
        val link = withContext(Dispatchers.IO) { store.load() }
        // The background sync found the link revoked while this screen was still open.
        if (link == null && uiState.linked) return signedOut(LoginProblem.Revoked)
        uiState = uiState.copy(linked = link != null, lastSyncedAt = store.lastSyncedAt)
        val reader = healthReader() ?: return
        backgroundSupported = reader.backgroundReadSupported()
        when (val result = syncMetrics(applicationContext, store, api, reader)) {
            SyncResult.PermissionMissing -> uiState = uiState.copy(permissionsMissing = true)
            is SyncResult.Done -> {
                uiState = uiState.copy(
                    permissionsMissing = false,
                    today = result.today,
                    lastSyncedAt = result.uploadedAt ?: uiState.lastSyncedAt
                )
                if (link != null) BackgroundSync.schedule(applicationContext)
            }
            SyncResult.Revoked -> signedOut(LoginProblem.Revoked)
            is SyncResult.Rejected -> uiState = uiState.copy(notice = Notice.StepsFailed)
            SyncResult.Offline -> uiState = uiState.copy(notice = Notice.Offline)
        }
        val backgroundMissing = backgroundSupported &&
            withContext(Dispatchers.IO) { !reader.canReadInBackground() }
        uiState = uiState.copy(backgroundMissing = backgroundMissing)
        if (uiState.permissionsMissing && uiState.notice == null) {
            uiState = uiState.copy(notice = Notice.StepsPermission)
        }
    }

    /** The today screen's records; the last answer is kept for offline use. */
    private suspend fun loadHome() {
        val link = withContext(Dispatchers.IO) { store.load() } ?: return
        try {
            val json = withContext(Dispatchers.IO) { api.home(link.token) }
            val home = parseHome(json)
            withContext(Dispatchers.IO) { cache.json = json }
            uiState = uiState.copy(home = home, notice = uiState.notice.takeIf { it != Notice.Offline })
            loadFaceSoon()
        } catch (error: ApiException) {
            if (error.status == 401) signedOut(LoginProblem.Revoked)
            else uiState = uiState.copy(notice = uiState.notice ?: Notice.Unexpected)
        } catch (_: IOException) {
            val cached = withContext(Dispatchers.IO) { cache.json }?.let(::parseHome)
            uiState = uiState.copy(home = uiState.home ?: cached, notice = Notice.Offline)
            loadFaceSoon()
        }
    }

    /** Shows the saved face, or draws it beside the refresh when the character is new or changed. */
    private fun loadFaceSoon() {
        val avatar = uiState.home?.avatar ?: return
        if (avatar == faceAvatar || faceJob?.isActive == true || BuildConfig.WEB_URL.isBlank()) return
        faceJob = lifecycleScope.launch {
            try {
                val saved = withContext(Dispatchers.IO) { cache.face(avatar) }
                val png = saved ?: drawFace(this@MainActivity, BuildConfig.WEB_URL, avatar) ?: return@launch
                val face = withContext(Dispatchers.Default) { decodeFace(png) } ?: return@launch
                if (saved == null) withContext(Dispatchers.IO) { cache.saveFace(avatar, png) }
                faceAvatar = avatar
                uiState = uiState.copy(face = face)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                // The first letter stays; the next refresh tries again.
                Log.w(TAG, "Could not draw the face: ${error.javaClass.simpleName}")
            }
        }
    }

    private suspend fun loadDailies() {
        val link = withContext(Dispatchers.IO) { store.load() } ?: return
        try {
            val loaded = withContext(Dispatchers.IO) {
                coroutineScope {
                    RecordKind.entries.map { kind -> async { kind to api.daily(link.token, kind) } }.awaitAll()
                }
            }
            uiState = uiState.copy(dailies = loaded.toMap(), dailiesFailed = false)
        } catch (error: ApiException) {
            if (error.status == 401) signedOut(LoginProblem.Revoked)
            else uiState = uiState.copy(dailiesFailed = true)
        } catch (_: IOException) {
            uiState = uiState.copy(dailiesFailed = true, notice = Notice.Offline)
        }
    }

    /** Leaving while records are being saved would hide the result, so back waits for it. */
    private fun closeQuick() {
        if (quick.saving) return
        quickJob?.cancel()
        quickOpen = false
        refresh()
    }

    private fun listen(add: Boolean) {
        speechAdds = add
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, if (add) quick.draft?.question else "오늘 한 일을 말해 주세요")
        try {
            speechLauncher.launch(intent)
        } catch (_: ActivityNotFoundException) {
            quick = quick.copy(message = "이 폰에서는 음성 인식을 쓸 수 없어요. 글로 적어 주세요.")
        }
    }

    private fun draftQuick() {
        val said = quick.text.trim()
        if (said.isEmpty()) return
        quick = quick.copy(drafting = true, message = null)
        launchQuick("인터넷이 끊겼어요. 다시 시도해 주세요.") { token ->
            val draft = withContext(Dispatchers.IO) { api.draftQuickRecord(token, said) }
            quickRequestId = UUID.randomUUID().toString()
            quick = quick.copy(draft = draft)
        }
    }

    private fun saveQuick() {
        val draft = quick.draft?.takeIf { it.ready } ?: return
        if (quick.busy) return
        quick = quick.copy(saving = true, message = null)
        launchQuick("저장됐는지 확인하지 못했어요. 다시 눌러 주세요.") { token ->
            val result = withContext(Dispatchers.IO) { api.saveQuickRecord(token, draft, quickRequestId) }
            if (result.problems.isEmpty()) {
                quick = quick.copy(saving = false)
                Toast.makeText(this, "기록했어요!", Toast.LENGTH_SHORT).show()
                closeQuick()
            } else {
                quick = quick.copy(draft = draft.without(result.saved), message = result.problems.joinToString("\n"))
            }
        }
    }

    /** Runs beside a refresh, and keeps going while the speech screen or another app is in front. */
    private fun launchQuick(offline: String, action: suspend (token: String) -> Unit) {
        quickJob?.cancel()
        quickJob = lifecycleScope.launch {
            val self = coroutineContext.job
            try {
                val link = withContext(Dispatchers.IO) { store.load() }
                if (link == null) signedOut(LoginProblem.Revoked) else action(link.token)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: ApiException) {
                if (error.status == 401) signedOut(LoginProblem.Revoked)
                else quick = quick.copy(message = error.detail ?: "문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.")
            } catch (_: IOException) {
                quick = quick.copy(message = offline)
            } catch (error: Exception) {
                Log.w(TAG, "Quick record failed: ${error.javaClass.simpleName}")
                quick = quick.copy(message = "문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.")
            } finally {
                if (quickJob === self) quick = quick.copy(drafting = false, saving = false)
            }
        }
    }

    private fun signIn() {
        if (!configured) return
        signingIn = true
        uiState = uiState.copy(signingIn = true, loginProblem = null)
        launchExclusive {
            try {
                signInAndSync()
            } finally {
                signingIn = false
                uiState = uiState.copy(signingIn = false)
            }
        }
    }

    private suspend fun signInAndSync() {
        val problem = try {
            val nonce = withContext(Dispatchers.IO) { api.createNonce() }
            val idToken = requestGoogleIdToken(this, BuildConfig.GOOGLE_WEB_CLIENT_ID, nonce)
            val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
            val link = withContext(Dispatchers.IO) { api.signIn(idToken, nonce, deviceName) }
            withContext(Dispatchers.IO) { store.save(link) }
            null
        } catch (error: GetCredentialCancellationException) {
            logSignInFailure(error)
            return
        } catch (error: NoCredentialException) {
            logSignInFailure(error)
            LoginProblem.NoAccount
        } catch (error: GetCredentialException) {
            logSignInFailure(error)
            LoginProblem.Failed
        } catch (error: ApiException) {
            Log.w(TAG, "Sign-in rejected by server: HTTP ${error.status}")
            LoginProblem.Rejected
        } catch (error: IOException) {
            Log.w(TAG, "Sign-in could not reach the server: ${error.javaClass.simpleName}")
            LoginProblem.Offline
        }
        if (problem != null) {
            uiState = uiState.copy(loginProblem = problem)
            return
        }
        tab = Tab.Today
        uiState = uiState.copy(loginProblem = null, notice = null, setup = Setup.Loading)
        syncNow()
        uiState = uiState.copy(
            notice = uiState.notice.takeIf { it != Notice.StepsPermission },
            setup = when {
                uiState.healthAvailable == false -> Setup.Missing
                uiState.permissionsMissing -> Setup.Guide
                else -> Setup.Loading
            }
        )
        if (uiState.setup == Setup.Loading) {
            loadHome()
            uiState = uiState.copy(setup = Setup.Ready)
        }
    }

    /** "나중에 할게요" or "걸음 수 없이 시작": fetch the records and finish the setup. */
    private fun finishSetupStep() {
        uiState = uiState.copy(setup = Setup.Loading)
        refresh()
    }

    /** Logs only the error type and Google's message; credentials are never logged. */
    private fun logSignInFailure(error: GetCredentialException) {
        Log.w(TAG, "Google sign-in failed: ${error.type} ${error.errorMessage}")
    }

    private fun disconnect() {
        launchExclusive {
            val link = withContext(Dispatchers.IO) { store.load() }
            if (link != null) {
                try {
                    withContext(Dispatchers.IO) { api.signOut(link.token) }
                } catch (error: ApiException) {
                    if (error.status != 401) {
                        uiState = uiState.copy(notice = Notice.DisconnectFailed)
                        return@launchExclusive
                    }
                } catch (_: IOException) {
                    uiState = uiState.copy(notice = Notice.Offline)
                    return@launchExclusive
                }
            }
            signedOut(null)
        }
    }

    /** Forgets the link and every cached record; used for logout and for a revoked link. */
    private suspend fun signedOut(problem: LoginProblem?) {
        faceJob?.cancel()
        faceAvatar = null
        withContext(Dispatchers.IO) {
            store.clear()
            cache.clear()
        }
        BackgroundSync.cancel(applicationContext)
        tab = Tab.Today
        detail = null
        privacy = false
        quickOpen = false
        quick = QuickUi()
        uiState = UiState(started = true, loginProblem = problem, healthAvailable = uiState.healthAvailable)
    }

    private suspend fun healthReader(): HealthDataReader? {
        val status = withContext(Dispatchers.IO) {
            HealthConnectClient.getSdkStatus(applicationContext)
        }
        uiState = uiState.copy(
            healthAvailable = status == HealthConnectClient.SDK_AVAILABLE,
            healthUpdateRequired = status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
        )
        if (status != HealthConnectClient.SDK_AVAILABLE) return null
        return HealthDataReader(
            withContext(Dispatchers.IO) { HealthConnectClient.getOrCreate(applicationContext) }
        )
    }

    /** Runs one action at a time; a newer action cancels the previous one. */
    private fun launchExclusive(action: suspend () -> Unit) {
        job?.cancel()
        uiState = uiState.copy(busy = true, notice = null)
        job = lifecycleScope.launch {
            val self = coroutineContext.job
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                Log.w(TAG, "Unexpected failure: ${error.javaClass.simpleName}")
                uiState = uiState.copy(notice = Notice.Unexpected, started = true)
            } finally {
                // A cancelled job must not clear the busy state of the job that replaced it.
                if (job === self) uiState = uiState.copy(busy = false)
            }
        }
    }

    private fun toggleAutoSync() {
        when (autoSync(uiState)) {
            AutoSync.On -> launchExclusive {
                // Turning it off takes back the read permissions; Health Connect can grant them again.
                withContext(Dispatchers.IO) {
                    HealthConnectClient.getOrCreate(applicationContext).permissionController.revokeAllPermissions()
                }
                BackgroundSync.cancel(applicationContext)
                syncNow()
            }
            AutoSync.Off, AutoSync.ForegroundOnly -> launchPermissionRequest()
            AutoSync.Unavailable -> openHealthConnectStore()
        }
    }

    private fun launchPermissionRequest() {
        try {
            permissionLauncher.launch(
                if (backgroundSupported) HealthReadPermissions.all + HealthReadPermissions.background
                else HealthReadPermissions.all
            )
        } catch (_: ActivityNotFoundException) {
            openHealthPermissions()
        } catch (_: SecurityException) {
            openHealthPermissions()
        }
    }

    private fun openHealthPermissions() {
        val opened = tryStart(
            Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS)
                .putExtra(Intent.EXTRA_PACKAGE_NAME, packageName)
        ) || tryStart(
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
        )
        if (!opened) uiState = uiState.copy(notice = Notice.Unexpected)
    }

    private fun openHealthConnectStore() {
        tryStart(Intent(Intent.ACTION_VIEW, "market://details?id=$HEALTH_CONNECT_PACKAGE".toUri())) ||
            tryStart(
                Intent(
                    Intent.ACTION_VIEW,
                    "https://play.google.com/store/apps/details?id=$HEALTH_CONNECT_PACKAGE".toUri()
                )
            )
    }

    private fun openAddAccount() {
        tryStart(Intent(Settings.ACTION_ADD_ACCOUNT).putExtra(Settings.EXTRA_ACCOUNT_TYPES, arrayOf("com.google")))
    }

    private fun openWeb() {
        tryStart(Intent(Intent.ACTION_VIEW, BuildConfig.WEB_URL.toUri()))
    }

    private fun tryStart(intent: Intent): Boolean = try {
        startActivity(intent)
        true
    } catch (_: Exception) {
        false
    }
}
