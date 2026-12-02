package com.commithealth.mobile

import android.content.ActivityNotFoundException
import android.content.Intent
import android.health.connect.HealthConnectManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import com.commithealth.mobile.ui.theme.CommitHealthTheme
import java.io.IOException
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private data class UiState(
    val linked: Boolean = false,
    val healthAvailable: Boolean? = null,
    val permissionsMissing: Boolean = false,
    val today: DailyMetric? = null,
    val lastSyncedAt: Instant? = null,
    val busy: Boolean = false,
    val message: String? = null,
    /** Health Connect supports background reads but the user has not allowed them yet. */
    val backgroundMissing: Boolean = false
)

private const val TAG = "CommitHealth"

class MainActivity : ComponentActivity() {
    private val configured =
        BuildConfig.API_BASE_URL.isNotBlank() && BuildConfig.GOOGLE_WEB_CLIENT_ID.isNotBlank()
    private val api = CommitHealthApi(BuildConfig.API_BASE_URL)
    private lateinit var store: LinkStore
    private var uiState by mutableStateOf(UiState())
    private var showPermissionRationale by mutableStateOf(false)
    private var job: Job? = null
    /** The Google account sheet pauses this activity; sign-in must survive that. */
    private var signingIn = false
    private var backgroundSupported = false

    private val permissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { refresh() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        store = LinkStore(applicationContext)
        setContent {
            CommitHealthTheme {
                AppScreen(
                    state = uiState,
                    configured = configured,
                    onSignIn = ::signIn,
                    onRequestPermission = { showPermissionRationale = true },
                    onSync = { refresh() },
                    onDisconnect = ::disconnect,
                    onOpenSettings = ::openHealthPermissions,
                    onShowPrivacy = {
                        startActivity(Intent(this, PermissionsRationaleActivity::class.java))
                    }
                )
                if (showPermissionRationale) {
                    AlertDialog(
                        onDismissRequest = { showPermissionRationale = false },
                        title = { Text(stringResource(R.string.request_health_permissions)) },
                        text = { Text(stringResource(R.string.permission_rationale)) },
                        confirmButton = {
                            TextButton(onClick = {
                                showPermissionRationale = false
                                launchPermissionRequest()
                            }) { Text(stringResource(R.string.continue_permission)) }
                        },
                        dismissButton = {
                            TextButton(onClick = { showPermissionRationale = false }) {
                                Text(stringResource(R.string.cancel))
                            }
                        }
                    )
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Sync whenever the app is opened or comes back to the foreground.
        if (!signingIn) refresh()
    }

    override fun onPause() {
        if (!signingIn) job?.cancel()
        showPermissionRationale = false
        super.onPause()
    }

    private fun refresh() = launchExclusive { syncNow() }

    /** Reads today's and recent days' totals and uploads them when linked. */
    private suspend fun syncNow() {
        val link = withContext(Dispatchers.IO) { store.load() }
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
            SyncResult.Revoked -> {
                uiState = uiState.copy(linked = false, lastSyncedAt = null)
                message(R.string.link_revoked)
            }
            is SyncResult.Rejected -> message(R.string.sync_rejected)
            SyncResult.Offline -> message(R.string.server_unreachable)
        }
        val backgroundMissing = backgroundSupported &&
            withContext(Dispatchers.IO) { !reader.canReadInBackground() }
        uiState = uiState.copy(backgroundMissing = backgroundMissing)
    }

    private fun signIn() {
        if (!configured) return
        signingIn = true
        launchExclusive {
            try {
                signInAndSync()
            } finally {
                signingIn = false
            }
        }
    }

    private suspend fun signInAndSync() {
        try {
            val nonce = withContext(Dispatchers.IO) { api.createNonce() }
            val idToken = requestGoogleIdToken(this, BuildConfig.GOOGLE_WEB_CLIENT_ID, nonce)
            val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
            val link = withContext(Dispatchers.IO) { api.signIn(idToken, nonce, deviceName) }
            withContext(Dispatchers.IO) { store.save(link) }
        } catch (error: GetCredentialCancellationException) {
            logSignInFailure(error)
            return
        } catch (error: NoCredentialException) {
            logSignInFailure(error)
            message(R.string.no_google_account)
            return
        } catch (error: GetCredentialException) {
            logSignInFailure(error)
            message(R.string.google_sign_in_failed)
            return
        } catch (error: ApiException) {
            Log.w(TAG, "Sign-in rejected by server: HTTP ${error.status}")
            message(R.string.sign_in_rejected)
            return
        } catch (error: IOException) {
            Log.w(TAG, "Sign-in could not reach the server: ${error.javaClass.simpleName}")
            message(R.string.server_unreachable)
            return
        }
        syncNow()
        if (uiState.message == null) message(R.string.signed_in)
        if (uiState.permissionsMissing) showPermissionRationale = true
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
                    if (error.status != 401) return@launchExclusive message(R.string.disconnect_failed)
                } catch (_: IOException) {
                    return@launchExclusive message(R.string.server_unreachable)
                }
            }
            store.clear()
            BackgroundSync.cancel(applicationContext)
            uiState = uiState.copy(linked = false, lastSyncedAt = null)
            message(R.string.disconnected)
        }
    }

    private suspend fun healthReader(): HealthDataReader? {
        val status = withContext(Dispatchers.IO) {
            HealthConnectClient.getSdkStatus(applicationContext)
        }
        uiState = uiState.copy(healthAvailable = status == HealthConnectClient.SDK_AVAILABLE)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            message(
                if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                    R.string.health_connect_update_help
                } else {
                    R.string.health_connect_unavailable_help
                }
            )
            return null
        }
        return HealthDataReader(
            withContext(Dispatchers.IO) { HealthConnectClient.getOrCreate(applicationContext) }
        )
    }

    /** Runs one action at a time; a newer action cancels the previous one. */
    private fun launchExclusive(action: suspend () -> Unit) {
        job?.cancel()
        uiState = uiState.copy(busy = true, message = null)
        job = lifecycleScope.launch {
            val self = coroutineContext.job
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                message(R.string.unexpected_error)
            } finally {
                // A cancelled job must not clear the busy state of the job that replaced it.
                if (job === self) uiState = uiState.copy(busy = false)
            }
        }
    }

    private fun message(id: Int) {
        uiState = uiState.copy(message = getString(id))
    }

    private fun launchPermissionRequest() {
        try {
            permissionLauncher.launch(
                if (backgroundSupported) HealthReadPermissions.all + HealthReadPermissions.background
                else HealthReadPermissions.all
            )
        } catch (_: ActivityNotFoundException) {
            message(R.string.permission_launch_failed)
        } catch (_: SecurityException) {
            message(R.string.permission_launch_failed)
        }
    }

    private fun openHealthPermissions() {
        try {
            startActivity(
                Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS)
                    .putExtra(Intent.EXTRA_PACKAGE_NAME, packageName)
            )
        } catch (_: Exception) {
            try {
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", packageName, null)
                    )
                )
            } catch (_: Exception) {
                message(R.string.settings_launch_failed)
            }
        }
    }
}

