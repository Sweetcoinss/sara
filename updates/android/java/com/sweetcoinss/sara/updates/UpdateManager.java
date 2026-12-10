package com.sweetcoinss.sara.updates;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * التحديث السحابي لتطبيق سارة:
 * عند كل فتح للتطبيق يفحص updates/update.json المنشور على GitHub
 * (في مستودع Sweetcoinss/sara)، وإذا وُجد إصدار أحدث
 * (latestVersionCode أكبر من نسخة التطبيق) ينبّه المستخدم، ينزّل الـ APK
 * الجديد من رابط الإصدار، ويفتح المثبّت فوق التطبيق الحالي مع
 * الحفاظ على البيانات والبيانات المحفوظة (لا إلغاء تثبيت).
 *
 * الشرط: الـ APK الجديد يجب أن يكون موقّعًا بنفس مفتاح Sara.
 */
public final class UpdateManager {

    private static final String UPDATE_URL =
            "https://raw.githubusercontent.com/Sweetcoinss/sara/main/updates/update.json";
    private static final String APK_NAME = "sara-update.apk";

    private UpdateManager() {
    }

    /** تُستدعى من MainActivity.onCreate — تفحص التحديثات في الخلفية بصمت. */
    public static void check(final Activity activity) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    final JSONObject json = fetchJson();
                    final int latestCode = json.optInt("latestVersionCode", 0);
                    int installedCode = installedVersionCode(activity);
                    if (latestCode > installedCode) {
                        final String notes = json.optString("releaseNotes", "");
                        final String apkUrl = json.optString("apkUrl", "");
                        final boolean force = json.optBoolean("forceUpdate", false);
                        if (apkUrl.length() > 0) {
                            activity.runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    showPrompt(activity, apkUrl, notes, force);
                                }
                            });
                        }
                    }
                } catch (Exception ignored) {
                    // صامت: لا إنترنت أو تعذّر جلب المانيفيست — اللعبة تعمل عاديًا.
                }
            }
        }).start();
    }

    private static JSONObject fetchJson() throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(UPDATE_URL).openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        conn.setRequestMethod("GET");
        conn.setRequestProperty("Accept", "application/json");
        InputStream in = conn.getInputStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        in.close();
        conn.disconnect();
        return new JSONObject(new String(out.toByteArray(), "UTF-8"));
    }

    private static int installedVersionCode(Context context) throws Exception {
        PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return (int) info.getLongVersionCode();
        }
        return info.versionCode;
    }

    private static void showPrompt(final Activity activity, final String apkUrl,
                                   String notes, boolean force) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        AlertDialog.Builder builder = new AlertDialog.Builder(activity)
                .setTitle("يتوفر تحديث جديد للعبة سارة")
                .setMessage(notes.length() > 0 ? notes : "يوجد إصدار أحدث جاهز للتنزيل.")
                .setPositiveButton("تحديث الآن", new android.content.DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(android.content.DialogInterface dialog, int which) {
                        downloadAndInstall(activity, apkUrl);
                    }
                })
                .setCancelable(!force);
        if (!force) {
            builder.setNegativeButton("لاحقًا", null);
        }
        builder.show();
    }

    private static void downloadAndInstall(final Activity activity, String apkUrl) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !activity.getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(activity,
                    "فعّل «التثبيت من مصادر غير معروفة» لهذه اللعبة ثم أعد فتحها",
                    Toast.LENGTH_LONG).show();
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
            activity.startActivity(intent);
            return;
        }

        final DownloadManager manager =
                (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(apkUrl));
        request.setTitle("تحديث لعبة سارة");
        request.setDescription("جارٍ تنزيل التحديث…");
        request.setMimeType("application/vnd.android.package-archive");
        request.setDestinationInExternalFilesDir(activity, null, APK_NAME);
        final long downloadId = manager.enqueue(request);
        Toast.makeText(activity, "جارٍ تنزيل التحديث…", Toast.LENGTH_SHORT).show();

        new Thread(new Runnable() {
            @Override
            public void run() {
                while (!Thread.currentThread().isInterrupted()) {
                    int status = -1;
                    android.database.Cursor cursor = manager.query(
                            new DownloadManager.Query().setFilterById(downloadId));
                    if (cursor != null && cursor.moveToFirst()) {
                        int idx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                        if (idx >= 0) {
                            status = cursor.getInt(idx);
                        }
                    }
                    if (cursor != null) {
                        cursor.close();
                    }
                    if (status == DownloadManager.STATUS_SUCCESSFUL) {
                        activity.runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                openInstaller(activity);
                            }
                        });
                        break;
                    }
                    if (status == DownloadManager.STATUS_FAILED) {
                        break;
                    }
                    try {
                        Thread.sleep(1000);
                    } catch (InterruptedException e) {
                        break;
                    }
                }
            }
        }).start();
    }

    private static void openInstaller(Activity activity) {
        try {
            File apkFile = new File(activity.getExternalFilesDir(null), APK_NAME);
            Uri uri = Uri.parse("content://" + activity.getPackageName()
                    + ".fileprovider/" + APK_NAME);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(activity, "تعذّر فتح المثبّت", Toast.LENGTH_LONG).show();
        }
    }
}
