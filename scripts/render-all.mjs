// data/reels.json 의 모든 편을 렌더한다.
//   npm run render-all            전체
//   npm run render-all -- 02 04   번호를 주면 그 편만
// 편마다 out/<번호>-<slug>.mp4, -cover.png(0프레임), -cta.png(480프레임). draft: true 인 편은 이름 끝에 -draft.
// 끝나면 10편 커버를 한 장에 모은 out/covers-contact-sheet.png(5×2)를 만든다.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const reels = JSON.parse(readFileSync("data/reels.json", "utf8"));
const only = process.argv.slice(2);
const todo = only.length ? reels.filter((r) => only.includes(r.no)) : reels;
if (!todo.length) {
  console.error(`해당 번호가 없습니다: ${only.join(", ")}`);
  process.exit(1);
}
for (const r of reels) {
  if (r.items.length > 8) {
    console.error(`[${r.no}-${r.slug}] 목록이 ${r.items.length}줄입니다. 7~8줄만 허용합니다.`);
    process.exit(1);
  }
}
mkdirSync("out", { recursive: true });
const base = (r) => `out/${r.no}-${r.slug}`;
const tail = (r) => (r.draft ? "-draft" : "");

// 한 번만 묶어 두고 편마다 다시 쓴다
const bundle = mkdtempSync(join(tmpdir(), "list-reel-"));
const run = (args) => execFileSync("npx", ["remotion", ...args], { stdio: "inherit" });
try {
  run(["bundle", "--out-dir", bundle]);
  for (const r of todo) {
    const id = `Reel-${r.no}-${r.slug}`;
    console.log(`\n=== ${id}${r.draft ? " (검토용 초안)" : ""}`);
    run(["render", bundle, id, `${base(r)}${tail(r)}.mp4`]);
    run(["still", bundle, id, `${base(r)}-cover${tail(r)}.png`, "--frame=0"]);
    run(["still", bundle, id, `${base(r)}-cta${tail(r)}.png`, "--frame=480"]);
  }
} finally {
  rmSync(bundle, { recursive: true, force: true });
}

// 커버 모음: 5×2, 칸 432×768
const covers = reels.map((r) => `${base(r)}-cover${tail(r)}.png`).filter((f) => existsSync(f));
if (covers.length) {
  const cols = 5;
  const scaled = covers.map((_, i) => `[${i}:v]scale=432:768[s${i}]`).join(";");
  const layout = covers.map((_, i) => `${(i % cols) * 432}_${Math.floor(i / cols) * 768}`).join("|");
  const stack = covers.length > 1 ? `;${covers.map((_, i) => `[s${i}]`).join("")}xstack=inputs=${covers.length}:layout=${layout}:fill=0x0a0b0d` : "";
  execFileSync("ffmpeg", ["-v", "error", "-y", ...covers.flatMap((f) => ["-i", f]), "-filter_complex", `${scaled}${stack}`, "-frames:v", "1", "out/covers-contact-sheet.png"]);
  console.log(`\nout/covers-contact-sheet.png (${covers.length}편)`);
}
