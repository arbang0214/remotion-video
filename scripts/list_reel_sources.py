#!/usr/bin/env python3
"""ListReel 영상 소스 찾기: 목록(inventory.csv)과 접촉 시트(sheets/<파일명>.jpg)를 만든다.

원본은 읽기만 한다(옮기거나 고치지 않음).

  python3 scripts/list_reel_sources.py --out sources <폴더> [<폴더> ...]

- inventory.csv: 파일명, 폴더, 길이, 해상도, 촬영일
- sheets/<파일명>.jpg: 10초 간격 프레임(키프레임 기준), 썸네일 왼쪽 위에 타임코드
"""
import argparse
import csv
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

EXTS = {".mp4", ".mov", ".m4v"}
TW, TH, COLS, STEP = 240, 135, 12, 10


def probe(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "format=duration:format_tags=creation_time:stream=width,height", "-of", "json", path],
        capture_output=True, text=True)
    j = json.loads(r.stdout or "{}")
    st = (j.get("streams") or [{}])[0]
    fm = j.get("format", {})
    return float(fm.get("duration", 0) or 0), st.get("width"), st.get("height"), fm.get("tags", {}).get("creation_time")


def shot_date(path, creation):
    m = re.match(r"(\d{4}-\d{2}-\d{2})", os.path.basename(path))
    if m:
        return m.group(1)
    m = re.match(r"(\d{2})(\d{2})(\d{2})_", os.path.basename(path))
    if m:
        return f"20{m.group(1)}-{m.group(2)}-{m.group(3)}"
    if creation:
        return creation[:10]
    return dt.date.fromtimestamp(os.path.getmtime(path)).isoformat()


def hms(sec):
    sec = int(sec)
    return f"{sec // 3600}:{sec % 3600 // 60:02d}:{sec % 60:02d}"


def sheet(path, dest):
    tmp = tempfile.mkdtemp(prefix="sheet_", dir=os.environ.get("TMPDIR_JOB"))
    try:
        subprocess.run(
            ["ffmpeg", "-v", "quiet", "-skip_frame", "nokey", "-i", path, "-an",
             "-vf", f"fps=1/{STEP},scale={TW}:{TH}", "-q:v", "4", os.path.join(tmp, "%05d.jpg")],
            check=False)
        files = sorted(os.listdir(tmp))
        if not files:
            return 0
        rows = (len(files) + COLS - 1) // COLS
        img = Image.new("RGB", (COLS * TW, rows * TH), "#111")
        d = ImageDraw.Draw(img)
        font = ImageFont.load_default(size=15)
        for i, f in enumerate(files):
            x, y = (i % COLS) * TW, (i // COLS) * TH
            img.paste(Image.open(os.path.join(tmp, f)), (x, y))
            label = hms(i * STEP)
            w = d.textlength(label, font=font)
            d.rectangle([x, y, x + w + 8, y + 19], fill="#000")
            d.text((x + 4, y + 1), label, fill="#FFE94A", font=font)
        img.save(dest, quality=80)
        return len(files)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="sources")
    ap.add_argument("--no-sheets", action="store_true")
    ap.add_argument("folders", nargs="+")
    a = ap.parse_args()
    os.makedirs(os.path.join(a.out, "sheets"), exist_ok=True)
    vids = []
    for folder in a.folders:
        for root, _, names in os.walk(folder):
            for n in sorted(names):
                if os.path.splitext(n)[1].lower() in EXTS and not n.startswith("."):
                    vids.append(os.path.join(root, n))
    rows = []
    for i, p in enumerate(vids):
        dur, w, h, ct = probe(p)
        rows.append([os.path.basename(p), os.path.dirname(p), hms(dur), f"{w}x{h}", shot_date(p, ct)])
        if not a.no_sheets:
            dest = os.path.join(a.out, "sheets", os.path.splitext(os.path.basename(p))[0] + ".jpg")
            if not os.path.exists(dest):
                n = sheet(p, dest)
                print(f"[{i + 1}/{len(vids)}] {os.path.basename(p)} {hms(dur)} frames={n}", flush=True)
    with open(os.path.join(a.out, "inventory.csv"), "w", newline="", encoding="utf-8-sig") as f:
        wr = csv.writer(f)
        wr.writerow(["파일명", "폴더", "길이", "해상도", "촬영일"])
        wr.writerows(rows)
    print(f"done: {len(rows)} videos", flush=True)


if __name__ == "__main__":
    sys.exit(main())
