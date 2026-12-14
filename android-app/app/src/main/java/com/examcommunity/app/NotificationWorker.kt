package com.examcommunity.app

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

class NotificationWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

    override fun doWork(): Result {
        val creds = NotificationHelper.getSupabaseConfig(applicationContext) ?: return Result.success()
        val (baseUrl, anonKey) = creds

        var conn: HttpURLConnection? = null
        return try {
            val endpoint = URL("$baseUrl/rest/v1/app_state?key=eq.latest_notification&select=value")
            conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10000
                readTimeout = 10000
                setRequestProperty("apikey", anonKey)
                setRequestProperty("Authorization", "Bearer $anonKey")
                setRequestProperty("Accept", "application/json")
            }

            if (conn.responseCode in 200..299) {
                val raw = conn.inputStream.bufferedReader().use { it.readText() }
                val rows = JSONArray(raw)
                if (rows.length() > 0) {
                    val value = rows.getJSONObject(0).optJSONObject("value")
                    if (value != null) {
                        val id = value.optString("id", "")
                        val title = value.optString("title", "إشعار جديد")
                        val body = value.optString("body", "")
                        val link = value.optString("link", "")
                        if (id.isNotBlank() && body.isNotBlank()) {
                            NotificationHelper.showNotificationIfNew(
                                applicationContext,
                                id,
                                title,
                                body,
                                link
                            )
                        }
                    }
                }
            }
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        } finally {
            conn?.disconnect()
        }
    }
}
