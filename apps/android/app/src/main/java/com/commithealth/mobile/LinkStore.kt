package com.commithealth.mobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import java.security.KeyStore
import java.time.Instant
import java.time.LocalDate
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Keeps the device token encrypted with a non-exportable Android Keystore key.
 * The preferences file is excluded from backups (see res/xml backup rules).
 */
internal class LinkStore(context: Context) {
    private val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun load(): AppLink? {
        val encrypted = prefs.getString(KEY_TOKEN, null) ?: return null
        val connectedOn = prefs.getString(KEY_CONNECTED_ON, null) ?: return null
        return try {
            AppLink(decrypt(encrypted), LocalDate.parse(connectedOn))
        } catch (_: Exception) {
            // A restored or corrupted value cannot be decrypted; ask the user to sign in again.
            clear()
            null
        }
    }

    fun save(link: AppLink) {
        prefs.edit {
            putString(KEY_TOKEN, encrypt(link.token))
            putString(KEY_CONNECTED_ON, link.connectedOn.toString())
            remove(KEY_LAST_SYNC)
        }
    }

    var lastSyncedAt: Instant?
        get() = prefs.getString(KEY_LAST_SYNC, null)?.let(Instant::parse)
        set(value) = prefs.edit { putString(KEY_LAST_SYNC, value?.toString()) }

    fun clear() {
        prefs.edit { clear() }
    }

    /** One at a time: the screen and the worker must not both create the key and replace each other's. */
    private fun key(): SecretKey = synchronized(KEY_LOCK) {
        val keyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (keyStore.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE).run {
            init(
                KeyGenParameterSpec.Builder(
                    ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build()
            )
            generateKey()
        }
    }

    private fun encrypt(value: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, key()) }
        val data = cipher.doFinal(value.toByteArray())
        return "${encode(cipher.iv)}:${encode(data)}"
    }

    private fun decrypt(value: String): String {
        val (iv, data) = value.split(':', limit = 2).map { Base64.decode(it, Base64.NO_WRAP) }
        val cipher = Cipher.getInstance(TRANSFORMATION)
            .apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv)) }
        return String(cipher.doFinal(data))
    }

    private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)

    private companion object {
        val KEY_LOCK = Any()
        const val FILE = "commit_health_link"
        const val KEY_TOKEN = "device_token"
        const val KEY_CONNECTED_ON = "connected_on"
        const val KEY_LAST_SYNC = "last_synced_at"
        const val KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "commit_health_device_token"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}
