package com.sweetcoinss.sara.updates

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * التحديث السحابي (OTA) لتطبيق سارة:
 * عند تشغيل التطبيق يفحص updates/update.json المنشور على GitHub Pages،
 * وإذا وُجدت نسخة أحدث (latestVersionCode أكبر من نسخة التطبيق الحالية)
 * يعرض حوارًا للتنزيل والتثبيت فوق التطبيق الحالي مع الحفاظ على البيانات
 * (لا إلغاء تثبيت ولا فقدان تقدم).
 *
 * ملاحظة توقيع مهمة: التحديث فوق التطبيق الحالي ينجح فقط إذا كان الـ APK
 * الجديد موقّعًا بنفس مفتاح التوقيع (Sara keystore). أول انتقال من النسخة
 * الأصلية (الموقعة بمفتاح Android Debug) يحتاج إلغاء تثبيت مرة واحدة فقط.
 */
object UpdateManager {

    // رابط المانيفست السحابي (يُقرأ من فرع main مباشرة — فوري بدون انتظار بناء Pages)
    // البديل عبر GitHub Pages: https://sweetcoinss.github.io/sara/updates/update.json
    private const val UPDATE_URL =
        "https://raw.githubusercontent.com/Sweetcoinss/sara/main/updates/update.json"
    private const val APK_NAME = "sara-update.apk"

    /** استدعِها مرة واحدة من MainActivity.onCreate بعد super.onCreate. */
    fun check(activity: Activity) {
        Thread {
            try {
                val json = fetchJson()
                val latestCode = json.optInt("latestVersionCode", 0)
                val installedCode = installedVersionCode(activity)
                if (latestCode > installedCode) {
                    val notes = json.optString("releaseNotes", "")
                    val apkUrl = json.optString("apkUrl", "")
                    val force = json.optBoolean("forceUpdate", false)
                    if (apkUrl.isNotBlank()) {
                        activity.runOnUiThread { showPrompt(activity, apkUrl, notes, force) }
                    }
                }
            } catch (_: Exception) {
                // صامت: لا إنترنت أو تعذّر جلب المانيفست — اللعبة تعمل عاديًا.
            }
        }.start()
    }

    private fun fetchJson(): JSONObject {
        val conn = (URL(UPDATE_URL).openConnection() as HttpURLConnection).apply {
            connectTimeout = 8000
            readTimeout = 8000
            requestMethod = "GET"
            setRequestProperty("Accept", "application/json")
        }
        return conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
    }

    private fun installedVersionCode(context: Context): Int {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.longVersionCode.toInt()
        } else {
            @Suppress("DEPRECATION") info.versionCode
        }
    }

    private fun showPrompt(activity: Activity, apkUrl: String, notes: String, force: Boolean) {
        if (activity.isFinishing || activity.isDestroyed) return
        val builder = AlertDialog.Builder(activity)
            .setTitle("يتوفر تحديث جديد للعبة سارة")
            .setMessage(if (notes.isBlank()) "يوجد إصدار أحدث جاهز للتنزيل." else notes)
            .setPositiveButton("تحديث الآن") { _, _ -> downloadAndInstall(activity, apkUrl) }
            .setCancelable(!force)
        if (!force) {
            builder.setNegativeButton("لاحقًا", null)
        }
        builder.show()
    }

    private fun downloadAndInstall(activity: Activity, apkUrl: String) {
        // أذن الشاشة لتثبيت الحزم من هذا التطبيق (مرة واحدة لكل تطبيق)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            Toast.makeText(
                activity,
                "فعّل «التثبيت من مصادر غير معروفة» لهذه اللعبة ثم أعد فتحها",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${activity.packageName}")
            )
            activity.startActivity(intent)
            return
        }

        val manager = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val request = DownloadManager.Request(Uri.parse(apkUrl)).apply {
            setTitle("تحديث لعبة سارة")
            setDescription("جارٍ تنزيل التحديث…")
            setMimeType("application/vnd.android.package-archive")
            setDestinationInExternalFilesDir(activity, null, APK_NAME)
        }
        val downloadId = manager.enqueue(request)
        Toast.makeText(activity, "جارٍ تنزيل التحديث…", Toast.LENGTH_SHORT).show()

        // انتظار اكتمال التنزيل ثم فتح المثبّت
        Thread {
            while (!Thread.currentThread().isInterrupted) {
                val cursor = manager.query(
                    DownloadManager.Query().setFilterById(downloadId)
                )
                var status = -1
                if (cursor.moveToFirst()) {
                    status = cursor.getInt(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)
                    )
                }
                cursor.close()
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    activity.runOnUiThread { openInstaller(activity) }
                    break
                }
                if (status == DownloadManager.STATUS_FAILED) break
                try {
                    Thread.sleep(1000)
                } catch (_: InterruptedException) {
                    break
                }
            }
        }.start()
    }

    private fun openInstaller(activity: Activity) {
        try {
            val apkFile = File(activity.getExternalFilesDir(null), APK_NAME)
            val uri = FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(activity, "تعذّر فتح المثبّت: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }
}
