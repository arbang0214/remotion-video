// 릴스 "우리 아이 여기서 틀려요" — 바탕 영상.
// 여기서 그리는 것: 검정 배경, 상단 띠, 좌측 하단 선생님 영상, 문제 줄, 판정(취소선 → 맞는 값), 시험지 아이콘, 엔딩 질문, 끝 카드.
// 풀이 줄(손글씨 모션 자막)은 이 영상 위에 scripts/wrong_reel.py subs 가 얹는다(자리는 timing.json 의 layout.solTop).
import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Easing, Img, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import config from "../../data/wrong-reel.json";
import timingJson from "./timing.json";

export const WRONG_REEL_FPS = config.fps;
export type WrongReelId = keyof typeof config.episodes;
export const WRONG_REEL_IDS = Object.keys(config.episodes) as WrongReelId[];

type Marks = Record<string, number>;
type Layout = { left: number; sheetsTop?: number; problemTop: number; verdictTop: number; solTop: number; solPitch: number; pPitch: number };
type Timing = { frames: number; duration: number; marks: Marks; layout: Layout };
type Sheet = { n: number; label: string; name: string };
type Episode = {
  problem: string[];
  verdict: { wrong: string; right: string | null };
  solution: string[];
  ending: string[];
  sheets?: Sheet[];
  /** 풀이 줄 안의 틀린 값(~1.5~)에 긋는 취소선. 자리는 모션 자막을 얹은 결과에서 잰 값(px) */
  solStrike?: { x0: number; x1: number; y: number; at: string; delay: number };
};
const TIMING = timingJson as unknown as Record<string, Timing>;
const EPISODES = config.episodes as unknown as Record<string, Episode>;

export const wrongReelFrames = (id: WrongReelId) => TIMING[id].frames;

const FONT = "Pretendard";
const BG = "#0A0A0A";
const ACCENT = config.accent;
const WRONG = config.wrong;
const FPS = config.fps;
// 선생님 누끼 자리: 왼쪽 아래. 얼굴(대략 y 1180~1500)이 릴스 계정명·캡션(y 1545 아래)에 가리지 않는 높이
const CAM = { x: -70, y: 1078, w: 880, h: 842 };

let fontPromise: Promise<unknown> | null = null;
const loadFont = () => {
  if (!fontPromise) {
    const faces: [string, string][] = [
      ["500", "Pretendard-Medium.woff2"],
      ["600", "Pretendard-SemiBold.woff2"],
      ["700", "Pretendard-Bold.woff2"],
      ["800", "Pretendard-ExtraBold.woff2"],
    ];
    fontPromise = Promise.all(
      faces.map(async ([weight, file]) => {
        const face = new FontFace(FONT, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight });
        await face.load();
        document.fonts.add(face);
      }),
    ).then(() => document.fonts.ready);
  }
  return fontPromise;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

/** `*맞는 값*` 은 강조색, `~틀린 값~` 은 빨강 */
const Rich: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/(\*[^*]+\*|~[^~]+~)/).map((part, i) => {
      if (part.startsWith("*")) return <span key={i} style={{ color: ACCENT }}>{part.slice(1, -1)}</span>;
      if (part.startsWith("~")) return <span key={i} style={{ color: WRONG }}>{part.slice(1, -1)}</span>;
      return <React.Fragment key={i}>{part}</React.Fragment>;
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

const Sheets: React.FC<{ sheets: Sheet[]; top: number; left: number; frame: number; marks: Marks }> = ({ sheets, top, left, frame, marks }) => {
  const on = (a: string, b: string) => {
    const f0 = marks[a] * FPS;
    const f1 = marks[b] * FPS;
    return Math.min(interpolate(frame, [f0, f0 + 6], [0, 1], clamp), interpolate(frame, [f1, f1 + 8], [1, 0], clamp));
  };
  const glow = [on("ga0", "ga1"), on("na0", "na1")];
  return (
    <div style={{ position: "absolute", left: left - 18, top, display: "flex", alignItems: "flex-start", gap: 14, ...rise(frame, 0) }}>
      {sheets.map((g, i) => (
        <React.Fragment key={g.name}>
          {i > 0 ? <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 60, lineHeight: "140px", color: "rgba(255,255,255,.55)" }}>+</div> : null}
          <div
            style={{
              padding: "16px 18px 14px",
              borderRadius: 22,
              border: `4px solid rgba(224,165,38,${glow[i]})`,
              background: `rgba(224,165,38,${0.14 * glow[i]})`,
              transform: `scale(${1 + 0.04 * glow[i]})`,
            }}
          >
            <div style={{ display: "flex", gap: 12 }}>
              {Array.from({ length: g.n }).map((_, k) => (
                <SheetIcon key={k} />
              ))}
            </div>
            <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 12, fontFamily: FONT, whiteSpace: "nowrap" }}>
              <span style={{ width: 44, height: 44, borderRadius: 22, background: "rgba(255,255,255,.16)", color: "#fff", fontWeight: 700, fontSize: 28, lineHeight: "44px", textAlign: "center" }}>{g.name}</span>
              <span style={{ fontWeight: 800, fontSize: 40, lineHeight: 1.1, color: "#fff" }}>{g.label}</span>
            </div>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
};

const CtaIcon: React.FC<{ kind: "follow" | "save" | "share" }> = ({ kind }) => {
  const s = { fill: "none", stroke: ACCENT, strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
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
      ) : (
        <path d="M88 12L12 44l30 12 12 30zM42 56l46-44" {...s} />
      )}
    </svg>
  );
};

