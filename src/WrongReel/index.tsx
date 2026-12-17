// 릴스 "우리 아이 여기서 틀려요" — 바탕 영상.
// 여기서 그리는 것: 검정 배경, 상단 띠, 좌측 하단 선생님 영상, 문제 줄, 판정(취소선 → 맞는 값), 시험지 아이콘, 엔딩 질문, 끝 카드.
// 풀이 줄(손글씨 모션 자막)은 이 영상 위에 scripts/wrong_reel.py subs 가 얹는다(자리는 timing.json 의 layout.solTop).
import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, Easing, Img, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, Sequence, spring } from "remotion";
import config from "../../data/wrong-reel.json";
import timingJson from "./timing.json";

export const WRONG_REEL_FPS = config.fps;
export type WrongReelId = keyof typeof config.episodes;
export const WRONG_REEL_IDS = Object.keys(config.episodes) as WrongReelId[];

type Marks = Record<string, number>;
type Layout = { left: number; solTop: number; solPitch: number; solSize: number };
type Timing = { frames: number; duration: number; marks: Marks; layout: Layout };
type Sheet = { n: number; label: string; name: string };
type Episode = {
  accent?: string;
  problem: string[];
  /** 판정부터 맨 위에 작게 붙는 2줄짜리 문제 글 */
  problemSmall?: string[];
  verdict: { wrong: string; right: string | null; scale?: number };
  solution: string[];
  ending: string[];
  sheets?: Sheet[];
  /** 풀이 줄 안의 틀린 값(~1.5~)에 긋는 취소선. 자리는 모션 자막을 얹은 결과에서 잰 값(px) */
  money?: { unit: number; start: number; add: number; remove: number; addAt: string; removeAt: string };
  figure?: { base: number; wrong: number; right: number };
  solStrike?: { x0: number; x1: number; y: number; at: string; delay: number };
};
const TIMING = timingJson as unknown as Record<string, Timing>;
const EPISODES = config.episodes as unknown as Record<string, Episode>;

export const wrongReelFrames = (id: WrongReelId) => TIMING[id].frames;

const FONT = "Pretendard";
const BG = "#0A0A0A";
// 강조색은 편마다 다르다(편 설정의 accent, 없으면 공통값) → 맨 바깥에서 --accent 로 내려 준다
const ACCENT = "var(--accent)";
const WRONG = config.wrong;
const FPS = config.fps;
// 선생님 누끼 자리: 왼쪽 아래. 얼굴(대략 y 1180~1500)이 릴스 계정명·캡션(y 1545 아래)에 가리지 않는 높이
const CAM = { x: 90, y: 1150, w: 700, h: 670 };
// 테이프 양 끝을 찢은 듯한 톱니 모양
const TAPE_EDGE = (() => {
  const n = 5;
  const left = Array.from({ length: n * 2 + 1 }, (_, i) => `${i % 2 ? 14 : 0}px ${100 - (i * 100) / (n * 2)}%`);
  const right = Array.from({ length: n * 2 + 1 }, (_, i) => `calc(100% - ${i % 2 ? 14 : 0}px) ${(i * 100) / (n * 2)}%`);
  return `polygon(${[...right, ...left].join(", ")})`;
})();
const FRACTION = /\d+\/\d+/;
const PROFILE = ["KAIST 학·석·박사", "이강준T"];

