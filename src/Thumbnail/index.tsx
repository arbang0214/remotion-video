import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, Img, continueRender, delayRender, staticFile } from "remotion";
import { loadFont as loadNoto } from "@remotion/google-fonts/NotoSansKR";
import { loadFont as loadJua } from "@remotion/google-fonts/Jua";
import { loadFont as loadSerif } from "@remotion/google-fonts/NotoSerifKR";
import { loadFont as loadGaegu } from "@remotion/google-fonts/Gaegu";
import { KMO_PHOTO, ThumbFont, ThumbLine, ThumbnailProps } from "./variants";

// 글꼴마다 있는 굵기가 달라서(주아·쑤라운드는 한 가지) 큰 줄/작은 줄/이름에 쓸 굵기를 따로 적는다.
// 없는 굵기를 주면 브라우저가 억지로 굵게 만들어 글자가 뭉개진다.
type FontSpec = { family: string; heavy: number; mid: number; light: number; load: () => Promise<unknown> };
const quiet = { ignoreTooManyRequestsWarning: true };
const FONTS: Record<ThumbFont, () => FontSpec> = {
  noto: () => {
    const f = loadNoto("normal", { weights: ["500", "700", "900"], ...quiet });
    return { family: f.fontFamily, heavy: 900, mid: 700, light: 500, load: f.waitUntilDone };
  },
  serif: () => {
    const f = loadSerif("normal", { weights: ["500", "700", "900"], ...quiet });
    return { family: f.fontFamily, heavy: 900, mid: 700, light: 500, load: f.waitUntilDone };
  },
  jua: () => {
    const f = loadJua("normal", { weights: ["400"], ...quiet });
    return { family: f.fontFamily, heavy: 400, mid: 400, light: 400, load: f.waitUntilDone };
  },
  gaegu: () => {
    const f = loadGaegu("normal", { weights: ["400", "700"], ...quiet });
    return { family: f.fontFamily, heavy: 700, mid: 700, light: 400, load: f.waitUntilDone };
  },
  // 쇼츠 제목에 쓰는 글꼴(public/thumb/fonts — 저장소에는 없고 shorts-remaster/fonts 에서 복사)
  ssurround: () => ({
    family: "Cafe24Ssurround",
    heavy: 400,
    mid: 400,
    light: 400,
    load: async () => {
      const face = new FontFace("Cafe24Ssurround", `url(${staticFile("thumb/fonts/Cafe24Ssurround.ttf")})`);
      document.fonts.add(await face.load());
    },
  }),
};

const MAX_TEXT_W = 680; // 헤드라인은 왼쪽 약 55% 안 — 얼굴을 가리지 않게
const DEFAULT_NAME = "카이스트 수학 박사 이강준T";
// 묶음 안 간격(px): 키커 ↔ 헤드라인, 헤드라인 줄 사이, 헤드라인 ↔ 이름
const GAP_KICKER = 30;
const GAP_LINE = 6;
const GAP_NAME = 30;

// 마스킹 테이프의 톱니 끝: 왼쪽은 아래→위, 오른쪽은 위→아래로 지그재그
const TEETH = 5;
const zig = (xIn: string, xOut: string, down: boolean) =>
  Array.from({ length: TEETH * 2 + 1 }, (_, i) => {
    const y = ((down ? i : TEETH * 2 - i) / (TEETH * 2)) * 100;
    return `${i % 2 ? xIn : xOut} ${y.toFixed(1)}%`;
  });
const TAPE_CLIP = `polygon(${[...zig("7px", "0px", false), ...zig("calc(100% - 7px)", "100%", true)].join(", ")})`;

// "앞 [[강조]] 뒤" → 조각 배열
const pieces = (text: string) =>
  text
    .split(/(\[\[.*?\]\])/)
    .filter(Boolean)
    .map((p) => (p.startsWith("[[") ? { text: p.slice(2, -2), highlight: true } : { text: p, highlight: false }));

