#!/usr/bin/env python3
"""쇼츠(릴스)·사진(한 장 또는 캐러셀)을 인스타그램 + 스레드에 올린다 (klee_castle).

  social_post.py check            토큰 두 개가 살아 있는지, 남은 게시 한도 확인
  social_post.py dryrun <ID>      인스타·스레드 컨테이너만 만들고 처리까지 확인 (게시하지 않음)
  social_post.py post <ID>        schedule.tsv 의 그 줄을 지금 바로 올림 (인스타 → 스레드 순서)
  social_post.py due [2]          오늘 날짜 줄 중 첫째(20:00) / `due 2` 는 둘째(20:30)를 올림
                                  오늘 줄이 없으면 날짜가 지났는데 못 올린 줄 중 가장 앞 하나를 올림 (하루 최대 한 편)
  social_post.py refresh          토큰 두 개를 새로 연장 (60일짜리, nightly 가 주 1회 실행)
  social_post.py prep <출력폴더> <사진...>
                                  사진을 1080×1350(4:5) JPEG 로 맞춰(남는 곳은 흰 여백) 01.jpg, 02.jpg … 로 저장

schedule.tsv  : ID \t 날짜(YYYY-MM-DD) \t 영상 파일 또는 사진 폴더 \t 유튜브 주소(사진이면 -) [\t 릴스 표지 이미지]
                다섯째 칸(선택)을 주면 인스타 릴스 표지로 쓴다 (스레드는 표지 지정 불가)
                사진 폴더는 안의 .jpg 를 이름순으로 올린다 (1장이면 단일 사진, 2~10장이면 캐러셀).
                인스타 캐러셀은 모든 장을 첫 장 비율로 자르므로 prep 으로 4:5 를 맞춘 폴더를 쓴다.
captions.json : {ID: {"ig": 인스타 본문, "threads": 스레드 본문}}
posted.tsv    : ID \t 인스타/스레드 \t 게시물 주소 \t 올린 시각   (한 번 올린 건 다시 안 올림)

인스타(인스타 로그인 방식)·스레드 API 둘 다 파일을 직접 받지 않고 공개 주소만 받는다.
그래서 올리는 동안만 올릴 파일들을 Vercel(vercel_project.json 의 프로젝트)에 무작위 이름으로 배포해 열고,
게시가 끝나면 파일 없는 배포로 덮어 내린다. Vercel 이 안 되면 이 Mac 에서 cloudflared 임시 터널로 연다(예전 방식).
결과는 슬랙(../slack_webhook.url)에 올린다.
"""
import contextlib
import datetime as dt
import fcntl
import functools
import http.server
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
IG_TOKEN = os.path.join(HERE, "ig_token.txt")
TH_TOKEN = os.path.join(HERE, "threads_token.txt")
SCHEDULE = os.path.join(HERE, "schedule.tsv")
CAPTIONS = os.path.join(HERE, "captions.json")
POSTED = os.path.join(HERE, "posted.tsv")
WEBHOOK = next((p for p in (os.path.join(HERE, "slack_webhook.url"), os.path.join(HERE, "..", "slack_webhook.url"))
                if os.path.exists(p)), os.path.join(HERE, "..", "slack_webhook.url"))
IG = "https://graph.instagram.com/v21.0"
TH = "https://graph.threads.net/v1.0"


def token(path):
    with open(path) as f:
        return f.read().strip()


def call(method, url, params=None, data=None, headers=None):
    params = dict(params or {})
    if method == "GET":
        url += "?" + urllib.parse.urlencode(params)
        body = None
    else:
        body = data if data is not None else urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{e.code} {e.read().decode(errors='replace')[:400]}") from None


def wait_finished(base, cid, tok, label):
    for _ in range(60):  # 최대 10분
        s = call("GET", f"{base}/{cid}", {"fields": "status_code,status" if base == IG else "status,error_message",
                                          "access_token": tok})
        code = s.get("status_code") or s.get("status")
        if code == "FINISHED":
            return
        if code in ("ERROR", "EXPIRED"):
            raise RuntimeError(f"{label} 처리 실패: {s}")
        time.sleep(10)
    raise RuntimeError(f"{label} 처리가 10분 안에 안 끝남")


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


TUNNEL_TRIES = 6  # 터널이 안 열리면 새 터널로 다시 여는 횟수 (처음 시도 포함). 쉬는 시간은 20초부터 두 배씩, 모두 합쳐 약 10분
# (12/03) trycloudflare 가 "429 한도 초과"로 터널을 안 내줄 때가 있다. 1분 안에 3번으로는 못 넘겨서 R40 이 빠졌다.


