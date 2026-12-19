#!/bin/bash
# بناء APK موقّع بلا Gradle: aapt2 → javac → d8 → zip → zipalign → apksigner
#
#   ./scripts/build.sh 1.0.3 4
#
# يحتاج: JDK 17، Android SDK (platforms/android-34 + build-tools/34.0.0)، وkeystore.
# المسارات من المتغيرات: ANDROID_SDK، JAVA_HOME، KEYSTORE، KEYSTORE_PASS، KEY_ALIAS.
set -e

VN=${1:?versionName}
VC=${2:?versionCode}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SDK=${ANDROID_SDK:-$HOME/android-sdk}
JDK=${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}
BT=$SDK/build-tools/34.0.0
AJ=$SDK/platforms/android-34/android.jar
KS=${KEYSTORE:-$ROOT/../khazna.jks}
export JAVA_HOME=$JDK
export PATH=$JDK/bin:$PATH

cd "$ROOT/android"
sed -i.bak "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VC\"/; s/android:versionName=\"[^\"]*\"/android:versionName=\"$VN\"/" app/src/main/AndroidManifest.xml
rm -f app/src/main/AndroidManifest.xml.bak
rm -rf build && mkdir -p build/gen build/classes build/dex

echo "== aapt2 compile"
$BT/aapt2 compile --dir app/src/main/res -o build/res.zip

echo "== aapt2 link"
$BT/aapt2 link -o build/base.apk -I "$AJ" --manifest app/src/main/AndroidManifest.xml \
  -R build/res.zip --java build/gen --auto-add-overlay

echo "== javac"
javac -encoding UTF-8 -classpath "$AJ" -d build/classes -source 8 -target 8 \
  build/gen/com/raff/khazna/R.java app/src/main/java/com/raff/khazna/MainActivity.java 2>&1 \
  | grep -v 'bootstrap class path\|source value 8\|target value 8\|deprecat' || true

echo "== d8"
CLASSES=$(find build/classes -name '*.class' | tr '\n' ' ')
$BT/d8 --lib "$AJ" --min-api 24 --output build/dex $CLASSES

echo "== package"
rm -rf build/pkg && mkdir -p build/pkg
cp build/base.apk build/pkg/unsigned.apk
cp build/dex/classes.dex build/pkg/classes.dex
cp -r app/src/main/assets build/pkg/assets
( cd build/pkg && zip -q unsigned.apk classes.dex && zip -qr unsigned.apk assets )

echo "== align + sign"
$BT/zipalign -f -p 4 build/pkg/unsigned.apk build/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-key-alias "${KEY_ALIAS:-khazna}" \
  --ks-pass "pass:$KEYSTORE_PASS" --key-pass "pass:$KEYSTORE_PASS" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "build/khazna-$VN.apk" build/aligned.apk

echo "== verify"
$BT/apksigner verify --print-certs "build/khazna-$VN.apk" | head -4
$BT/aapt2 dump badging "build/khazna-$VN.apk" | head -2
ls -l "build/khazna-$VN.apk"
sha256sum "build/khazna-$VN.apk"
