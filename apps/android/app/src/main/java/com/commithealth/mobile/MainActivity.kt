package com.commithealth.mobile

import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.health.connect.HealthConnectManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.ext.SdkExtensions
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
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
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import com.commithealth.mobile.ui.theme.CommitHealthTheme
import java.text.NumberFormat
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private data class HealthUiState(
    val sdkStatus: Int? = null,
    val steps: HealthReadResult<Long> = HealthReadResult.NotRead,
    val distance: HealthReadResult<Double> = HealthReadResult.NotRead,
    val running: HealthReadResult<RunningSummary> = HealthReadResult.NotRead,
    val queryEnd: ZonedDateTime? = null,
    val loading: Boolean = true,
    val message: String? = null
)

class MainActivity : ComponentActivity() {
    private var uiState by mutableStateOf(HealthUiState())
    private var showPermissionRationale by mutableStateOf(false)
    private var pendingPermissions: Set<String> = emptySet()
    private var readJob: Job? = null

    private val permissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) {
        // A partial grant still refreshes all individually permitted features.
        refreshHealthData()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val extensionVersion =
            SdkExtensions.getExtensionVersion(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
        val hasStepCounter =
            packageManager.hasSystemFeature(PackageManager.FEATURE_SENSOR_STEP_COUNTER)
        setContent {
            CommitHealthTheme {
                HealthScreen(
                    state = uiState,
                    extensionVersion = extensionVersion,
                    hasStepCounter = hasStepCounter,
                    onRequestPermission = { refreshHealthData(requestPermission = true) },
                    onRefresh = { refreshHealthData() },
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
                            }) {
                                Text(stringResource(R.string.continue_permission))
                            }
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
        refreshHealthData()
    }

    override fun onPause() {
        readJob?.cancel()
        showPermissionRationale = false
        pendingPermissions = emptySet()
        uiState = HealthUiState()
        super.onPause()
    }

    private fun refreshHealthData(requestPermission: Boolean = false) {
        readJob?.cancel()
        uiState = HealthUiState()
        readJob = lifecycleScope.launch {
            try {
                val status = withContext(Dispatchers.IO) {
                    HealthConnectClient.getSdkStatus(applicationContext)
                }
                uiState = HealthUiState(sdkStatus = status)
                if (status != HealthConnectClient.SDK_AVAILABLE) {
                    uiState = uiState.copy(
                        loading = false,
                        message = getString(
                            if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                                R.string.health_connect_update_help
                            } else {
                                R.string.health_connect_unavailable_help
                            }
                        )
                    )
                    return@launch
                }
                val client = withContext(Dispatchers.IO) {
                    HealthConnectClient.getOrCreate(applicationContext)
                }
                val reader = HealthDataReader(client)
                val now = ZonedDateTime.now()
                uiState = uiState.copy(queryEnd = now)
                // A failure in one feature is contained by the reader; others still load.
                val steps = withContext(Dispatchers.IO) { reader.readSteps(now) }
                uiState = uiState.copy(steps = steps)
                val distance = withContext(Dispatchers.IO) { reader.readDistance(now) }
                uiState = uiState.copy(distance = distance)
                val running = withContext(Dispatchers.IO) { reader.readRunning(now) }
                uiState = uiState.copy(running = running, loading = false)

                if (requestPermission) {
                    // Re-check now, rather than authorizing from the displayed UI state.
                    pendingPermissions = withContext(Dispatchers.IO) {
                        HealthReadPermissions.all - client.permissionController.getGrantedPermissions()
                    }
                    if (pendingPermissions.isNotEmpty()) {
                        if (pendingPermissions.any { shouldShowRequestPermissionRationale(it) }) {
                            showPermissionRationale = true
                        } else {
                            launchPermissionRequest()
                        }
                    }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                uiState = uiState.copy(
                    loading = false,
                    message = getString(R.string.health_connection_failed)
                )
            }
        }
    }

    private fun launchPermissionRequest() {
        if (pendingPermissions.isEmpty()) return
        try {
            permissionLauncher.launch(pendingPermissions)
        } catch (_: ActivityNotFoundException) {
            uiState = uiState.copy(message = getString(R.string.permission_launch_failed))
        } catch (_: SecurityException) {
            uiState = uiState.copy(message = getString(R.string.permission_launch_failed))
        }
    }

    private fun openHealthPermissions() {
        try {
            startActivity(
                Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS)
                    .putExtra(Intent.EXTRA_PACKAGE_NAME, packageName)
            )
        } catch (_: ActivityNotFoundException) {
            openAppSettings()
        } catch (_: SecurityException) {
            openAppSettings()
        }
    }

    private fun openAppSettings() {
        try {
            startActivity(
                Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", packageName, null)
                )
            )
        } catch (_: ActivityNotFoundException) {
            uiState = uiState.copy(message = getString(R.string.settings_launch_failed))
        } catch (_: SecurityException) {
            uiState = uiState.copy(message = getString(R.string.settings_launch_failed))
        }
    }
}

