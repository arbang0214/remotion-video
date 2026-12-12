import React, { useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Loop, OffthreadVideo, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadJua } from "@remotion/google-fonts/Jua";

// 목록 카드형 릴스 v2 — 다크 차콜(유튜브 썸네일·아웃트로와 같은 톤)
// 위: 키커 + 2줄 헤드라인 / 가운데: 영상 칸(왼쪽 필기 · 오른쪽 얼굴) / 아래: 체크박스 목록 → 마지막 ctaSec 초는 행동 유도(CTA)
// 1080×1920. 0프레임부터 헤드라인·목록이 모두 보인다. 다음 편은 props 만 바꿔 다시 렌더한다 — 데이터는 ./episodes.ts

export type Crop = { x: number; y: number; w: number; h: number };
export type CtaIcon = "bookmark" | "send" | "follow" | "chat";
export type CtaItem = { icon: CtaIcon; text: string; sub?: string };

export type Caption = { from: number; to: number; text: string };

export type ListReelProps = {
  /** public/ 기준 경로(예: "reel/calc.mp4") 또는 http(s) 주소 */
  videoSrc: string;
  /** 영상에서 쓰기 시작할 시각(초) */
  videoStartSec: number;
  /** 반복할 구간 길이(초). 전체 길이 이상이면 반복 없이 이어진다 */
  videoLoopSec: number;
  /** 얼굴(웹캠) 영역 — 원본 픽셀. 세로형 420×540 칸에 들어간다 */
  faceCrop: Crop;
  /** 필기 영역 — 원본 픽셀. 536×540 칸에 들어간다 */
  worksheetCrop: Crop;
  /** 필기 영역이 원본 밖으로 넘칠 때 채울 종이 색(이름표 칩 밑에 필기가 깔리지 않게 아래로 내릴 때 쓴다) */
  worksheetBg?: string | null;
  /** 얼굴 칸에 다른 영상을 쓸 때(스튜디오 정면 촬영본 등). 없으면 videoSrc 를 같이 쓴다 */
  faceSrc?: string | null;
  faceStartSec?: number | null;
  /** 얼굴 칸 아래쪽 자막(초, 영상 시작 기준). [[ ]] 안은 강조색, 줄바꿈은 \\n */
  captions?: Caption[] | null;
  /** 영상 칸 오른쪽 위 표시(예: "실제 수업 영상"). 비우면 안 보인다 */
  videoBadge?: string | null;
  kicker: string;
  /** 2줄. 첫 줄 흰색, 둘째 줄 강조색 */
  headlineLines: string[];
  items: string[];
  /** 형광펜 + 태그를 붙일 줄(0부터). 없으면 -1 */
  highlightIndex: number;
  /** 형광펜 줄 끝 태그 문구 (예: "가장 흔해요", "제일 중요해요") */
  highlightLabel: string;
  /** 목록 위 안내 문장 */
  checkGuide: string;
  /** 목록 아래 한 줄(강조색). 없으면 안 보인다 */
  checkResult?: string | null;
  /** split = 왼쪽 필기 + 오른쪽 얼굴 / single = 960×540 한 화면(정면 촬영본) */
  layout: "split" | "single";
  /** single 일 때 쓸 부분(원본 px, 16:9). 없으면 화면 전체 */
  singleCrop?: Crop | null;
  /** true 면 화면 오른쪽 위에 "검토용 초안" 태그 */
  draft: boolean;
  /** 파일명용 */
  slug: string;
  accent: string;
  ctaLead: string;
  ctaItems: CtaItem[];
  handle: string;
  listSec: number;
  ctaSec: number;
  showGuide: boolean;
};

export const LIST_REEL_FPS = 30;
export const listReelDuration = (p: Pick<ListReelProps, "listSec" | "ctaSec">) => Math.round((p.listSec + p.ctaSec) * LIST_REEL_FPS);

const { fontFamily: JUA } = loadJua("normal", { weights: ["400"], ignoreTooManyRequestsWarning: true });
const PRETENDARD = "Pretendard";
const NAME = "KAIST 학·석·박사 이강준T";
const BG = "radial-gradient(circle at 50% 30%, #2b2f36 0%, #121417 55%, #0a0b0d 100%)";
const BG_FLAT = "#121417";