def _open_tunnel(cf, port, first_name):
    """cloudflared 임시 터널을 하나 열고, 밖에서 실제로 열리는 것까지 확인한 뒤 (프로세스, 주소)를 준다.
    안 되면 그 터널을 닫고 RuntimeError 를 낸다."""
    tun = subprocess.Popen([cf, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{port}"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    try:
        base, ready, died, last = None, False, False, ""
        deadline = time.time() + 90
        while time.time() < deadline and not (base and ready):  # 주소가 나오고, 터널 연결이 등록될 때까지
            line = tun.stderr.readline()
            if not line:  # cloudflared 가 끝나 버림 → 90초를 채우지 않고 바로 실패로 넘긴다
                died = True
                break
            last = line.strip() or last
            m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", line)
            base = base or (m and m.group(0))
            ready = ready or "Registered tunnel connection" in line
        if not (base and ready):
            why = "cloudflared 가 터널을 열기 전에 끝남" if died else "cloudflared 터널이 90초 안에 준비되지 않음"
            said = re.sub(r"^\S+Z (INF|WRN|ERR) ", "", last)[:200]  # cloudflared 가 남긴 마지막 말 (예: status 429)
            raise RuntimeError(f"{why} (주소: {base}, cloudflared: {said or '말 없음'})")
        threading.Thread(target=lambda: [None for _ in tun.stderr], daemon=True).start()  # 남은 로그는 버림
        # 새 주소는 DNS 에 퍼지는 데 시간이 걸린다. 너무 일찍 물어보면 '없는 주소'가 캐시돼 계속 실패하므로 잠깐 기다린다.
        time.sleep(15)
        err = None
        for _ in range(30):  # 최대 약 3분 (첫 파일로 터널이 열렸는지만 본다)
            try:
                req = urllib.request.Request(f"{base}/{first_name}", method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=10) as r:
                    if r.status == 200:
                        return tun, base
                    err = f"HTTP {r.status}"
            except Exception as e:
                err = repr(e)
            time.sleep(5)
        raise RuntimeError(f"임시 주소가 열리지 않음 ({base}, 마지막 오류: {err})")
    except BaseException:
        tun.terminate()
        raise


# (12/16) trycloudflare 임시 터널이 저녁 내내 안 열려 R57 이 빠졌다(429 + 주소가 밖에서 안 열림).
# 그래서 공개 주소는 Vercel 에 잠깐 배포해서 만들고, Vercel 이 안 될 때만 예전 터널 방식으로 넘어간다.
VERCEL_NODE = next((p for p in ("/opt/homebrew/bin/node", "/usr/local/bin/node") if os.path.exists(p)), "node")
VERCEL_CLI = os.path.expanduser("~/.local/vercel-cli/node_modules/vercel/dist/vc.js")
VERCEL_PROJECT = os.path.join(HERE, "vercel_project.json")  # {"projectId","orgId","projectName","base"} — 로그인은 vercel CLI 것을 쓴다


def _vercel(cwd, *args):
    r = subprocess.run([VERCEL_NODE, VERCEL_CLI, *args], cwd=cwd, capture_output=True, text=True, timeout=900,
                       env={**os.environ, "PATH": os.path.dirname(VERCEL_NODE) + ":" + os.environ.get("PATH", "")})
    if r.returncode != 0:
        raise RuntimeError(f"vercel {args[0]} 실패: {(r.stderr or r.stdout).strip()[-300:]}")
    return r.stdout


def _vercel_deploy(files):
    """{이름: 원본 경로}를 Vercel 프로젝트의 공개(production) 배포로 올린다. 빈 dict 면 파일 없는 배포로 덮어 공개를 내린다."""
    with open(VERCEL_PROJECT, encoding="utf-8") as f:
        proj = json.load(f)
    site = tempfile.mkdtemp(prefix="shorts_vc_")
    try:
        os.makedirs(os.path.join(site, ".vercel"))
        with open(os.path.join(site, ".vercel", "project.json"), "w") as f:
            json.dump({k: proj[k] for k in ("projectId", "orgId", "projectName")}, f)
        with open(os.path.join(site, "index.html"), "w") as f:
            f.write("ok")
        for name, src in files.items():
            shutil.copy(src, os.path.join(site, name))
        _vercel(site, "deploy", "--prod", "--yes")
    finally:
        shutil.rmtree(site, ignore_errors=True)
    return proj["base"].rstrip("/")


def _vercel_urls(paths, names):
    """Vercel 에 올리고, 밖에서 파일 크기까지 맞게 열리는 것을 확인한 뒤 공개 주소의 앞부분을 준다."""
    base = _vercel_deploy(dict(zip(names, paths)))
    err = None
    for _ in range(24):  # 최대 약 2분
        try:
            for name, path in zip(names, paths):
                req = urllib.request.Request(f"{base}/{name}", method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    if r.status != 200 or int(r.headers.get("Content-Length") or -1) != os.path.getsize(path):
                        raise RuntimeError(f"{name}: HTTP {r.status}, 크기 {r.headers.get('Content-Length')}")
            return base
        except Exception as e:
            err = repr(e)
            time.sleep(5)
    raise RuntimeError(f"Vercel 주소가 열리지 않음 ({base}, 마지막 오류: {err})")


@contextlib.contextmanager
def public_urls(paths):
    """파일들을 임시 공개 주소로 열고 주소 목록을 준다. with 블록이 끝나면 공개를 내리고 임시 파일을 정리한다.
    먼저 Vercel 로 올리고, 안 되면 이 Mac 에서 cloudflared 임시 터널을 여는 예전 방식으로 넘어간다."""
    names = [secrets.token_hex(12) + os.path.splitext(p)[1].lower() for p in paths]
    base = None
    # 공개 주소가 하나라서, 두 게시가 겹치면 뒤의 배포가 앞의 파일을 지운다 → 앞의 게시가 끝날 때까지 기다린다.
    lock = open(os.path.join(HERE, ".vercel.lock"), "w")
    fcntl.flock(lock, fcntl.LOCK_EX)
    if os.path.exists(VERCEL_PROJECT) and os.path.exists(VERCEL_CLI):
        try:
            base = _vercel_urls(paths, names)
        except Exception as e:
            print(f"Vercel 공개 실패 → cloudflared 터널로 넘어감: {e}", flush=True)
    if base:
        try:
            yield [f"{base}/{n}" for n in names]
        finally:
            try:
                _vercel_deploy({})  # 파일 없는 배포로 덮어 공개 주소에서 내린다 (옛 배포는 Vercel 안에 남지만 로그인해야 열림)
            except Exception as e:
                print(f"Vercel 공개 내리기 실패(파일이 무작위 이름으로 남아 있음): {e}", flush=True)
            lock.close()
        return
    lock.close()
    with _tunnel_urls(paths, names) as urls:
        yield urls


@contextlib.contextmanager
def _tunnel_urls(paths, names):
    """예전 방식: 올릴 파일만 든 임시 폴더를 cloudflared 임시 터널(trycloudflare.com)로 연다."""
    tmp = tempfile.mkdtemp(prefix="shorts_")
    for path, name in zip(paths, names):
        os.symlink(os.path.abspath(path), os.path.join(tmp, name))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=tmp))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    cf = shutil.which("cloudflared") or next(
        (p for p in ("/opt/homebrew/bin/cloudflared", os.path.expanduser("~/bin/cloudflared")) if os.path.exists(p)),
        "cloudflared")  # 맥미니는 ~/bin (cron 은 PATH 가 짧음)
    tun = None
    try:
        for attempt in range(1, TUNNEL_TRIES + 1):  # 실패하면 잠깐 쉬고 새 터널(새 주소)로 다시 연다
            try:
                tun, base = _open_tunnel(cf, srv.server_port, names[0])
                break
            except RuntimeError as e:
                if attempt == TUNNEL_TRIES:
                    raise RuntimeError(f"{e} ({TUNNEL_TRIES}번 시도 모두 실패)") from None
                wait = 20 * 2 ** (attempt - 1)
                print(f"터널 열기 실패 ({attempt}/{TUNNEL_TRIES}): {e} → {wait}초 뒤 다시 시도", flush=True)
                time.sleep(wait)
        yield [f"{base}/{n}" for n in names]
    finally:
        if tun:
            tun.terminate()
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)