const CUTE_FACE = "Cafe24Ssurround";
const CUTE = `${CUTE_FACE}, Pretendard`;
const HAND = "HakgyoansimEunhasu";
let fontPromise: Promise<unknown> | null = null;
const loadFont = () => {
  if (!fontPromise) {
    const faces: [string, string, string, string][] = [
      [FONT, "500", "Pretendard-Medium.woff2", "woff2"],
      [FONT, "600", "Pretendard-SemiBold.woff2", "woff2"],
      [FONT, "700", "Pretendard-Bold.woff2", "woff2"],
      [FONT, "800", "Pretendard-ExtraBold.woff2", "woff2"],
      [CUTE_FACE, "400", "Cafe24Ssurround.ttf", "truetype"],
      [HAND, "400", "HakgyoansimEunhasuR.woff2", "woff2"],
    ];
    fontPromise = Promise.all(
      faces.map(async ([family, weight, file, format]) => {
        const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("${format}")`, { weight });
        await face.load();
        document.fonts.add(face);
      }),
    ).then(() => document.fonts.ready);
  }
  return fontPromise;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

/** 분수: 분자·분모를 위아래로 */
const Frac: React.FC<{ n: string; d: string }> = ({ n, d }) => (
  <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", verticalAlign: "middle", fontSize: "var(--frac, 0.68em)", lineHeight: 1, margin: "0 0.12em", position: "relative", top: "-0.06em" }}>
    <span>{n}</span>
    <span style={{ alignSelf: "stretch", height: "0.11em", borderRadius: "0.06em", background: "currentColor", margin: "0.07em -0.06em 0.09em" }} />
    <span>{d}</span>
  </span>
);

/** 글자 조각: `3/4` 는 세로 분수로, 화살표(→)·곱하기(×)·나누기(÷)는 글씨체에 없어서 직접 그린다 */
const plain = (text: string) =>
  text.split(/(\d+\/\d+|→|×|÷)/).map((t, k) => {
    if (t === "×" || t === "÷") {
      return (
        <svg key={k} width="0.62em" height="0.62em" viewBox="0 0 60 60" style={{ display: "inline-block", verticalAlign: "-0.02em" }}>
          {t === "×" ? (
            <path d="M12 12l36 36M48 12L12 48" fill="none" stroke="currentColor" strokeWidth={11} strokeLinecap="round" />
          ) : (
            <>
              <path d="M8 30h44" fill="none" stroke="currentColor" strokeWidth={11} strokeLinecap="round" />
              <circle cx={30} cy={10} r={7} fill="currentColor" />
              <circle cx={30} cy={50} r={7} fill="currentColor" />
            </>
          )}
        </svg>
      );
    }
    if (t === "→") {
      return (
        <svg key={k} width="0.9em" height="0.7em" viewBox="0 0 90 70" style={{ display: "inline-block", verticalAlign: "-0.02em" }}>
          <path d="M8 35h70M52 10l28 25-28 25" fill="none" stroke="currentColor" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    }
    const m = /^(\d+)\/(\d+)$/.exec(t);
    return m ? <Frac key={k} n={m[1]} d={m[2]} /> : <React.Fragment key={k}>{t}</React.Fragment>;
  });

/** `*맞는 값*` 은 강조색, `~틀린 값~` 은 빨강. mono 면 색 없이(흐린 줄) */
const Rich: React.FC<{ text: string; mono?: boolean }> = ({ text, mono }) => (
  <>
    {text.split(/(\*[^*]+\*|~[^~]+~)/).map((part, i) => {
      if (part.startsWith("*")) return <span key={i} style={mono ? undefined : { color: ACCENT }}>{plain(part.slice(1, -1))}</span>;
      if (part.startsWith("~")) return <span key={i} style={mono ? undefined : { color: WRONG }}>{plain(part.slice(1, -1))}</span>;
      return <React.Fragment key={i}>{plain(part)}</React.Fragment>;
    })}
  </>
);

/** 아래에서 살짝 올라오며 나타남 */
const rise = (frame: number, at: number, dur = 9, dist = 26): React.CSSProperties => {
  const p = interpolate(frame, [at, at + dur], [0, 1], { ...clamp, easing: ease });
  return { opacity: p, transform: `translateY(${(1 - p) * dist}px)` };
};
/** 살짝 커졌다 자리 잡음 */
const pop = (frame: number, at: number, dur = 9): React.CSSProperties => {
  const p = interpolate(frame, [at, at + dur], [0, 1], { ...clamp, easing: Easing.bezier(0.3, 1.5, 0.5, 1) });
  return { opacity: interpolate(frame, [at, at + 4], [0, 1], clamp), transform: `scale(${0.8 + 0.2 * p})` };
};

const SheetIcon: React.FC = () => (
  <svg width={84} height={108} viewBox="0 0 84 108">
    <path d="M8 0h50l26 26v74a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z" fill="#F1EEE6" />
    <path d="M58 0l26 26H66a8 8 0 0 1-8-8z" fill="#CFCABD" />
    {[44, 60, 76].map((y) => (
      <rect key={y} x={14} y={y} width={y === 76 ? 34 : 56} height={6} rx={3} fill="#B9B4A6" />
    ))}
  </svg>
);

const SHEETS_H = 226;
/** 색연필로 친 동그라미: 끝이 살짝 겹치게 한 바퀴, 두 번 그은 듯 겹선 + 거친 결. draw 0→1 로 그려진다 */
const PencilCircle: React.FC<{ draw: number; seed: number; w: number; h: number }> = ({ draw, seed, w, h }) => {
  // 실제 픽셀 크기로 그린다(가로·세로 비율이 달라도 선 굵기가 고르게)
  const px = 26;
  const py = 22;
  const W = w + px * 2;
  const H = h + py * 2;
  const X = (v: number) => ((v * W) / 100).toFixed(1);
  const Y = (v: number) => ((v * H) / 100).toFixed(1);
  const d = `M${X(26)} ${Y(8)} C ${X(58)} ${Y(-4)}, ${X(100)} ${Y(8)}, ${X(98)} ${Y(48)} C ${X(96)} ${Y(92)}, ${X(58)} ${Y(101)}, ${X(32)} ${Y(97)} C ${X(5)} ${Y(93)}, ${X(-1)} ${Y(68)}, ${X(3)} ${Y(42)} C ${X(7)} ${Y(13)}, ${X(38)} ${Y(1)}, ${X(68)} ${Y(9)}`;
  const line = (extra: React.SVGProps<SVGPathElement>) => (
    <path d={d} pathLength={1} fill="none" strokeLinecap="round" strokeDasharray="1 1" strokeDashoffset={1 - draw} style={{ stroke: ACCENT }} {...extra} />
  );
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: -px, top: -py, overflow: "visible" }}>
      <filter id={`pencil${seed}`} filterUnits="userSpaceOnUse" x={-20} y={-20} width={W + 40} height={H + 40}>
        <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves={2} seed={seed} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={5} />
      </filter>
      <g filter={`url(#pencil${seed})`}>
        {line({ strokeWidth: 6, opacity: 0.95 })}
        {line({ strokeWidth: 3.5, opacity: 0.55, transform: `translate(2 3) rotate(1.1 ${W / 2} ${H / 2})` })}
      </g>
    </svg>
  );
};

const Sheets: React.FC<{ sheets: Sheet[]; frame: number; marks: Marks; count?: number }> = ({ sheets, frame, marks, count = 0 }) => {
  const on = (a: string, b: string) => {
    const f0 = marks[a] * FPS;
    const f1 = marks[b] * FPS;
    return Math.min(interpolate(frame, [f0, f0 + 6], [0, 1], clamp), interpolate(frame, [f1, f1 + 8], [1, 0], clamp));
  };
  const glow = [on("ga0", "ga1"), on("na0", "na1")];
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 14, ...rise(frame, 0) }}>
      {sheets.map((g, i) => (
        <React.Fragment key={g.name}>
          {i > 0 ? <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 60, lineHeight: "140px", color: "rgba(255,255,255,.55)" }}>+</div> : null}
          <div
            style={{
              padding: "16px 18px 14px",
              borderRadius: 22,
              border: `4px solid color-mix(in srgb, var(--accent) ${glow[i] * 100}%, transparent)`,
              background: `color-mix(in srgb, var(--accent) ${14 * glow[i]}%, transparent)`,
              transform: `scale(${1 + 0.04 * glow[i]})`,
            }}
          >
            <div style={{ position: "relative", display: "flex", gap: 12 }}>
              {Array.from({ length: g.n }).map((_, k) => (
                <SheetIcon key={k} />
              ))}
              {/* 첫 컷: 묶음마다 색연필 동그라미 + 몇 명인지 손글씨 */}
              {count > 0 ? (
                <div style={{ position: "absolute", inset: 0, opacity: count }}>
                  <PencilCircle seed={3 + i * 4} w={g.n * 84 + (g.n - 1) * 12} h={108} draw={interpolate(frame, [12 + i * 9, 26 + i * 9], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) })} />
                  <div style={{ position: "absolute", left: 0, right: 0, top: -88, textAlign: "center", fontFamily: HAND, fontSize: 60, ...thick(60), lineHeight: 1, color: ACCENT, whiteSpace: "nowrap", transform: `rotate(${i ? 3 : -4}deg)`, opacity: interpolate(frame, [24 + i * 9, 30 + i * 9], [0, 1], clamp) }}>
                    {g.n}명
                  </div>
                </div>
              ) : null}
            </div>
            <div style={{ marginTop: 36, display: "flex", alignItems: "center", gap: 12, fontFamily: CUTE, whiteSpace: "nowrap" }}>
              <span style={{ width: 44, height: 44, borderRadius: 22, background: "rgba(255,255,255,.16)", color: "#fff", fontSize: 26, lineHeight: "46px", textAlign: "center" }}>{g.name}</span>
              <span style={{ fontSize: 40, lineHeight: 1.1, color: "#fff" }}>{g.label}</span>
            </div>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
};

type CtaKind = "follow" | "save" | "share" | "like" | "subscribe";
const CtaIcon: React.FC<{ kind: CtaKind }> = ({ kind }) => {
  const s = { fill: "none", strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round", style: { stroke: ACCENT } } as const;
  return (
    <svg width={110} height={110} viewBox="0 0 100 100">
      {kind === "follow" ? (
        <>
          <circle cx={40} cy={34} r={16} {...s} />
          <path d="M12 84c2-18 14-28 28-28s26 10 28 28" {...s} />
          <path d="M80 30v24M68 42h24" {...s} />
        </>
      ) : kind === "save" ? (
        <path d="M26 14h48v74L50 68 26 88z" {...s} />
      ) : kind === "like" ? (
        <>
          <path d="M14 46h16v40H14z" {...s} />
          <path d="M30 48c10-6 16-16 18-32 10 0 14 8 10 26h22c6 0 9 5 7 11l-8 26c-1 4-5 7-9 7H30" {...s} />
        </>
      ) : kind === "subscribe" ? (
        <>
          <path d="M22 70c8-8 8-16 8-28 0-12 8-22 20-22s20 10 20 22c0 12 0 20 8 28z" {...s} />
          <path d="M42 82c2 5 14 5 16 0M50 12v8" {...s} />
        </>
      ) : (
        <path d="M88 12L12 44l30 12 12 30zM42 56l46-44" {...s} />
      )}
    </svg>
  );
};

// 문제 글: 첫 컷에서는 줄마다 가로 폭에 맞춰 크게(화면 위쪽을 거의 채움), 판정("아닙니다")부터는 왼쪽 위로 작게 올라간다
/** 키 캐릭터(3편): 눈금자 옆에 선 아이. cm 에 따라 몸통이 늘어난다. mood: 평소/놀람/뿌듯 */
const FIG = { cx: 812, base: 1070, pxPerCm: 2.05, rulerX: 936 };
const Figure: React.FC<{ cm: number; max: number; mood: "normal" | "shock" | "happy"; labelColor: string; wobble: number; wave?: number }> = ({ cm, max, mood, labelColor, wobble, wave = 0 }) => {
  const H = cm * FIG.pxPerCm;
  const W = 220;
  const skin = "#F7D3B2";
  const torsoTop = 92;
  const legTop = H - 84;
  const rulerH = 225 * FIG.pxPerCm;
  return (
    <>
      {/* 눈금자 */}
      <svg width={120} height={rulerH + 10} viewBox={`0 0 120 ${rulerH + 10}`} style={{ position: "absolute", left: FIG.rulerX, top: FIG.base - rulerH - 5, overflow: "visible" }}>
        <path d={`M4 5V${rulerH + 5}`} stroke="rgba(255,255,255,.5)" strokeWidth={4} strokeLinecap="round" />
        {Array.from({ length: 23 }).map((_, k) => {
          const y = rulerH + 5 - k * 10 * FIG.pxPerCm;
          const major = k % 5 === 0;
          return (
            <g key={k}>
              <path d={`M4 ${y}h${major ? 22 : 12}`} stroke={`rgba(255,255,255,${major ? 0.6 : 0.32})`} strokeWidth={major ? 4 : 3} strokeLinecap="round" />
              {major && k > 0 ? (
                <text x={34} y={y + 9} fontFamily={HAND} fontSize={26} fill="rgba(255,255,255,.45)">
                  {k * 10}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      {/* 머리 높이 선 + 키 손글씨 */}
      <div style={{ position: "absolute", left: FIG.cx - 70, top: FIG.base - H - 3, width: FIG.rulerX - FIG.cx + 74, height: 0, borderTop: `5px dashed ${labelColor}`, opacity: 0.9 }} />
      <div style={{ position: "absolute", right: 36, top: FIG.base - H - 76, fontFamily: HAND, fontSize: 64, ...thick(64), lineHeight: 1, color: labelColor, whiteSpace: "nowrap", transformOrigin: "right bottom", transform: "rotate(-3deg)", textShadow: "0 0 10px #0A0A0A, 0 0 10px #0A0A0A" }}>
        {Math.round(Math.min(cm, max))}cm{mood === "shock" ? "?!" : ""}
      </div>
      {/* 아이 */}
      <svg width={W} height={H + 12} viewBox={`0 0 ${W} ${H + 12}`} style={{ position: "absolute", left: FIG.cx - W / 2, top: FIG.base - H, overflow: "visible", transformOrigin: "50% 100%", transform: `rotate(${wobble}deg)` }}>
        <ellipse cx={110} cy={H + 4} rx={74} ry={9} fill="rgba(255,255,255,.10)" />
        {/* 다리·신발 */}
        <rect x={80} y={legTop} width={24} height={76} rx={11} fill={skin} />
        <rect x={116} y={legTop} width={24} height={76} rx={11} fill={skin} />
        <rect x={68} y={H - 20} width={40} height={22} rx={11} fill="#F2F2F2" />
        <rect x={112} y={H - 20} width={40} height={22} rx={11} fill="#F2F2F2" />
        {/* 팔 */}
        <path d={mood === "shock" ? `M70 ${torsoTop + 26}L30 ${torsoTop - 14}` : `M70 ${torsoTop + 26}L40 ${torsoTop + 88}`} stroke={skin} strokeWidth={20} strokeLinecap="round" />
        {mood === "happy" ? (
          // 웃으면서 손 흔들기: 어깨를 축으로 팔이 좌우로
          <g transform={`rotate(${wave} 150 ${torsoTop + 26})`}>
            <path d={`M150 ${torsoTop + 26}L182 ${torsoTop - 34}`} stroke={skin} strokeWidth={20} strokeLinecap="round" />
            <circle cx={184} cy={torsoTop - 40} r={15} fill={skin} />
          </g>
        ) : (
          <path d={mood === "shock" ? `M150 ${torsoTop + 26}L190 ${torsoTop - 14}` : `M150 ${torsoTop + 26}L180 ${torsoTop + 88}`} stroke={skin} strokeWidth={20} strokeLinecap="round" />
        )}
        {/* 바지·윗옷(늘어나는 부분) */}
        <rect x={68} y={legTop - 40} width={84} height={62} rx={20} fill="#46557A" />
        <rect x={62} y={torsoTop} width={96} height={Math.max(40, legTop - 22 - torsoTop)} rx={30} style={{ fill: ACCENT }} />
        {/* 머리 */}
        <circle cx={110} cy={52} r={50} fill={skin} />
        <path d="M60 50C58 14 92 -2 116 2c30 4 46 26 44 50-14-6-22-16-28-28-12 14-40 24-72 26z" fill="#2A2422" />
        <circle cx={78} cy={66} r={9} fill="#F4A9A0" opacity={0.7} />
        <circle cx={142} cy={66} r={9} fill="#F4A9A0" opacity={0.7} />
        {mood === "shock" ? (
          <>
            <circle cx={92} cy={54} r={8} fill="#fff" stroke="#2A2422" strokeWidth={3} />
            <circle cx={128} cy={54} r={8} fill="#fff" stroke="#2A2422" strokeWidth={3} />
            <circle cx={92} cy={54} r={3} fill="#2A2422" />
            <circle cx={128} cy={54} r={3} fill="#2A2422" />
            <ellipse cx={110} cy={80} rx={8} ry={11} fill="#7A2E2E" />
          </>
        ) : (
          <>
            {mood === "happy" ? null : (
              <>
                <circle cx={92} cy={56} r={5.5} fill="#2A2422" />
                <circle cx={128} cy={56} r={5.5} fill="#2A2422" />
              </>
            )}
            {mood === "happy" ? (
              <>
                <path d="M84 56q8 -9 16 0M120 56q8 -9 16 0" fill="none" stroke="#2A2422" strokeWidth={4.5} strokeLinecap="round" />
                <path d="M92 72q18 22 36 0z" fill="#7A2E2E" stroke="#2A2422" strokeWidth={4} strokeLinejoin="round" />
              </>
            ) : (
              <path d="M98 76q12 10 24 0" fill="none" stroke="#2A2422" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            )}
          </>
        )}
      </svg>
    </>
  );
};

/** 동전 탑(1편): 동전 1개 = unit 원. 올릴 때 위에 쌓이고, 내릴 때 위에서부터 빠진다. 처음 높이는 점선으로 남는다 */
const COIN = { cx: 925, base: 958, w: 132, t: 13, ry: 11 };
const Money: React.FC<{ m: NonNullable<Episode["money"]>; frame: number; fAdd: number; fRemove: number }> = ({ m, frame, fAdd, fRemove }) => {
  const total = m.start + m.add;
  const coins = Array.from({ length: total }).map((_, i) => {
    const added = i >= m.start;
    const removed = i >= total - m.remove;
    const inAt = added ? fAdd + 6 + (i - m.start) * 5 : -100;
    const outAt = removed ? fRemove + 6 + (total - 1 - i) * 4 : 1e9;
    const drop = added ? spring({ frame: frame - inAt, fps: FPS, config: { damping: 11, stiffness: 190 } }) : 1;
    const out = interpolate(frame, [outAt, outAt + 9], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
    const warn = removed ? interpolate(frame, [fRemove, fRemove + 5], [0, 1], clamp) : 0;
    return { i, added, drop, out, warn, visible: frame >= inAt };
  });
  const count = m.start + coins.filter((c) => c.added && c.visible).length - coins.filter((c) => c.out > 0.5).length;
  const topY = (n: number) => COIN.base - n * COIN.t;
  const liveTop = topY(coins.filter((c) => c.visible && c.out < 0.5).length);
  const done = frame >= fRemove + 6 + m.remove * 4 + 6;
  const lineOn = interpolate(frame, [fAdd, fAdd + 8], [0, 1], clamp);
  return (
    <>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", left: 0, top: 0 }}>
        <ellipse cx={COIN.cx} cy={COIN.base + 6} rx={COIN.w / 2 + 14} ry={12} fill="rgba(255,255,255,.08)" />
        {coins.map((c) => {
          if (!c.visible || c.out >= 1) return null;
          const y = topY(c.i + 1) - (1 - c.drop) * 150;
          const x = COIN.cx - COIN.w / 2 + c.out * 170;
          const side = c.warn ? "#C9443F" : c.added ? "#E9B43A" : "#B9892A";
          const face = c.warn ? "#F0736C" : c.added ? "#FFD665" : "#E2B145";
          return (
            <g key={c.i} opacity={Math.min(c.drop * 1.4, 1) * (1 - c.out)}>
              <path d={`M${x} ${y}v${COIN.t}a${COIN.w / 2} ${COIN.ry} 0 0 0 ${COIN.w} 0v${-COIN.t}z`} fill={side} />
              <path d={`M${x} ${y + COIN.t}a${COIN.w / 2} ${COIN.ry} 0 0 0 ${COIN.w} 0`} fill="none" stroke={c.warn ? "#8E2B27" : "#7E5A14"} strokeWidth={3} />
              <ellipse cx={x + COIN.w / 2} cy={y} rx={COIN.w / 2} ry={COIN.ry} fill={face} />
              <ellipse cx={x + COIN.w / 2} cy={y} rx={COIN.w / 2 - 14} ry={COIN.ry - 4} fill="none" stroke={side} strokeWidth={2.5} />
            </g>
          );
        })}
        {/* 처음 높이 */}
        <path d={`M${COIN.cx - COIN.w / 2 - 20} ${topY(m.start) - COIN.ry + 4}h${COIN.w + 40}`} stroke={WRONG} strokeWidth={6} strokeDasharray="14 10" strokeLinecap="round" opacity={lineOn} />
      </svg>
      <div style={{ position: "absolute", left: COIN.cx + COIN.w / 2 + 24, top: topY(m.start) - COIN.ry - 14, fontFamily: HAND, fontSize: 42, ...thick(42), lineHeight: 1, color: "#fff", opacity: lineOn }}>처음</div>
      <div style={{ position: "absolute", left: COIN.cx - 160, width: 320, top: Math.min(liveTop, topY(m.start)) - COIN.ry - 74, textAlign: "center", fontFamily: HAND, fontSize: 58, ...thick(58), lineHeight: 1, whiteSpace: "nowrap", color: done ? ACCENT : "#fff", textShadow: "0 0 10px #0A0A0A, 0 0 10px #0A0A0A" }}>
        {(count * m.unit).toLocaleString("en-US")}원
      </div>
    </>
  );
};

const BIG = { left: 64, width: 820, top: 232, height: 860, maxFont: 160, lh: 1.2 };
const SMALL = { left: 64, width: 952, top: 228, maxFont: 68, verdictTop: 480 };
/** 손글씨(은하수)는 획이 얇아서 같은 색 외곽선으로 굵게 */
const thick = (size: number, k = 0.034): React.CSSProperties => ({ WebkitTextStroke: `${(size * k).toFixed(2)}px currentColor`, paintOrder: "stroke fill" });

/** yt: 유튜브 쇼츠용(엔딩 "정답은 댓글에", 끝 카드 좋아요·공유·구독) */
export const WrongReel: React.FC<{ id: WrongReelId; yt?: boolean }> = ({ id, yt }) => {
  const frame = useCurrentFrame();
  const ep = EPISODES[id];
  const { marks, layout, frames: total } = TIMING[id];
  const [handle] = useState(() => delayRender("WrongReel 폰트·글자 폭"));
  const measure = useRef<HTMLDivElement>(null);
  const [widths, setWidths] = useState<number[] | null>(null);
  useEffect(() => {
    loadFont().then(() => {
      const el = measure.current;
      setWidths(el ? Array.from(el.children).map((c) => (c as HTMLElement).offsetWidth) : []);
      continueRender(handle);
    });
  }, [handle]);

  const f = (name: string) => Math.round(marks[name] * FPS);
  const nSol = ep.solution.length;
  const fS1 = f("s1");
  const fLast = f(`s${nSol}`);
  const fEnding = f("ending");
  const fCards = f("cards");
  const fCta = fCards + Math.round(config.cards[0] * FPS);
  const fX = f("x");

  // 줄마다 글자 크기: 100px 로 잰 폭을 가로 폭에 맞춤(너무 짧은 줄은 maxFont 까지만)
  const sheetsSmallH = ep.sheets ? SHEETS_H : 0;
  const small = ep.problemSmall ?? ep.problem;
  const bigW = (widths ?? []).slice(0, ep.problem.length);
  const smallW = (widths ?? []).slice(ep.problem.length);
  const bigWidth = BIG.width;
  const sizes = (bigW.length ? bigW : ep.problem.map(() => 600)).map((w) => Math.min(BIG.maxFont, (100 * bigWidth) / Math.max(w, 1)));
  // 작은 문제 글: 두 줄을 같은 크기로, 가장 긴 줄이 가로 폭에 맞게
  const smallSize = Math.min(SMALL.maxFont, (100 * SMALL.width) / Math.max(1, ...smallW));
  const smallLh = small.map((t) => (FRACTION.test(t) ? 1.56 : 1.3));
  // 판정 줄은 작은 문제 글 바로 아래(두 줄일 때 자리인 verdictTop 을 넘지 않게)
  const smallTextH = smallLh.reduce((a, x) => a + x * smallSize, 0);
  const verdictTop = Math.min(SMALL.verdictTop + sheetsSmallH, SMALL.top + sheetsSmallH + smallTextH + (smallTextH ? 26 : 14));
  // 분수가 든 줄은 분수 높이만큼 줄 높이를 늘린다
  const lhs = ep.problem.map((t) => (FRACTION.test(t) ? 1.56 : BIG.lh));
  const bigH = sizes.reduce((a, x, i) => a + x * lhs[i], 0);
  const sheetsBig = ep.sheets ? { scale: 1.5, top: 330 } : null; // 첫 컷의 시험지 줄(크게)
  const bigArea = sheetsBig ? { top: sheetsBig.top + SHEETS_H * sheetsBig.scale + 50, height: 380 } : { top: BIG.top, height: BIG.height };
  const bigTop = bigArea.top + Math.max(0, (bigArea.height - bigH) / 2);
  const smallScale = 0.55;
  const shrink = interpolate(frame, [fX, fX + 14], [0, 1], { ...clamp, easing: Easing.bezier(0.5, 0, 0.2, 1) });
  const pScale = 1 + (smallScale - 1) * shrink;
  const pTop = bigTop + (SMALL.top - bigTop) * shrink;
  const bigOut = interpolate(frame, [fX, fX + 8], [1, 0], clamp);

  // 문제·판정: 풀이가 쌓이는 동안은 흐리게, 마지막 풀이 줄이 나오면 다시 진하게, 엔딩에서 사라짐
  const dim = Math.min(interpolate(frame, [fS1 - 3, fS1 + 6], [1, 0.5], clamp) + interpolate(frame, [fLast - 1, fLast + 7], [0, 0.5], clamp), 1);
  const stackOut = interpolate(frame, [fEnding - 2, fEnding + 6], [1, 0], clamp);
  const strike = interpolate(frame, [fX + 18, fX + 26], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });

  const center: React.CSSProperties = { position: "absolute", left: 0, width: 1080, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: CUTE, color: "#fff", whiteSpace: "nowrap", textAlign: "center" };
  const endingOn = frame >= fEnding - 2 && frame < fCards;
  const ctaOn = frame >= fCta;
  const CTA: { kind: CtaKind; label: string; why: string }[] = yt
    ? [
        { kind: "like", label: "좋아요", why: "도움이 됐다면" },
        { kind: "share", label: "공유", why: "친구와 함께 보고 싶다면" },
        { kind: "subscribe", label: "구독", why: "다음 편이 궁금하면" },
      ]
    : [
        { kind: "save", label: "저장", why: "다시 보고 싶다면" },
        { kind: "share", label: "공유", why: "친구와 함께 보고 싶다면" },
        { kind: "follow", label: "팔로우", why: "다음 편이 궁금하면" },
      ];
  // "아닙니다" 엑스표: 선생님을 확 키웠다가(살짝 넘쳤다 자리잡음) 팔을 내릴 때 되돌린다
  const punchZ = interpolate(frame, [fX - 3, fX + 3, fX + 8, fX + 22, fX + 32], [0, 0.92, 0.72, 0.72, 0], { ...clamp, easing: Easing.out(Easing.quad) });
  const punch = Math.min(1, punchZ / 0.72);
  // 흔들림: 커지는 순간 세게, 0.5초쯤에 걸쳐 잦아든다
  const shakeAmp = interpolate(frame, [fX - 2, fX + 1, fX + 16], [0, 1, 0], clamp);
  const shakeX = Math.sin((frame - fX) * 2.9) * 26 * shakeAmp;
  const shakeY = Math.cos((frame - fX) * 3.7) * 14 * shakeAmp;
  const shakeR = Math.sin((frame - fX) * 2.3) * 2.2 * shakeAmp;
  const sideFade = "linear-gradient(to right, transparent 0%, #000 9%, #000 86%, transparent 99%), linear-gradient(to bottom, #000 86%, transparent 100%)";

  return (
    <AbsoluteFill style={{ background: BG, ["--accent" as string]: ep.accent ?? config.accent }}>
      {/* 글자 폭 재는 자리(보이지 않음) */}
      <div ref={measure} style={{ position: "absolute", left: 0, top: 0, visibility: "hidden", fontFamily: CUTE, fontSize: 100, whiteSpace: "nowrap" }}>
        {[...ep.problem, ...small].map((t, i) => (
          <span key={i} style={{ display: "inline-block" }}>
            <Rich text={t} />
          </span>
        ))}
      </div>

      {/* 시리즈 제목: 마스킹 테이프를 붙인 느낌 */}
      <div style={{ position: "absolute", left: 40, top: 116, transform: "rotate(-2.2deg)", transformOrigin: "left center", filter: "drop-shadow(0 5px 8px rgba(0,0,0,.5))" }}>
        <div style={{ padding: "13px 44px 11px", background: `repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 3px, rgba(255,255,255,0) 3px 9px), linear-gradient(180deg, color-mix(in srgb, var(--accent) 82%, #fff), var(--accent))`, clipPath: TAPE_EDGE, fontFamily: CUTE, fontSize: 52, lineHeight: 1.2, color: "#1B1710", whiteSpace: "nowrap" }}>{config.strip}</div>
      </div>

      {/* 문제 + 판정 */}
      <div style={{ opacity: stackOut }}>
        {ep.sheets && sheetsBig ? (
          <div style={{ position: "absolute", left: SMALL.left - 18, top: sheetsBig.top + (SMALL.top - sheetsBig.top) * shrink, transformOrigin: "left top", transform: `scale(${sheetsBig.scale + (1 - sheetsBig.scale) * shrink})` }}>
            <Sheets sheets={ep.sheets} frame={frame} marks={marks} count={1 - shrink} />
          </div>
        ) : null}
        <div style={{ position: "absolute", left: BIG.left, top: pTop, transformOrigin: "left top", transform: `scale(${pScale})`, opacity: bigOut, fontFamily: CUTE, color: "#fff", whiteSpace: "nowrap" }}>
          {ep.problem.map((t, i) => (
            <div key={i} style={{ fontSize: sizes[i], lineHeight: lhs[i], height: sizes[i] * lhs[i], ...rise(frame, i * 4, 10, 40) }}>
              <Rich text={t} />
            </div>
          ))}
        </div>
        {/* 작아진 문제 글: 맨 위 2줄 */}
        <div style={{ position: "absolute", left: SMALL.left, top: SMALL.top + sheetsSmallH, opacity: dim, fontFamily: CUTE, fontSize: smallSize, color: "#fff", whiteSpace: "pre" }}>
          {small.map((t, i) => (
            <div key={i} style={{ lineHeight: smallLh[i], ...rise(frame, fX + 6 + i * 3, 9, 30) }}>
              <Rich text={t} />
            </div>
          ))}
        </div>
        {/* 판정: 틀린 값 취소선 → 맞는 값 */}
        <div style={{ position: "absolute", left: SMALL.left, top: verdictTop, height: 140, display: "flex", alignItems: "center", gap: 44, opacity: dim, fontFamily: CUTE, whiteSpace: "nowrap", transformOrigin: "left center", transform: `scale(${ep.verdict.scale ?? 1})` }}>
          <div style={{ position: "relative", fontSize: 84, lineHeight: 1.2, color: WRONG, ...pop(frame, fX + 12) }}>
            {plain(ep.verdict.wrong)}
            <div style={{ position: "absolute", left: -8, right: -8, top: "50%", height: 9, marginTop: -4, borderRadius: 5, background: WRONG, transformOrigin: "left center", transform: `scaleX(${strike})` }} />
          </div>
          {ep.verdict.right ? <div style={{ fontSize: 124, lineHeight: 1.15, color: ACCENT, ...pop(frame, Math.max(f("correct"), fX + 22), 11) }}>{ep.verdict.right}</div> : null}
        </div>
      </div>

      {ep.solStrike && frame < fEnding ? (
        <div
          style={{
            position: "absolute",
            left: ep.solStrike.x0,
            top: ep.solStrike.y - 2,
            width: ep.solStrike.x1 - ep.solStrike.x0,
            height: 5,
            borderRadius: 3,
            background: WRONG,
            transformOrigin: "left center",
            transform: `scaleX(${interpolate(frame, [f(ep.solStrike.at) + Math.round(ep.solStrike.delay * FPS), f(ep.solStrike.at) + Math.round(ep.solStrike.delay * FPS) + 7], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) })})`,
          }}
        />
      ) : null}

      {/* 분수가 든 풀이 줄: 모션 자막 도구는 세로 분수를 못 써서 여기서 같은 손글씨로 그린다(닦아내듯 등장 → 흐리게 → 다시 진하게) */}
      {ep.solution.map((t, i) => {
        if (!FRACTION.test(t)) return null;
        const at = f(`s${i + 1}`);
        if (frame < at || frame >= fEnding) return null;
        const next = i + 1 < nSol ? f(`s${i + 2}`) : Infinity;
        const dimmed = frame >= next && frame < fLast;
        const wipe = interpolate(frame, [at, at + 14], [100, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
        return (
          <div key={i} style={{ position: "absolute", left: layout.left, top: layout.solTop + layout.solPitch * i + 6, height: 170, lineHeight: "170px", fontFamily: HAND, fontSize: layout.solSize, ...thick(layout.solSize), letterSpacing: "-0.02em", color: dimmed ? "#6F6F6F" : "#fff", whiteSpace: "pre", clipPath: `inset(-10% ${wipe}% -10% 0)`, ["--frac" as string]: "0.92em" }}>
            <Rich text={t} mono={dimmed} />
          </div>
        );
      })}

      {/* 엔딩 질문 */}
      {endingOn ? (
        <div style={{ ...center, top: 400, gap: 18 }}>
          {ep.ending.map((t, i) => (
            <div key={i} style={{ fontSize: 104, lineHeight: 1.2, ...rise(frame, fEnding + 4 + i * 5, 10, 40) }}>
              <Rich text={t} />
            </div>
          ))}
          {/* 손글씨 메모: 정답은 캡션에 */}
          <div style={{ marginTop: 34, fontFamily: HAND, fontSize: 88, ...thick(88), lineHeight: 1.2, color: ACCENT, transform: "rotate(-3deg)", ...pop(frame, fEnding + 4 + ep.ending.length * 5 + 8, 10) }}>
            <div style={{ transform: "rotate(-3deg)" }}>{yt ? "정답은 댓글에!" : "정답은 캡션에!"}</div>
          </div>
        </div>
      ) : null}

      {/* 끝 카드 2: 저장·공유·팔로우를 이유와 함께 한 줄씩 */}
      {ctaOn ? (
        <div style={{ position: "absolute", left: 120, top: 330, display: "flex", flexDirection: "column", gap: 46, fontFamily: CUTE, color: "#fff", whiteSpace: "nowrap" }}>
          {CTA.map((c, i) => (
            <div key={c.kind} style={{ display: "flex", alignItems: "center", gap: 36, transformOrigin: "left center", ...pop(frame, fCta + i * 7, 10) }}>
              <div style={{ width: 170, height: 170, borderRadius: 85, border: "5px solid rgba(255,255,255,.22)", background: "rgba(255,255,255,.06)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <CtaIcon kind={c.kind} />
              </div>
              <div>
                <div style={{ fontSize: 50, lineHeight: 1.25, color: "rgba(255,255,255,.9)" }}>{c.why}</div>
                <div style={{ fontSize: 92, lineHeight: 1.15, color: ACCENT }}>{c.label}</div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* 동전 탑: 엑스표가 끝난 뒤(설명 시작)부터 엔딩 질문 전까지 */}
      {ep.money && frame < fEnding + 8 ? (
        <div style={{ position: "absolute", inset: 0, opacity: Math.min(interpolate(frame, [fX + 32, fX + 40], [0, 1], clamp), interpolate(frame, [fEnding - 4, fEnding + 6], [1, 0], clamp)), transform: `translateY(${interpolate(frame, [fX + 32, fX + 42], [30, 0], { ...clamp, easing: ease })}px)` }}>
          <Money m={ep.money} frame={frame} fAdd={f(ep.money.addAt)} fRemove={f(ep.money.removeAt)} />
        </div>
      ) : null}

      {/* 키 캐릭터: 엑스표가 끝난 뒤(설명 시작)부터 등장. 처음 키 → 틀린 계산대로면 쭉 늘어남 → 원래대로 → 맞는 키 */}
      {ep.figure && frame < fEnding + 8
        ? (() => {
            const fg = ep.figure;
            const fTall = marks.tall !== undefined ? f("tall") : fX + 60;
            const fBack = marks.back !== undefined ? f("back") : fTall + 60;
            const fRight = f("s3") + 8;
            const up = spring({ frame: frame - fTall, fps: FPS, config: { damping: 7, stiffness: 120, mass: 0.9 } });
            const down = interpolate(frame, [fBack, fBack + 12], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
            const grow = spring({ frame: frame - fRight, fps: FPS, config: { damping: 9, stiffness: 140 } });
            const cm = fg.base + (fg.wrong - fg.base) * (frame < fBack ? up : 1 - down) + (fg.right - fg.base) * grow;
            const tall = frame >= fTall && frame < fBack + 6;
            const wob = tall ? Math.sin((frame - fTall) * 0.5) * 2.2 * interpolate(frame, [fTall, fTall + 30], [1, 0.35], clamp) : 0;
            return (
              <div style={{ position: "absolute", inset: 0, opacity: Math.min(interpolate(frame, [fX + 32, fX + 40], [0, 1], clamp), interpolate(frame, [fEnding - 4, fEnding + 6], [1, 0], clamp)), transform: `translateY(${interpolate(frame, [fX + 32, fX + 42], [30, 0], { ...clamp, easing: ease })}px)` }}>
                <Figure cm={cm} max={fg.wrong} mood={tall ? "shock" : frame >= fRight ? "happy" : "normal"} labelColor={tall ? WRONG : frame >= fRight ? ACCENT : "#fff"} wobble={wob} wave={frame >= fRight ? Math.sin((frame - fRight) * 0.42) * 22 + 6 : 0} />
              </div>
            );
          })()
        : null}

      {/* 선생님: 누끼(투명 PNG 연속 장면)를 왼쪽 아래에. 몸은 화면 아래 밖으로 이어지고 얼굴은 릴스 캡션·버튼 위에 온다 */}
      <div style={{ position: "absolute", left: CAM.x - 120, top: CAM.y + 40, width: CAM.w + 240, height: CAM.h, background: "radial-gradient(closest-side, rgba(255,255,255,.10), rgba(255,255,255,0))" }} />
      <Img src={staticFile(`wrong-reel/${id}/${String(frame + 1).padStart(5, "0")}.png`)} style={{ position: "absolute", left: CAM.x, top: CAM.y, width: CAM.w, height: CAM.h, transformOrigin: "50% 62%", transform: `translate(${punch * 100 + shakeX}px, ${shakeY}px) rotate(${shakeR}deg) scale(${1 + punchZ})`, WebkitMaskImage: sideFade, maskImage: sideFade, WebkitMaskComposite: "source-in", maskComposite: "intersect" }} />
      <Audio src={staticFile(`wrong-reel/${id}.mp4`)} />
      {/* 틀렸다는 효과음: 엑스표 순간 */}
      <Sequence from={Math.max(0, fX - 2)} durationInFrames={20}>
        <Audio src={staticFile("wrong-reel/sfx/buzzer.wav")} volume={0.5} />
      </Sequence>
      {/* 배경음악: 말하는 동안은 아주 작게, 끝 카드에서 조금 키우고 마지막에 줄임 */}
      <Audio
        src={staticFile(config.bgm.file)}
        volume={(fr) =>
          interpolate(fr, [0, 12], [0, 1], clamp) *
          interpolate(fr, [fCards - 6, fCards + 14], [config.bgm.volume, config.bgm.endVolume], clamp) *
          interpolate(fr, [total - 24, total - 1], [1, 0], clamp)
        }
      />

      {/* 프로필 말풍선: 얼굴 왼쪽, 손글씨 */}
      <div style={{ position: "absolute", left: 34, top: 1246, opacity: 1 - punch }}>
      <div style={{ transformOrigin: "right bottom", ...pop(frame, 10, 10) }}>
        <div style={{ transform: "rotate(-4deg)", padding: "14px 24px 16px", borderRadius: 30, background: "#fff", color: "#16161A", fontFamily: HAND, whiteSpace: "nowrap", textAlign: "center", boxShadow: "0 6px 18px rgba(0,0,0,.45)" }}>
          <div style={{ fontSize: 34, ...thick(34, 0.03), lineHeight: 1.15, color: "#55555C" }}>{PROFILE[0]}</div>
          <div style={{ fontSize: 54, ...thick(54, 0.03), lineHeight: 1.1 }}>{PROFILE[1]}</div>
          <svg width={40} height={30} viewBox="0 0 40 30" style={{ position: "absolute", right: 14, bottom: -22 }}>
            <path d="M2 0 Q16 10 38 28 Q14 22 0 6 Z" fill="#fff" />
          </svg>
        </div>
      </div>
      </div>
    </AbsoluteFill>
  );
};