// 크레파스로 굵게 한 번 그은 듯한 밑줄: 선을 노이즈로 흔들어 가장자리를 거칠게 하고, 고운 노이즈로 군데군데 비워 종이 결을 낸다.
const CrayonStroke: React.FC<{ color: string; size: number }> = ({ color, size }) => (
  <svg
    viewBox="0 0 1000 60"
    preserveAspectRatio="none"
    style={{
      position: "absolute",
      left: "-1%",
      width: "102%",
      bottom: -Math.round(size * 0.26),
      height: Math.round(size * 0.36),
      overflow: "visible",
    }}
  >
    <defs>
      <filter id="crayon" x="-5%" y="-60%" width="110%" height="220%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03 0.09" numOctaves="2" seed="4" result="wobble" />
        <feDisplacementMap in="SourceGraphic" in2="wobble" scale="9" xChannelSelector="R" yChannelSelector="G" result="rough" />
        <feTurbulence type="fractalNoise" baseFrequency="0.55 0.9" numOctaves="2" seed="11" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3.0 0 0 0 -0.6" result="holes" />
        <feComposite in="rough" in2="holes" operator="in" />
      </filter>
    </defs>
    <g filter="url(#crayon)" fill="none" stroke={color} strokeLinecap="round">
      <path d="M18,32 C180,16 380,42 600,26 S870,16 982,30" strokeWidth="30" />
    </g>
  </svg>
);

const Line: React.FC<{
  line: ThumbLine;
  accent: string;
  ready: boolean;
  first: boolean;
  underline: boolean | "crayon";
  maxWidth: number;
  font: FontSpec;
}> = ({ line, accent, ready, first, underline, maxWidth, font }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(line.size);
  const [handle] = useState(() => delayRender(`헤드라인 폭 맞추기: ${line.text}`));

  useEffect(() => {
    if (!ready || !ref.current) return;
    // 지정 크기로 잰 폭이 한도를 넘으면 그 비율만큼 줄인다
    const w = ref.current.getBoundingClientRect().width;
    if (w > maxWidth) setSize(Math.floor((line.size * maxWidth) / w));
    continueRender(handle);
  }, [ready, handle, line.size, maxWidth]);

  return (
    <div
      ref={ref}
      style={{
        alignSelf: "flex-start",
        marginTop: first ? 0 : GAP_LINE,
        marginLeft: -4, // 굵은 글자의 왼쪽 여백만큼 당겨 키커·이름과 왼쪽 끝을 맞춘다
        fontSize: size,
        fontWeight: line.weight === 700 || line.weight === 500 ? font.mid : font.heavy,
        letterSpacing: size >= 80 ? -3 : -1,
        lineHeight: 1.08,
        color: line.dim ? "rgba(255,255,255,.8)" : "#fff",
        whiteSpace: "pre",
      }}
    >
      {pieces(line.text).map((p, i) => (
        <span
          key={i}
          style={
            p.highlight
              ? {
                  color: accent,
                  position: "relative",
                  display: "inline-block",
                  // 곧은 밑줄: 글자 아래쪽에 깔리는 강조색 띠(외곽선·박스가 아님)
                  ...(underline === true
                    ? {
                        backgroundImage: `linear-gradient(${accent}, ${accent})`,
                        backgroundRepeat: "no-repeat",
                        backgroundSize: `100% ${Math.round(size * 0.07)}px`,
                        backgroundPosition: "0 100%",
                        paddingBottom: Math.round(size * 0.04),
                      }
                    : {}),
                }
              : undefined
          }
        >
          {p.text}
          {p.highlight && underline === "crayon" ? <CrayonStroke color={accent} size={size} /> : null}
        </span>
      ))}
    </div>
  );
};