def is_video(url):
    return url.endswith(".mp4") or url.endswith(".mov")


def ig_container(urls, caption, tok, cover=None):
    """릴스·사진·캐러셀 컨테이너를 만들고 인스타가 파일을 가져가 처리할 때까지 기다린다."""
    if len(urls) == 1 and is_video(urls[0]):
        p = {"media_type": "REELS", "video_url": urls[0], "share_to_feed": "true"}
        if cover:
            p["cover_url"] = cover
    elif len(urls) == 1:
        p = {"image_url": urls[0]}
    else:
        kids = []
        for i, u in enumerate(urls, 1):
            k = call("POST", f"{IG}/me/media", {"image_url": u, "is_carousel_item": "true", "access_token": tok})
            wait_finished(IG, k["id"], tok, f"인스타 {i}번째 사진")
            kids.append(k["id"])
        p = {"media_type": "CAROUSEL", "children": ",".join(kids)}
    c = call("POST", f"{IG}/me/media", {**p, "caption": caption, "access_token": tok})
    wait_finished(IG, c["id"], tok, "인스타")
    return c["id"]


def post_ig(urls, caption, cover=None):
    tok = token(IG_TOKEN)
    cid = ig_container(urls, caption, tok, cover)
    mid = call("POST", f"{IG}/me/media_publish", {"creation_id": cid, "access_token": tok})["id"]
    return call("GET", f"{IG}/{mid}", {"fields": "permalink", "access_token": tok})["permalink"]


