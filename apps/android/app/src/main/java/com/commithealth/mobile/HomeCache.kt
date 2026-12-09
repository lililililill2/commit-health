package com.commithealth.mobile

import android.content.Context
import androidx.core.content.edit

/**
 * The last today-screen answer, shown while offline. Private to the app, excluded from
 * backups (see res/xml backup rules) and removed when the phone is unlinked.
 */
internal class HomeCache(context: Context) {
    private val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    var json: String?
        get() = prefs.getString(KEY_HOME, null)
        set(value) = prefs.edit { putString(KEY_HOME, value) }

    fun clear() = prefs.edit { clear() }

    private companion object {
        const val FILE = "commit_health_cache"
        const val KEY_HOME = "home"
    }
}
