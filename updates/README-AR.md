# التحديث السحابي للعبة سارة (لا مزيد من النزل/الحذف)

الفكرة: التطبيق عند فتحه يفحص
`https://raw.githubusercontent.com/Sweetcoinss/sara/main/updates/update.json`
(نفس الملف متاح أيضًا عبر GitHub Pages على
`https://sweetcoinss.github.io/sara/updates/update.json`)
وإذا كان `latestVersionCode` أكبر من نسخة التطبيق الحالية، يعرض تنبيه
«يتوفر تحديث جديد» ← تنزيل الـ APK الجديد ← تثبيته فوق الحالي.
بيانات الهاتف والحفظ تبقى كما هي — **لا إلغاء تثبيت ولا إعادة تنزيل يدوي**.

## ما تمّت إضافته هنا

| الملف | الوظيفة |
|---|---|
| `updates/update.json` | مانيفيست التحديث الذي يقرأه التطبيق (منشور تلقائيًا عبر GitHub Pages) |
| `updates/android/UpdateManager.kt` | نسخة Kotlin من كود المُحدِّث — لمشروع الأندرويد الأصلي |
| `updates/android/java/.../updates/UpdateManager.java` + `SaraFileProvider.java` | **الكود المدمج فعليًا** في `sara-android-native-fixed-v3.apk` (إصدار `v1.0.3-fixed`): عند كل فتح يفحص `update.json` وينبّه عند وجود تحديث أحدث |
| `updates/android/AndroidManifest.snippet.xml` | إضافات المانيفست اللازمة (إذن التثبيت + FileProvider) |
| `updates/android/file_paths.xml` | يُنسخ إلى `res/xml/file_paths.xml` |
| `updates/WHITE_SCREEN_FIX.md` | إصلاح الشاشة البيضاء في كود الأندرويد الأصلي |

لتفعيل الفحص داخل التطبيق أضِف سطرًا واحدًا في `MainActivity.onCreate`:

```kotlin
com.sweetcoinss.sara.updates.UpdateManager.check(this)
```

## لنشر كل تحديث جديد لاحقًا (مرة واحدة = 3 خطوات)

1. **ابنِ الـ APK الجديد** من مشروع الأندرويد بعد رفع `versionCode`
   (مثلًا من 1 إلى 2) في `app/build.gradle.kts`، ووقّعه **بنفس مفتاح Sara**.
2. **ارفع الـ APK كـ GitHub Release** جديد في مستودع `sara` (تبويب Releases)
   وانسخ رابط الأصل `browser_download_url` للملف.
3. **عدّل `updates/update.json`**: ضع `latestVersionCode` الجديد ورابط
   `apkUrl` الجديد وملاحظات الإصدار، ثم ارفع التعديل إلى فرع `main`.

بعدها: أي هاتف يفتح اللعبة يصله تنبيه التحديث فورًا وينزّله بنفسه.

## تنبيهات مهمة

- **مفتاح التوقيع واحد للجميع**: كل تحديث مستقبلي يجب توقيعه بنفس
  `sara-upload.jks`، وإلا سيتوقف التحديث السحابي ويتطلب إلغاء تثبيت.
  احفظ المفتاح وكلمة مروره خارج GitHub في مكان آمن.
- **أول انتقال فقط**: النسخة الأصلية موقعة بمفتاح Android Debug مختلف.
  من عنده الأصلية يحتاج إلغاء التثبيت مرة واحدة ثم تثبيت
  `sara-android-native-fixed.apk` (إصدار `v1.0.1-fixed`).
  من عنده النسخة المُصلحة يحدّث سحابيًا مباشرة.
- إذن «التثبيت من مصادر غير معروفة» يُطلب مرة واحدة من نظام أندرويد بعد
  أول ضغطة على «تحديث الآن»، ثم كل التحديثات التالية سلسة.
