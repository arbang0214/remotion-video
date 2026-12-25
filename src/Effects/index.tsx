// 자막·모션 효과(선택 기능): 완성본 위에 덧그리는 층.
// 영상 코드는 건드리지 않고, 효과 설정 파일(effects/<영상 이름>.json)을 props 로 받아 시각대로 그린다.
// 렌더는 투명 배경으로 뽑아 ffmpeg 로 완성본 위에 얹는다(.claude/skills/video-effects/scripts/apply.py).
import { loadFont } from "@remotion/google-fonts/GamjaFlower";
import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  interpolate,
  random,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { ArrowItem, EffectItem, EffectsConfig, IconItem, ImageItem, MarkKind, PanelItem, TextItem } from "./types";

const { fontFamily: HAND } = loadFont();

export const DEFAULT_INK = "#22242A";
export const DEFAULT_ACCENT = "#BEDE54";
const CRAYON_RED = "#E8483F";
const CRAYON_PINK = "#F2679B";
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const prog = (t: number, start: number, dur: number) =>
  interpolate(t, [start, start + dur], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });

const fadeOut = (t: number, out: number | undefined, d = 0.3) =>
  out === undefined ? 1 : interpolate(t, [out - d, out], [1, 0], CLAMP);

// 화살표: 선이 그려지듯 나타난다(길이를 1 로 놓고 점선 시작점을 민다)
const stroke = (p: number, color: string, width: number) => ({
  fill: "none",
  stroke: color,
  strokeWidth: width,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  pathLength: 1,
  strokeDasharray: 1,
  strokeDashoffset: 1 - p,
  opacity: p <= 0 ? 0 : 1,
});

// ── 표시(손그림) ── 글자 조각을 감싼 칸 위에 100×100 좌표로 그리고, 선 굵기는 화면 px 그대로 둔다

// 표시 선은 통째로 그려 두고, 왼쪽에서 오른쪽으로 닦아내듯 드러낸다(동그라미는 한 바퀴 돌며).
// 칸을 글자 폭에 맞춰 늘리기 때문에(선 굵기는 px 고정) 점선 방식으로는 길이가 어긋난다.
const line = (color: string, width: number) => ({
  fill: "none",
  stroke: color,
  strokeWidth: width,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  vectorEffect: "non-scaling-stroke" as const,
});
const wipe = (p: number, fromRight = false): string | undefined =>
  p >= 1 ? undefined : fromRight ? `inset(-60px -60px -60px ${(1 - p) * 100}%)` : `inset(-60px ${(1 - p) * 100}% -60px -60px)`;

