#!/usr/bin/env python3
"""Build the app's master index (projects.json) and same-origin manifest mirrors.

Usage:
  python3 make_index.py --app ./app-khazna ./site-books/_manifest.json ./site-sawt/_manifest.json

For every manifest given it:
  * copies it to <app>/manifests/<id>.json   (same origin, dodges CORS)
  * adds an entry to <app>/projects.json

The entry keeps the canonical manifest URL so other consumers can fetch it directly.
"""
import argparse, json, os, shutil, time


def pick_cover(manifest):
    imgs = [f for f in manifest.get("files", []) if f.get("type") == "image"]
    for f in imgs:
        if "cover" in f["path"].lower():
            return manifest["baseUrl"] + f["path"]
    return (manifest["baseUrl"] + imgs[0]["path"]) if imgs else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--app", required=True, help="app directory that holds index.html")
    ap.add_argument("--out", default=None)
    ap.add_argument("manifests", nargs="+")
    a = ap.parse_args()

    app = os.path.abspath(a.app)
    mirror_dir = os.path.join(app, "manifests")
    os.makedirs(mirror_dir, exist_ok=True)
    entries = []
    for path in a.manifests:
        with open(path, encoding="utf-8") as f:
            m = json.load(f)
        pid = m["id"]
        dst = os.path.join(mirror_dir, pid + ".json")
        shutil.copyfile(path, dst)
        entries.append({
            "id": pid,
            "title": m["title"],
            "domain": m["domain"],
            "baseUrl": m["baseUrl"],
            "manifest": m["baseUrl"] + "_manifest.json",
            "mirror": "manifests/%s.json" % pid,
            "cover": pick_cover(m),
            "count": m["count"],
            "totalBytes": m["totalBytes"],
            "generatedAt": m["generatedAt"],
        })
    entries.sort(key=lambda e: e["title"])
    index = {
        "v": 1,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "projects": entries,
    }
    out = a.out or os.path.join(app, "projects.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    print(json.dumps({"out": out, "projects": [
        {"id": e["id"], "count": e["count"], "totalBytes": e["totalBytes"]} for e in entries]},
        ensure_ascii=False))


if __name__ == "__main__":
    main()
