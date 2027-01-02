"""쇼츠 리마스터: 썸네일 틀(위 제목 바 / 가운데 영상 / 아래 자막 바)로 썸네일 + 쇼츠 영상을 만든다.

사용:
  python3 build.py <episode.json>               썸네일 + 영상
  python3 build.py <episode.json> --thumb-only  썸네일만(티저 후보 비교할 때)

episode.json 의 텍스트에서 [[ ]] 로 감싼 부분이 강조색. 결과는 episode.json 옆 out/ 폴더.
"""
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

EP_PATH = Path(sys.argv[1]).resolve()
THUMB_ONLY = "--thumb-only" in sys.argv
EP = json.loads(EP_PATH.read_text(encoding="utf-8"))
SRC = (EP_PATH.parent / EP["source"]).resolve()
OUT = EP_PATH.parent / "out"
FONTS = Path(__file__).resolve().parent.parent / "fonts"

# ── 규격 (사용자 시안 확정값 — 임의로 바꾸지 말 것) ──
W, H = 1080, 1920
# 배치 2 (2027-01-02 사용자 확정, episode.json 에 "layout": 2 — 새 편부터): 인스타 릴스·유튜브 쇼츠 화면 아래쪽(계정·본문 표시)에
# 프로필과 자막 둘째 줄이 가려져서, 영상 칸을 1080×900 으로 줄여 자막을 위로 올리고 아래 프로필은 없앤다.
# 프로필은 영상 칸 오른쪽 위 워터마크(WM_*)로. "layout" 이 없으면 예전 배치 그대로(이미 올린 편을 다시 뽑아도 같게).
LAYOUT = EP.get("layout", 1)
TOP_H, VIDEO_H = 480, (900 if LAYOUT == 2 else 1000)   # 위 제목 바 / 가운데 영상, 아래 자막 바 = 나머지(440 / 배치 2 는 540)
BOTTOM_Y = TOP_H + VIDEO_H
BAR, WHITE, META_GRAY = "#0A0A0A", "#FFFFFF", "#9A9A9A"
FONT_TITLE = FONTS / "Cafe24Ssurround.ttf"   # 제목 2줄 전용
FONT_NAME = FONTS / "Pretendard-Black.ttf"   # 이름 줄, 자막, 티저 대사
FONT_META = FONTS / "Pretendard-Bold.ttf"    # 자격 줄, 제목 폴백
SIZE_TITLE, SIZE_NAME, SIZE_META = EP.get("title_size", 100), 58, 40   # 제목이 길어 폭을 넘는 편만 episode.json "title_size" 로 줄인다(예: 88) / 프로필 이름·소개(2026-11-13 46·32 → 58·40, 잘 보이게)
PROFILE_META_COLOR, SMALL_COLOR = "#C4C4C4", "#B4B4B4"
NAME = "이강준T"
META = ["카이스트 학사/석사/박사", "대치동캐슬 초등, 중등 수학"]   # 2026-11-13 사용자 변경(예전: "이강준 · 카박준쌤" / "KAIST 박사 · 대치동캐슬 초등수학" 가운데 두 줄)
TITLE_Y = (290, 410)                    # 제목 두 줄 세로 중심
PROFILE_CY, PROFILE_LINE_GAP, PROFILE_GAP = BOTTOM_Y + 120, 54, 36  # 프로필: 왼쪽 이름 | 오른쪽 소개 두 줄, 묶음 세로 중심. 영상에서는 자막이 없는 구간에만 보인다
MAX_LINE_W = W - 120                    # 한 줄 최대 폭(양옆 여백 60)

# 강조색 로테이션: N번째 게시물 = ROTATION[(N-1) % 6]. 순서를 바꾸지 말 것
ROTATION = [("머스타드", "#E0A526"), ("아이스블루", "#8FD3F4"), ("테라코타", "#D9825B"),
            ("민트", "#9BD8B0"), ("코랄", "#F28B82"), ("라임", "#C5E063")]

