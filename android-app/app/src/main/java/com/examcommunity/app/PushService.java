package com.examcommunity.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class PushService extends FirebaseMessagingService {

    static final String CHANNEL_ID = "exam_default";

    @Override
    public void onMessageReceived(RemoteMessage msg) {
        String title = null, body = null, link = "";
        if (msg.getNotification() != null) {
            title = msg.getNotification().getTitle();
            body = msg.getNotification().getBody();
        }
        if (title == null && msg.getData().containsKey("title")) title = msg.getData().get("title");
        if (body == null && msg.getData().containsKey("body")) body = msg.getData().get("body");
        if (msg.getData().containsKey("link")) link = msg.getData().get("link");
        if (title == null && body == null) return;
        if (title == null) title = "EXAM COMMUNITY";
        showOnce(this, msg.getData().get("id"), title, body == null ? "" : body, link == null ? "" : link);
    }

    @Override
    public void onNewToken(String token) {
        getSharedPreferences("app", MODE_PRIVATE).edit().putString("fcm_token", token).apply();
        subscribe();
    }

    static void subscribe() {
        FirebaseMessaging.getInstance().subscribeToTopic("all").addOnFailureListener(
            e -> android.util.Log.w("ExamPush", "Topic subscription failed", e));
    }

    static void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "تنبيهات الامتحان", NotificationManager.IMPORTANCE_HIGH);
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        }
    }

    static synchronized void showOnce(Context ctx, String id, String title, String body, String link) {
        if (!androidx.core.app.NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return;
        android.content.SharedPreferences prefs = ctx.getSharedPreferences("app", Context.MODE_PRIVATE);
        java.util.Set<String> seen = new java.util.HashSet<>(prefs.getStringSet("seen_push_ids", java.util.Collections.emptySet()));
        if (id != null && !id.isEmpty() && (seen.contains(id) || id.equals(prefs.getString("last_notified_id", "")))) return;
        show(ctx, title, body, link);
        if (id != null && !id.isEmpty()) {
            if (seen.size() >= 100) seen.clear();
            seen.add(id);
            prefs.edit().putStringSet("seen_push_ids", seen).apply();
        }
    }

    static void show(Context ctx, String title, String body) {
        show(ctx, title, body, "");
    }

    static void show(Context ctx, String title, String body, String link) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "تنبيهات الامتحان", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("إشعارات منصة EXAM COMMUNITY");
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        }

        Intent open;
        if (link != null && (link.startsWith("http://") || link.startsWith("https://"))) {
            open = new Intent(Intent.ACTION_VIEW, Uri.parse(link));
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        } else {
            open = new Intent(ctx, MainActivity.class);
            open.putExtra("open_home", true);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        }

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        int notifId = (int) (System.currentTimeMillis() % 100000);
        PendingIntent pi = PendingIntent.getActivity(ctx, notifId, open, flags);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(pi);

        try {
            nm.notify(notifId, b.build());
        } catch (SecurityException ignored) {
        }
    }
}