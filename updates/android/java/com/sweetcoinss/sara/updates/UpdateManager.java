package com.sweetcoinss.sara.updates;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * التحديث السحابي لتطبيق سارة:
 * عند أول دخول يظهر شريط علوي داخل اللعبة يفحص آخر التحديثات من
 * GitHub (updates/update.json المنشور عبر GitHub Pages / raw)،
 * وإذا وُجد تحديث أحدث يعرض زر تنزيل، وبعد اكتمال التنزيل يتحول
 * الزر إلى «تثبيت الآن» لفتح مثبّت النظام فوق التطبيق الحالي
 * مع الحفاظ على كل البيانات (لا إلغاء تثبيت).
 *
 * الشرط: الـ APK الجديد يجب أن يكون موقّعًا بنفس مفتاح Sara.
 */
public final class UpdateManager {

    private static final String[] UPDATE_URLS = {
            "https://sweetcoinss.github.io/sara/updates/update.json",
            "https://raw.githubusercontent.com/Sweetcoinss/sara/main/updates/update.json"
    };
    private static final String APK_NAME = "sara-update.apk";

    private static final int STATE_CHECKING = 0;
    private static final int STATE_NO_UPDATE = 1;
    private static final int STATE_AVAILABLE = 2;
    private static final int STATE_FAILED = 3;
    private static final int STATE_DOWNLOADING = 4;
    private static final int STATE_DOWNLOADED = 5;

    // حالة الشريط (ثابتة لأن النشاط الرئيسي واحد)
    private static Activity activity;
    private static LinearLayout bar;
    private static TextView barText;
    private static ProgressBar barProgress;
    private static Button barButton;
    private static TextView barClose;
    private static int state = STATE_CHECKING;
    private static String pendingApkUrl = "";
    private static boolean forceUpdate = false;
    private static int attachRetries = 0;

    private UpdateManager() {
    }