# 자막(아래 바) / 티저 대사(썸네일 영상 영역 안)
SIZE_CAP, CAP_LINE_GAP, CAP_TOP = 58, 78, BOTTOM_Y + (60 if LAYOUT == 2 else 70)

# 워터마크(배치 2): 영상 칸 오른쪽 위, 두 줄 오른쪽 정렬. 굵게 + 중간 회색(사용자 선택 "나" — 흰 배경 촬영이 기본, 진한 회색은 "너무 진하다").
# 어두운 배경 영상은 episode.json 의 "watermark_color" 로 바꾼다(예: "#FFFFFF").
# 크기: 처음 40·27 은 폰에서 "너무 크다" → 27·20 (2027-01-02 사용자 지정: 윗줄을 예전 아랫줄 크기로, 아랫줄은 더 작게)
WM_LINES = [("이강준쌤의 다정한 수학", 27), ("KAIST 박사 / 대치동캐슬", 20)]
WM_COLOR, WM_TOP, WM_RIGHT, WM_GAP = EP.get("watermark_color", "#6E6E6E"), 24, 28, 7
# 배치 2 의 썸네일은 예전 틀 그대로(2027-01-02 사용자: "썸네일은 이전 템플릿이 더 좋았어") — 영상 칸 1080×1000, 워터마크 없음,
# 아래 바 프로필 자리에 새 문구 두 줄(가운데 정렬). 썸네일에는 플랫폼 화면 글씨가 안 덮이므로 아래 바를 써도 된다.
THUMB_VIDEO_H = 1000
THUMB_PROFILE = [("이강준쌤의 다정한 수학", FONT_NAME, 58, WHITE), ("KAIST 박사 / 대치동캐슬", FONT_NAME, 40, PROFILE_META_COLOR)]
THUMB_PROFILE_CY, THUMB_PROFILE_GAP = TOP_H + THUMB_VIDEO_H + 120, 68   # 두 줄 묶음의 세로 중심 / 줄 간격
TEASER_SIZE, TEASER_STROKE = 76, 6

# 배지(선택): episode.json 에 "badge" 가 있을 때만. 실시간 수업 시리즈(9번째 편~)의 "● 실제 수업 영상" 표시.
# 제목 위 가운데 진회색 알약 + 빨간 점. 썸네일·영상 모두에 들어간다
BADGE_CY, BADGE_H, BADGE_PADX, BADGE_SIZE = 170, 64, 28, 40
BADGE_FILL, BADGE_DOT, BADGE_DOT_D, BADGE_DOT_GAP = "#2A2A2A", "#E5484D", 18, 12

# 썸네일 선생님 화면(선택): teaser 항목에 "pip" 가 있을 때만. 영상 칸 오른쪽 위, 흰 테두리.
# 실시간 수업 시리즈에서 썸네일 장면에 선생님이 안 나올 때 쓴다(영상 속 작은 화면 440px 보다 조금 크게)
PIP_W, PIP_BORDER, PIP_MARGIN = 520, 4, 16

# 작은 프로필(선택): episode.json 에 "profile_small": true 일 때 영상 내내 자막 아래에 작게 깔린다(2026-11-13 사용자 요청, 22번째 편~).
# 자막 없는 구간은 원래 큰 프로필이 덮는다. 휴대폰 쇼츠·릴스 화면에서는 아래쪽 제목·채널 표시에 일부 가려질 수 있다
# 배치: 왼쪽 이름 한 줄 | 오른쪽 소개 두 줄, 묶음 전체를 가운데 정렬(2026-11-13 사용자 지정)
SMALL_NAME_SIZE, SMALL_META_SIZE, SMALL_CY, SMALL_LINE_GAP, SMALL_GAP = 38, 28, BOTTOM_Y + 305, 36, 24

ACCENT_NAME, ACCENT = ROTATION[(EP["post_no"] - 1) % len(ROTATION)]
WARNINGS = []


