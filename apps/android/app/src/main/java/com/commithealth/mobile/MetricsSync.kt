package com.commithealth.mobile

import android.content.Context
import java.io.IOException
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal sealed interface SyncResult {
    /** Health data was read; [uploadedAt] is null when the phone is not linked. */
    data class Done(val today: DailyMetric?, val uploadedAt: Instant?) : SyncResult
    data object PermissionMissing : SyncResult
    /** The website unlinked this phone, or it was linked again elsewhere. */
    data object Revoked : SyncResult
    data class Rejected(val status: Int) : SyncResult
    data object Offline : SyncResult
}

/**
 * Reads today's and recent Korean days and uploads them when linked. Shared by the screen
 * and [MetricsSyncWorker] so both follow the same rules.
 */
internal suspend fun syncMetrics(
    context: Context,
    store: LinkStore,
    api: CommitHealthApi,
    reader: HealthDataReader,
    now: Instant = Instant.now()
): SyncResult = withContext(Dispatchers.IO) {
    if (reader.missingPermissions().isNotEmpty()) return@withContext SyncResult.PermissionMissing
    val link = store.load()
    val today = LocalDate.ofInstant(now, KOREA)
    val metrics = reader.readDailyMetrics(syncDays(today, link?.connectedOn ?: today), now)
    val todayMetric = metrics.lastOrNull { it.date == today }
    if (link == null || metrics.isEmpty()) return@withContext SyncResult.Done(todayMetric, null)
    try {
        api.upload(link.token, metrics)
        store.lastSyncedAt = now
        SyncResult.Done(todayMetric, now)
    } catch (error: ApiException) {
        if (error.status == 401) {
            store.clear()
            // In the background no screen does this, and the next user must not see these records.
            HomeCache(context).clear()
            BackgroundSync.cancel(context)
            SyncResult.Revoked
        } else {
            SyncResult.Rejected(error.status)
        }
    } catch (_: IOException) {
        SyncResult.Offline
    }
}
