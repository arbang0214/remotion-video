import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, Img, continueRender, delayRender, staticFile } from "remotion";
import { loadFont } from "@remotion/google-fonts/NotoSansKR";
import { KMO_PHOTO, ThumbLine, ThumbnailProps } from "./variants";

// 헤드라인 900, 키커 700, 이름 500. 글꼴이 다 내려온 뒤에 폭을 재고 렌더한다.
const { fontFamily, waitUntilDone } = loadFont("normal", {
  weights: ["500", "700", "900"],
  ignoreTooManyRequestsWarning: true,
});

const MAX_TEXT_W = 680; // 헤드라인은 왼쪽 약 55% 안 — 얼굴을 가리지 않게
const DEFAULT_NAME = "카이스트 수학 박사 이강준T";
// 묶음 안 간격(px): 키커 ↔ 헤드라인, 헤드라인 줄 사이, 헤드라인 ↔ 이름
const GAP_KICKER = 30;
const GAP_LINE = 6;
const GAP_NAME = 30;

// "앞 [[강조]] 뒤" → 조각 배열
const pieces = (text: string) =>
  text
    .split(/(\[\[.*?\]\])/)
    .filter(Boolean)
    .map((p) => (p.startsWith("[[") ? { text: p.slice(2, -2), highlight: true } : { text: p, highlight: false }));

const Line: React.FC<{ line: ThumbLine; accent: string; ready: boolean; first: boolean; underline: boolean; maxWidth: number }> = ({
  line,
  accent,
  ready,
  first,
  underline,
  maxWidth,
}) => {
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
        fontWeight: line.weight ?? 900,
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
                  // 밑줄: 글자 아래쪽에 깔리는 강조색 띠(외곽선·박스가 아님)
                  ...(underline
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
}) => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("글꼴 불러오기"));

  useEffect(() => {
    waitUntilDone().then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);

  return (
    <AbsoluteFill
      style={{
        fontFamily,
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
        <div
          style={{
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: 1,
            lineHeight: 1,
            color: accent,
            whiteSpace: "pre",
            marginBottom: GAP_KICKER,
          }}
        >
          {kicker}
        </div>
        {lines.map((l, i) => (
          <Line key={i} line={l} accent={accent} ready={ready} first={i === 0} underline={underline} maxWidth={maxWidth} />
        ))}
        {name ? (
          <div
            style={{
              fontSize: 26,
              fontWeight: 500,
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