@Composable
private fun AppScreen(
    state: UiState,
    configured: Boolean,
    onSignIn: () -> Unit,
    onRequestPermission: () -> Unit,
    onSync: () -> Unit,
    onDisconnect: () -> Unit,
    onOpenSettings: () -> Unit,
    onShowPrivacy: () -> Unit
) {
    Scaffold(modifier = Modifier.fillMaxSize()) { innerPadding ->
        Column(
            modifier = Modifier
                .padding(innerPadding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(stringResource(R.string.app_name), style = MaterialTheme.typography.headlineMedium)
            state.message?.let { Text(it) }
            if (!configured) {
                Text(stringResource(R.string.not_configured))
                return@Column
            }

            HorizontalDivider()
            Text(stringResource(R.string.web_connection), style = MaterialTheme.typography.titleLarge)
            if (state.linked) {
                Text(stringResource(R.string.linked))
                Text(
                    state.lastSyncedAt?.let {
                        stringResource(
                            R.string.last_synced,
                            it.atZone(KOREA).format(DateTimeFormatter.ofPattern("M월 d일 HH:mm"))
                        )
                    } ?: stringResource(R.string.not_synced_yet)
                )
                Button(
                    onClick = onSync,
                    enabled = !state.busy && !state.permissionsMissing,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(stringResource(if (state.busy) R.string.working else R.string.sync_now))
                }
                if (state.backgroundMissing) {
                    Text(stringResource(R.string.auto_sync_off))
                    OutlinedButton(onClick = onRequestPermission, enabled = !state.busy) {
                        Text(stringResource(R.string.enable_auto_sync))
                    }
                } else if (!state.permissionsMissing) {
                    Text(stringResource(R.string.auto_sync_on))
                }
                TextButton(onClick = onDisconnect, enabled = !state.busy) {
                    Text(stringResource(R.string.disconnect))
                }
            } else {
                Text(stringResource(R.string.not_linked))
                Button(onClick = onSignIn, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(if (state.busy) R.string.working else R.string.sign_in_google))
                }
            }

            HorizontalDivider()
            Text(stringResource(R.string.today_title), style = MaterialTheme.typography.titleLarge)
            when {
                state.healthAvailable == false -> Text(stringResource(R.string.health_connect_unavailable))
                state.permissionsMissing -> {
                    Text(stringResource(R.string.permission_needed))
                    OutlinedButton(onClick = onRequestPermission, enabled = !state.busy) {
                        Text(stringResource(R.string.request_health_permissions))
                    }
                }
                else -> {
                    val today = state.today
                    Text(
                        stringResource(
                            R.string.steps_value,
                            today?.steps?.let { NumberFormat.getIntegerInstance().format(it) }
                                ?: stringResource(R.string.not_recorded_value)
                        ),
                        style = MaterialTheme.typography.headlineSmall
                    )
                    Text(
                        stringResource(
                            R.string.distance_value,
                            today?.distanceMeters?.let { "%.1f".format(it / 1_000.0) }
                                ?: stringResource(R.string.not_recorded_value)
                        ),
                        style = MaterialTheme.typography.headlineSmall
                    )
                    if (today != null && today.steps == null && today.distanceMeters == null) {
                        Text(stringResource(R.string.no_data_today))
                    }
                }
            }
            TextButton(onClick = onOpenSettings) {
                Text(stringResource(R.string.health_connect_settings))
            }
            TextButton(onClick = onShowPrivacy) {
                Text(stringResource(R.string.privacy_title))
            }
        }
    }
}