def font(path, size):
    return ImageFont.truetype(str(path), size)


def has_glyph(f, ch):
    return ch.isspace() or f.getmask(ch).getbbox() is not None


def parse(text):
    """'a [[b]] c' → [('a ', False), ('b', True), (' c', False)]"""
    out, hot = [], False
    for part in text.replace("]]", "[[").split("[["):
        if part:
            out.append((part, hot))
        hot = not hot
    return out


def draw_rich_line(d, cy, line, f, fallback=None, base=WHITE, stroke=0):
    """가운데 정렬 한 줄. [[ ]] 부분은 강조색. fallback 이 있으면 f 에 없는 글자만 fallback 으로. stroke = 검정 외곽선 두께"""
    runs = []
    for text, hot in parse(line):
        for ch in text:
            runs.append((ch, f if fallback is None or has_glyph(f, ch) else fallback, ACCENT if hot else base))
    width = sum(ff.getlength(ch) for ch, ff, _ in runs)
    if width > MAX_LINE_W:
        WARNINGS.append(f"한 줄이 너무 깁니다({width:.0f}px > {MAX_LINE_W}px): {line}")
    x = (W - width) / 2
    for ch, ff, color in runs:
        d.text((x, cy), ch, font=ff, fill=color, anchor="lm", stroke_width=stroke, stroke_fill="#000000")
        x += ff.getlength(ch)


def draw_badge(d, text):
    f = font(FONT_NAME, BADGE_SIZE)
    w = BADGE_DOT_D + BADGE_DOT_GAP + f.getlength(text) + 2 * BADGE_PADX
    x0, y0 = (W - w) / 2, BADGE_CY - BADGE_H / 2
    d.rounded_rectangle([x0, y0, x0 + w, y0 + BADGE_H], radius=BADGE_H / 2, fill=BADGE_FILL)
    x = x0 + BADGE_PADX
    d.ellipse([x, BADGE_CY - BADGE_DOT_D / 2, x + BADGE_DOT_D, BADGE_CY + BADGE_DOT_D / 2], fill=BADGE_DOT)
    d.text((x + BADGE_DOT_D + BADGE_DOT_GAP, BADGE_CY), text, font=f, fill=WHITE, anchor="lm")


def draw_side_profile(d, cy, name_size, meta_size, line_gap, gap, name_color, meta_color=None):
    """왼쪽 이름 한 줄 | 오른쪽 소개 두 줄. 묶음 전체를 가로 가운데 정렬. 소개도 굵은 글꼴(2026-11-13 잘 보이게)"""
    fn, fm = font(FONT_NAME, name_size), font(FONT_NAME, meta_size)
    META_GRAY_ = meta_color or META_GRAY
    wn = fn.getlength(NAME)
    x0 = (W - (wn + gap + max(fm.getlength(t) for t in META))) / 2
    d.text((x0, cy), NAME, font=fn, fill=name_color, anchor="lm")
    for k, t in enumerate(META):
        d.text((x0 + wn + gap, cy + (k - (len(META) - 1) / 2) * line_gap), t, font=fm, fill=META_GRAY_, anchor="lm")


def draw_watermark(d):
    y = TOP_H + WM_TOP
    for text, size in WM_LINES:
        f = font(FONT_META, size)
        d.text((W - WM_RIGHT - f.getlength(text), y), text, font=f, fill=WM_COLOR)
        y += size + WM_GAP


