# إصلاح الشاشة البيضاء في نسخة الأندرويد (Native APK)

## التشخيص (مؤكد من كود الـ APK المفكّك)

النسخة المثبتة `sara-android-native.apk` ليست WebView، بل إعادة كتابة كاملة
بـ Kotlin/OpenGL (`SaraRenderer` + `Game` + `WorldBuilder`). المشكلة في
دالة رسم كل مجسّم `drawItem()` في `Game.kt`:

الشيدر يعرّف هذه المتغيرات كـ `int`:

```glsl
uniform int uUseTexture;
uniform int uUseVertexColors;
uniform int uUnlit;
```

لكن الكود كان يضبطها بـ `glUniform1f` (دالة خاصة بالـ float):

```kotlin
// قبل الإصلاح (خاطئ — يُرفض على تعريفات GPU الحقيقية)
GLES30.glUniform1f(program.uniform("uUnlit"), if (material.unlit) 1.0f else 0.0f)
GLES30.glUniform1f(program.uniform("uUseTexture"), if (material.texture != null) 1.0f else 0.0f)
GLES30.glUniform1f(program.uniform("uUseVertexColors"), if (material.useVertexColors) 1.0f else 0.0f)
```

على أجهزة حقيقية (Mali/Adreno) هذا الاستدعاء يعيد `GL_INVALID_OPERATION`
وتبقى القيم صفرًا دائمًا، فيحدث:

- **لا خامات أبدًا** (`uUseTexture` يبقى 0): الأرضية والسماء والصور والمعرض
  وشخصيات GLB كلها بلا texture.
- **لا ألوان vertices** (`uUseVertexColors` يبقى 0): كل الديكور المدمج
  (النفق، الباب، أثاث الغرفة...) يرجع للون الخامة الأبيض الافتراضي.
- **الإضاءة دائمًا شغالة** (`uUnlit` يبقى 0): حتى السماء والسبريتات تُضاء.
- ثم عامل الإضاءة الخارجي (ambient 1.08 + diffuse حتى 1.0) يدفع اللون
  الأبيض فوق 1.0 فيُشبِع إلى **أبيض نقي** — وهذا ما يراه المستخدم: "كلشي أبيض".

## الإصلاح (ثلاثة أسطر في `Game.kt`)

```kotlin
// بعد الإصلاح — استخدم glUniform1i لأن المتغيرات int في الشيدر
GLES30.glUniform1i(program.uniform("uUnlit"), if (material.unlit) 1 else 0)
GLES30.glUniform1i(program.uniform("uUseTexture"), if (material.texture != null) 1 else 0)
GLES30.glUniform1i(program.uniform("uUseVertexColors"), if (material.useVertexColors) 1 else 0)
```

## إصلاح ثانٍ ضروري: التوهج (Overexposure)

نسخة المتصفح تستعمل `ACESFilmicToneMapping` بينما الرندر الأصلي (Native)
بلا أي Tone Mapping، فالأرضية مثلًا تصل لعالمل إضاءة ≈1.59 وتُشبِع
للأبيض حتى بعد إصلاح الـ uniforms. أضِف في `Programs.kt` داخل
`FRAGMENT_BODY` قبل سطر `outColor` مباشرة:

```glsl
col *= 1.04;
col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
outColor = vec4(col, base.a);
```

## النسخة الجاهزة

- `sara-android-native-fixed.apk` (في GitHub Release ‏`v1.0.1-fixed`) مطبق
  فيها الإصلاحان أعلاه حرفيًا على مستوى الـ DEX، وموقعة بمفتاح Sara.
- لأن توقيع النسخة الأصلية كان مفتاح Android Debug مختلفًا، الانتقال
  الأول من الأصلية يحتاج **إلغاء تثبيت مرة واحدة** ثم تثبيت المُصلحة.
  بعدها كل التحديثات السحابية تتم فوقها مباشرة (انظر `README-AR.md`).

> حافظ على ملف مفتاح التوقيع `sara-upload.jks` وكلمة مروره في مكان آمن
> خارج GitHub. بدونهما لن تستطيع تحديث التطبيق فوق النسخ المثبتة أبدًا،
> وستضطر لإلغاء التثبيت مع كل تحديث.
