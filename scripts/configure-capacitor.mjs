import fs from 'node:fs';
const old='android-app/app/src/main';
const app='android/app';
const main=app+'/src/main';
const pkg='/java/com/examcommunity/app/';
fs.copyFileSync('android-app/app/google-services.json',app+'/google-services.json');
fs.copyFileSync(old+pkg+'PushService.java',main+pkg+'PushService.java');
fs.mkdirSync(main+'/res/drawable',{recursive:true});
fs.writeFileSync(main+'/res/drawable/ic_stat.xml', '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:fillColor="#FFFFFFFF" android:pathData="M12,2L2,7L12,12L22,7Z M5,10L5,16L12,20L19,16L19,10L12,14Z"/></vector>');
fs.writeFileSync(main+pkg+'MainActivity.java',`package com.examcommunity.app;
import android.os.Bundle;
import android.os.Build;
import android.Manifest;
import android.content.pm.PackageManager;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  PushService.createChannel(this);
  PushService.subscribe();
  if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
   requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
 }
}
`);
const manifest=main+'/AndroidManifest.xml';
let xml=fs.readFileSync(manifest,'utf8');
xml=xml.replace('</application>', '<service android:name=".PushService" android:exported="false"><intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter></service><meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="exam_default" /></application>');
xml=xml.replace('</manifest>','<uses-permission android:name="android.permission.POST_NOTIFICATIONS" /></manifest>');
fs.writeFileSync(manifest,xml);
const gradle=app+'/build.gradle';
let g=fs.readFileSync(gradle,'utf8').replace(/versionCode\s+\d+/,'versionCode 5').replace(/versionName\s+"[^"]+"/,'versionName "2.0"');
g=g.replace('dependencies {',"dependencies {\n    implementation 'com.google.firebase:firebase-messaging:24.0.0'");
fs.writeFileSync(gradle,g);