export const WrongReel: React.FC<{ id: WrongReelId }> = ({ id }) => {
  const frame = useCurrentFrame();
  const [handle] = useState(() => delayRender("WrongReel 폰트"));
  useEffect(() => {
    loadFont().then(() => continueRender(handle));
  }, [handle]);

  const ep = EPISODES[id];
  const { marks, layout } = TIMING[id];
  const f = (name: string) => Math.round(marks[name] * FPS);
  const nSol = ep.solution.length;
  const fS1 = f("s1");
  const fLast = f(`s${nSol}`);
  const fEnding = f("ending");
  const fCards = f("cards");
  const fCta = fCards + Math.round(config.cards[0] * FPS);

  // 문제·판정 줄: 풀이가 쌓이는 동안은 흐리게, 마지막 풀이 줄이 나오면 다시 진하게, 엔딩에서 사라짐
  const dim = Math.min(interpolate(frame, [fS1 - 3, fS1 + 6], [1, 0.5], clamp) + interpolate(frame, [fLast - 1, fLast + 7], [0, 0.5], clamp), 1);
  const stackOut = interpolate(frame, [fEnding - 2, fEnding + 6], [1, 0], clamp);

  const fX = f("x");
  const strike = interpolate(frame, [fX + 5, fX + 13], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const line: React.CSSProperties = { fontFamily: FONT, fontWeight: 800, fontSize: 68, lineHeight: `${layout.pPitch}px`, height: layout.pPitch, color: "#fff", whiteSpace: "nowrap", letterSpacing: -0.5, fontVariantNumeric: "tabular-nums" };

  const center: React.CSSProperties = { position: "absolute", left: 0, width: 1080, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: FONT, color: "#fff", whiteSpace: "nowrap", textAlign: "center" };
  const endingOn = frame >= fEnding - 2 && frame < fCards;
  const cardsOn = frame >= fCards && frame < fCta;
  const ctaOn = frame >= fCta;
  const CTA: { kind: "follow" | "save" | "share"; label: string }[] = [
    { kind: "save", label: "저장" },
    { kind: "share", label: "공유" },
    { kind: "follow", label: "팔로우" },
  ];

  return (
    <AbsoluteFill style={{ background: BG }}>
      {/* 상단 띠: 작게 고정 */}
      <div style={{ position: "absolute", left: layout.left, top: 146, display: "flex", alignItems: "center", gap: 12, fontFamily: FONT, fontWeight: 600, fontSize: 30, lineHeight: 1.2, color: "rgba(255,255,255,.5)", whiteSpace: "nowrap" }}>
        <span style={{ width: 8, height: 30, borderRadius: 4, background: ACCENT, opacity: 0.8 }} />
        {config.strip}
      </div>
      <div style={{ position: "absolute", right: 64, top: 146, fontFamily: FONT, fontWeight: 600, fontSize: 28, lineHeight: "36px", color: "rgba(255,255,255,.42)", whiteSpace: "nowrap" }}>KAIST 학·석·박사 이강준T</div>

      {/* 문제 + 판정 */}
      <div style={{ opacity: stackOut }}>
        {ep.sheets && layout.sheetsTop !== undefined ? <Sheets sheets={ep.sheets} top={layout.sheetsTop} left={layout.left} frame={frame} marks={marks} /> : null}
        <div style={{ position: "absolute", left: layout.left, top: layout.problemTop, opacity: dim }}>
          {ep.problem.map((t, i) => (
            <div key={i} style={{ ...line, ...rise(frame, i * 4) }}>
              {t}
            </div>
          ))}
        </div>
        <div style={{ position: "absolute", left: layout.left, top: layout.verdictTop, display: "flex", alignItems: "center", gap: 36, opacity: dim }}>
          <div style={{ ...line, position: "relative", color: WRONG, ...pop(frame, fX) }}>
            {ep.verdict.wrong}
            <div style={{ position: "absolute", left: -8, right: -8, top: "50%", height: 9, marginTop: -3, borderRadius: 5, background: WRONG, transformOrigin: "left center", transform: `scaleX(${strike})` }} />
          </div>
          {ep.verdict.right ? <div style={{ ...line, color: ACCENT, ...pop(frame, f("correct")) }}>{ep.verdict.right}</div> : null}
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

      {/* 엔딩 질문 */}
      {endingOn ? (
        <div style={{ ...center, top: 430, gap: 18 }}>
          {ep.ending.map((t, i) => (
            <div key={i} style={{ fontWeight: 800, fontSize: 96, lineHeight: 1.2, letterSpacing: -1, ...rise(frame, fEnding + 4 + i * 5, 10, 40) }}>
              <Rich text={t} />
            </div>
          ))}
        </div>
      ) : null}

      {/* 끝 카드 1: 정답은 캡션에 / 팔로우 */}
      {cardsOn ? (
        <div style={{ ...center, top: 470, gap: 34 }}>
          <div style={{ fontWeight: 700, fontSize: 58, lineHeight: 1.2, color: "rgba(255,255,255,.85)", ...rise(frame, fCards, 8) }}>정답은 캡션에</div>
          <div style={{ fontWeight: 800, fontSize: 82, lineHeight: 1.2, letterSpacing: -1, ...rise(frame, fCards + 6, 10, 40) }}>
            다음 편이 궁금하면 <span style={{ color: ACCENT }}>팔로우</span>
          </div>
        </div>
      ) : null}

      {/* 끝 카드 2: 저장·공유·팔로우 */}
      {ctaOn ? (
        <div style={{ ...center, top: 400, gap: 64 }}>
          <div style={{ fontWeight: 800, fontSize: 76, lineHeight: 1.2, letterSpacing: -1, ...rise(frame, fCta, 8) }}>도움이 됐다면</div>
          <div style={{ display: "flex", gap: 46 }}>
            {CTA.map((c, i) => (
              <div key={c.kind} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22, ...pop(frame, fCta + 6 + i * 6, 10) }}>
                <div style={{ width: 230, height: 230, borderRadius: 115, border: "5px solid rgba(255,255,255,.22)", background: "rgba(255,255,255,.06)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <CtaIcon kind={c.kind} />
                </div>
                <div style={{ fontWeight: 800, fontSize: 56, lineHeight: 1.1 }}>{c.label}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 선생님: 누끼(투명 PNG 연속 장면)를 왼쪽 아래에. 몸은 화면 왼쪽·아래 밖으로 이어지고 얼굴은 릴스 캡션·버튼 위에 온다 */}
      <div style={{ position: "absolute", left: CAM.x - 120, top: CAM.y + 40, width: CAM.w + 240, height: CAM.h, background: "radial-gradient(closest-side, rgba(255,255,255,.10), rgba(255,255,255,0))" }} />
      <Img
        src={staticFile(`wrong-reel/${id}/${String(frame + 1).padStart(5, "0")}.png`)}
        style={{ position: "absolute", left: CAM.x, top: CAM.y, width: CAM.w, height: CAM.h, WebkitMaskImage: "linear-gradient(to right, #000 86%, transparent 99%)", maskImage: "linear-gradient(to right, #000 86%, transparent 99%)" }}
      />
      <Audio src={staticFile(`wrong-reel/${id}.mp4`)} />
    </AbsoluteFill>
  );
};
