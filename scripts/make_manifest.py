#!/usr/bin/env python3
"""Build a project's /_manifest.json: every file with path, size, type, title, group.

Usage:
  python3 make_manifest.py --dir ./site --domain raff-books.surge.sh \
      --id raff-books --title "مكتبة الكتب" --titles titles.json

Titles file (optional) format:
  {"exact": {"books/catalog.json": "كتالوج الكتب"},
   "rules": [{"re": "...(\\d+)...", "title": "المقطع {1}", "group": "صوت الكتاب"}]}

Rules are tried in order; the first match wins. {1}, {2}... are regex groups.
"""
import argparse, json, mimetypes, os, re, sys, time

SKIP_DIRS = {".surge", ".git", "node_modules"}
SKIP_FILES = {"CNAME", "_manifest.json", "projects.json", ".DS_Store"}

TYPE_BY_EXT = {
    ".mp3": "audio", ".m4a": "audio", ".aac": "audio", ".wav": "audio", ".ogg": "audio",
    ".opus": "audio", ".flac": "audio",
    ".jpg": "image", ".jpeg": "image", ".png": "image", ".webp": "image", ".gif": "image",
    ".svg": "image", ".avif": "image",
    ".epub": "book", ".pdf": "book", ".mobi": "book", ".azw3": "book",
    ".json": "data", ".txt": "data", ".csv": "data", ".md": "data", ".xml": "data",
    ".html": "page", ".htm": "page",
    ".zip": "archive", ".gz": "archive", ".tar": "archive",
    ".mp4": "video", ".webm": "video", ".mkv": "video",
}
MIME_BY_EXT = {
    ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".wav": "audio/wav",
    ".ogg": "audio/ogg", ".opus": "audio/opus", ".flac": "audio/flac",
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".avif": "image/avif",
    ".epub": "application/epub+zip", ".pdf": "application/pdf",
    ".json": "application/json", ".txt": "text/plain", ".csv": "text/csv",
    ".md": "text/markdown", ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
    ".zip": "application/zip", ".mp4": "video/mp4", ".webm": "video/webm",
}


def kind_and_mime(path):
    ext = os.path.splitext(path)[1].lower()
    kind = TYPE_BY_EXT.get(ext, "other")
    mime = MIME_BY_EXT.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"
    return kind, mime


def prettify(path):
    name = os.path.splitext(os.path.basename(path))[0]
    name = re.sub(r"[-_]+", " ", name)
    name = re.sub(r"^\d+\s*", "", name).strip()
    if not name:
        name = os.path.basename(path)
    if re.search(r"[A-Za-z]", name) and not re.search(r"[\u0600-\u06FF]", name):
        name = " ".join(w.capitalize() if w.islower() else w for w in name.split())
    return name


def load_titles(p):
    if not p:
        return {"exact": {}, "rules": []}
    with open(p, encoding="utf-8") as f:
        d = json.load(f)
    rules = []
    for r in d.get("rules", []):
        rules.append((re.compile(r["re"]), r.get("title"), r.get("group")))
    return {"exact": d.get("exact", {}), "rules": rules}


def _fill(tmpl, m):
    t = tmpl
    for i, g in enumerate(m.groups(), 1):
        g = (g or "").strip()
        if g.isdigit():
            g = str(int(g))
        t = t.replace("{%d}" % i, g)
    return t


def title_for(path, titles):
    # a rule's group applies even when the title itself comes from the exact map
    for rx, tmpl, group in titles["rules"]:
        m = rx.search(path)
        if m and group:
            return titles["exact"].get(path) or _fill(tmpl, m), group
    if path in titles["exact"]:
        return titles["exact"][path], None
    for rx, tmpl, group in titles["rules"]:
        m = rx.search(path)
        if m:
            return _fill(tmpl, m), group
    return prettify(path), None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--domain", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--titles")
    ap.add_argument("--out")
    ap.add_argument("--exclude", action="append", default=[])
    a = ap.parse_args()

    root = os.path.abspath(a.dir)
    titles = load_titles(a.titles)
    exclude = [re.compile(x) for x in a.exclude]
    files, total = [], 0
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for fn in sorted(filenames):
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            if fn in SKIP_FILES or rel.startswith(".") or any(rx.search(rel) for rx in exclude):
                continue
            size = os.path.getsize(full)
            kind, mime = kind_and_mime(rel)
            title, group = title_for(rel, titles)
            if group is None:
                group = a.title
            files.append({"path": rel, "size": size, "type": kind, "mime": mime,
                          "title": title, "group": group})
            total += size

    manifest = {
        "v": 1,
        "id": a.id,
        "title": a.title,
        "domain": a.domain,
        "baseUrl": "https://%s/" % a.domain,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(files),
        "totalBytes": total,
        "files": files,
    }
    out = a.out or os.path.join(root, "_manifest.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    by_type = {}
    for f in files:
        by_type[f["type"]] = by_type.get(f["type"], 0) + 1
    print(json.dumps({"out": out, "count": len(files), "totalBytes": total,
                      "byType": by_type}, ensure_ascii=False))


if __name__ == "__main__":
    main()
