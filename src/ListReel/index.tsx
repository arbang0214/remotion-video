import React, { useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Loop, OffthreadVideo, cancelRender, continueRender, delayRender, staticFile, useVideoConfig } from "remotion";
import { loadFont as loadJua } from "@remotion/google-fonts/Jua";

// 목록 카드형 릴스 — 위: 수업 영상(반복) / 가운데: 알약 제목 / 아래: 번호 목록 카드
// 1080×1920. 0프레임부터 제목·목록이 모두 보인다(움직이는 것은 위쪽 영상뿐).
// 다음 편은 props(title·items·videoSrc·accent)만 바꿔 다시 렌더한다 — 데이터는 ./episodes.ts

export type ListReelProps = {
  /** public/ 기준 경로(예: "reel/calc.mp4") 또는 http(s) 주소 */
  videoSrc: string;
  /** 영상에서 쓰기 시작할 시각(초) */
  videoStartSec: number;
  /** 반복할 구간 길이(초) */
  videoLoopSec: number;
  /** 줌 화면 등에서 쓸 부분만 고를 때 — 원본 픽셀 기준 */
  videoCrop?: { x: number; y: number; w: number; h: number } | null;
  title: string;
  items: string[];
  accent: string;
  durationSec: number;
  showGuide: boolean;
};

export const LIST_REEL_FPS = 30;

const { fontFamily: JUA } = loadJua("normal", { weights: ["400"], ignoreTooManyRequestsWarning: true });
const PRETENDARD = "Pretendard";
const NAME = "KAIST 학·석·박사 이강준T";

// 레이아웃 값 (1080×1920 기준)
const VIDEO_H = 720;
const PILL_MAX_W = 980;
const PILL_FONT = 50;
const PILL_FONT_MIN = 30;
const CARD = { left: 60, top: 820, width: 960, radius: 28, padV: 48, padH: 44 };
const LIST_FONT = 38;
const LIST_FONT_MIN = 34;
const ROW_GAP = 22;
const NUM_W = 64;
const SAFE_BOTTOM = 1560; // 이 아래는 인스타 캡션·버튼이 덮는다
const SAFE_RIGHT = 140; // 오른쪽 좋아요·공유 버튼 자리
// 목록 글자가 오른쪽 버튼 자리(1080-140=940)를 넘지 않게 하는 줄 너비
const TEXT_MAX_W = 1080 - SAFE_RIGHT - (CARD.left + CARD.padH + NUM_W);

let pretendardPromise: Promise<unknown> | null = null;
const loadPretendard = () => {
  if (!pretendardPromise) {
    const faces: [string, string][] = [
      ["500", "Pretendard-Medium.woff2"],
      ["600", "Pretendard-SemiBold.woff2"],
      ["800", "Pretendard-ExtraBold.woff2"],
    ];
    pretendardPromise = Promise.all(
      faces.map(async ([weight, file]) => {
        const face = new FontFace(PRETENDARD, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight });
        await face.load();
        document.fonts.add(face);
      }),
    ).then(() => document.fonts.ready);
  }
  return pretendardPromise;
};

const resolveSrc = (src: string) => (/^(https?:|file:|blob:|data:)/.test(src) ? src : staticFile(src));