def th_container(urls, text, tok):
    def item(u):
        return {"media_type": "VIDEO", "video_url": u} if is_video(u) else {"media_type": "IMAGE", "image_url": u}

    if len(urls) == 1:
        p = item(urls[0])
    else:
        kids = []
        for i, u in enumerate(urls, 1):
            k = call("POST", f"{TH}/me/threads", {**item(u), "is_carousel_item": "true", "access_token": tok})
            wait_finished(TH, k["id"], tok, f"스레드 {i}번째 사진")
            kids.append(k["id"])
        p = {"media_type": "CAROUSEL", "children": ",".join(kids)}
    c = call("POST", f"{TH}/me/threads", {**p, "text": text, "access_token": tok})
    wait_finished(TH, c["id"], tok, "스레드")
    return c["id"]


def post_threads(urls, text):
    tok = token(TH_TOKEN)
    cid = th_container(urls, text, tok)
    pid = call("POST", f"{TH}/me/threads_publish", {"creation_id": cid, "access_token": tok})["id"]
    return call("GET", f"{TH}/{pid}", {"fields": "permalink", "access_token": tok})["permalink"]


def media_files(row):
    """schedule.tsv 한 줄의 셋째 칸 → 올릴 파일 목록. 폴더면 안의 .jpg 를 이름순으로."""
    path = os.path.expanduser(row[2])
    if not os.path.isdir(path):
        return [path]
    files = sorted(os.path.join(path, f) for f in os.listdir(path) if f.lower().endswith((".jpg", ".jpeg")))
    if not 1 <= len(files) <= 10:
        raise SystemExit(f"{path}: 사진은 1~10장이어야 함 (지금 {len(files)}장)")
    return files


def cover_file(row):
    """다섯째 칸의 릴스 표지 이미지 (없으면 None)"""
    return os.path.expanduser(row[4]) if len(row) > 4 and row[4].strip() not in ("", "-") else None


def check_caption(vid, cap):
    for key, limit in (("ig", 2200), ("threads", 500)):
        if len(cap[key]) > limit:
            raise SystemExit(f"{vid} {key} 본문이 {len(cap[key])}자 — {limit}자 이하여야 함")