    /** تُستدعى من MainActivity.onCreate — تُظهر الشريط وتفحص التحديثات. */
    public static void check(final Activity act) {
        activity = act;
        state = STATE_CHECKING;
        attachRetries = 0;
        // إرفاق الشريط بعد اكتمال بناء واجهة MainActivity (setContentView)
        act.getWindow().getDecorView().postDelayed(new Runnable() {
            @Override
            public void run() {
                attachBar();
            }
        }, 900);

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    final JSONObject json = fetchJson();
                    final int latestCode = json.optInt("latestVersionCode", 0);
                    int installedCode = installedVersionCode(act);
                    if (latestCode > installedCode) {
                        pendingApkUrl = json.optString("apkUrl", "");
                        forceUpdate = json.optBoolean("forceUpdate", false);
                        final String notes = json.optString("releaseNotes", "");
                        act.runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if (pendingApkUrl.length() == 0) {
                                    setState(STATE_FAILED, null);
                                } else {
                                    setState(STATE_AVAILABLE, notes);
                                }
                            }
                        });
                    } else {
                        act.runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                setState(STATE_NO_UPDATE, null);
                            }
                        });
                    }
                } catch (Exception ignored) {
                    act.runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            setState(STATE_FAILED, null);
                        }
                    });
                }
            }
        }).start();
    }

    // ---------- الشريط العلوي ----------

    private static int dp(float v) {
        float scale = activity.getResources().getDisplayMetrics().density;
        return (int) (v * scale + 0.5f);
    }

    private static void attachBar() {
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        if (bar != null && bar.getParent() != null) {
            renderBar();
            return;
        }
        ViewGroup content = (ViewGroup) activity.findViewById(android.R.id.content);
        if (content == null || content.getChildCount() == 0) {
            // واجهة MainActivity لم تُبنَ بعد — أعد المحاولة بعد قليل
            if (attachRetries++ < 12) {
                activity.getWindow().getDecorView().postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        attachBar();
                    }
                }, 700);
            }
            return;
        }

        bar = new LinearLayout(activity);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackground(new ColorDrawable(Color.argb(238, 11, 6, 32)));
        bar.setPadding(dp(16), dp(10), dp(12), dp(10));

        barText = new TextView(activity);
        barText.setTextColor(Color.WHITE);
        barText.setTextSize(15);
        LinearLayout.LayoutParams textLp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        barText.setLayoutParams(textLp);
        bar.addView(barText);

        barProgress = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        barProgress.setIndeterminate(true);
        LinearLayout.LayoutParams progLp = new LinearLayout.LayoutParams(dp(150), ViewGroup.LayoutParams.WRAP_CONTENT);
        progLp.setMargins(dp(10), 0, dp(10), 0);
        barProgress.setLayoutParams(progLp);
        bar.addView(barProgress);

        barButton = new Button(activity);
        barButton.setTextColor(Color.rgb(18, 5, 46));
        barButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (state == STATE_AVAILABLE) {
                    startDownload();
                } else if (state == STATE_DOWNLOADED) {
                    openInstaller();
                }
            }
        });
        bar.addView(barButton);

        barClose = new TextView(activity);
        barClose.setText("✕");
        barClose.setTextColor(Color.rgb(200, 190, 230));
        barClose.setTextSize(16);
        barClose.setPadding(dp(10), dp(4), dp(4), dp(4));
        barClose.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                hideBar();
            }
        });
        bar.addView(barClose);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.gravity = Gravity.TOP;
        lp.topMargin = dp(10);
        lp.leftMargin = dp(10);
        lp.rightMargin = dp(10);
        content.addView(bar, lp);
        renderBar();
    }

    private static void hideBar() {
        if (bar != null && bar.getParent() != null) {
            ((ViewGroup) bar.getParent()).removeView(bar);
        }
    }

    private static void setState(final int newState, final String notes) {
        state = newState;
        if (newState == STATE_AVAILABLE && notes != null && notes.length() > 0) {
            barTextPendingNotes = notes;
        }
        renderBar();
        if ((newState == STATE_NO_UPDATE || newState == STATE_FAILED) && !forceUpdate && bar != null) {
            bar.getWindowToken();
            bar.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (state == STATE_NO_UPDATE || state == STATE_FAILED) {
                        hideBar();
                    }
                }
            }, 3000);
        }
    }

    private static String barTextPendingNotes = null;

    private static void renderBar() {
        if (bar == null || barText == null) {
            return;
        }
        switch (state) {
            case STATE_CHECKING:
                barText.setText("جارٍ التحقق من آخر التحديثات…");
                barProgress.setIndeterminate(true);
                barProgress.setVisibility(View.VISIBLE);
                barButton.setVisibility(View.GONE);
                barClose.setVisibility(View.GONE);
                break;
            case STATE_NO_UPDATE:
                barText.setText("اللعبة محدّثة ✓ أنت على آخر نسخة");
                barProgress.setVisibility(View.GONE);
                barButton.setVisibility(View.GONE);
                barClose.setVisibility(View.GONE);
                break;
            case STATE_FAILED:
                barText.setText("تعذّر التحقق من التحديثات (لا يوجد اتصال؟)");
                barProgress.setVisibility(View.GONE);
                barButton.setVisibility(View.GONE);
                barClose.setVisibility(View.VISIBLE);
                break;
            case STATE_AVAILABLE:
                barText.setText(barTextPendingNotes != null && barTextPendingNotes.length() > 0
                        ? "يتوفر تحديث جديد: " + barTextPendingNotes
                        : "يتوفر تحديث جديد للعبة سارة");
                barProgress.setVisibility(View.GONE);
                barButton.setText("تنزيل التحديث");
                barButton.setVisibility(View.VISIBLE);
                barClose.setVisibility(forceUpdate ? View.GONE : View.VISIBLE);
                break;
            case STATE_DOWNLOADING:
                barText.setText("جارٍ تنزيل التحديث…");
                barProgress.setVisibility(View.VISIBLE);
                barButton.setVisibility(View.GONE);
                barClose.setVisibility(View.GONE);
                break;
            case STATE_DOWNLOADED:
                barText.setText("اكتمل التنزيل ✓ جاهز للتثبيت");
                barProgress.setVisibility(View.GONE);
                barButton.setText("تثبيت الآن");
                barButton.setVisibility(View.VISIBLE);
                barClose.setVisibility(View.GONE);
                break;
            default:
                break;
        }
    }

    // ---------- جلب مانيفيست التحديث ----------

    private static JSONObject fetchJson() throws Exception {
        Exception last = null;
        for (String url : UPDATE_URLS) {
            try {
                return fetchJsonFrom(url);
            } catch (Exception e) {
                last = e;
            }
        }
        throw last != null ? last : new Exception("no update url");
    }

    private static JSONObject fetchJsonFrom(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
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

    // ---------- التنزيل ثم زر التثبيت ----------

    private static void startDownload() {
        final Activity act = activity;
        if (act == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !act.getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(act,
                    "فعّل «التثبيت من مصادر غير معروفة» لهذه اللعبة ثم أعد فتحها",
                    Toast.LENGTH_LONG).show();
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + act.getPackageName()));
            act.startActivity(intent);
            return;
        }

        final DownloadManager manager =
                (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(pendingApkUrl));
        request.setTitle("تحديث لعبة سارة");
        request.setDescription("جارٍ تنزيل التحديث…");
        request.setMimeType("application/vnd.android.package-archive");
        request.setDestinationInExternalFilesDir(act, null, APK_NAME);
        final long downloadId = manager.enqueue(request);
        setState(STATE_DOWNLOADING, null);

        new Thread(new Runnable() {
            @Override
            public void run() {
                while (!Thread.currentThread().isInterrupted()) {
                    int status = -1;
                    long downloaded = 0;
                    long total = -1;
                    Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(downloadId));
                    if (cursor != null && cursor.moveToFirst()) {
                        int si = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                        int di = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
                        int ti = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
                        if (si >= 0) status = cursor.getInt(si);
                        if (di >= 0) downloaded = cursor.getLong(di);
                        if (ti >= 0) total = cursor.getLong(ti);
                    }
                    if (cursor != null) {
                        cursor.close();
                    }
                    final long dl = downloaded;
                    final long tot = total;
                    if (status == DownloadManager.STATUS_SUCCESSFUL) {
                        act.runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                setState(STATE_DOWNLOADED, null);
                            }
                        });
                        break;
                    }
                    if (status == DownloadManager.STATUS_FAILED) {
                        act.runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                setState(STATE_FAILED, null);
                            }
                        });
                        break;
                    }
                    act.runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (state == STATE_DOWNLOADING && barProgress != null) {
                                if (tot > 0) {
                                    barProgress.setIndeterminate(false);
                                    int pct = (int) (dl * 100L / tot);
                                    barProgress.setProgress(pct);
                                    if (barText != null) {
                                        barText.setText("جارٍ تنزيل التحديث… " + pct + "%");
                                    }
                                } else {
                                    barProgress.setIndeterminate(true);
                                }
                            }
                        }
                    });
                    try {
                        Thread.sleep(300);
                    } catch (InterruptedException e) {
                        break;
                    }
                }
            }
        }).start();
    }

    private static void openInstaller() {
        Activity act = activity;
        if (act == null) {
            return;
        }
        try {
            File apkFile = new File(act.getExternalFilesDir(null), APK_NAME);
            Uri uri = Uri.parse("content://" + act.getPackageName()
                    + ".fileprovider/" + APK_NAME);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            act.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(act, "تعذّر فتح المثبّت", Toast.LENGTH_LONG).show();
        }
    }
}