// 레이아웃 값 (1080×1920 기준)
const LEFT = 60;
const WIDTH = 960;
const HEAD_FONT = 76;
const HEAD_FONT_MIN = 48;
const VIDEO = { top: 400, h: 540, radius: 28, faceW: 420, gap: 4 };
const WORK_W = WIDTH - VIDEO.faceW - VIDEO.gap;
const HINT_TOP = 990;
const LIST_TOP = 1050;
const LIST_FONT = 36;
const LIST_FONT_MIN = 34;
const ROW_GAP = 18;
const ROW_GAP_MIN = 10;
const MAX_ITEMS = 8;
const BOX = 46;
const BOX_GAP = 18;
const SAFE_BOTTOM = 1560; // 이 아래는 인스타 캡션·버튼이 덮는다
const SAFE_RIGHT = 140; // 오른쪽 좋아요·공유 버튼 자리
const TEXT_MAX_W = 1080 - SAFE_RIGHT - (LEFT + BOX + BOX_GAP);
/** 얼굴 확대 배율이 이 값을 넘으면 흐릴 수 있다 → out/face-check.png 로 확인 */
export const FACE_ZOOM_WARN = 2.0;
export const faceZoom = (faceCrop: Crop) => VIDEO.h / faceCrop.h;

let pretendardPromise: Promise<unknown> | null = null;
const loadPretendard = () => {
  if (!pretendardPromise) {
    const faces: [string, string][] = [
      ["500", "Pretendard-Medium.woff2"],
      ["600", "Pretendard-SemiBold.woff2"],
      ["700", "Pretendard-Bold.woff2"],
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
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const hexToRgba = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

// 원본에서 crop 영역만 골라 칸(boxW×boxH)을 꽉 채운다. 영상은 원본 크기 그대로 두고 통째로 옮긴다.
const CropVideo: React.FC<{ src: string; startSec: number; loopSec: number; crop: Crop; boxW: number; boxH: number; style?: React.CSSProperties }> = ({ src, startSec, loopSec, crop, boxW, boxH, style }) => {
  const { fps } = useVideoConfig();
  const s = Math.max(boxW / crop.w, boxH / crop.h);
  const tx = (boxW - crop.w * s) / 2 - crop.x * s;
  const ty = (boxH - crop.h * s) / 2 - crop.y * s;
  return (
    <div style={{ position: "absolute", top: 0, width: boxW, height: boxH, overflow: "hidden", background: "#000", ...style }}>
      <Loop durationInFrames={Math.max(1, Math.round(loopSec * fps))}>
        <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${s})` }}>
          <OffthreadVideo muted src={resolveSrc(src)} startFrom={Math.round(startSec * fps)} style={{ display: "block", maxWidth: "none" }} />
        </div>
      </Loop>
    </div>
  );
};

const Icon: React.FC<{ kind: CtaIcon }> = ({ kind }) => {
  const p = { fill: "none", stroke: "#111", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg width={32} height={32} viewBox="0 0 32 32">
      {kind === "bookmark" ? <path {...p} d="M9 5h14v22l-7-6-7 6z" /> : null}
      {kind === "send" ? (
        <>
          <path {...p} d="M28 4 3 14l10 4 4 10z" />
          <path {...p} d="M28 4 13 18" />
        </>
      ) : null}
      {kind === "chat" ? (
        <>
          <path {...p} d="M5 6h22v15H15l-6 5v-5H5z" />
          <path {...p} d="M11 12h10M11 16h6" />
        </>
      ) : null}
      {kind === "follow" ? (
        <>
          <circle {...p} cx={13} cy={10} r={5} />
          <path {...p} d="M4 27c0-5 4-8.5 9-8.5s9 3.5 9 8.5" />
          <path {...p} d="M25 8v8M21 12h8" />
        </>
      ) : null}
    </svg>
  );
};

const Guide: React.FC = () => {
  const box: React.CSSProperties = { position: "absolute", boxSizing: "border-box", border: "4px dashed #FF2D55", background: "rgba(255,45,85,.14)" };
  const tag: React.CSSProperties = { position: "absolute", fontFamily: PRETENDARD, fontWeight: 600, fontSize: 24, color: "#fff", background: "#FF2D55", padding: "4px 10px" };
  return (
    <AbsoluteFill>
      <div style={{ ...box, left: 0, top: SAFE_BOTTOM, width: 1080, height: 1920 - SAFE_BOTTOM }} />
      <div style={{ ...tag, left: 0, top: SAFE_BOTTOM }}>y {SAFE_BOTTOM} 아래 — 캡션·버튼이 덮는 곳</div>
      <div style={{ ...box, left: 1080 - SAFE_RIGHT, top: 0, width: SAFE_RIGHT, height: SAFE_BOTTOM }} />
      <div style={{ ...tag, right: 0, top: 20, width: SAFE_RIGHT, boxSizing: "border-box", fontSize: 20, textAlign: "center" }}>오른쪽 {SAFE_RIGHT}px 버튼 자리</div>
    </AbsoluteFill>
  );
};

export const ListReel: React.FC<ListReelProps> = (props) => {
  const { videoSrc, videoStartSec, videoLoopSec, faceCrop, worksheetCrop, worksheetBg, faceSrc, faceStartSec, captions, videoBadge, kicker, headlineLines, items, highlightIndex, highlightLabel, checkGuide, checkResult, layout, singleCrop, draft, accent, ctaLead, ctaItems, handle, listSec, showGuide } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [handleId] = useState(() => delayRender("ListReel: 폰트 로딩·글자 크기 맞추기"));
  const [fontsReady, setFontsReady] = useState(false);
  const [headFont, setHeadFont] = useState(HEAD_FONT);
  const [listFont, setListFont] = useState(LIST_FONT);
  const [rowGap, setRowGap] = useState(ROW_GAP);
  const headRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    loadPretendard()
      .then(() => setFontsReady(true))
      .catch((e) => cancelRender(e));
  }, []);

  // 폰트가 준비된 뒤 실제 크기를 재서 맞춘다: 헤드라인 폭 ≤ 960, 목록 아래 끝 ≤ 1560
  useLayoutEffect(() => {
    if (!fontsReady || !headRef.current || !listRef.current || !ctaRef.current) return;
    if (items.length > MAX_ITEMS) {
      cancelRender(new Error(`ListReel: 목록이 ${items.length}줄입니다. 7~8줄만 허용합니다 — 줄 수를 줄이세요.`));
      return;
    }
    if (headRef.current.scrollWidth > WIDTH && headFont > HEAD_FONT_MIN) {
      setHeadFont(headFont - 2);
      return;
    }
    const bottom = LIST_TOP + listRef.current.offsetHeight;
    if (bottom > SAFE_BOTTOM) {
      if (listFont > LIST_FONT_MIN) {
        setListFont(listFont - 1);
        return;
      }
      if (rowGap > ROW_GAP_MIN) {
        setRowGap(rowGap - 2);
        return;
      }
      cancelRender(new Error(`ListReel: 목록이 안전 영역을 넘습니다(아래 끝 y=${Math.round(bottom)} > ${SAFE_BOTTOM}, 글자 ${LIST_FONT_MIN}px·줄 간격 ${ROW_GAP_MIN}px까지 줄임). 목록 줄 수나 문장 길이를 줄이세요.`));
      return;
    }
    const ctaBottom = ctaRef.current.offsetTop + ctaRef.current.offsetHeight;
    if (ctaBottom > SAFE_BOTTOM) {
      cancelRender(new Error(`ListReel: CTA가 안전 영역을 넘습니다(아래 끝 y=${Math.round(ctaBottom)} > ${SAFE_BOTTOM}). CTA 문구를 줄이세요.`));
      return;
    }
    continueRender(handleId);
  }, [fontsReady, headFont, listFont, rowGap, headlineLines, items, checkResult, ctaItems, handleId]);

  const sec = frame / fps;
  const current = captions?.find((c) => sec >= c.from && sec < c.to);
  const chip: React.CSSProperties = { padding: "10px 22px", borderRadius: 999, background: "rgba(0,0,0,.6)", fontFamily: PRETENDARD, fontWeight: 600, fontSize: 26, lineHeight: 1.2, color: "#fff", whiteSpace: "nowrap" };

  // 목록 → CTA 전환 (listSec 지점 기준: 0~15프레임 목록 퇴장, 10~30프레임 CTA 등장, 줄마다 6프레임씩 늦게)
  const t0 = Math.round(listSec * fps);
  const listOut = interpolate(frame, [t0, t0 + 15], [0, 1], clamp);
  const ctaIn = (i: number): React.CSSProperties => {
    const p = interpolate(frame, [t0 + 10 + i * 6, t0 + 30 + i * 6], [0, 1], clamp);
    return { opacity: p, transform: `translateY(${(1 - p) * 20}px)` };
  };

  return (
    <AbsoluteFill style={{ background: BG, backgroundColor: BG_FLAT }}>
      {/* 키커 */}
      <div style={{ position: "absolute", left: LEFT, top: 120, display: "flex", alignItems: "center", gap: 16, height: 44 }}>
        <div style={{ width: 56, height: 8, borderRadius: 4, background: accent }} />
        <div style={{ fontFamily: PRETENDARD, fontWeight: 700, fontSize: 34, letterSpacing: 1, color: accent, whiteSpace: "nowrap" }}>{kicker}</div>
      </div>

      {/* 헤드라인 2줄 */}
      <div ref={headRef} style={{ position: "absolute", left: 56, top: 170, width: WIDTH, fontFamily: JUA, fontSize: headFont, lineHeight: 1.15, whiteSpace: "nowrap" }}>
        {headlineLines.map((line, i) => (
          <div key={i} style={{ color: i === 0 ? "#fff" : accent }}>
            {line}
          </div>
        ))}
      </div>

      {/* 영상 칸: 왼쪽 필기 · 오른쪽 얼굴 */}
      <div style={{ position: "absolute", left: LEFT, top: VIDEO.top, width: WIDTH, height: VIDEO.h, borderRadius: VIDEO.radius, overflow: "hidden", background: BG_FLAT }}>
        {layout === "single" ? (
          <CropVideo src={videoSrc} startSec={videoStartSec} loopSec={videoLoopSec} crop={singleCrop ?? { x: 0, y: 0, w: 1920, h: 1080 }} boxW={WIDTH} boxH={VIDEO.h} style={{ left: 0 }} />
        ) : (
          <>
            <CropVideo src={videoSrc} startSec={videoStartSec} loopSec={videoLoopSec} crop={worksheetCrop} boxW={WORK_W} boxH={VIDEO.h} style={{ left: 0, background: worksheetBg || "#000" }} />
            <CropVideo src={faceSrc || videoSrc} startSec={faceSrc ? (faceStartSec ?? 0) : videoStartSec} loopSec={videoLoopSec} crop={faceCrop} boxW={VIDEO.faceW} boxH={VIDEO.h} style={{ right: 0 }} />
          </>
        )}
        {/* 얼굴 칸 오른쪽 위: 표시 칩 + 그 아래 작은 이름 글씨(배경 없음) */}
        <div style={{ position: "absolute", right: 20, top: 20, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          {videoBadge ? (
            <div style={{ ...chip, display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 12, height: 12, borderRadius: 6, background: accent }} />
              {videoBadge}
            </div>
          ) : null}
          <div style={{ paddingRight: 6, fontFamily: PRETENDARD, fontWeight: 600, fontSize: 21, lineHeight: 1.2, color: "rgba(0,0,0,.62)", whiteSpace: "nowrap" }}>{NAME}</div>
        </div>
        {current ? (
          <div style={{ position: "absolute", right: 0, width: layout === "single" ? WIDTH : VIDEO.faceW, bottom: 20, display: "flex", justifyContent: "center" }}>
            <div style={{ maxWidth: (layout === "single" ? 760 : VIDEO.faceW) - 32, boxSizing: "border-box", padding: "10px 22px", borderRadius: 18, background: "rgba(0,0,0,.72)", fontFamily: PRETENDARD, fontWeight: 700, fontSize: layout === "single" ? 36 : 32, lineHeight: 1.3, color: "#fff", textAlign: "center", whiteSpace: "pre-line", wordBreak: "keep-all" }}>
              {current.text.split(/(\[\[.*?\]\])/).map((part, i) =>
                part.startsWith("[[") ? (
                  <span key={i} style={{ color: accent }}>
                    {part.slice(2, -2)}
                  </span>
                ) : (
                  part
                ),
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* 체크 안내 + 목록 (CTA 구간에서 사라진다) */}
      <div style={{ opacity: 1 - listOut, transform: `translateY(${-20 * listOut}px)` }}>
        <div style={{ position: "absolute", left: LEFT, top: HINT_TOP, fontFamily: PRETENDARD, fontWeight: 500, fontSize: 30, lineHeight: 1.2, color: "rgba(255,255,255,.7)", whiteSpace: "nowrap" }}>{checkGuide}</div>
        <div ref={listRef} style={{ position: "absolute", left: LEFT, top: LIST_TOP, width: WIDTH, fontFamily: PRETENDARD }}>
          <div style={{ display: "flex", flexDirection: "column", gap: rowGap, fontSize: listFont, lineHeight: 1.35, color: "#fff" }}>
            {items.map((item, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: BOX_GAP }}>
                <div
                  style={{ flex: `0 0 ${BOX}px`, height: BOX, marginTop: Math.max(0, (listFont * 1.35 - BOX) / 2), boxSizing: "border-box", border: `2px solid ${accent}`, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 26, lineHeight: 1, color: accent }}
                >
                  {i + 1}
                </div>
                <div style={{ fontWeight: 600, maxWidth: TEXT_MAX_W, wordBreak: "keep-all", minHeight: BOX }}>
                  {i === highlightIndex ? (
                    <>
                      <span style={{ backgroundImage: `linear-gradient(to top, ${hexToRgba(accent, 0.35)} 45%, transparent 45%)`, padding: "0 4px", margin: "0 -4px", WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone" }}>{item}</span>
                      {highlightLabel ? (
                        <span style={{ display: "inline-block", verticalAlign: "middle", marginLeft: 16, marginTop: -4, padding: "5px 14px", borderRadius: 999, background: accent, color: "#111", fontWeight: 700, fontSize: 22, lineHeight: 1.2, whiteSpace: "nowrap" }}>{highlightLabel}</span>
                      ) : null}
                    </>
                  ) : (
                    item
                  )}
                </div>
              </div>
            ))}
          </div>
          {checkResult ? <div style={{ marginTop: 14, fontWeight: 600, fontSize: 30, lineHeight: 1.3, color: accent, whiteSpace: "nowrap" }}>{checkResult}</div> : null}
        </div>
      </div>

      {/* CTA 엔딩 */}
      <div style={{ position: "absolute", left: LEFT, top: 1000, fontFamily: JUA, fontSize: 56, lineHeight: 1.2, color: "#fff", whiteSpace: "nowrap", ...ctaIn(0) }}>{ctaLead}</div>
      <div ref={ctaRef} style={{ position: "absolute", left: LEFT, top: 1100, width: 1080 - SAFE_RIGHT - LEFT, display: "flex", flexDirection: "column", gap: ctaItems.length > 3 ? 24 : 34, fontFamily: PRETENDARD }}>
        {ctaItems.map((c, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 24, ...ctaIn(i + 1) }}>
            <div style={{ flex: "0 0 56px", height: 56, borderRadius: 28, background: accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon kind={c.icon} />
            </div>
            <div style={{ minHeight: 56, display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <div style={{ fontWeight: 600, fontSize: 38, lineHeight: 1.3, color: "#fff", wordBreak: "keep-all" }}>{c.text}</div>
              {c.sub ? <div style={{ marginTop: 6, fontWeight: 500, fontSize: 30, lineHeight: 1.3, color: "rgba(255,255,255,.7)", fontFeatureSettings: '"calt" 0, "liga" 0', fontVariantLigatures: "none" }}>{c.sub}</div> : null}
            </div>
          </div>
        ))}
        <div style={{ marginTop: 6, fontWeight: 700, fontSize: 34, lineHeight: 1.2, color: accent, ...ctaIn(ctaItems.length + 1) }}>{handle}</div>
      </div>

      {draft ? (
        <div style={{ position: "absolute", right: 40, top: 40, padding: "8px 18px", borderRadius: 10, background: "rgba(0,0,0,.7)", border: "1px solid rgba(255,255,255,.25)", fontFamily: PRETENDARD, fontWeight: 600, fontSize: 24, lineHeight: 1.2, color: "#fff" }}>검토용 초안</div>
      ) : null}

      {showGuide ? <Guide /> : null}
    </AbsoluteFill>
  );
};