def prep(out_dir, srcs):
    """사진을 인스타 캐러셀용 1080×1350(4:5) JPEG 로 맞춘다. 자르지 않고 흰 여백을 붙이며, 위치 등 메타데이터는 버린다."""
    from PIL import Image, ImageOps

    os.makedirs(out_dir, exist_ok=True)
    W, H = 1080, 1350
    for i, src in enumerate(srcs, 1):
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        s = min(W / im.width, H / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        canvas = Image.new("RGB", (W, H), "white")
        canvas.paste(im, ((W - im.width) // 2, (H - im.height) // 2))
        dst = os.path.join(out_dir, f"{i:02d}.jpg")
        canvas.save(dst, "JPEG", quality=92)
        print(f"{dst}  ← {os.path.basename(src)}")


def rows():
    with open(SCHEDULE, encoding="utf-8") as f:
        return [l.rstrip("\n").split("\t") for l in f if l.strip() and not l.startswith("#")]


def posted():
    if not os.path.exists(POSTED):
        return {}
    with open(POSTED, encoding="utf-8") as f:
        return {(p[0], p[1]): p[2] for p in (l.rstrip("\n").split("\t") for l in f if l.strip())}


def record(vid, where, url):
    with open(POSTED, "a", encoding="utf-8") as f:
        f.write(f"{vid}\t{where}\t{url}\t{dt.datetime.now():%Y-%m-%d %H:%M}\n")


def slack(text):
    try:
        with open(WEBHOOK) as f:
            hook = f.read().strip()
        req = urllib.request.Request(hook, data=json.dumps({"text": text}).encode(),
                                     headers={"Content-type": "application/json"})
        urllib.request.urlopen(req, timeout=20)
    except Exception as e:
        print("슬랙 알림 실패:", e)


def post(vid):
    row = next((r for r in rows() if r[0] == vid), None)
    if not row:
        raise SystemExit(f"schedule.tsv 에 {vid} 없음")
    files, cover = media_files(row), cover_file(row)
    cap = json.load(open(CAPTIONS, encoding="utf-8"))[vid]
    check_caption(vid, cap)
    done = posted()
    lines = []
    try:
        with public_urls(files + ([cover] if cover else [])) as urls:
            cover_url = urls.pop() if cover else None
            if (vid, "instagram") in done:
                lines.append(f"인스타 이미 올림 {done[(vid, 'instagram')]}")
            else:
                ig_url = post_ig(urls, cap["ig"], cover_url)
                record(vid, "instagram", ig_url)
                lines.append(f"인스타 {ig_url}")
            if (vid, "threads") in done:
                lines.append(f"스레드 이미 올림 {done[(vid, 'threads')]}")
            else:
                th_url = post_threads(urls, cap["threads"])
                record(vid, "threads", th_url)
                lines.append(f"스레드 {th_url}")
        msg = f":white_check_mark: {vid} 게시 완료\n" + "\n".join(lines)
    except Exception as e:
        msg = f":x: {vid} 게시 실패: {e}\n" + "\n".join(lines) + \
              f"\n다시 하려면: python3 {os.path.abspath(__file__)} post {vid}"
    print(msg)
    slack(msg)


def check():
    for name, base, path, fields, limit in (
            ("인스타", IG, IG_TOKEN, "username,account_type", "content_publishing_limit"),
            ("스레드", TH, TH_TOKEN, "username", "threads_publishing_limit")):
        tok = token(path)
        me = call("GET", f"{base}/me", {"fields": fields, "access_token": tok})
        q = call("GET", f"{base}/me/{limit}", {"fields": "quota_usage,config", "access_token": tok})["data"][0]
        print(f"{name}: {me.get('username')} 오늘 {q['quota_usage']}/{q['config']['quota_total']}건 사용")


def refresh():
    for path, url, grant in ((IG_TOKEN, "https://graph.instagram.com/refresh_access_token", "ig_refresh_token"),
                             (TH_TOKEN, f"{TH}/refresh_access_token", "th_refresh_token")):
        r = call("GET", url, {"grant_type": grant, "access_token": token(path)})
        fd = os.open(path + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(r["access_token"])
        os.replace(path + ".new", path)
        print(os.path.basename(path), "연장됨,", r.get("expires_in", 0) // 86400, "일 남음")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "check":
        check()
    elif cmd == "refresh":
        refresh()
    elif cmd == "dryrun" and len(sys.argv) == 3:
        row = next(r for r in rows() if r[0] == sys.argv[2])
        cap = json.load(open(CAPTIONS, encoding="utf-8"))[sys.argv[2]]
        check_caption(sys.argv[2], cap)
        cover = cover_file(row)
        with public_urls(media_files(row) + ([cover] if cover else [])) as urls:
            cover_url = urls.pop() if cover else None
            print(f"임시 주소 열림 ({len(urls)}개{', 표지 포함' if cover else ''})")
            print("인스타 처리 완료 (게시 안 함):", ig_container(urls, cap["ig"], token(IG_TOKEN), cover_url))
            print("스레드 처리 완료 (게시 안 함):", th_container(urls, cap["threads"], token(TH_TOKEN)))
    elif cmd == "prep" and len(sys.argv) >= 4:
        prep(os.path.expanduser(sys.argv[2]), sys.argv[3:])
    elif cmd == "post" and len(sys.argv) == 3:
        post(sys.argv[2])
    elif cmd == "due":
        today = dt.date.today().isoformat()
        done = posted()
        todo = [r for r in rows() if re.fullmatch(r"\d{4}-\d\d-\d\d", r[1]) and r[1] <= today
                and not ((r[0], "instagram") in done and (r[0], "threads") in done)]
        # 하루 두 편인 날(2026-12-04~): `due`(20:00)는 오늘 줄 중 첫째, `due 2`(20:30)는 둘째만 올린다.
        # 순번은 이미 올린 줄까지 세어 정한다 — 첫째가 아직 올라가는 중이어도 둘째 실행이 같은 편을 또 올리지 않게.
        slot = int(sys.argv[2]) if len(sys.argv) > 2 else 1
        todays = [r for r in rows() if r[1] == today]
        if slot > 1:
            due = [r for r in todays[slot - 1:slot] if r in todo]
        else:
            due = [r for r in todays[:1] if r in todo] or ([] if todays else sorted(todo, key=lambda r: r[1])[:1])  # 빠진 날은 하루 한 편씩 보충
        for r in due:
            post(r[0])
    else:
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main()
