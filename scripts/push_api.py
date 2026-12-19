#!/usr/bin/env python3
"""دفع مجلد إلى مستودع GitHub كـcommit واحد (بلا git)، ونشر release مع asset.

الاستعمال داخل بيئة بلا git remotes:
  GH_TOKEN=... python3 scripts/push_api.py --repo khazna --root . --message "..."

Push a directory to a GitHub repo as one commit, then optionally publish a release
with a binary asset. Pure HTTPS, no git binary.

  python3 gh_push.py --repo khazna --root /downloads/repo-khazna --message "..." \
      [--release v1.0.2 --asset /path/app.apk --notes "..."]
"""
import argparse, base64, hashlib, json, os, sys, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

OWNER = 'islamway408-cpu'
API = 'https://api.github.com'
TOKEN = os.environ.get("GH_TOKEN") or open(os.environ.get("GH_TOKEN_FILE", "/tmp/gh-token.txt")).read().strip()


def call(method, path, data=None, raw=None, ctype='application/json', host=API):
    body = raw if raw is not None else (json.dumps(data).encode() if data is not None else None)
    req = urllib.request.Request(host + path, data=body, method=method, headers={
        'Authorization': 'token ' + TOKEN,
        'Accept': 'application/vnd.github+json',
        'Content-Type': ctype,
        'User-Agent': 'instinct-agent',
    })
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        print('HTTP', e.code, path, e.read()[:500], file=sys.stderr)
        raise


def walk(root):
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'build', '.gradle')]
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, '/')
            out.append((rel, full))
    return sorted(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', required=True)
    ap.add_argument('--root', required=True)
    ap.add_argument('--message', required=True)
    ap.add_argument('--private', action='store_true')
    ap.add_argument('--release')
    ap.add_argument('--asset')
    ap.add_argument('--notes', default='')
    a = ap.parse_args()

    # 1. repo (create if missing)
    try:
        call('GET', '/repos/%s/%s' % (OWNER, a.repo))
        print('repo exists')
    except Exception:
        r = call('POST', '/user/repos', {'name': a.repo, 'private': a.private,
                                         'has_issues': True, 'has_wiki': False})
        print('created', r['html_url'])

    # 2. seed an initial commit if the repo is empty
    try:
        call('GET', '/repos/%s/%s/git/ref/heads/main' % (OWNER, a.repo))
    except Exception:
        call('PUT', '/repos/%s/%s/contents/.seed' % (OWNER, a.repo),
             {'message': 'init', 'content': base64.b64encode(b'init\n').decode()})
        print('seeded')

    # 3. blobs
    items = walk(a.root)
    print(len(items), 'files')

    def blob(item):
        rel, full = item
        data = open(full, 'rb').read()
        r = call('POST', '/repos/%s/%s/git/blobs' % (OWNER, a.repo),
                 {'content': base64.b64encode(data).decode(), 'encoding': 'base64'})
        return rel, r['sha'], len(data)

    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(blob, items))
    print('%.1f MiB uploaded' % (sum(r[2] for r in res) / 1048576))

    # 4. tree + commit + ref
    tree = [{'path': p, 'mode': '100644', 'type': 'blob', 'sha': s} for p, s, _ in res]
    t = call('POST', '/repos/%s/%s/git/trees' % (OWNER, a.repo), {'tree': tree})
    parents = []
    try:
        parents = [call('GET', '/repos/%s/%s/git/ref/heads/main' % (OWNER, a.repo))['object']['sha']]
    except Exception:
        pass
    c = call('POST', '/repos/%s/%s/git/commits' % (OWNER, a.repo),
             {'message': a.message, 'tree': t['sha'], 'parents': parents})
    if parents:
        call('PATCH', '/repos/%s/%s/git/refs/heads/main' % (OWNER, a.repo),
             {'sha': c['sha'], 'force': True})
    else:
        call('POST', '/repos/%s/%s/git/refs' % (OWNER, a.repo),
             {'ref': 'refs/heads/main', 'sha': c['sha']})
    print('commit', c['sha'])

    if a.release:
        # 5. tag object + release
        tagref = 'refs/tags/' + a.release
        call('POST', '/repos/%s/%s/git/refs' % (OWNER, a.repo),
             {'ref': tagref, 'sha': c['sha']})
        rel = call('POST', '/repos/%s/%s/releases' % (OWNER, a.repo),
                   {'tag_name': a.release, 'name': a.release, 'body': a.notes or a.message})
        print('release', rel['html_url'])

        # 6. asset upload
        data = open(a.asset, 'rb').read()
        name = os.path.basename(a.asset)
        up = call('POST', '/repos/%s/%s/releases/%d/assets?name=%s' % (OWNER, a.repo, rel['id'], name),
                  raw=data, ctype='application/vnd.android.package-archive',
                  host='https://uploads.github.com')
        print('asset', up['browser_download_url'], up['size'])

        # 7. verify by downloading the asset back
        got = urllib.request.urlopen(up['browser_download_url'], timeout=120).read()
        local = hashlib.sha256(data).hexdigest()
        remote = hashlib.sha256(got).hexdigest()
        print(json.dumps({'local_sha': local, 'remote_sha': remote,
                          'local_size': len(data), 'remote_size': len(got),
                          'match': local == remote and len(data) == len(got)}))
        assert local == remote and len(data) == len(got)


if __name__ == '__main__':
    main()
