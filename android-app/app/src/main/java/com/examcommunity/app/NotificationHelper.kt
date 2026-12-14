package com.examcommunity.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object NotificationHelper {
    private const val CHANNEL_ID = "exam_community_alerts"
    private const val PREFS_NAME = "exam_community_prefs"
    private const val KEY_LAST_NOTIF_ID = "last_notified_id"
    private const val KEY_SUPABASE_URL = "supabase_url"
    private const val KEY_SUPABASE_KEY = "supabase_key"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = "إشعارات EXAM COMMUNITY"
            val desc = "تنبيهات الامتحانات الجديدة والتحديثات من الإدارة"
            val channel = NotificationChannel(
                CHANNEL_ID,
                name,
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = desc
                enableVibration(true)
            }
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    fun saveSupabaseConfig(context: Context, url: String, anonKey: String) {
        if (url.isBlank() || anonKey.isBlank()) return
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SUPABASE_URL, url.trimEnd('/'))
            .putString(KEY_SUPABASE_KEY, anonKey.trim())
            .apply()
    }

    fun getSupabaseConfig(context: Context): Pair<String, String>? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val url = prefs.getString(KEY_SUPABASE_URL, null)
        val key = prefs.getString(KEY_SUPABASE_KEY, null)
        return if (!url.isNullOrBlank() && !key.isNullOrBlank()) url to key else null
    }

    fun showNotificationIfNew(
        context: Context,
        id: String,
        title: String,
        body: String,
        link: String = ""
    ) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val lastId = prefs.getString(KEY_LAST_NOTIF_ID, null)
        if (id.isBlank() || id == lastId) return

        prefs.edit().putString(KEY_LAST_NOTIF_ID, id).apply()
        ensureChannel(context)

        val tapIntent = if (link.startsWith("http://") || link.startsWith("https://")) {
            Intent(Intent.ACTION_VIEW, Uri.parse(link))
        } else {
            Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
        }

        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pendingIntent = PendingIntent.getActivity(context, id.hashCode(), tapIntent, pendingFlags)

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title.ifBlank { "EXAM COMMUNITY" })
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        try {
            NotificationManagerCompat.from(context).notify(id.hashCode(), builder.build())
        } catch (_: SecurityException) {
            // POST_NOTIFICATIONS permission not granted on Android 13+
        }
    }
}
