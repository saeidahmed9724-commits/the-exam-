package com.examcommunity.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

public class NotificationSyncService extends JobService {

    private static final int JOB_ID = 4401;

    public static void schedule(Context ctx) {
        if (Build.VERSION.SDK_INT < 23) return;
        SharedPreferences prefs = ctx.getSharedPreferences("app", Context.MODE_PRIVATE);
        String url = prefs.getString("supabase_url", "");
        String key = prefs.getString("supabase_key", "");
        if (url == null || url.isEmpty() || key == null || key.isEmpty()) return;

        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        for (JobInfo j : js.getAllPendingJobs()) {
            if (j.getId() == JOB_ID) return;
        }

        ComponentName cn = new ComponentName(ctx, NotificationSyncService.class);
        JobInfo job = new JobInfo.Builder(JOB_ID, cn)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L)
                .setPersisted(true)
                .build();
        js.schedule(job);
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        final SharedPreferences prefs = getSharedPreferences("app", Context.MODE_PRIVATE);
        final String baseUrl = prefs.getString("supabase_url", "");
        final String anonKey = prefs.getString("supabase_key", "");
        if (baseUrl == null || baseUrl.isEmpty() || anonKey == null || anonKey.isEmpty()) {
            return false;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL endpoint = new URL(baseUrl + "/rest/v1/app_state?key=eq.latest_notification&select=value");
                conn = (HttpURLConnection) endpoint.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(10000);
                conn.setRequestProperty("apikey", anonKey);
                conn.setRequestProperty("Authorization", "Bearer " + anonKey);
                conn.setRequestProperty("Accept", "application/json");

                int code = conn.getResponseCode();
                if (code >= 200 && code < 300) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();

                    JSONArray rows = new JSONArray(sb.toString());
                    if (rows.length() > 0) {
                        JSONObject val = rows.getJSONObject(0).optJSONObject("value");
                        if (val != null) {
                            String id = val.optString("id", "");
                            String title = val.optString("title", "EXAM COMMUNITY");
                            String body = val.optString("body", "");
                            String link = val.optString("link", "");
                            String lastId = prefs.getString("last_notified_id", "");
                            if (!id.isEmpty() && !body.isEmpty() && !id.equals(lastId)) {
                                prefs.edit().putString("last_notified_id", id).apply();
                                PushService.show(getApplicationContext(), title, body, link);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
                jobFinished(params, false);
            }
        }).start();

        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}