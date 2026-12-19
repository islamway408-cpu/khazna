# خزانة — Khazna

تطبيق ملفات (شبيه بـDrive) فوق استضافة ساكنة: كيقرأ فهارس مشاريع **surge** ديالك، وكيعرضها
في مكان واحد — تصفّح، بحث، تشغيل صوت، عارض صور، تحميل، ونسخ الرابط. ويب (PWA) + تطبيق أندرويد.

- التطبيق: https://raff-khazna.surge.sh
- الفهرس العام: https://raff-khazna.surge.sh/projects.json
- آخر APK: https://raff-khazna.surge.sh/download/khazna-1.0.2.apk
- قواعد التصميم والمهارات: https://github.com/islamway408-cpu/design-rules

## البنية

```
www/                       التطبيق (هو الموقع المنشور على surge)
  index.html app.css app.js sw.js manifest.webmanifest
  fonts/ icons/            خطوط Cairo + Amiri، أيقونات
  projects.json            الفهرس العام
  manifests/               نسخ محلية من فهارس المشاريع (تجاوز CORS)
  download/                ملفات APK المنشورة
android/                   مشروع أندرويد (WebView) — Gradle
  app/src/main/java/...    MainActivity.java (WebView + جسر التحميل)
  app/src/main/assets/www/offline.html
  keystore.properties.example
scripts/
  build.sh                 بناء APK بلا Gradle (المسار المتحقَّق)
  release.sh               روتين الإصدار: بناء + نشر + commit + tag + release
  push_api.py              نفس الدفع ولكن بلا git (GitHub API) — للبيئات اللي كتمنع git remotes
  make_manifest.py         توليد _manifest.json لمشروع surge
  make_index.py            توليد projects.json + النسخ المحلية
  titles-*.json            قواعد أسماء الملفات المقروءة
version.json               النسخة الحالية ورابط الـAPK (كيقراه التطبيق)
```

## كيفاش كيخدم

الاستضافة الساكنة ما كتعطي لائحة ملفات. لهذا:

1. كل مشروع فـsurge كياخد `_manifest.json` فجذرو: كل ملف بمساره وحجمه ونوعه وعنوانه ومجموعته.
2. `projects.json` فالتطبيق كيجمع المشاريع ومسارات فهارسها.
3. التطبيق كيقرأ (2) من بعد (1) وكيعرض.

باش تزيد مشروع: `scripts/make_manifest.py` ثم انشر، ثم `scripts/make_index.py`، ثم انشر التطبيق.
**مهم:** فـsurge النشر كيمسح الملفات اللي ما كايناش عندك — هزّ النسخة الحالية بـ`surge <domain> pull`
قبل أي تعديل.

## البناء

### المسار المتحقَّق (بلا Gradle)

```bash
export ANDROID_SDK=$HOME/android-sdk
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export KEYSTORE=/path/outside/repo/khazna.jks KEYSTORE_PASS=... KEY_ALIAS=khazna
./scripts/build.sh 1.0.3 4
```

كيطلع `android/build/khazna-1.0.3.apk` موقّع، وكيطبع الـsha256. هادا المسار اللي تبناك بيه 1.0.2.

### Android Studio / Gradle

`android/` مشروع Gradle عادي (AGP 8.5، compileSdk 34، minSdk 24، بلا أي مكتبة خارجية).
انسخ `android/keystore.properties.example` إلى `android/keystore.properties` وعبّيه، من بعد:

```bash
cd android && ./gradlew assembleRelease
```

> ملاحظة صريحة: مشروع Gradle مكتوب بالمعايير ولكن ما تجرّبش هنا (البناء اللي تحقق هو `scripts/build.sh`).

## مفتاح التوقيع

**الـkeystore ماشي فالمستودع، ولا كلمة سره.** كاين:
- فمجلد Drive «تطبيق خزانة» (`khazna.jks` + `key-password.txt`)، و
- فكيت التشغيل المحلي (`apk/khazna.jks`).

إلا ضاع الـkeystore، التطبيق ما بقاش كيتحدّث فوق النسخة المثبّتة — خاص المستخدم يحذف ويعاود يثبّت.
certificate SHA-256: `3e081439df1acb0247545705dcb2e9ecf3be7e1ad1f8fc6fd4eab457a402ccb8`

## روتين الإصدار

```bash
GH_TOKEN=... ./scripts/release.sh 1.0.3 4 "ملاحظات"
```

كيدير: يبدّل النسخة فـ`www/app.js` و`version.json`، يبني ويوقّع، ينشر على surge، commit + tag،
ثم GitHub release بالـAPK كـasset، وأخيرا كينزّل الـasset كيڭارن الحجم والـsha256 مع المبني.

إلا كنت فبيئة ما كتسمحش بـ`git push` (بحال sandbox الوكيل)، استعمل:

```bash
GH_TOKEN=... python3 scripts/push_api.py --repo khazna --root . --message "v1.0.3" \
  --release v1.0.3 --asset android/build/khazna-1.0.3.apk --notes "..."
```

## التطبيق

WebView رقيق كيحل الموقع الحيّ، فالتحديثات كتوصل بلا ما تعاود تبني APK. الـAPK كيتبدّل غير إلا
تبدّل شي حاجة native (الجسر، الأيقونة، الاسم، الصلاحيات).

- التحميل: `DownloadListener` → `DownloadManager` (مجلد التنزيلات).
- الصوت كيكمّل والشاشة مسدودة (ما كيتنادىش `webView.onPause()`).
- الروابط لبرّا كتحل فالمتصفح؛ وبلا إنترنت كيبان `offline.html` المحلي.
- ثلاث لغات: العربية (RTL) · English · Français (LTR)، و`?lang=ar|en|fr` فأي رابط.

## الرخصة

MIT للكود. الخطوط: SIL OFL (Cairo، Amiri).