def frame_layer(profile=True):
    """영상 위에 얹는 틀(가운데는 투명)"""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, TOP_H - 1], fill=BAR)
    d.rectangle([0, BOTTOM_Y, W, H], fill=BAR)
    tf, tfb = font(FONT_TITLE, SIZE_TITLE), font(FONT_META, SIZE_TITLE)
    for cy, line in zip(TITLE_Y, EP["title"]):
        draw_rich_line(d, cy, line, tf, fallback=tfb)
    if EP.get("badge"):
        draw_badge(d, EP["badge"])
    if LAYOUT == 2:  # 영상: 아래 프로필 없음 — 워터마크만 (썸네일은 thumb_layer_v2)
        draw_watermark(d)
        return img
    if not profile and EP.get("profile_small"):
        draw_side_profile(d, SMALL_CY, SMALL_NAME_SIZE, SMALL_META_SIZE, SMALL_LINE_GAP, SMALL_GAP, SMALL_COLOR, SMALL_COLOR)
    if profile:
        draw_side_profile(d, PROFILE_CY, SIZE_NAME, SIZE_META, PROFILE_LINE_GAP, PROFILE_GAP, WHITE, PROFILE_META_COLOR)
    return img


def thumb_layer_v2():
    """배치 2 의 썸네일 틀: 예전 규격(영상 480~1480) + 아래 바에 새 프로필 문구"""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, TOP_H - 1], fill=BAR)
    d.rectangle([0, TOP_H + THUMB_VIDEO_H, W, H], fill=BAR)
    tf, tfb = font(FONT_TITLE, SIZE_TITLE), font(FONT_META, SIZE_TITLE)
    for cy, line in zip(TITLE_Y, EP["title"]):
        draw_rich_line(d, cy, line, tf, fallback=tfb)
    if EP.get("badge"):
        draw_badge(d, EP["badge"])
    for k, (text, path, size, color) in enumerate(THUMB_PROFILE):
        draw_rich_line(d, THUMB_PROFILE_CY + (k - (len(THUMB_PROFILE) - 1) / 2) * THUMB_PROFILE_GAP, text, font(path, size), base=color)
    return img


def caption_layer(text):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    f = font(FONT_NAME, SIZE_CAP)
    for i, line in enumerate(text.split("\n")):
        draw_rich_line(d, CAP_TOP + i * CAP_LINE_GAP, line, f)
    return img


def video_filter(thumb=False):
    c = EP["crop"]
    if thumb and LAYOUT == 2:  # 썸네일 칸(1080×1000)에 맞게 같은 높이·가운데에서 좌우만 좁혀 자른다
        w = round(c["h"] * W / THUMB_VIDEO_H / 2) * 2
        return f"crop={w}:{c['h']}:{c['x'] + (c['w'] - w) // 2}:{c['y']},scale={W}:{THUMB_VIDEO_H}:flags=lanczos"
    return f"crop={c['w']}:{c['h']}:{c['x']}:{c['y']},scale={W}:{VIDEO_H}:flags=lanczos"


def grab(t, path):
    # 썸네일 프레임은 반드시 이 방식(-ss 를 -i 앞에)으로 뽑는다. fps 필터 격자와는 프레임이 어긋날 수 있다
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", str(SRC), "-frames:v", "1", "-vf", video_filter(thumb=True), str(path)], check=True)


def paste_pip(cover, pip, path):
    """pip = {"source": 원본 경로(episode.json 기준), "time": 초, "crop": {x,y,w,h}, "w": 폭(생략 시 PIP_W)}"""
    c = pip["crop"]
    w = pip.get("w", PIP_W)
    h = round(w * c["h"] / c["w"])
    src = (EP_PATH.parent / pip["source"]).resolve()
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", str(pip["time"]), "-i", str(src), "-frames:v", "1",
                    "-vf", f"crop={c['w']}:{c['h']}:{c['x']}:{c['y']},scale={w}:{h}:flags=lanczos", str(path)], check=True)
    x, y = W - PIP_MARGIN - w, TOP_H + PIP_MARGIN
    ImageDraw.Draw(cover).rectangle([x - PIP_BORDER, y - PIP_BORDER, x + w + PIP_BORDER - 1, y + h + PIP_BORDER - 1], fill=WHITE)
    cover.paste(Image.open(path), (x, y))