@Composable
private fun HealthScreen(
    state: HealthUiState,
    extensionVersion: Int,
    hasStepCounter: Boolean,
    onRequestPermission: () -> Unit,
    onRefresh: () -> Unit,
    onOpenSettings: () -> Unit,
    onShowPrivacy: () -> Unit
) {
    val available = state.sdkStatus == HealthConnectClient.SDK_AVAILABLE
    val allGranted = listOf(state.steps, state.distance, state.running)
        .all { it.permissionGranted() == true }
    val zone = state.queryEnd?.zone ?: ZoneId.systemDefault()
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
            Text(stringResource(R.string.health_test_title))
            Text(stringResource(when (state.sdkStatus) {
                HealthConnectClient.SDK_AVAILABLE -> R.string.health_connect_available
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                    R.string.health_connect_update_required
                null -> R.string.health_connect_checking
                else -> R.string.health_connect_unavailable
            }))
            Text(stringResource(
                R.string.device_version, Build.VERSION.RELEASE, Build.VERSION.SDK_INT, extensionVersion
            ))
            state.message?.let { Text(it) }
            if (!allGranted) {
                Button(onClick = onRequestPermission, enabled = available && !state.loading) {
                    Text(stringResource(R.string.request_health_permissions))
                }
            }
            OutlinedButton(onClick = onRefresh, enabled = !state.loading) {
                Text(stringResource(
                    if (state.loading) R.string.data_loading else R.string.refresh_health_data
                ))
            }
            TextButton(onClick = onOpenSettings, enabled = !state.loading) {
                Text(stringResource(R.string.health_connect_settings))
            }
            state.queryEnd?.let { end ->
                Text(stringResource(
                    R.string.query_range,
                    end.toLocalDate().atStartOfDay(zone)
                        .format(DateTimeFormatter.ofPattern("yyyy.MM.dd HH:mm:ss")),
                    end.format(DateTimeFormatter.ofPattern("HH:mm:ss")),
                    zone.id
                ))
            }
            HealthMetricSection(
                R.string.today_steps, state.steps, state.loading, R.string.no_steps_data
            ) { steps ->
                Text(
                    stringResource(R.string.steps_value, NumberFormat.getIntegerInstance().format(steps)),
                    style = MaterialTheme.typography.headlineMedium
                )
                Text(stringResource(R.string.steps_loaded))
            }
            Text(stringResource(when {
                extensionVersion < 20 -> R.string.native_steps_old_extension
                !hasStepCounter -> R.string.native_steps_no_sensor
                state.sdkStatus == null -> R.string.native_steps_checking
                !available -> R.string.native_steps_unavailable
                else -> R.string.native_steps_supported
            }))
            if (available && extensionVersion >= 20 && hasStepCounter) {
                Text(stringResource(R.string.native_steps_hint))
            }
            HealthMetricSection(
                R.string.today_distance, state.distance, state.loading, R.string.no_distance_data
            ) { km ->
                Text(distanceText(km), style = MaterialTheme.typography.headlineMedium)
            }
            Text(stringResource(R.string.session_history_window, zone.id))
            HealthMetricSection(
                R.string.latest_running, state.running, state.loading, R.string.no_running_data
            ) { running ->
                Text(stringResource(
                    if (running.treadmill) R.string.running_treadmill else R.string.running_outdoor
                ))
                SessionTimes(running.start, running.end, zone)
                Text(stringResource(R.string.exercise_time, durationText(running.duration)))
                Text(stringResource(R.string.exercise_duration_hint))
                RunningDistance(running.distance)
            }
            Text(stringResource(R.string.data_source_hint))
            TextButton(onClick = onShowPrivacy) {
                Text(stringResource(R.string.privacy_title))
            }
        }
    }
}

