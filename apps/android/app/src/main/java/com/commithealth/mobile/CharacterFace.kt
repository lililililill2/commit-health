package com.commithealth.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

private const val PNG = "data:image/png;base64,"
private const val DRAW_TIMEOUT_MS = 60_000L

/**
 * Has the website draw the 3D character's face in a web view that is never shown, so the phone
 * and the web show the same picture. Returns a PNG data URL, or null when it could not be drawn.
 * Call it on the main thread.
 */
@SuppressLint("SetJavaScriptEnabled")
internal suspend fun drawFace(context: Context, webUrl: String, avatar: String): String? {
    val answer = CompletableDeferred<String>()
    val view = WebView(context)
    try {
        view.settings.javaScriptEnabled = true
        // Our own page only; a WebViewClient keeps it from opening the browser.
        view.webViewClient = WebViewClient()
        view.addJavascriptInterface(
            object {
                @JavascriptInterface
                fun onFace(png: String) {
                    answer.complete(png)
                }
            },
            "CommitHealth"
        )
        view.loadUrl("${webUrl.trimEnd('/')}/app-face#${Uri.encode(avatar)}")
        return withTimeoutOrNull(DRAW_TIMEOUT_MS) { answer.await() }?.takeIf { it.startsWith(PNG) }
    } finally {
        view.destroy()
    }
}

internal fun decodeFace(png: String): ImageBitmap? = try {
    val bytes = Base64.decode(png.removePrefix(PNG), Base64.DEFAULT)
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
} catch (_: IllegalArgumentException) {
    null
}