def build_thumbnails(tmp):
    """티저형 썸네일: 하이라이트 순간 캡처 + 그 순간의 대사 한 줄을 영상 영역 아래쪽에. 후보가 여럿이면 teaser_k.png 로 모두 뽑는다"""
    layer = thumb_layer_v2() if LAYOUT == 2 else frame_layer(profile=True)
    vh = THUMB_VIDEO_H if LAYOUT == 2 else VIDEO_H
    teasers = EP["teaser"]
    for k, tz in enumerate(teasers):
        if "\n" in tz["text"]:
            WARNINGS.append(f"티저 대사는 한 줄로 짧게: {tz['text']!r}")
        if tz.get("still"):  # 미리 합성해 둔 영상 칸 이미지(1080×1000 — 배치 2 도 썸네일은 1080×1000, episode.json 기준 경로) — time 대신
            cap = (EP_PATH.parent / tz["still"]).resolve()
        else:
            cap = tmp / f"teaser_frame_{k}.png"
            grab(tz["time"], cap)
        cover = Image.new("RGB", (W, H), BAR)
        cover.paste(Image.open(cap), (0, TOP_H))
        if tz.get("pip"):
            paste_pip(cover, tz["pip"], tmp / f"teaser_pip_{k}.png")
        cover.paste(layer, (0, 0), layer)
        d = ImageDraw.Draw(cover)
        size = tz.get("size", TEASER_SIZE)
        lines = tz["text"].split("\n")
        gap = size * 1.3
        cy0 = TOP_H + vh * tz.get("y", 0.8) - gap * (len(lines) - 1) / 2
        for i, line in enumerate(lines):
            draw_rich_line(d, cy0 + i * gap, line, font(FONT_NAME, size), stroke=TEASER_STROKE)
        name = "thumbnail.png" if len(teasers) == 1 else f"teaser_{k}.png"
        cover.save(OUT / name)
        print("썸네일:", OUT / name)


def build_video(tmp):
    """틀 + 자막을 PNG 로 만들고 ffmpeg 로 합성. 프로필은 자막이 없는 구간에만(자막 자리와 겹치고 어차피 유튜브 UI에 가려짐)"""
    frame_layer(profile=False).save(tmp / "frame.png")
    frame_layer(profile=True).save(tmp / "frame_profile.png")
    inputs = ["-i", str(SRC), "-i", str(tmp / "frame.png"), "-i", str(tmp / "frame_profile.png")]
    any_cap = "+".join(f"between(t,{c['from']},{c['to'] - 0.001})" for c in EP["captions"]) or "0"
    graph = [f"color=c={BAR}:s={W}x{H}:r=30[bg]", f"[0:v]{video_filter()},setsar=1[v]",
             f"[bg][v]overlay=0:{TOP_H}:shortest=1[a0]", "[a0][1:v]overlay=0:0[a1]",
             f"[a1][2:v]overlay=0:0:enable='not({any_cap})'[b0]"]
    last = "b0"
    for i, c in enumerate(EP["captions"]):
        p = tmp / f"cap_{i:02d}.png"
        caption_layer(c["text"]).save(p)
        inputs += ["-i", str(p)]
        graph.append(f"[{last}][{i + 3}:v]overlay=0:0:enable='between(t,{c['from']},{c['to'] - 0.001})'[c{i}]")
        last = f"c{i}"
    out_mp4 = OUT / "short.mp4"
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(graph), "-map", f"[{last}]", "-map", "0:a?",
           "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-r", "30",
           "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out_mp4)]
    subprocess.run(cmd, check=True)
    print("영상:", out_mp4)


def main():
    tmp = OUT / "layers"
    tmp.mkdir(parents=True, exist_ok=True)
    print(f"{EP['post_no']}번째 게시물 → 강조색 {ACCENT_NAME} {ACCENT}")
    build_thumbnails(tmp)
    if not THUMB_ONLY:
        build_video(tmp)
    for w in dict.fromkeys(WARNINGS):
        print("[경고]", w)


main()
