#!/usr/bin/env python3
"""릴스 '우리 아이 여기서 틀려요' — 원본을 편별로 자르고(1단계) 시각표를 만든다.

  python3 scripts/wrong_reel.py cut [ep1 ep2 ...]     원본 자르기 + 시각표
  python3 scripts/wrong_reel.py matte [ep1 ep2 ...]   선생님 누끼(인물 분리) → public/wrong-reel/<편>/00001.png … (투명 배경)
  python3 scripts/wrong_reel.py subs [ep1 ep2 ...]    풀이 줄(손글씨 모션 자막) 얹기 → out/wrong-reel/<편>.mp4
                                                      (먼저 바탕 영상 out/wrong-reel/<편>-base.mp4 를 Remotion 으로 렌더)

data/wrong-reel.json 의 segments(원본 초)를 이어 붙여 public/wrong-reel/<편>.mp4 (752x720, 말 구간만 speed 배속)
를 만들고, 결과 영상 기준 시각표를 src/WrongReel/timing.json 에 쓴다.
segments:
  ["part", a, b]   원본 a~b 초 (speed 배속, 소리 포함)
  ["hold"]         바로 앞 구간의 마지막 장면을 hold 초 동안 멈춤(소리 없음) → marks.hold
  ["hold", a, b]   멈추는 대신 원본 a~b 초를 소리 없이 그대로 보여 줌 → marks.hold
  ["tail", a, n]   끝 카드용 여운: 원본 a 부터 n 초는 그대로(소리 끔), 모자란 만큼은 마지막 장면으로 멈춤 → marks.cards
hold 바로 다음 part 의 시작은 marks.ending.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "data/wrong-reel.json").read_text())
FPS = CFG["fps"]
SPEED = CFG["speed"]
W, H = 940, 900


def plan(ep):
    """구간마다 결과 프레임 수를 정하고, 원본 초 → 결과 초 변환표를 만든다."""
    segs, n0 = [], 0
    marks = {}
    prev = None
    for s in ep["segments"]:
        kind = s[0]
        if kind == "part":
            a, b = s[1], s[2]
            n = round((b - a) / SPEED * FPS)
            if prev == "hold":
                marks["ending"] = n0 / FPS
            segs.append({"kind": kind, "a": a, "b": b, "n": n, "n0": n0})
        elif kind == "hold":
            marks["hold"] = n0 / FPS
            if len(s) == 3:  # ["hold", a, b]: 멈춘 장면 대신 원본 a~b 를 소리 없이 그대로(멈춘 장면이 눈 감은 순간일 때)
                n = round((s[2] - s[1]) * FPS)
                segs.append({"kind": "live", "a": s[1], "live": s[2] - s[1], "n": n, "n0": n0})
            else:
                n = round(CFG["hold"] * FPS)
                segs.append({"kind": kind, "at": segs[-1]["b"], "n": n, "n0": n0})
        elif kind == "tail":
            n = round(sum(CFG["cards"]) * FPS)
            marks["cards"] = n0 / FPS
            segs.append({"kind": kind, "a": s[1], "live": s[2], "n": n, "n0": n0})
        n0 += n
        prev = kind
    for name, t in ep["marks"].items():
        out = None
        for g in segs:
            if g["kind"] != "part":
                continue
            if t < g["a"]:  # 잘려 나간 자리의 시각이면 다음 구간 시작으로
                out = g["n0"] / FPS
                break
            if t <= g["b"]:
                out = g["n0"] / FPS + (t - g["a"]) / SPEED
                break
        if out is None:
            raise SystemExit(f"marks.{name}={t} 가 어느 구간에도 없습니다")
        marks[name] = round(out, 3)
    return segs, n0, {k: round(v, 3) for k, v in marks.items()}


# 화면 배치(px, 1080x1920). Remotion(src/WrongReel)과 모션 자막 파일이 같이 쓴다.
# 문제 글은 첫 컷에 크게 나왔다가 판정부터 맨 위 2줄로 작아지고, 그 아래 판정 줄, 그 아래(SOL_TOP)에 풀이 줄이 쌓인다.
LEFT, SOL_TOP = 64, 566
S_PITCH, S_SIZE = 100, 84
THICK = 0.016  # 손글씨가 얇아 보여서 같은 색 테두리로 굵게(글자 크기 배수)


def layout(ep):
    # 시험지 아이콘 줄이 맨 위에 붙는 편은 그만큼 아래에서 시작
    # 편마다 "sol": {top, pitch, size} 로 풀이 줄 자리·크기를 정한다(없으면 기본값)
    sol = ep.get("sol", {})
    return {"left": LEFT, "solTop": sol.get("top", SOL_TOP + (70 if ep.get("sheets") else 0)),
            "solPitch": sol.get("pitch", S_PITCH), "solSize": sol.get("size", S_SIZE)}


TOOL = Path("/Users/kk/dev/remotion-video/source/caption_motion/caption-motion-seqc")
HAND = "학교안심 은하수"
DIM = "#6F6F6F"


def subs(name, ep, marks):
    """풀이 줄을 모션 자막 도구(caption-motion-seqc) 자막 파일로 내보내고 바탕 영상 위에 얹는다.
    줄마다: 등장(33 닦아내기, 진하게) → 다음 줄이 나오면 흐리게 → 마지막 줄이 나오면 다시 진하게 → 엔딩에서 사라짐."""
    lay = layout(ep)
    suf = os.environ.get("WRONG_SUFFIX", "")  # 유튜브용은 WRONG_SUFFIX=-yt (바탕 <편>-yt-base.mp4 → <편>-yt.mp4)
    base = ROOT / "out/wrong-reel" / f"{name}{suf}-base.mp4"
    ts = [marks[f"s{i + 1}"] for i in range(len(ep["solution"]))]
    last, end = ts[-1], marks["ending"]
    lines = []
    for i, text in enumerate(ep["solution"]):
        if re.search(r"\d+/\d+", text):  # 분수가 든 줄은 바탕 영상(Remotion)이 세로 분수로 그린다
            continue
        cy = lay["solTop"] + lay["solPitch"] * (i + 0.5)
        plain = text.replace("*", "").replace("~", "")

        # 도구가 한글 없이 영문자가 든 줄(147cm)을 1.19배(은하수 szEn) 키우므로 미리 줄여 둔다
        en_only = re.search(r"[A-Za-z]", plain) and not re.search(r"[가-힣]", plain)
        size = round(lay["solSize"] / 1.19, 1) if en_only else lay["solSize"]

        def row(t0, t1, txt, fx, color="#FFFFFF"):
            if t1 - t0 < 0.05:
                return
            lines.append({"t0": round(t0, 3), "t1": round(t1, 3), "cy": cy, "cx": 540,
                          "rows": [{"text": txt, "x": LEFT, "fx": fx, "font": HAND, "size": size, "color": color,
                                    "look": {"ring": [{"c": "currentColor", "w": THICK}]}}]})

        if i == len(ts) - 1:
            row(ts[i], end, text, "33")
        else:
            row(ts[i], ts[i + 1], text, "33")
            row(ts[i + 1], last, plain, "cut", DIM)
            row(last, end, text, "cut")
    doc = {"video": str(base), "size": "9:16", "safe": False, "autoSpeed": False, "showFx": False,
           "style": {"font": HAND, "weight": 400, "size": lay["solSize"], "color": "#FFFFFF", "accent": ep.get("accent", CFG["accent"]),
                     "neg": CFG["wrong"], "shadow": "none"},
           "lines": lines}
    j = TOOL / "my" / f"wrong_{name}{suf}.json"
    j.write_text(json.dumps(doc, ensure_ascii=False, indent=1))
    subprocess.run(["node", "scripts/subs.cjs", f"my/wrong_{name}{suf}.json"], cwd=TOOL, check=True)
    out = ROOT / "out/wrong-reel" / f"{name}{suf}.mp4"
    subprocess.run(["cp", str(TOOL / "out" / f"wrong_{name}{suf}.mp4"), str(out)], check=True)
    print(f"{name}{suf}: {out.relative_to(ROOT)}")


def matte(name):
    """자른 영상의 프레임마다 사람만 남긴 투명 PNG 를 만든다(scripts/person_mask.swift, macOS Vision)."""
    import os
    import shutil
    import tempfile
    tmp = Path(os.environ.get("CLAUDE_JOB_DIR", tempfile.gettempdir())) / "tmp" / f"matte_{name}"
    shutil.rmtree(tmp, ignore_errors=True)
    (tmp / "f").mkdir(parents=True)
    tool = tmp.parent / "person_mask"
    if not tool.exists():
        subprocess.run(["swiftc", "-O", str(ROOT / "scripts/person_mask.swift"), "-o", str(tool)], check=True)
    src = ROOT / "public/wrong-reel" / f"{name}.mp4"
    q = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]
    subprocess.run(q + ["-i", str(src), "-start_number", "1", str(tmp / "f/%05d.png")], check=True)
    subprocess.run([str(tool), str(tmp / "f"), str(tmp / "m")], check=True)
    out = ROOT / "public/wrong-reel" / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    # 얼굴 톤 보정(grade: 조금 밝게·덜 붉게·피부결 정돈)을 입히고, 가장자리에 밝은 벽 색이 남지 않게 마스크를 한 겹 깎고 살짝 흐린다
    subprocess.run(q + ["-start_number", "1", "-i", str(tmp / "f/%05d.png"), "-start_number", "1", "-i", str(tmp / "m/%05d.png"),
                        "-filter_complex", f"[0:v]{CFG.get('grade') or 'null'}[c];[1:v]format=gray,erosion,gblur=sigma=1.2[m];[c][m]alphamerge",
                        "-start_number", "1", str(out / "%05d.png")], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"{name}: {out.relative_to(ROOT)}/ {len(list(out.glob('*.png')))}장")


def cut(name, ep, segs, total):
    out = ROOT / "public/wrong-reel" / f"{name}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    fc, vs, as_ = [], [], []
    vfmt = f"fps={FPS},scale={W}:{H},setsar=1,format=yuv420p"
    afmt = "aformat=sample_rates=48000:channel_layouts=stereo"
    for i, g in enumerate(segs):
        d = g["n"] / FPS
        if g["kind"] == "part":
            fc.append(f"[0:v]trim={g['a']}:{g['b']},setpts=(PTS-STARTPTS)/{SPEED},{vfmt},tpad=stop_mode=clone:stop_duration=1,trim=end_frame={g['n']},setpts=PTS-STARTPTS[v{i}]")
            fo = max(d - 0.03, 0)
            fc.append(f"[0:a]atrim={g['a']}:{g['b']},asetpts=PTS-STARTPTS,atempo={SPEED},{afmt},afade=t=in:d=0.02,afade=t=out:st={fo:.3f}:d=0.03,apad,atrim=duration={d:.5f},asetpts=PTS-STARTPTS[a{i}]")
        else:
            if g["kind"] == "hold":
                a, b = g["at"] - 0.2, g["at"]
                # 마지막 한 장만 남겨 반복
                fc.append(f"[0:v]trim={a}:{b},setpts=PTS-STARTPTS,{vfmt},reverse,trim=end_frame=1,loop=loop={g['n']}:size=1:start=0,setpts=N/{FPS}/TB,trim=end_frame={g['n']}[v{i}]")
            else:
                a, b = g["a"], g["a"] + g["live"]
                fc.append(f"[0:v]trim={a}:{b},setpts=PTS-STARTPTS,{vfmt},tpad=stop_mode=clone:stop_duration={d:.3f},trim=end_frame={g['n']},setpts=PTS-STARTPTS[v{i}]")
            fc.append(f"anullsrc=r=48000:cl=stereo,atrim=duration={d:.5f}[a{i}]")
        vs.append(f"[v{i}]")
        as_.append(f"[a{i}]")
    n = len(segs)
    fc.append(f"{''.join(vs)}concat=n={n}:v=1:a=0[v]")
    fc.append(f"{''.join(as_)}concat=n={n}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]")
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", CFG["src"], "-filter_complex", ";".join(fc),
           "-map", "[v]", "-map", "[a]", "-r", str(FPS), "-c:v", "libx264", "-crf", "15", "-preset", "medium",
           "-c:a", "aac", "-b:a", "192k", "-t", f"{total / FPS:.5f}", str(out)]
    subprocess.run(cmd, check=True)
    print(f"{name}: {out.relative_to(ROOT)}  {total / FPS:.2f}초")


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("cut", "matte", "subs"):
        raise SystemExit(__doc__)
    only = sys.argv[2:]
    tfile = ROOT / "src/WrongReel/timing.json"
    timing = json.loads(tfile.read_text()) if tfile.exists() else {}
    for name, ep in CFG["episodes"].items():  # 배치 값은 언제나 최신으로
        if name in timing:
            timing[name]["layout"] = layout(ep)
    if timing:
        tfile.write_text(json.dumps(timing, ensure_ascii=False, indent=2) + "\n")
    if sys.argv[1] == "matte":
        for name in CFG["episodes"]:
            if not only or name in only:
                matte(name)
        return
    if sys.argv[1] == "subs":
        for name, ep in CFG["episodes"].items():
            if not only or name in only:
                subs(name, ep, timing[name]["marks"])
        return
    for name, ep in CFG["episodes"].items():
        if only and name not in only:
            continue
        segs, total, marks = plan(ep)
        cut(name, ep, segs, total)
        timing[name] = {"frames": total, "duration": round(total / FPS, 3), "marks": marks, "layout": layout(ep)}
    tfile.parent.mkdir(parents=True, exist_ok=True)
    tfile.write_text(json.dumps(timing, ensure_ascii=False, indent=2) + "\n")
    print(f"시각표: {tfile.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
