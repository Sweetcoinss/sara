# إصلاح مشيتين في نسخة الأندرويد: الطفو في الهواء + دائرة تحت اللاعب

## 1) اللاعب يمشي في الهواء — مضاعفة `baseY`

في `cloneCharacterModel()` إزاحة التطبيع تُحفظ أصلًا داخل عقدة `norm`
الابنة (`norm.pos.y = -minY * s` وهي نفسها `cm.baseY`). لكن
`applySitPose()` كانت تضع `baseY` مرة ثانية على الجذر الأب
(`cm.root.pos.y`)، فتُحسب الإزاحة مرتين. لشخصية جاسر `baseY = +0.80`
فيطفو اللاعب 0.8 مترًا كاملة فوق الأرض طوال اللعب (تُستدعى من
`resetGame()` عند كل بداية لعب). نسخة المتصفح لا تعاني لأن مجسّمها
ليس له غلاف `norm` منفصل، فالإسناد هناك idempotent.

```kotlin
// قبل الإصلاح (خاطئ — baseY محسوب أصلًا داخل norm)
if (sit == 0) {
    cm.root.pos.y = cm.baseY
    return
}
// ...
cm.root.pos.y = cm.baseY - max(0f, hipWorld - seatTop)

// بعد الإصلاح — الجذر بلا إزاحة إضافية (hipWorld يبقى كما هو لأنه يحتاج baseY)
if (sit == 0) {
    cm.root.pos.y = 0f
    return
}
// ...
cm.root.pos.y = -max(0f, hipWorld - seatTop)
```

## 2) دائرة تحت اللاعب — حلقة `ringNode`

`buildRing()` في `Game.kt` تنشئ حلقة Torus مضيئة (نصف قطر 0.55) تحت
اللاعب وتضيفها إلى `playerGroup`. الإصلاح: إخفاؤها مباشرة بعد إضافتها
(أو عدم إضافتها أصلًا):

```kotlin
playerGroup.add(ring)
ring.setVisible(false) // أُزيلت الدائرة تحت اللاعب
```

ملحوظة: ظلّ اللاعب الناعم (`playerShadow`) باقٍ كما هو لأنه يساعد على
تقدير موضع الوقوف على الأرض — وهو ليس الحلقة المضيئة المحذوفة.

## النسخة الجاهزة

- `sara-android-native-fixed-v2.apk` في GitHub Release ‏`v1.0.2-fixed`
  مطبق فيها: إصلاح البياض + إصلاح الطفو + إزالة الدائرة، وموقعة بنفس
  مفتاح Sara الخاص بـ `v1.0.1-fixed` — أي تثبيتها فوقها مباشرة دون حذف.
