import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

// 도형 특강 1주 댓글이벤트 릴스 (P9 카드뉴스 2장 내용) — 1080×1920, 30fps
// 인스타 화면에 가려지는 위 250px · 아래 420px 에는 글자를 두지 않는다.

const FONT = '"Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const C = { ink: "#1F2337", paper: "#F4F2ED", orange: "#E0762F", orangeSoft: "#F2A46A", blue: "#8FB1E3", gray: "#8B8E9B", line: "#3A3F58" };

const S1 = 105; // 훅: 도형에서 막히는 아이
const S1B = 110; // 이유: 문제마다 방법이 달라 보임
const S2 = 220; // 한 방법으로 네 문제
const S2B = 130; // 교재 · 과정
const S3 = 170; // 댓글 안내
export const EVENT_REEL_DURATION = S1 + S1B + S2 + S2B + S3;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - at, fps, config: { damping: 200 }, durationInFrames: 18 });
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 40}px)`, ...style }}>{children}</div>;
};

const Scene: React.FC<{ duration: number; bg: string; children: React.ReactNode }> = ({ duration, bg, children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 8, duration - 8, duration], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ background: bg }}>
      <AbsoluteFill style={{ opacity, padding: "270px 72px 430px", justifyContent: "center" }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

const KID_BG = "#181E3F"; // 아이 그림 배경색

// 아이 머리 위에 떠 있는 도형 + 물음표
const Floaty: React.FC<{ at: number; x: number; y: number; size: number; phase: number; children: React.ReactNode }> = ({ at, x, y, size, phase, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - at, fps, config: { damping: 12, mass: 0.6 }, durationInFrames: 20 });
  const bob = Math.sin((frame + phase) / 11) * 9;
  return (
    <div style={{ position: "absolute", left: x, top: y + bob, width: size, height: size, opacity: Math.min(1, p * 1.5), transform: `scale(${0.6 + 0.4 * p}) rotate(${Math.sin((frame + phase) / 17) * 4}deg)` }}>
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ overflow: "visible" }}>
        {children}
      </svg>
    </div>
  );
};

const shape = { fill: "rgba(255,255,255,0.08)", stroke: "#fff", strokeWidth: 3.2, strokeLinejoin: "round" as const };
const Q: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 44 }) => (
  <text x={x} y={y} fontSize={s} fontWeight={800} fill={C.orange} textAnchor="middle" fontFamily={FONT}>
    ?
  </text>
);

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 6, S1 - 8, S1], [0, 1, 1, 0], clamp);
  const kid = interpolate(frame, [0, S1], [1.0, 1.05], clamp);
  return (
    <AbsoluteFill style={{ background: KID_BG }}>
      <AbsoluteFill style={{ opacity }}>
        <Img
          src={staticFile("event_p9/kid.png")}
          style={{ position: "absolute", left: 0, bottom: 0, width: 1080, transform: `scale(${kid})`, transformOrigin: "50% 100%", WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 160px)", maskImage: "linear-gradient(to bottom, transparent 0, #000 160px)" }}
        />
        <Floaty at={34} x={770} y={900} size={190} phase={0}>
          <polygon points="50,8 94,88 6,88" {...shape} />
          <Q x={50} y={74} />
        </Floaty>
        <Floaty at={40} x={60} y={930} size={170} phase={20}>
          <circle cx={50} cy={50} r={42} {...shape} />
          <line x1={50} y1={50} x2={92} y2={50} stroke="#fff" strokeWidth={2.4} strokeDasharray="5 5" />
          <Q x={38} y={64} />
        </Floaty>
        <Floaty at={46} x={850} y={1160} size={150} phase={40}>
          <polygon points="24,22 96,22 76,78 4,78" {...shape} />
          <Q x={50} y={65} s={40} />
        </Floaty>
        <div style={{ position: "absolute", left: 72, right: 72, top: 280 }}>
          <Rise at={2} style={{ fontSize: 44, fontWeight: 700, color: "#A9ADC4", marginBottom: 30 }}>
            초등 5·6학년 수학
          </Rise>
          <Rise at={6} style={{ fontSize: 116, fontWeight: 800, color: "#fff", lineHeight: 1.24, letterSpacing: -3 }}>
            계산은 잘하는데
          </Rise>
          <Rise at={16} style={{ fontSize: 116, fontWeight: 800, color: C.orange, lineHeight: 1.24, letterSpacing: -3 }}>
            도형만 나오면
          </Rise>
          <Rise at={26} style={{ fontSize: 116, fontWeight: 800, color: "#fff", lineHeight: 1.24, letterSpacing: -3 }}>
            막히는 아이
          </Rise>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Why: React.FC = () => (
  <Scene duration={S1B} bg={C.paper}>
    <Rise at={2} style={{ fontSize: 44, fontWeight: 700, color: C.gray }}>
      도형이 어려운 이유
    </Rise>
    <Rise at={6} style={{ fontSize: 88, fontWeight: 800, color: C.ink, lineHeight: 1.26, letterSpacing: -2.5, marginTop: 18 }}>
      문제마다
      <br />
      <span style={{ color: C.orange }}>푸는 방법이 달라</span>
      <br />
      보이기 때문입니다
    </Rise>
    <Rise at={30} style={{ marginTop: 80 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: `3px solid ${C.ink}`, paddingBottom: 14, marginBottom: 18 }}>
        <span style={{ fontSize: 42, fontWeight: 800, color: C.ink }}>교재 순서대로 풀 때</span>
        <span style={{ fontSize: 32, fontWeight: 700, color: C.gray }}>색 = 푸는 방법</span>
      </div>
      <Img src={staticFile("event_p9/bars_mixed.png")} style={{ width: "100%", display: "block" }} />
    </Rise>
  </Scene>
);

const PANEL_AT = [22, 50, 78, 106];
const LINE_AT = 140;

const Panel: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - PANEL_AT[i], fps, config: { damping: 14, mass: 0.6 }, durationInFrames: 20 });
  return (
    <div style={{ width: 456, opacity: Math.min(1, p * 1.5), transform: `scale(${0.85 + 0.15 * p})` }}>
      <Img src={staticFile(`event_p9/s${i + 1}.png`)} style={{ width: "100%", display: "block" }} />
    </div>
  );
};

const Problems: React.FC = () => (
  <Scene duration={S2} bg={C.paper}>
    <Rise at={2} style={{ fontSize: 40, fontWeight: 700, color: C.gray }}>
      그래서 도형은
    </Rise>
    <Rise at={6} style={{ fontSize: 84, fontWeight: 800, color: C.ink, lineHeight: 1.25, letterSpacing: -2, marginTop: 14 }}>
      <span style={{ color: C.orange }}>유형으로 묶으면</span> 풀립니다
    </Rise>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 56 }}>
      {[0, 1, 2, 3].map((i) => (
        <Panel key={i} i={i} />
      ))}
    </div>
    <Rise at={LINE_AT} style={{ fontSize: 56, fontWeight: 800, color: C.ink, lineHeight: 1.4, letterSpacing: -1.5, marginTop: 60 }}>
      <span style={{ color: C.orange }}>한 가지 방법</span>으로
      <br />
      개념부터 경시 문제까지
      <br />
      이어서 풉니다.
    </Rise>
  </Scene>
);

const Page: React.FC<{ at: number; file: string; rotate: number }> = ({ at, file, rotate }) => (
  <Rise at={at} style={{ width: 430 }}>
    <Img src={staticFile(`event_p9/${file}`)} style={{ width: "100%", display: "block", transform: `rotate(${rotate}deg)`, boxShadow: "0 18px 50px rgba(0,0,0,0.45)" }} />
  </Rise>
);

const Course: React.FC = () => (
  <Scene duration={S2B} bg={C.ink}>
    <Rise at={2} style={{ fontSize: 44, fontWeight: 700, color: C.gray }}>
      대치동캐슬 초등 도형 특강 · 5·6학년
    </Rise>
    <Rise at={6} style={{ fontSize: 96, fontWeight: 800, color: "#fff", lineHeight: 1.25, letterSpacing: -2.5, marginTop: 18 }}>
      어려운 초등 도형,
      <br />
      <span style={{ color: C.orange }}>유형별로 총정리</span>
    </Rise>
    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 70 }}>
      <Page at={22} file="note1.jpg" rotate={-2} />
      <Page at={32} file="note2.jpg" rotate={2} />
    </div>
    <Rise at={48} style={{ fontSize: 46, fontWeight: 700, color: "#D5D7DF", marginTop: 64, lineHeight: 1.45 }}>
      유형별 방법 노트 교재로
      <br />
      넓이 · 대칭 · 공간 · 입체까지
    </Rise>
  </Scene>
);

const Keyword: React.FC<{ at: number; grade: string; word: string; color: string }> = ({ at, grade, word, color }) => (
  <Rise at={at} style={{ flex: 1, border: `3px solid ${C.gray}`, padding: "34px 36px 30px" }}>
    <div style={{ fontSize: 38, fontWeight: 700, color: "#D5D7DF" }}>{grade}</div>
    <div style={{ fontSize: 112, fontWeight: 800, color, letterSpacing: -3, lineHeight: 1.2 }}>{word}</div>
  </Rise>
);

const Row: React.FC<{ at: number; k: string; v: string }> = ({ at, k, v }) => (
  <Rise at={at} style={{ display: "flex", borderTop: `2px solid ${C.line}`, padding: "30px 0", fontSize: 44, fontWeight: 700 }}>
    <div style={{ width: 210, color: C.gray }}>{k}</div>
    <div style={{ color: "#fff" }}>{v}</div>
  </Rise>
);

const Cta: React.FC = () => (
  <Scene duration={S3} bg={C.ink}>
    <Rise at={2} style={{ fontSize: 44, fontWeight: 700, color: C.gray }}>
      댓글 이벤트
    </Rise>
    <Rise at={6} style={{ fontSize: 92, fontWeight: 800, color: "#fff", lineHeight: 1.25, letterSpacing: -2.5, marginTop: 18 }}>
      「넓이」 방법 4가지
      <br />
      노트를 드려요
    </Rise>
    <Rise at={20} style={{ fontSize: 48, fontWeight: 700, color: "#D5D7DF", marginTop: 70, marginBottom: 26 }}>
      댓글에 한 줄만 남기세요
    </Rise>
    <div style={{ display: "flex", gap: 24 }}>
      <Keyword at={28} grade="5학년은" word="도형5" color={C.orangeSoft} />
      <Keyword at={38} grade="6학년은" word="도형6" color={C.blue} />
    </div>
    <div style={{ marginTop: 70 }}>
      <Row at={56} k="받는 곳" v="DM으로 PDF" />
      <Row at={64} k="담긴 것" v="방법 4가지 · 문제 · 정답" />
    </div>
  </Scene>
);

const Sfx: React.FC<{ at: number; file: string; volume?: number }> = ({ at, file, volume = 0.5 }) => (
  <Sequence from={at} layout="none">
    <Audio src={staticFile(`sfx/${file}.wav`)} volume={volume} />
  </Sequence>
);

const T = [0, S1, S1 + S1B, S1 + S1B + S2, S1 + S1B + S2 + S2B];

export const EventReel: React.FC = () => (
  <AbsoluteFill style={{ fontFamily: FONT, background: C.ink }}>
    {[Hook, Why, Problems, Course, Cta].map((Sc, i) => (
      <Sequence key={i} from={T[i]} durationInFrames={(T[i + 1] ?? EVENT_REEL_DURATION) - T[i]}>
        <Sc />
      </Sequence>
    ))}
    {T.slice(1).map((t) => (
      <Sfx key={t} at={t - 4} file="whoosh" volume={0.35} />
    ))}
    {PANEL_AT.map((f) => (
      <Sfx key={f} at={T[2] + f} file="pop" />
    ))}
    <Sfx at={T[2] + LINE_AT} file="ding" volume={0.4} />
    <Sfx at={T[4] + 28} file="pop" />
    <Sfx at={T[4] + 38} file="pop" />
  </AbsoluteFill>
);