private fun HealthReadResult<*>.permissionGranted(): Boolean? = when (this) {
    is HealthReadResult.Success -> true
    is HealthReadResult.Failure -> permissionGranted
    HealthReadResult.PermissionRequired -> false
    HealthReadResult.NotRead -> null
}

@Composable
private fun <T> HealthMetricSection(
    title: Int,
    result: HealthReadResult<T>,
    loading: Boolean,
    noDataMessage: Int,
    content: @Composable (T) -> Unit
) {
    HorizontalDivider()
    Text(stringResource(title), style = MaterialTheme.typography.titleLarge)
    Text(stringResource(when (result.permissionGranted()) {
        true -> R.string.read_permission_granted
        false -> R.string.read_permission_missing
        null -> R.string.read_permission_unknown
    }))
    when (result) {
        is HealthReadResult.Success -> {
            val value = result.value
            if (value == null) {
                Text(stringResource(R.string.not_recorded_value))
                Text(stringResource(noDataMessage))
            } else {
                content(value)
            }
        }
        HealthReadResult.PermissionRequired -> {
            Text(stringResource(R.string.not_recorded_value))
            Text(stringResource(R.string.permission_needed))
        }
        is HealthReadResult.Failure -> {
            Text(stringResource(R.string.not_recorded_value))
            Text(stringResource(R.string.health_read_failed))
        }
        HealthReadResult.NotRead -> Text(stringResource(
            if (loading) R.string.data_loading else R.string.not_read
        ))
    }
}

@Composable
private fun SessionTimes(start: Instant, end: Instant, zone: ZoneId) {
    val formatter = DateTimeFormatter.ofPattern("yyyy.MM.dd HH:mm:ss")
    Text(stringResource(R.string.session_start, start.atZone(zone).format(formatter)))
    Text(stringResource(R.string.session_end, end.atZone(zone).format(formatter)))
}

@Composable
private fun RunningDistance(result: HealthReadResult<RunDistance>) {
    when (result) {
        is HealthReadResult.Success -> {
            Text(stringResource(
                R.string.running_distance,
                result.value?.let { distanceText(it.kilometers) }
                    ?: stringResource(R.string.not_recorded_value)
            ))
            Text(stringResource(when (result.value?.source) {
                RunDistanceSource.LAPS -> R.string.running_lap_distance_hint
                RunDistanceSource.SESSION_INTERVAL -> R.string.running_interval_distance_hint
                null -> R.string.no_running_distance
            }))
        }
        HealthReadResult.PermissionRequired -> Text(stringResource(R.string.running_distance_permission))
        is HealthReadResult.Failure -> Text(stringResource(R.string.running_distance_failed))
        HealthReadResult.NotRead -> Text(stringResource(R.string.not_read))
    }
}

@Composable
private fun distanceText(km: Double): String {
    if (km > 0 && km < 0.001) return stringResource(R.string.distance_below_precision)
    val formatter = NumberFormat.getNumberInstance().apply { maximumFractionDigits = 3 }
    return stringResource(R.string.distance_value, formatter.format(km))
}

@Composable
private fun durationText(duration: Duration): String {
    val seconds = duration.seconds
    return stringResource(
        R.string.duration_value, seconds / 3600, (seconds % 3600) / 60, seconds % 60
    )
}
