// 썸네일 <Still> 전부를 out/thumbs/<id>.png 로 뽑고(2MB 넘으면 JPG 품질 90), 한 장에 모은 contact-sheet.png 를 만든다.
// 사용: npm run render-thumbs            (KMO·KJMO 5종)
//       npm run render-thumbs -- A-lime  (일부만)
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";

const ALL = ["A-lime", "B-coral", "C-orange", "D-mint", "E-sky"];
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const OUT = "out/thumbs";
const LIMIT = 2 * 1024 * 1024; // 유튜브 썸네일 업로드 한도
mkdirSync(OUT, { recursive: true });

const files = [];
for (const id of ids) {
  let file = `${OUT}/${id}.png`;
  execFileSync("npx", ["remotion", "still", id, file], { stdio: "inherit" });
  if (statSync(file).size > LIMIT) {
    file = `${OUT}/${id}.jpg`;
    execFileSync("npx", ["remotion", "still", id, file, "--image-format=jpeg", "--jpeg-quality=90"], { stdio: "inherit" });
  }
  files.push(file);
  console.log(`${file}  ${(statSync(file).size / 1024).toFixed(0)}KB`);
}

// 비교용 한 장: 3칸씩, 칸 640×360
const cols = 3;
const layout = files.map((_, i) => `${(i % cols) * 640}_${Math.floor(i / cols) * 360}`).join("|");
const scaled = files.map((_, i) => `[${i}:v]scale=640:360[s${i}]`).join(";");
const filter =
  files.length > 1
    ? `${scaled};${files.map((_, i) => `[s${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=0x0a0b0d`
    : "scale=640:360";
execFileSync("ffmpeg", [
  "-v", "error", "-y",
  ...files.flatMap((f) => ["-i", f]),
  "-filter_complex", filter,
  "-frames:v", "1",
  `${OUT}/contact-sheet.png`,
]);
console.log(`${OUT}/contact-sheet.png`);