const Mark: React.FC<{ kind: MarkKind; p: number; seed: string; accent: string; color?: string }> = ({
  kind,
  p,
  seed,
  accent,
  color,
}) => {
  const r = (i: number, a: number) => (random(`${seed}-${i}`) - 0.5) * 2 * a;
  const box: React.CSSProperties = { position: "absolute", overflow: "visible", pointerEvents: "none" };
  if (p <= 0) return null;
  if (kind === "crayon") {
    // 형광펜으로 한 번 그은 띠: 글자 뒤에 반투명 강조색, 위아래 가장자리만 살짝 삐뚤게
    const top = [0, 25, 50, 75, 100].map((x, i) => `${x},${(20 + r(i, 5)).toFixed(1)}`);
    const bot = [100, 75, 50, 25, 0].map((x, i) => `${x},${(92 + r(i + 10, 5)).toFixed(1)}`);
    return (
      <div style={{ ...box, left: "-4%", top: 0, width: "108%", height: "100%", zIndex: -1, clipPath: wipe(p) }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ ...box, left: 0, top: 0, width: "100%", height: "100%" }}>
          <polygon points={[...top, ...bot].join(" ")} fill={color ?? accent} opacity={0.85} />
        </svg>
      </div>
    );
  }
  if (kind === "underline") {
    // 크레파스로 굵게 두 번 겹쳐 그은 밑줄(갔다가 살짝 아래로 되돌아옴)
    const d1 = `M-3,${103 + r(1, 3)} Q25,${98 + r(2, 4)} 52,${104 + r(3, 3)} T104,${101 + r(4, 4)}`;
    const d2 = `M103,${110 + r(5, 3)} Q70,${113 + r(6, 3)} 45,${109 + r(7, 3)} T-1,${112 + r(8, 3)}`;
    return (
      <div style={{ ...box, left: 0, top: "5%", width: "100%", height: "100%", clipPath: wipe(p) }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ ...box, left: 0, top: 0, width: "100%", height: "100%", filter: "url(#fx-crayon)" }}>
          <path d={d1} {...line(color ?? accent, 17)} />
          <path d={d2} {...line(color ?? accent, 15)} />
        </svg>
      </div>
    );
  }
  if (kind === "circle") {
    // 한 바퀴 조금 넘게 도는 타원(끝이 살짝 어긋남). 칸을 넉넉히 잡고 안쪽에 그려, 돌아가며 드러나는 가림막에 잘리지 않게 한다
    const d = `M8,${12 + r(1, 4)} C40,${-22 + r(2, 5)} 112,${-8 + r(3, 5)} 108,52 C104,${118 + r(4, 5)} 4,${122 + r(5, 5)} -8,58 C-14,${14 + r(6, 5)} 30,${-10 + r(7, 4)} 66,${-6 + r(8, 4)}`;
    const mask = p >= 1 ? undefined : `conic-gradient(from -70deg, #000 ${p * 380}deg, transparent ${p * 380}deg)`;
    return (
      <div style={{ ...box, left: "-22%", top: "-28%", width: "144%", height: "156%", maskImage: mask, WebkitMaskImage: mask }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ ...box, left: 0, top: 0, width: "100%", height: "100%", filter: "url(#fx-crayon)" }}>
          <g transform="translate(14 15) scale(0.72)">
            <path d={d} {...line(color ?? CRAYON_PINK, 10)} />
          </g>
        </svg>
      </div>
    );
  }
  if (kind === "cross") {
    // 빨간 크레파스 엑스 — 글자 덩어리 전체(여러 줄이어도) 위에 크게 하나
    const a = interpolate(p, [0, 0.5], [0, 1], CLAMP);
    const b = interpolate(p, [0.5, 1], [0, 1], CLAMP);
    const st: React.CSSProperties = { ...box, left: "-4%", top: "-6%", width: "108%", height: "112%" };
    const sv: React.CSSProperties = { ...box, left: 0, top: 0, width: "100%", height: "100%", filter: "url(#fx-crayon)" };
    return (
      <>
        <div style={{ ...st, clipPath: wipe(a) }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={sv}>
            <path d={`M${2 + r(1, 2)},${6 + r(2, 5)} Q${48 + r(9, 4)},${46 + r(10, 4)} ${98 + r(3, 2)},${94 + r(4, 5)}`} {...line(color ?? CRAYON_RED, 14)} />
          </svg>
        </div>
        {b > 0 ? (
          <div style={{ ...st, clipPath: wipe(b, true) }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={sv}>
              <path d={`M${98 + r(5, 2)},${8 + r(6, 5)} Q${53 + r(11, 4)},${52 + r(12, 4)} ${3 + r(7, 2)},${95 + r(8, 5)}`} {...line(color ?? CRAYON_RED, 14)} />
            </svg>
          </div>
        ) : null}
      </>
    );
  }
  // check: 조각 오른쪽에 빨간 크레파스 체크(높이 기준 정사각형 칸)
  return (
    <div style={{ ...box, left: "100%", top: "-14%", height: "118%", aspectRatio: "1 / 1", marginLeft: "0.22em", clipPath: wipe(p) }}>
      <svg viewBox="0 0 100 100" style={{ ...box, left: 0, top: 0, width: "100%", height: "100%", filter: "url(#fx-crayon)" }}>
        <path d={`M${8 + r(1, 3)},${50 + r(2, 4)} Q${24 + r(7, 3)},${62 + r(8, 3)} ${36 + r(3, 3)},${84 + r(4, 3)} Q${58 + r(9, 4)},${40 + r(10, 4)} ${96 + r(5, 3)},${8 + r(6, 4)}`} {...line(color ?? CRAYON_RED, 12)} />
      </svg>
    </div>
  );
};

// ── 손글씨 글자 ── 줄마다 왼쪽에서 오른쪽으로 드러난다
const REVEAL_PER_CHAR = 0.045;
const lineDur = (line: string) => Math.max(0.25, line.replace(/\[\[|\]\]/g, "").length * REVEAL_PER_CHAR);

const HandText: React.FC<{ item: TextItem; t: number; ink: string; accent: string; id: string }> = ({ item, t, ink, accent, id }) => {
  const size = item.size ?? 68;
  const lines = item.text.split("\n");
  let cursor = item.at;
  const starts = lines.map((l) => {
    const s = cursor;
    cursor += lineDur(l);
    return s;
  });
  const markStart = item.markAt ?? cursor + 0.1;
  const markP = prog(t, markStart, 0.45);
  const wig = item.wiggle ? Math.sin((t - item.at) * 9) * 3 : 0;
  let segNo = 0;
  return (
    <div
      style={{
        position: "absolute",
        left: item.align === "right" ? undefined : item.x,
        right: item.align === "right" ? `calc(100% - ${item.x}px)` : undefined,
        top: item.y,
        fontFamily: HAND,
        fontSize: size,
        lineHeight: 1.22,
        color: item.color ?? ink,
        whiteSpace: "pre",
        textAlign: item.align ?? "left",
        transform: `rotate(${(item.rotate ?? 0) + wig}deg)`,
        transformOrigin: "left center",
        opacity: fadeOut(t, item.out, item.fadeOut),
        textShadow: "0 0 4px rgba(255,255,255,0.9)",
        isolation: "isolate",
      }}
    >
      {item.mark === "cross" ? <Mark kind="cross" p={markP} seed={`${id}-x`} accent={accent} color={item.markColor} /> : null}
      {lines.map((line, i) => {
        const p = prog(t, starts[i], lineDur(line));
        const parts = line.split(/(\[\[.*?\]\])/g).filter(Boolean);
        return (
          <div
            key={i}
            style={{
              width: "fit-content",
              marginLeft: item.align === "right" ? "auto" : undefined,
              // 표시가 칸 밖으로 조금 나가므로 다 드러난 뒤에는 넉넉히 열어 둔다
              clipPath: p >= 1 ? "inset(-60px -220px -60px -60px)" : `inset(-60px ${(1 - p) * 100}% -60px -60px)`,
            }}
          >
            {parts.map((part, j) => {
              if (!part.startsWith("[[")) return <span key={j}>{part}</span>;
              const inner = part.slice(2, -2);
              const seed = `${id}-${segNo++}`;
              return (
                <span key={j} style={{ position: "relative", display: "inline-block" }}>
                  {item.mark && item.mark !== "cross" ? <Mark kind={item.mark} p={markP} seed={seed} accent={accent} color={item.markColor} /> : null}
                  {inner}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

// ── 그림 ──
const Picture: React.FC<{ item: ImageItem; t: number; name: string }> = ({ item, t, name }) => {
  const { fps } = useVideoConfig();
  const enter = item.enter ?? "pop";
  const local = Math.max(0, t - item.at);
  const pop = spring({ frame: local * fps, fps, config: { damping: 13, stiffness: 170, mass: 0.7 } });
  const p = prog(t, item.at, 0.35);
  // swap: 앞 그림 자리에서 표정이 바뀌는 느낌 — 투명해지는 틈 없이 조금 작고 기운 채로 나와 톡 선다
  const swapPop = spring({ frame: local * fps, fps, config: { damping: 9, stiffness: 220, mass: 0.6 } });
  const scale = enter === "pop" ? interpolate(pop, [0, 1], [0.55, 1]) : enter === "swap" ? interpolate(swapPop, [0, 1], [0.8, 1]) : 1;
  const tilt = enter === "swap" ? interpolate(swapPop, [0, 1], [-9, 0]) : 0;
  const mv = item.to ? interpolate(t, [item.at, item.at + (item.moveDur ?? 1)], [0, 1], CLAMP) : 0;
  const moving = !!item.to && mv > 0 && mv < 1;
  const step = moving ? Math.floor(local / (item.altEvery ?? 0.14)) : 0;
  const src = moving && item.alt && step % 2 === 1 ? item.alt : item.src;
  const bob = moving && item.bob ? -Math.abs(Math.sin((local / (item.altEvery ?? 0.14)) * Math.PI)) * item.bob : 0;
  const left = item.to ? item.x + (item.to[0] - item.x) * mv : item.x;
  const top = (item.to ? item.y + (item.to[1] - item.y) * mv : item.y) + bob;
  const opacity = (enter === "wipe" || enter === "swap" || enter === "none" ? 1 : Math.min(1, p * 1.6)) * fadeOut(t, item.out, item.fadeOut);
  if (t < item.at) return null;
  return (
    <Img
      src={staticFile(`effects/${name}/${src}`)}
      style={{
        position: "absolute",
        left,
        top,
        width: item.w,
        opacity,
        transform: `rotate(${(item.rotate ?? 0) + tilt}deg) scale(${scale})`,
        transformOrigin: enter === "swap" ? "50% 100%" : undefined,
        clipPath: enter === "wipe" ? `inset(0 ${(1 - p) * 100}% 0 0)` : undefined,
        boxShadow: item.frame ? "0 6px 16px rgba(0,0,0,0.28)" : undefined,
        outline: item.frame ? "2px solid rgba(120,122,130,0.75)" : undefined,
        outlineOffset: -1,
      }}
    />
  );
};

// ── 화살표 ──
const Arrow: React.FC<{ item: ArrowItem; t: number; ink: string; accent: string; id: string }> = ({ item, t, ink, accent, id }) => {
  const { width, height } = useVideoConfig();
  const [x0, y0] = item.from;
  const [x1, y1] = item.to;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  const bend = item.bend ?? 6;
  // 가운데 조절점: 진행 방향의 왼쪽으로 bend 만큼
  const cx = (x0 + x1) / 2 + uy * bend;
  const cy = (y0 + y1) / 2 - ux * bend;
  const crayon = item.crayon !== false; // 기본은 강조색 크레파스 선
  const w = item.width ?? (crayon ? 11 : 6);
  const hl = Math.max(16, w * 3.2);
  // 화살촉 방향은 끝점에서의 접선(조절점 → 끝점)
  const tl = Math.hypot(x1 - cx, y1 - cy) || 1;
  const tx = (x1 - cx) / tl;
  const ty = (y1 - cy) / tl;
  const j = (i: number) => (random(`${id}-${i}`) - 0.5) * 4;
  const wing = (sign: number) => {
    const ang = 0.5 * sign;
    const bx = -(tx * Math.cos(ang) - ty * Math.sin(ang));
    const by = -(tx * Math.sin(ang) + ty * Math.cos(ang));
    return `${x1 + bx * hl + j(sign + 5)},${y1 + by * hl + j(sign + 9)}`;
  };
  const body = prog(t, item.at, 0.35);
  const head = prog(t, item.at + 0.3, 0.18);
  const color = item.color ?? (crayon ? accent : ink);
  return (
    <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, opacity: fadeOut(t, item.out, item.fadeOut), filter: crayon ? "url(#fx-crayon)" : undefined }}>
      <path d={`M${x0},${y0} Q${cx},${cy} ${x1},${y1}`} {...stroke(body, color, w)} />
      {item.head === false ? null : <path d={`M${wing(1)} L${x1},${y1} L${wing(-1)}`} {...stroke(head, color, w)} />}
    </svg>
  );
};

// ── 기호 ── 코드로 그리는 작은 기호(강조색 크레파스). pin: 지도 핀(세로축 회전) · target: 조준점(제자리 회전)
const Icon: React.FC<{ item: IconItem; t: number; accent: string }> = ({ item, t, accent }) => {
  const { fps } = useVideoConfig();
  if (t < item.at) return null;
  const local = t - item.at;
  const pop = spring({ frame: local * fps, fps, config: { damping: 12, stiffness: 180, mass: 0.6 } });
  const deg = item.spin === false ? 0 : local * (typeof item.spin === "number" ? item.spin : 90); // 도/초
  const color = item.color ?? accent;
  const scale = interpolate(pop, [0, 1], [0.3, 1]);
  const base: React.CSSProperties = { position: "absolute", left: item.x, top: item.y, overflow: "visible", opacity: fadeOut(t, item.out, item.fadeOut), filter: "url(#fx-crayon)" };
  if (item.icon === "pin") {
    // 지도 핀: 세로축을 중심으로 돈다(옆으로 얇아졌다 다시 펴짐)
    return (
      <svg viewBox="0 0 100 100" width={item.size} height={item.size} style={{ ...base, transform: `perspective(600px) scale(${scale}) rotateY(${deg}deg)`, transformOrigin: "50% 60%" }}>
        <path
          fillRule="evenodd"
          fill={color}
          d="M50,97 C44,86 17,60 17,37 A33,33 0 1 1 83,37 C83,60 56,86 50,97 Z M50,24 A13,13 0 1 0 50,50 A13,13 0 1 0 50,24 Z"
        />
      </svg>
    );
  }
  if (item.icon === "dot") {
    // 정거장 점: 속을 채운 크레파스 동그라미(돌지 않는다)
    return (
      <svg viewBox="0 0 100 100" width={item.size} height={item.size} style={{ ...base, transform: `scale(${scale})` }}>
        <circle cx={50} cy={50} r={40} fill={color} />
      </svg>
    );
  }
  if (item.icon === "flag") {
    // 목표 깃발: 먹색 깃대 + 강조색 깃발(살짝 펄럭임). 깃대 아래끝이 (x + size*0.22, y + size)
    const sway = Math.sin(local * 5) * 4;
    return (
      <svg viewBox="0 0 100 100" width={item.size} height={item.size} style={{ ...base, transform: `scale(${scale})`, transformOrigin: "22% 100%" }}>
        <path d={`M24,12 L${82 + sway},${24 + sway * 0.4} L${74 + sway},40 L${84 + sway},${56 - sway * 0.4} L24,60 Z`} fill={color} />
        <path d="M22,6 L22,98" fill="none" stroke="#22242A" strokeWidth={8} strokeLinecap="round" />
      </svg>
    );
  }
  const sw = Math.max(8, item.size * 0.13);
  return (
    <svg viewBox="0 0 100 100" width={item.size} height={item.size} style={{ ...base, transform: `scale(${scale}) rotate(${deg}deg)` }}>
      <g fill="none" stroke={color} strokeWidth={(sw / item.size) * 100} strokeLinecap="round">
        <circle cx={50} cy={50} r={33} />
        <circle cx={50} cy={50} r={9} fill={color} stroke="none" />
        <path d="M50,2 L50,26 M50,74 L50,98 M2,50 L26,50 M74,50 L98,50" />
      </g>
    </svg>
  );
};

// ── 옅은 판 ── 도식 뒤에 깔아 영상 위에서도 읽히게
const Panel: React.FC<{ item: PanelItem; t: number }> = ({ item, t }) => (
  <div
    style={{
      position: "absolute",
      left: item.x,
      top: item.y,
      width: item.w,
      height: item.h,
      borderRadius: item.radius ?? 28,
      background: item.color ?? "#FFFFFF",
      opacity: (item.opacity ?? 0.8) * prog(t, item.at, 0.35) * fadeOut(t, item.out, item.fadeOut),
      boxShadow: "0 4px 18px rgba(40,40,60,0.10)",
    }}
  />
);

// 크레파스 질감: 가장자리를 울퉁불퉁하게 밀고(변위), 군데군데 덜 칠해진 알갱이를 뺀다
const Defs: React.FC = () => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      <filter id="fx-crayon" x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="wob" />
        <feDisplacementMap in="SourceGraphic" in2="wob" scale="7" xChannelSelector="R" yChannelSelector="G" result="rough" />
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -9 5.6" result="holes" />
        <feComposite in="rough" in2="holes" operator="in" />
      </filter>
    </defs>
  </svg>
);

const key = (item: EffectItem, i: number) => `${i}-${item.type}-${item.at}`;

export const EffectsOverlay: React.FC<EffectsConfig> = (cfg) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const ink = cfg.ink ?? DEFAULT_INK;
  const accent = cfg.accent ?? DEFAULT_ACCENT;
  return (
    <AbsoluteFill>
      {cfg.preview ? <OffthreadVideo src={staticFile(cfg.preview)} /> : null}
      <Defs />
      {cfg.items.map((item, i) => {
        // 아직 안 나왔거나 이미 사라진 것은 그리지 않는다
        if (t < item.at - 0.05 || (item.out !== undefined && t > item.out)) return null;
        const id = key(item, i);
        if (item.type === "text") return <HandText key={id} id={id} item={item} t={t} ink={ink} accent={accent} />;
        if (item.type === "image") return <Picture key={id} item={item} t={t} name={cfg.name} />;
        if (item.type === "panel") return <Panel key={id} item={item} t={t} />;
        if (item.type === "icon") return <Icon key={id} item={item} t={t} accent={accent} />;
        return <Arrow key={id} id={id} item={item} t={t} ink={ink} accent={accent} />;
      })}
    </AbsoluteFill>
  );
};

export const EMPTY_EFFECTS: EffectsConfig = { name: "none", width: 1920, height: 1080, fps: 30, duration: 1, items: [] };
