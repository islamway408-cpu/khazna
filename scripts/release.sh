#!/bin/bash
# روتين الإصدار: كل نسخة جديدة = بناء + نشر + commit + tag + GitHub release.
#
#   GH_TOKEN=... ./scripts/release.sh 1.0.3 4 "ملاحظات الإصدار"
#
# يفترض أن هذا المجلد هو نسخة من المستودع وأنك على فرع main.
set -e

VN=${1:?versionName}
VC=${2:?versionCode}
NOTES=${3:-"إصدار $VN"}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
REPO=$(git -C "$ROOT" remote get-url origin | sed -E 's#.*github.com[:/]([^/]+/[^/.]+).*#\1#')
SURGE_DOMAIN=${SURGE_DOMAIN:-raff-khazna.surge.sh}

cd "$ROOT"

echo "== 1/6 نسخة التطبيق"
sed -i "s/const VERSION = '[^']*';/const VERSION = '$VN';/" www/app.js
python3 - "$VN" "$VC" "$SURGE_DOMAIN" "$NOTES" <<'PY'
import json, sys, time
vn, vc, domain, notes = sys.argv[1:5]
json.dump({
    "versionCode": int(vc), "versionName": vn,
    "url": "https://%s/download/khazna-%s.apk" % (domain, vn),
    "notes": notes, "publishedAt": time.strftime("%Y-%m-%d"),
}, open("version.json", "w"), ensure_ascii=False, indent=2)
PY

echo "== 2/6 بناء APK"
./scripts/build.sh "$VN" "$VC"
cp "android/build/khazna-$VN.apk" www/download/
APK="android/build/khazna-$VN.apk"
SHA=$(sha256sum "$APK" | cut -d' ' -f1)

echo "== 3/6 نشر الموقع + APK"
( cd www && surge ./ "$SURGE_DOMAIN" )

echo "== 4/6 commit + tag"
git add -A
git commit -m "v$VN"
git tag -a "v$VN" -m "v$VN"
git push origin main
git push origin "v$VN"

echo "== 5/6 GitHub release"
: "${GH_TOKEN:?ضع GH_TOKEN}"
curl -s -X POST -H "Authorization: token $GH_TOKEN" \
  -H 'Accept: application/vnd.github+json' \
  -d "$(python3 -c "import json,sys;print(json.dumps({'tag_name':'v'+sys.argv[1],'name':'v'+sys.argv[1],'body':sys.argv[2]}))" "$VN" "$NOTES")" \
  "https://api.github.com/repos/$REPO/releases" > /tmp/rel.json
RID=$(python3 -c "import json;print(json.load(open('/tmp/rel.json'))['id'])")
curl -s -X POST -H "Authorization: token $GH_TOKEN" \
  -H 'Content-Type: application/vnd.android.package-archive' \
  --data-binary "@$APK" \
  "https://uploads.github.com/repos/$REPO/releases/$RID/assets?name=khazna-$VN.apk" > /tmp/asset.json

echo "== 6/6 تحقق من الـasset"
python3 - "$REPO" "v$VN" "khazna-$VN.apk" "$SHA" <<'PY'
import hashlib, json, sys, urllib.request
repo, tag, name, sha = sys.argv[1:5]
api = "https://api.github.com/repos/%s/releases/tags/%s" % (repo, tag)
rel = json.load(urllib.request.urlopen(api))
asset = [a for a in rel["assets"] if a["name"] == name][0]
data = urllib.request.urlopen(asset["browser_download_url"]).read()
got = hashlib.sha256(data).hexdigest()
print("size", len(data), "sha", got)
assert got == sha, "sha mismatch!"
print("OK — الـasset مطابق للـAPK المبني")
PY
