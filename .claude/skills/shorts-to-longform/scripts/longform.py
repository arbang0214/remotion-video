"""쇼츠 편 설정(편 폴더의 plan.json) 여러 개 → 가로 16:9 롱폼 한 편 + 썸네일 + 업로드용 정보.  (리마스터 틀 색)

완성 쇼츠(세로 mp4)를 붙이지 않는다. 쇼츠를 만들 때 정한 편집(자른 구간·자막·속도·톤)을 그대로 가져와
촬영본 원본에서 가로 화면으로 다시 뽑고, 편 앞에 챕터 카드(번호·질문·제목)를 넣어 한 편으로 잇는다.
shorts_universe 저장소의 shorts-to-longform 방식을 이 채널(1캠 리마스터 편 설정)에 맞춘 것. 인트로·아웃트로·로고 없음.

사용 (PIL 이 있는 파이썬으로):
  ~/.venvs/whisper/bin/python longform.py <롱폼 설정.json>            전부(편별 중간 영상 → 카드 → 이어 붙이기 → 썸네일 → 정보)
  ~/.venvs/whisper/bin/python longform.py <롱폼 설정.json> --check    확인용 이미지(카드·편마다 넓은/가까운 화면·썸네일)만
  ~/.venvs/whisper/bin/python longform.py <롱폼 설정.json> --force    편별 중간 영상을 다시 만듦(평소엔 설정이 같으면 다시 씀)

롱폼 설정.json (경로는 설정 파일 기준):
  out       결과 파일 이름(확장자 없이)
  out_dir   결과 폴더.  work_dir (선택) 중간 파일 폴더(기본 out_dir/_work)
  source    원본 영상(편 설정에 source 가 없을 때 쓰는 기본값)
  crop      [x, y, w, h] 쇼츠에서 쓴 클로즈업 범위(편 설정에 crop 이 없을 때) — 인물 자리를 여기서 잡는다
  title     ["첫 줄(강조색)", "둘째 줄(흰색)"] — 썸네일 제목
  yt_title, desc  (선택) 유튜브 제목·설명 첫 문단
  episodes  ["편 폴더", ...] — plan.json 이 있는 폴더. 적은 순서 그대로
  tight     (선택) 가까운 화면 범위 [x, y, w, h](원본 좌표, 16:9). 없으면 crop 에서 자동(zoom 기본 0.75 → 1.33배)
  cutin     (선택) 이어진 말 안에서 화면 크기를 바꾸는 최소 간격(원본 초, 기본 11). 0 이면 잘린 곳에서만
  card      (선택) 챕터 카드 길이(초, 기본 2.2)
  profile   (선택) {"name": "...", "meta": ["...", "..."]} — 첫 편 1~7초 이름표
  thumb     (선택) {"t": 원본 초, "crop": [x, y, w, h]} — 썸네일 장면(입 다물고 눈 뜬 곳)

편 설정 plan.json 에서 읽는 것: post_no(→ 챕터 색), title[2줄], parts, captions[{from, text}], speed, grade, (source, crop, tail)
첫 자막 윗줄이 “질문”이면 자막에서 빼서 챕터 카드에 띄운다.
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SKILL = Path(__file__).resolve().parent.parent
FONTS = SKILL.parent / "shorts-remaster" / "fonts"
F_TITLE, F_BLACK, F_BOLD = FONTS / "Cafe24Ssurround.ttf", FONTS / "Pretendard-Black.ttf", FONTS / "Pretendard-Bold.ttf"

VERSION = "2"  # 화면 구성(자막·칩·화면 크기 바꾸기)을 바꾸면 올린다 → 편별 중간 영상을 다시 만든다
W, H = 1920, 1080
BAR, WHITE, GRAY, DIM = "#0A0A0A", "#FFFFFF", "#C4C4C4", "#9A9A9A"
# 리마스터 틀의 강조색 순서(게시물 번호로 정해짐) — 챕터 색으로 그대로 쓴다
ROTATION = ["#E0A526", "#8FD3F4", "#D9825B", "#9BD8B0", "#F28B82", "#C5E063"]
FADE = 0.03
SENT_END = ("요", "다", "죠", "까", "?", "!", ".")
CAP_SIZE, CAP_CY, CAP_MAX_W, CAP_GAP = 66, 968, 1640, 84
WARN = []

flags = {a for a in sys.argv[1:] if a.startswith("--")}
args = [a for a in sys.argv[1:] if not a.startswith("--")]
if not args:
    sys.exit(__doc__)
CFG_PATH = Path(args[0]).resolve()
CFG = json.loads(CFG_PATH.read_text(encoding="utf-8"))
OUT_DIR = (CFG_PATH.parent / CFG["out_dir"]).resolve()
WORK = (CFG_PATH.parent / CFG["work_dir"]).resolve() if CFG.get("work_dir") else OUT_DIR / "_work" / CFG["out"]
WORK.mkdir(parents=True, exist_ok=True)


def run(cmd):
    subprocess.run([str(c) for c in cmd], check=True)


def probe(path, entries, stream="v:0"):
    cmd = ["ffprobe", "-v", "error"] + (["-select_streams", stream] if stream else [])
    return subprocess.run(cmd + ["-show_entries", entries, "-of", "csv=p=0", str(path)],
                          check=True, capture_output=True, text=True).stdout.strip()


def font(path, size):
    return ImageFont.truetype(str(path), size)


def has_glyph(f, ch):
    return ch.isspace() or f.getmask(ch).getbbox() is not None


def parse(text):
    out, hot = [], False
    for part in text.replace("]]", "[[").split("[["):
        if part:
            out.append((part, hot))
        hot = not hot
    return out


def plain(text):
    return text.replace("[[", "").replace("]]", "")


def runs_of(line, f, accent, fallback=None, base=WHITE):
    return [(ch, f if fallback is None or has_glyph(f, ch) else fallback, accent if hot else base)
            for text, hot in parse(line) for ch in text]


def width_of(runs):
    return sum(ff.getlength(ch) for ch, ff, _ in runs)


def draw_runs(d, x, cy, runs, stroke=0):
    for ch, ff, color in runs:
        d.text((x, cy), ch, font=ff, fill=color, anchor="lm", stroke_width=stroke, stroke_fill="#000000")
        x += ff.getlength(ch)


def fit(line, path, size, max_w, accent, fallback_path=None):
    """줄이 max_w 를 넘으면 글자 크기를 줄여서 맞춘다 → (runs, size)"""
    while True:
        r = runs_of(line, font(path, size), accent, font(fallback_path, size) if fallback_path else None)
        if width_of(r) <= max_w or size <= 40:
            return r, size
        size -= 4


# ───────────────────────── 화면 요소 ─────────────────────────
def caption(text, accent):
    """자막 이미지와 놓을 자리. 가로라서 한 줄로 잇고, 너무 길면 쇼츠의 두 줄 그대로"""
    f = font(F_BLACK, CAP_SIZE)
    one = runs_of(text.replace("\n", " "), f, accent)
    lines = [one] if width_of(one) <= CAP_MAX_W else [runs_of(l, f, accent) for l in text.split("\n")]
    for l in lines:
        if width_of(l) > CAP_MAX_W + 120:
            WARN.append(f"자막 한 줄이 깁니다({width_of(l):.0f}px): {plain(text)}")
    pad, st = 24, 7
    w = int(max(width_of(l) for l in lines)) + pad * 2
    h = CAP_GAP * len(lines) + pad
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, l in enumerate(lines):
        draw_runs(d, (w - width_of(l)) / 2, pad / 2 + CAP_GAP * (i + 0.5), l, stroke=st)
    cy = CAP_CY - (CAP_GAP * (len(lines) - 1)) / 2
    return im, (W - w) // 2, int(cy - h / 2)


def chip(k, title, accent):
    """왼쪽 위 챕터 칩: 번호(챕터 색) + 제목"""
    fn, ft = font(F_BLACK, 36), font(F_BLACK, 34)
    num, text = f"{k:02d}", plain(" ".join(title))
    wn, wt = fn.getlength(num), ft.getlength(text)
    w, h = int(28 + wn + 18 + wt + 30), 68
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=16, fill=(10, 10, 10, 224))
    d.text((28, h / 2), num, font=fn, fill=accent, anchor="lm")
    d.text((28 + wn + 18, h / 2), text, font=ft, fill=WHITE, anchor="lm")
    return im


def lower_third(profile, accent):
    """첫 편 앞부분 이름표: 챕터 색 세로 띠 + 이름 + 소개 두 줄"""
    fn, fm = font(F_BLACK, 54), font(F_BLACK, 30)
    wn = fn.getlength(profile["name"])
    wm = max(fm.getlength(t) for t in profile["meta"])
    w, h = int(26 + 12 + 24 + wn + 26 + wm + 34), 116
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=18, fill=(10, 10, 10, 224))
    d.rounded_rectangle([26, 26, 38, h - 26], radius=6, fill=accent)
    d.text((62, h / 2), profile["name"], font=fn, fill=WHITE, anchor="lm")
    for i, t in enumerate(profile["meta"]):
        d.text((62 + wn + 26, h / 2 + (i - (len(profile["meta"]) - 1) / 2) * 40), t, font=fm, fill=GRAY, anchor="lm")
    return im


def card(k, n, ep):
    """챕터 카드: 번호 / 질문 / 쇼츠 제목 2줄 (바탕은 리마스터 바 색)"""
    acc = ep["accent"]
    im = Image.new("RGB", (W, H), BAR)
    d = ImageDraw.Draw(im)
    q = ep["question"]
    y0 = 300 if q else 360
    fnum = font(F_BLACK, 46)
    num = f"{k:02d}"
    rest = f"  /  {n:02d}"
    wn, wr = fnum.getlength(num), fnum.getlength(rest)
    x = (W - wn - wr) / 2
    d.text((x, y0), num, font=fnum, fill=acc, anchor="lm")
    d.text((x + wn, y0), rest, font=fnum, fill=DIM, anchor="lm")
    d.rounded_rectangle([W / 2 - 44, y0 + 46, W / 2 + 44, y0 + 52], radius=3, fill=acc)
    y = y0 + 150
    if q:
        r, _ = fit(q, F_BOLD, 50, 1560, acc)
        r = [(ch, ff, GRAY) for ch, ff, _ in r]
        draw_runs(d, (W - width_of(r)) / 2, y, r)
        y += 150
    for line in ep["title"]:
        r, size = fit(line, F_TITLE, 104, 1640, acc, F_BOLD)
        draw_runs(d, (W - width_of(r)) / 2, y, r)
        y += 136
    return im


# ───────────────────────── 편 읽기 ─────────────────────────
def load_episodes():
    eps = []
    for e in CFG["episodes"]:
        d = (CFG_PATH.parent / e).resolve()
        text = (d / "plan.json").read_text(encoding="utf-8")
        plan = json.loads(text)
        src = (d / plan["source"]).resolve() if plan.get("source") else (CFG_PATH.parent / CFG["source"]).resolve()
        if not src.exists():
            sys.exit(f"원본이 없습니다: {src}")
        caps = [[float(c["from"]), c["text"]] for c in sorted(plan["captions"], key=lambda c: c["from"])]
        question = None
        first = caps[0][1].split("\n")
        if len(first) > 1 and first[0].startswith("“") and first[0].endswith("”"):
            question, caps[0][1] = first[0], "\n".join(first[1:])
        eps.append({"dir": d, "plan": plan, "plan_text": text, "src": src,
                    "parts": [(round(a * 30) / 30, round(b * 30) / 30) for a, b in plan["parts"]],
                    "tail": plan.get("tail", 0), "speed": plan.get("speed", 1.0), "title": plan["title"],
                    "caps": caps, "question": question, "crop": plan.get("crop") or CFG["crop"],
                    "accent": ROTATION[(plan["post_no"] - 1) % len(ROTATION)] if plan.get("post_no") else ROTATION[0]})
    return eps


def crops(ep):
    """넓은 화면(원본 전체)과 가까운 화면(인물 가운데로 확대) 범위"""
    sw, sh = (int(v) for v in probe(ep["src"], "stream=width,height").split(",")[:2])
    ww = min(sw, round(sh * 16 / 9 / 2) * 2)
    wh = round(ww * 9 / 16 / 2) * 2
    wide = [(sw - ww) // 2, (sh - wh) // 2, ww, wh]
    if CFG.get("tight"):
        return wide, list(CFG["tight"])
    z = CFG.get("zoom", 0.75)
    tw, th = round(ww * z / 2) * 2, round(wh * z / 2) * 2
    x, y, w, _ = ep["crop"]  # 쇼츠에서 잡은 화면: 가로 가운데 = 인물, 윗끝 = 머리 위 여백
    tx = max(wide[0], min(round(x + w / 2 - tw / 2), wide[0] + ww - tw))
    ty = max(wide[1], min(round(y - sh * 0.037), wide[1] + wh - th))
    return wide, [tx, ty, tw, th]


def to_out(ep, t):
    acc = 0.0
    for a, b in ep["parts"]:
        if t < a:
            return acc / ep["speed"]
        if t <= b:
            return (acc + t - a) / ep["speed"]
        acc += b - a
    return acc / ep["speed"]


def shot_plan(ep, first_shot):
    """구간마다 [(시작 원본 초, 0 넓게 | 1 가깝게), ...]. 잘린 곳에서는 반드시 화면 크기를 바꿔 점프컷을 가리고,
    길게 이어지는 말은 문장이 끝난 자막 뒤에서 cutin 초쯤마다 바꾼다"""
    cutin = CFG.get("cutin", 11)
    caps = ep["caps"]
    cands = [caps[i + 1][0] for i in range(len(caps) - 1) if plain(caps[i][1]).strip().endswith(SENT_END)]
    shot, out = first_shot, []
    for a, b in ep["parts"]:
        segs, last = [(a, shot)], a
        for c in cands if cutin else []:
            if a < c < b and c - last >= cutin and b - c >= cutin * 0.5:
                shot ^= 1
                segs.append((c, shot))
                last = c
        out.append(segs)
        shot ^= 1
    return out


# ───────────────────────── 편별 중간 영상 ─────────────────────────
ENC = ["-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p",
       "-video_track_timescale", "30000", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "256k"]


def build_episode(k, n, ep, profile, path, check_only=False):
    wide, tight = crops(ep)
    shots = shot_plan(ep, (k - 1) % 2)  # 편마다 첫 화면을 번갈아(홀수 편은 넓게, 짝수 편은 가깝게 시작)
    sp, parts, tail, acc = ep["speed"], ep["parts"], ep["tail"], ep["accent"]
    WIDE = f"crop={wide[2]}:{wide[3]}:{wide[0]}:{wide[1]},scale={W}:{H}:flags=lanczos,setsar=1"
    TIGHT = f"crop={tight[2]}:{tight[3]}:{tight[0]}:{tight[1]},scale={W}:{H}:flags=lanczos,setsar=1"
    grade = ep["plan"].get("grade") if CFG.get("grade", "plan") == "plan" else CFG.get("grade")
    total = (sum(b - a for a, b in parts) + tail) / sp
    tmp = WORK / f"ep{k:02d}"
    tmp.mkdir(exist_ok=True)
    chip(k, ep["title"], acc).save(tmp / "chip.png")
    caps = [(to_out(ep, c[0]), to_out(ep, ep["caps"][i + 1][0]) if i + 1 < len(ep["caps"]) else total, c[1])
            for i, c in enumerate(ep["caps"])]

    if check_only:  # 편 가운데쯤의 자막 하나가 뜬 장면을 넓은·가까운 화면으로 한 장씩
        i = len(caps) // 2
        src_t = ep["caps"][i][0] + 0.4
        for name, flt in (("wide", WIDE), ("tight", TIGHT)):
            raw = tmp / f"check_{name}_raw.png"
            run(["ffmpeg", "-y", "-v", "error", "-ss", f"{src_t:.3f}", "-i", ep["src"], "-frames:v", "1",
                 "-vf", flt + ("," + grade if grade else ""), raw])
            im = Image.open(raw).convert("RGBA")
            im.alpha_composite(Image.open(tmp / "chip.png"), (48, 44))
            if k == 1 and profile:
                lt = lower_third(profile, acc)
                im.alpha_composite(lt, (64, 800 - lt.height // 2))
            c, x, y = caption(caps[i][2], acc)
            im.alpha_composite(c, (x, y))
            im.convert("RGB").save(WORK / f"check_ep{k:02d}_{name}.jpg", quality=90)
            raw.unlink()
        return total

    inputs, fc = [], []
    for i, (a, b) in enumerate(parts):
        e = b + (tail if i == len(parts) - 1 else 0)
        inputs += ["-ss", f"{a:.3f}", "-t", f"{e - a:.3f}", "-i", ep["src"]]
    n_in = len(parts)
    for i, (a, b) in enumerate(parts):
        last = i == len(parts) - 1
        e = b + (tail if last else 0)
        segs = shots[i]
        if len({s for _, s in segs}) == 1:
            fc.append(f"[{i}:v]setpts=PTS-STARTPTS,{TIGHT if segs[0][1] else WIDE}[v{i}]")
        else:  # 구간 안에서 화면 크기를 바꿈: 넓은 화면 위에 가까운 화면을 정해진 시각에만 얹는다
            on = [(t - a, (segs[j + 1][0] - a) if j + 1 < len(segs) else e - a + 1) for j, (t, s) in enumerate(segs) if s]
            en = "+".join(f"between(t,{t0:.3f},{t1 - 0.001:.3f})" for t0, t1 in on)
            fc.append(f"[{i}:v]setpts=PTS-STARTPTS,split[w{i}][t{i}];[w{i}]{WIDE}[wo{i}];[t{i}]{TIGHT}[to{i}];"
                      f"[wo{i}][to{i}]overlay=enable='{en}'[v{i}]")
        fc.append(f"[{i}:a]asetpts=PTS-STARTPTS,afade=t=in:d={FADE},afade=t=out:st={e - a - FADE:.3f}:d={FADE}[a{i}]")
    fc.append("".join(f"[v{i}][a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=1:a=1[vc][ac]")
    fc.append(f"[vc]setpts=PTS/{sp},fps=30,format=yuv420p" + ("," + grade if grade else "") + "[vs]")
    fc.append(f"[ac]atempo={sp},loudnorm=I=-16:TP=-1.5:LRA=11,aformat=sample_rates=48000:channel_layouts=stereo[a]")
    inputs += ["-i", tmp / "chip.png"]
    fc.append(f"[vs][{n_in}:v]overlay=48:44[b0]")
    last, idx = "b0", n_in + 1
    if k == 1 and profile:  # 첫 편 앞부분에만 이름표(아래 왼쪽, 1~7초)
        lt = lower_third(profile, acc)
        lt.save(tmp / "tag.png")
        inputs += ["-loop", "1", "-framerate", "30", "-t", "8", "-i", tmp / "tag.png"]
        fc.append(f"[{idx}:v]format=rgba,fade=t=in:st=1:d=0.3:alpha=1,fade=t=out:st=6.7:d=0.3:alpha=1[tg]")
        fc.append(f"[{last}][tg]overlay=64:{800 - lt.height // 2}:eof_action=pass[b1]")
        last, idx = "b1", idx + 1
    for i, (t0, t1, text) in enumerate(caps):
        if t1 - t0 < 0.5:
            WARN.append(f"자막이 너무 짧게 보입니다({t1 - t0:.2f}초): {plain(text)}")
        img, x, y = caption(text, acc)
        img.save(tmp / f"cap_{i:02d}.png")
        inputs += ["-i", tmp / f"cap_{i:02d}.png"]
        fc.append(f"[{last}][{idx}:v]overlay={x}:{y}:enable='between(t,{t0:.3f},{t1 - 0.001:.3f})'[c{i}]")
        last, idx = f"c{i}", idx + 1
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(fc), "-map", f"[{last}]", "-map", "[a]",
         "-t", f"{total:.3f}", *ENC, path])
    cuts = sum(len(s) for s in shots) - 1
    print(f"  {k:02d} {plain(' '.join(ep['title']))}: {total:.1f}초, 자막 {len(caps)}개, 화면 전환 {cuts}번", flush=True)
    return total


def episode_key(k, n, ep, profile):
    wide, tight = crops(ep)
    blob = json.dumps([VERSION, k, n, ep["plan_text"], wide, tight, CFG.get("cutin", 11), CFG.get("grade"),
                       profile if k == 1 else None, str(ep["src"])], ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(blob.encode()).hexdigest()


def build_card(k, n, ep, path):
    d = CFG.get("card", 2.2)
    png = WORK / f"card_{k:02d}.png"
    card(k, n, ep).save(png)
    run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-framerate", "30", "-t", f"{d}", "-i", png,
         "-f", "lavfi", "-t", f"{d}", "-i", "anullsrc=r=48000:cl=stereo",
         "-vf", f"fade=t=in:st=0:d=0.25,fade=t=out:st={d - 0.25:.2f}:d=0.25,format=yuv420p", "-shortest", *ENC, path])


# ───────────────────────── 썸네일 ─────────────────────────
def thumbnail(eps, path):
    """1280×720: 오른쪽에 인물, 왼쪽은 어둡게 깔고 제목 2줄"""
    ep = eps[0]
    th = CFG.get("thumb", {})
    t = th.get("t", ep["parts"][0][0] + 1)
    wide, tight = crops(ep)
    cr = th.get("crop") or [max(0, tight[0] - 250), tight[1], tight[2], tight[3]]  # 인물을 오른쪽으로
    raw = WORK / "thumb_raw.png"
    grade = ep["plan"].get("grade")
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.3f}", "-i", ep["src"], "-frames:v", "1", "-vf",
         f"crop={cr[2]}:{cr[3]}:{cr[0]}:{cr[1]},scale=1280:720:flags=lanczos" + ("," + grade if grade else ""), raw])
    im = Image.open(raw).convert("RGBA")
    shade = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    px = shade.load()
    for x in range(1280):
        a = int(235 * max(0.0, min(1.0, (860 - x) / 520)))
        for y in range(720):
            px[x, y] = (10, 10, 10, a)
    im.alpha_composite(shade)
    d = ImageDraw.Draw(im)
    acc = ROTATION[0]
    y = 250
    for i, line in enumerate(CFG["title"]):
        r, size = fit(line, F_TITLE, 96 if i == 0 else 76, 700, acc, F_BOLD)
        if i == 0:
            r = [(ch, ff, acc) for ch, ff, _ in r]
        draw_runs(d, 64, y, r, stroke=4)
        y += 124
    p = CFG.get("profile")
    if p:
        f = font(F_BLACK, 34)
        d.rounded_rectangle([64, y + 10, 76, y + 54], radius=5, fill=acc)
        d.text((94, y + 32), f"{p['name']}  ·  {p['meta'][0]}", font=f, fill=GRAY, anchor="lm", stroke_width=3, stroke_fill="#000000")
    im.convert("RGB").save(path)
    raw.unlink()


def stamp(sec):
    s = int(sec)
    return f"{s // 60}:{s % 60:02d}"


# ───────────────────────── 실행 ─────────────────────────
def main():
    eps = load_episodes()
    n = len(eps)
    profile = CFG.get("profile")
    out = OUT_DIR / f"{CFG['out']}.mp4"
    thumb = OUT_DIR / f"{CFG['out']}_썸네일.png"
    print("편 순서: " + " → ".join(e["dir"].name for e in eps))
    w0, t0 = crops(eps[0])
    print(f"넓은 화면 {w0} / 가까운 화면 {t0}")

    if "--check" in flags:
        for k, ep in enumerate(eps, 1):
            card(k, n, ep).save(WORK / f"card_{k:02d}.png")
            build_episode(k, n, ep, profile, None, check_only=True)
        thumbnail(eps, WORK / "check_thumb.png")
        print(f"확인용 이미지: {WORK}")
    else:
        files, chapters, t = [], [], 0.0
        for k, ep in enumerate(eps, 1):
            cpath, epath, keyf = WORK / f"card_{k:02d}.mp4", WORK / f"ep{k:02d}.mp4", WORK / f"ep{k:02d}.key"
            build_card(k, n, ep, cpath)
            key = episode_key(k, n, ep, profile)
            if not (epath.exists() and keyf.exists() and keyf.read_text() == key) or "--force" in flags:
                build_episode(k, n, ep, profile, epath)
                keyf.write_text(key)
            else:
                print(f"  {k:02d} 그대로 씀")
            chapters.append((t, ep))
            for f in (cpath, epath):
                files.append(f)
                t += float(probe(f, "format=duration", None))
        lst = WORK / "concat.txt"
        lst.write_text("".join(f"file '{f}'\n" for f in files), encoding="utf-8")
        # 그대로 붙이지(-c copy) 않고 한 번에 다시 인코딩한다 — 카드와 편 영상의 인코딩 정보가 달라서
        # 그대로 붙이면 재생기에 따라 안 열린다(2026-11-29 첫 판이 사용자 쪽에서 재생 안 됨)
        std = ["-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
               "-color_range", "tv", "-profile:v", "high", "-c:a", "aac", "-ar", "48000", "-ac", "2",
               "-movflags", "+faststart"]
        run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-r", "30",
             "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-level", "4.1", "-b:a", "192k", *std, out])
        # 원격으로 바로 열어 볼 작은 판(1280×720)
        run(["ffmpeg", "-y", "-v", "error", "-i", out, "-vf", "scale=1280:720:flags=lanczos", "-r", "30",
             "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-level", "3.1", "-b:a", "128k", *std,
             OUT_DIR / f"{CFG['out']}_확인용720p.mp4"])
        thumbnail(eps, thumb)
        dur = float(probe(out, "format=duration", None))
        info = [f"# {CFG.get('yt_title') or ' '.join(CFG['title'])}", "", CFG.get("desc", ""), ""]
        for i, (ct, ep) in enumerate(chapters):
            label = plain(ep["question"]).strip("“”") if ep["question"] else plain(" ".join(ep["title"]))
            info.append(f"{stamp(0 if i == 0 else ct)} {label}")
        info += ["", f"길이 {stamp(dur)} · 편 {n}개 · 1920×1080"]
        (OUT_DIR / f"{CFG['out']}_업로드정보.md").write_text("\n".join(info) + "\n", encoding="utf-8")
        print(f"완성: {out}  ({stamp(dur)}, 이어 붙인 합계 {stamp(t)})")
        print("\n".join(info[4:]))
    for w in WARN:
        print("주의:", w)


main()