const TopVideo: React.FC<Pick<ListReelProps, "videoSrc" | "videoStartSec" | "videoLoopSec" | "videoCrop">> = ({ videoSrc, videoStartSec, videoLoopSec, videoCrop }) => {
  const { fps, width } = useVideoConfig();
  const loopFrames = Math.max(1, Math.round(videoLoopSec * fps));
  const startFrom = Math.round(videoStartSec * fps);
  const src = resolveSrc(videoSrc);
  let video: React.ReactNode;
  if (videoCrop) {
    // 고른 부분(x·y·w·h)이 칸을 꽉 채우도록 확대하고 가운데에 맞춘다. 영상은 원본 크기 그대로 두고 통째로 옮긴다.
    const s = Math.max(width / videoCrop.w, VIDEO_H / videoCrop.h);
    const tx = (width - videoCrop.w * s) / 2 - videoCrop.x * s;
    const ty = (VIDEO_H - videoCrop.h * s) / 2 - videoCrop.y * s;
    video = (
      <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${s})` }}>
        <OffthreadVideo muted src={src} startFrom={startFrom} style={{ display: "block", maxWidth: "none" }} />
      </div>
    );
  } else {
    video = <OffthreadVideo muted src={src} startFrom={startFrom} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
  }
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width, height: VIDEO_H, overflow: "hidden", background: "#000" }}>
      <Loop durationInFrames={loopFrames}>{video}</Loop>
    </div>
  );
};

const Guide: React.FC = () => {
  const box: React.CSSProperties = { position: "absolute", boxSizing: "border-box", border: "4px dashed #FF2D55", background: "rgba(255,45,85,.12)" };
  const tag: React.CSSProperties = { position: "absolute", fontFamily: PRETENDARD, fontWeight: 600, fontSize: 24, color: "#fff", background: "#FF2D55", padding: "4px 10px" };
  return (
    <AbsoluteFill>
      <div style={{ ...box, left: 0, top: SAFE_BOTTOM, width: 1080, height: 1920 - SAFE_BOTTOM }} />
      <div style={{ ...tag, left: 0, top: SAFE_BOTTOM }}>y {SAFE_BOTTOM} 아래 — 캡션·버튼이 덮는 곳</div>
      <div style={{ ...box, left: 1080 - SAFE_RIGHT, top: 0, width: SAFE_RIGHT, height: SAFE_BOTTOM }} />
      <div style={{ ...tag, right: 0, top: VIDEO_H + 60, width: SAFE_RIGHT, boxSizing: "border-box", fontSize: 20, textAlign: "center" }}>오른쪽 {SAFE_RIGHT}px 버튼 자리</div>
      <div style={{ position: "absolute", left: (1080 - PILL_MAX_W) / 2, top: VIDEO_H - 70, width: PILL_MAX_W, height: 140, boxSizing: "border-box", border: "2px dashed #2D7BFF" }} />
    </AbsoluteFill>
  );
};

export const ListReel: React.FC<ListReelProps> = ({ videoSrc, videoStartSec, videoLoopSec, videoCrop, title, items, accent, showGuide }) => {
  const [handle] = useState(() => delayRender("ListReel: 폰트 로딩·글자 크기 맞추기"));
  const [fontsReady, setFontsReady] = useState(false);
  const [pillFont, setPillFont] = useState(PILL_FONT);
  const [listFont, setListFont] = useState(LIST_FONT);
  const pillRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    loadPretendard()
      .then(() => setFontsReady(true))
      .catch((e) => cancelRender(e));
  }, []);

  // 폰트가 준비된 뒤 실제 크기를 재서 맞춘다: 알약 폭 ≤ 980, 카드+이름 아래 끝 ≤ 1560
  useLayoutEffect(() => {
    if (!fontsReady || !pillRef.current || !bottomRef.current) return;
    if (pillRef.current.offsetWidth > PILL_MAX_W && pillFont > PILL_FONT_MIN) {
      setPillFont(pillFont - 1);
      return;
    }
    const bottom = bottomRef.current.offsetTop + bottomRef.current.offsetHeight;
    if (bottom > SAFE_BOTTOM) {
      if (listFont > LIST_FONT_MIN) {
        setListFont(listFont - 1);
        return;
      }
      cancelRender(
        new Error(
          `ListReel: 목록이 안전 영역을 넘습니다(아래 끝 y=${Math.round(bottom)} > ${SAFE_BOTTOM}, 글자 ${LIST_FONT_MIN}px까지 줄임). 목록 줄 수나 문장 길이를 줄이세요.`,
        ),
      );
      return;
    }
    continueRender(handle);
  }, [fontsReady, pillFont, listFont, title, items, handle]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#F7F5F2",
        backgroundImage: "linear-gradient(rgba(0,0,0,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,.06) 1px, transparent 1px)",
        backgroundSize: "40px 40px",
      }}
    >
      <TopVideo videoSrc={videoSrc} videoStartSec={videoStartSec} videoLoopSec={videoLoopSec} videoCrop={videoCrop} />

      {/* 제목 알약: 영상 칸 아래 경계(y=720)에 걸친다 */}
      <div style={{ position: "absolute", left: 0, top: VIDEO_H, width: 1080, height: 0, display: "flex", justifyContent: "center", alignItems: "center" }}>
        <div
          ref={pillRef}
          style={{
            flexShrink: 0,
            height: 104,
            padding: "0 44px",
            borderRadius: 999,
            background: "#fff",
            boxShadow: "0 6px 20px rgba(0,0,0,.18)",
            display: "flex",
            alignItems: "center",
            fontFamily: JUA,
            fontSize: pillFont,
            color: "#111",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </div>
      </div>

      {/* 목록 카드 + 이름 */}
      <div ref={bottomRef} style={{ position: "absolute", left: CARD.left, top: CARD.top, width: CARD.width }}>
        <div
          style={{
            boxSizing: "border-box",
            background: "#2A2A2A",
            borderRadius: CARD.radius,
            padding: `${CARD.padV}px ${CARD.padH}px`,
            display: "flex",
            flexDirection: "column",
            gap: ROW_GAP,
            fontFamily: PRETENDARD,
            fontSize: listFont,
            lineHeight: 1.4,
            color: "#fff",
          }}
        >
          {items.map((item, i) => (
            <div key={i} style={{ display: "flex" }}>
              <div style={{ flex: `0 0 ${NUM_W}px`, fontWeight: 800, color: accent }}>{i + 1}</div>
              <div style={{ fontWeight: 600, maxWidth: TEXT_MAX_W, wordBreak: "keep-all" }}>{item}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 24, textAlign: "center", fontFamily: PRETENDARD, fontWeight: 500, fontSize: 28, lineHeight: 1.2, color: "#555" }}>{NAME}</div>
      </div>

      {showGuide ? <Guide /> : null}
    </AbsoluteFill>
  );
};
