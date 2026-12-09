package com.commithealth.mobile

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * Shows the "Sign in with Google" sheet and returns an ID token whose audience is the web
 * client ID, so the server verifies it with the same Google configuration as the website.
 */
internal suspend fun requestGoogleIdToken(activity: Activity, webClientId: String, nonce: String): String {
    val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build()
    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
    val credential = CredentialManager.create(activity).getCredential(activity, request).credential
    check(
        credential is CustomCredential &&
            credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
    ) { "Unexpected credential type" }
    return GoogleIdTokenCredential.createFrom(credential.data).idToken
}