export const Thumbnail: React.FC<ThumbnailProps> = ({
  lines,
  accent,
  kicker,
  name = DEFAULT_NAME,
  photo = KMO_PHOTO,
  underline = false,
  maxWidth = MAX_TEXT_W,
  font: fontId = "noto",
  kickerStyle = "plain",
  profile,
}) => {
  const [font] = useState(() => FONTS[fontId]());
  const [hand] = useState(() => FONTS.gaegu()); // 포스트잇 손글씨
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("글꼴 불러오기"));

  useEffect(() => {
    Promise.all([font.load(), hand.load()]).then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [font, hand, handle]);

  const tape = kickerStyle === "tape";

  return (
    <AbsoluteFill
      style={{
        fontFamily: font.family,
        background: "radial-gradient(circle at 78% 45%, #2b2f36 0%, #121417 55%, #0a0b0d 100%)",
        overflow: "hidden",
      }}
    >
      {/* 인물 뒤 조명 */}
      <div
        style={{
          position: "absolute",
          right: 80,
          top: 60,
          width: 620,
          height: 620,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,255,255,.10) 0%, rgba(255,255,255,0) 65%)",
        }}
      />
      <Img
        src={staticFile(photo.src)}
        style={{
          position: "absolute",
          left: photo.left,
          top: photo.top,
          width: photo.width,
          filter: "drop-shadow(0 0 1.5px rgba(255,255,255,.35)) drop-shadow(0 20px 40px rgba(0,0,0,.6))",
        }}
      />
      {profile ? (
        // 프로필: 인물 오른쪽 어깨 옆에 작은 노란 포스트잇(손글씨) + 인물을 가리키는 휜 화살표
        <>
          <svg width="92" height="64" viewBox="0 0 92 64" style={{ position: "absolute", right: 96, top: 372, overflow: "visible" }}>
            <g fill="none" stroke="rgba(255,255,255,.88)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M86,54 C78,22 46,8 10,18" />
              <path d="M24,6 L9,18 L26,29" />
            </g>
          </svg>
          <div
            style={{
              position: "absolute",
              right: 18,
              top: 436,
              transform: "rotate(3deg)",
              filter: "drop-shadow(0 8px 10px rgba(0,0,0,.45))",
            }}
          >
            <div
              style={{
                padding: "15px 16px 9px",
                background: "linear-gradient(180deg, #ecd66a 0%, #f8e786 16%, #fbec93 100%)",
                borderRadius: "2px 2px 12px 3px / 2px 2px 4px 3px",
                fontFamily: hand.family,
                color: "#23262b",
                textAlign: "left",
                letterSpacing: -1,
                whiteSpace: "pre",
              }}
            >
              <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.05 }}>{profile.name}</div>
              {profile.lines.map((l, i) => (
                <div key={i} style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2, letterSpacing: -2 }}>
                  {l}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
      {/* 글자 묶음(키커 → 헤드라인 → 이름)을 세로 가운데에: 위·아래 여백이 같다 */}
      <div
        style={{
          position: "absolute",
          left: 76,
          top: 0,
          bottom: 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        {tape ? (
          // 마스킹 테이프: 살짝 기울인 강조색 띠(끝은 톱니), 글자는 어두운색
          <div
            style={{
              alignSelf: "flex-start",
              marginLeft: -10,
              marginBottom: GAP_KICKER - 4,
              transform: "rotate(-2.2deg)",
              filter: "drop-shadow(0 3px 5px rgba(0,0,0,.35))",
            }}
          >
            <div
              style={{
                padding: "9px 26px 10px",
                fontSize: 29,
                fontWeight: font.mid,
                letterSpacing: 0.5,
                lineHeight: 1,
                color: "#15171a",
                whiteSpace: "pre",
                // 반투명 테이프 느낌: 강조색 위에 옅은 세로결
                background: `repeating-linear-gradient(90deg, rgba(255,255,255,.10) 0 2px, rgba(255,255,255,0) 2px 9px), ${accent}`,
                opacity: 0.94,
                clipPath: TAPE_CLIP,
              }}
            >
              {kicker}
            </div>
          </div>
        ) : (
          <div
            style={{
              fontSize: 26,
              fontWeight: font.mid,
              letterSpacing: 1,
              lineHeight: 1,
              color: accent,
              whiteSpace: "pre",
              marginBottom: GAP_KICKER,
            }}
          >
            {kicker}
          </div>
        )}
        {lines.map((l, i) => (
          <Line key={i} line={l} accent={accent} ready={ready} first={i === 0} underline={underline} maxWidth={maxWidth} font={font} />
        ))}
        {name ? (
          <div
            style={{
              fontSize: 26,
              fontWeight: font.light,
              lineHeight: 1,
              color: "rgba(255,255,255,.85)",
              whiteSpace: "pre",
              marginTop: GAP_NAME,
            }}
          >
            {name}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
