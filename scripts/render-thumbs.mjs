// 썸네일 <Still> 한 묶음을 out/thumbs/<묶음>/<id>.png 로 뽑고(2MB 넘으면 JPG 품질 90), 한 장에 모은 contact-sheet.png 를 만든다.
// 사용: npm run render-thumbs            (kmo: KMO·KJMO 5종)
//       npm run render-thumbs -- l03     (수학 선행 7가지 5종)
// 묶음의 id 는 src/Thumbnail/variants.ts 의 것과 같게 둔다.
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";

const SETS = {
  kmo: ["A-lime", "B-coral", "C-orange", "D-mint", "E-sky"],
  l03: ["L03-A-lime", "L03-B-coral", "L03-C-orange", "L03-D-mint", "L03-E-sky"],
  l03f: ["L03-F-ssurround", "L03-F-jua", "L03-F-serif", "L03-F-gaegu"],
  l03b: ["L03-B1", "L03-B2", "L03-B3", "L03-B4"],
};
const set = process.argv[2] ?? "kmo";
const ids = SETS[set];
if (!ids) {
  console.error(`모르는 묶음: ${set} (있는 것: ${Object.keys(SETS).join(", ")})`);
  process.exit(1);
}
const OUT = `out/thumbs/${set}`;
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
const filter = `${scaled};${files.map((_, i) => `[s${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=0x0a0b0d`;
execFileSync("ffmpeg", [
  "-v", "error", "-y",
  ...files.flatMap((f) => ["-i", f]),
  "-filter_complex", filter,
  "-frames:v", "1",
  `${OUT}/contact-sheet.png`,
]);
console.log(`${OUT}/contact-sheet.png`);
