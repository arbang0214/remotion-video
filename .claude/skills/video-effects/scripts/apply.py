"""효과 설정 파일(effects/<영상 이름>.json) → 효과가 얹힌 새 파일.

완성본은 건드리지 않는다. Remotion 으로 효과 층만 투명 배경으로 뽑고(EffectsOverlay), ffmpeg 로 완성본 위에 얹어
<완성본 이름>_효과.mp4 로 저장한다. 효과음(sfx)이 하나도 없으면 소리는 그대로 복사하고,
있으면 public/effects/sfx/<이름>.mp3 를 그 시각에 말소리 위로 섞는다(말소리 크기는 그대로).

사용(저장소 루트에서):
  python3 .claude/skills/video-effects/scripts/apply.py effects/<이름>.json                 전체
  python3 .claude/skills/video-effects/scripts/apply.py effects/<이름>.json --from 59 --to 92   그 구간만(미리보기용, _효과_미리보기.mp4)
  --base <폴더>      완성본·그림(public/)이 있는 저장소 루트(작업 폴더(worktree)에서 돌릴 때). 기본은 현재 폴더
  --out <파일>       결과 경로를 직접 지정
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

args = sys.argv[1:]


def opt(name, default=None):
    if name in args:
        i = args.index(name)
        v = args[i + 1]
        del args[i:i + 2]
        return v
    return default


t0, t1 = opt("--from"), opt("--to")
base = Path(opt("--base", ".")).resolve()
out = opt("--out")
if not args:
    sys.exit(__doc__)
cfg_path = Path(args[0]).resolve()
cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
video = base / cfg["video"]
if not video.exists():
    sys.exit(f"완성본이 없습니다: {video}")
fps = cfg["fps"]
partial = t0 is not None or t1 is not None
a = float(t0 or 0)
b = float(t1 or cfg["duration"])
f0, f1 = round(a * fps), min(round(b * fps), round(cfg["duration"] * fps)) - 1
out = Path(out) if out else video.with_name(video.stem + ("_효과_미리보기.mp4" if partial else "_효과.mp4"))
if out.resolve() == video.resolve():
    sys.exit("결과 파일이 완성본과 같습니다 — 덮어쓰지 않습니다")

props = dict(cfg)
props.pop("preview", None)  # 렌더할 때는 밑 영상을 깔지 않는다(투명 층만)
with tempfile.TemporaryDirectory() as tmp:
    pf = Path(tmp) / "props.json"
    pf.write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
    layer = Path(tmp) / "layer.mov"
    subprocess.run(["npx", "remotion", "render", "EffectsOverlay", str(layer), f"--props={pf}", f"--frames={f0}-{f1}",
                    "--codec=prores", "--prores-profile=4444", "--pixel-format=yuva444p10le", "--image-format=png",
                    f"--public-dir={base / 'public'}", "--log=error"], check=True)
    # 효과음: 항목의 sfx(나올 때)·markSfx(표시가 그려질 때). 없으면 소리는 손대지 않는다
    sounds = []
    for it in cfg["items"]:
        for key, at in (("sfx", it.get("sfxAt", it["at"])), ("markSfx", it.get("markAt"))):
            if it.get(key) and at is not None and a <= at < b:
                f = base / "public" / "effects" / "sfx" / f"{it[key]}.mp3"
                if not f.exists():
                    sys.exit(f"효과음 파일이 없습니다: {f}")
                sounds.append((at - a, f, it.get(key + "Volume", 0.35)))
    ins, fc, amap, acodec = [], "", ["-map", "0:a?"], "aac" if partial else "copy"
    if sounds:
        for i, (at, f, vol) in enumerate(sounds):
            ins += ["-i", str(f)]
            fc += f";[{i + 2}:a]aresample=48000,volume={vol},adelay={round(at * 1000)}:all=1[s{i}]"
        fc += ";[0:a]" + "".join(f"[s{i}]" for i in range(len(sounds))) + \
              f"amix=inputs={len(sounds) + 1}:normalize=0:duration=first,alimiter=limit=0.95[a]"
        amap, acodec = ["-map", "[a]"], "aac"
    cut = ["-ss", f"{f0 / fps:.3f}", "-t", f"{(f1 - f0 + 1) / fps:.3f}"] if partial else []
    subprocess.run(["ffmpeg", "-y", "-v", "error", *cut, "-i", str(video), "-i", str(layer), *ins,
                    "-filter_complex", "[0:v][1:v]overlay=format=auto:eof_action=pass,format=yuv420p[v]" + fc,
                    "-map", "[v]", *amap, "-r", str(fps), "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                    "-profile:v", "high", "-level", "4.1", "-color_primaries", "bt709", "-color_trc", "bt709",
                    "-colorspace", "bt709", "-color_range", "tv", "-c:a", acodec, "-b:a", "192k",
                    "-movflags", "+faststart", str(out)], check=True)
print(f"완성: {out}  (프레임 {f0}~{f1}, 효과 {len(cfg['items'])}개, 효과음 {len(sounds)}번)")
