package com.commithealth.mobile

import android.content.Context
import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Periodic upload while the app is closed. 15 minutes is Android's minimum period. */
internal object BackgroundSync {
    private const val WORK_NAME = "commit-health-metrics-sync"

    /** Safe to call repeatedly; an existing schedule is kept. */
    fun schedule(context: Context) {
        val request = PeriodicWorkRequestBuilder<MetricsSyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(
                Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            )
            .build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
    }
}

internal class MetricsSyncWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val store = LinkStore(applicationContext)
        if (store.load() == null) {
            BackgroundSync.cancel(applicationContext)
            return Result.success()
        }
        if (HealthConnectClient.getSdkStatus(applicationContext) != HealthConnectClient.SDK_AVAILABLE)
            return Result.success()
        val reader = HealthDataReader(HealthConnectClient.getOrCreate(applicationContext))
        // Without the background permission Health Connect refuses reads; wait for the app.
        if (!reader.canReadInBackground()) return Result.success()
        return try {
            when (syncMetrics(applicationContext, store, CommitHealthApi(BuildConfig.API_BASE_URL), reader)) {
                SyncResult.Offline -> Result.retry()
                else -> Result.success()
            }
        } catch (error: SecurityException) {
            Log.w("CommitHealth", "Background sync lacks permission: ${error.javaClass.simpleName}")
            Result.success()
        }
    }
}
