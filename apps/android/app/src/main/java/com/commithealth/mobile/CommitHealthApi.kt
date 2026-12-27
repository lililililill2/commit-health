package com.commithealth.mobile

import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate
import org.json.JSONObject

/** [detail] is the server's own message for the user, when it sent one. */
internal class ApiException(val status: Int, val detail: String? = null) : Exception("Commit Health API returned $status")

internal data class AppLink(val token: String, val connectedOn: LocalDate)

/** Blocking calls; run them on Dispatchers.IO. Tokens are never logged. */
internal class CommitHealthApi(private val baseUrl: String) {
    fun createNonce(): String =
        JSONObject(request("POST", "app/auth/nonce", body = "{}")).getString("nonce")

    fun signIn(idToken: String, nonce: String, deviceName: String): AppLink {
        val body = """{"idToken":${jsonString(idToken)},"nonce":${jsonString(nonce)},""" +
            """"deviceName":${jsonString(deviceName.take(100))}}"""
        val json = JSONObject(request("POST", "app/auth/google", body = body))
        return AppLink(json.getString("token"), LocalDate.parse(json.getString("connectedOn")))
    }

    fun upload(token: String, days: List<DailyMetric>) {
        request("PUT", "app/metrics", token, metricsJson(days))
    }

    /** Raw JSON so the last answer can be kept for offline use. */
    fun home(token: String): String = request("GET", "app/home", token)

    fun daily(token: String, kind: RecordKind): DailyRecords =
        parseDaily(request("GET", "app/records/daily/${kind.key}", token))

    /** The AI takes a few seconds, so this waits longer than the other calls. */
    fun draftQuickRecord(token: String, text: String): QuickDraft = parseQuickDraft(
        request("POST", "app/quick-record/draft", token, """{"text":${jsonString(text)}}""", readTimeoutMs = 30_000)
    )

    fun saveQuickRecord(token: String, draft: QuickDraft, requestId: String): QuickSaved = parseQuickSaved(
        request("POST", "app/quick-record", token, quickRecordJson(draft, requestId), readTimeoutMs = 30_000)
    )

    fun signOut(token: String) {
        request("DELETE", "app/auth/session", token)
    }

    private fun request(
        method: String,
        path: String,
        token: String? = null,
        body: String? = null,
        readTimeoutMs: Int = 15_000
    ): String {
        val connection = URL("${baseUrl.trimEnd('/')}/$path").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 15_000
            connection.readTimeout = readTimeoutMs
            connection.setRequestProperty("Accept", "application/json")
            token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.outputStream.use { it.write(body.toByteArray()) }
            }
            val status = connection.responseCode
            if (status !in 200..299) throw ApiException(status, errorMessage(connection))
            return connection.inputStream.bufferedReader().use { it.readText() }
        } finally {
            connection.disconnect()
        }
    }

    private fun errorMessage(connection: HttpURLConnection): String? = try {
        connection.errorStream?.bufferedReader()?.use { JSONObject(it.readText()).opt("message") as? String }
    } catch (_: Exception) {
        null
    }
}
