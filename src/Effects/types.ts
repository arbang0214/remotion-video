// 영상별 효과 설정 파일(effects/<영상 이름>.json)의 형식. 시각은 모두 "완성본 안 초".
// 설명과 예시 요청문은 effects/CATALOG.md.

export type MarkKind = "underline" | "circle" | "crayon" | "cross" | "check";

type Base = {
  at: number; // 나타나는 시각(초)
  out?: number; // 사라지는 시각(초). 없으면 끝까지
  fadeOut?: number; // 사라지는 데 걸리는 시간(초), 기본 0.3
  note?: string; // 사람이 읽는 메모(어느 말에 맞춘 것인지)
  // 효과음(선택) — 화면이 아니라 합성 스크립트(apply.py)가 섞는다. 파일: public/effects/sfx/<이름>.mp3
  sfx?: string; // 나올 때 나는 소리
  sfxAt?: number; // 소리 시각(기본 at)
  sfxVolume?: number; // 기본 0.35
  markSfx?: string; // 표시(엑스 등)가 그려질 때(markAt) 나는 소리
  markSfxVolume?: number;
};

// 손글씨 글자. 줄바꿈은 \n, 표시(mark)를 줄 부분은 [[ ]] 로 감싼다(없으면 글자만)
export type TextItem = Base & {
  type: "text";
  text: string;
  x: number; // 왼쪽 위(px). align 이 right 면 오른쪽 위
  y: number;
  size?: number; // 글자 크기(px), 기본 68
  color?: string; // 기본 설정의 ink
  align?: "left" | "right";
  rotate?: number; // 기울기(도)
  mark?: MarkKind; // [[ ]] 부분에 그릴 표시
  markAt?: number; // 표시가 그려지기 시작하는 시각(초). 없으면 글자가 다 나온 직후
  markColor?: string;
  wiggle?: boolean; // 살짝 흔들림
};

// 사용자가 준 그림(PNG·JPG·SVG). 파일은 public/effects/<name>/ 에 두고 파일명으로 적는다
export type ImageItem = Base & {
  type: "image";
  src: string;
  x: number;
  y: number;
  w: number; // 화면에 놓는 폭(px). 높이는 비율대로
  enter?: "pop" | "fade" | "wipe" | "swap" | "none"; // 기본 pop. swap: 같은 자리의 앞 그림과 바뀔 때(표정 변화) — 바로 보이며 살짝 기울었다 톡 선다
  rotate?: number;
  to?: [number, number]; // 움직임(선택): at 부터 moveDur 초 동안 (x,y) → to 로 일정한 속도로 간다. 화면 밖 좌표도 된다
  moveDur?: number; // 기본 1
  alt?: string; // 움직이는 동안 src 와 번갈아 보일 둘째 그림(달리기 두 장) — 움직임이 끝나면 src 로 멈춘다
  altEvery?: number; // 번갈아 바뀌는 간격(초), 기본 0.14
  bob?: number; // 움직이는 동안 위아래로 통통 튀는 높이(px), 기본 0
  frame?: boolean; // 옅은 테두리 + 그림자(책 표지처럼 네모난 그림에), 기본 false
};

// 손으로 그은 듯한 화살표. 그려지듯 나타난다
export type ArrowItem = Base & {
  type: "arrow";
  from: [number, number];
  to: [number, number];
  bend?: number; // 휘는 정도(px, 진행 방향의 왼쪽이 +), 기본 6
  crayon?: boolean; // 강조색 크레파스 선(기본 true). false 면 먹색 가는 선
  color?: string;
  width?: number; // 선 굵기, 기본 11(크레파스) · 6(먹색)
  head?: boolean; // 화살촉, 기본 true
};

// 코드로 그리는 작은 기호(강조색 크레파스). pin: 지도 핀(세로축을 중심으로 돈다) · target: 조준점(제자리에서 돈다)
export type IconItem = Base & {
  type: "icon";
  icon: "pin" | "target" | "dot" | "flag"; // dot: 길 위 정거장 점 · flag: 목표 깃발(둘 다 돌지 않는다)
  x: number;
  y: number;
  size: number; // 한 변(px)
  spin?: boolean | number; // 도는 속도(도/초). 기본 90, false 면 멈춤
  color?: string;
};

// 옅은 판: 글자·도식 뒤에 깔아 영상 위에서도 읽히게 한다(둥근 네모, 서서히 나타남). 판 위에 올릴 항목보다 앞에 적는다
export type PanelItem = Base & {
  type: "panel";
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string; // 기본 흰색
  opacity?: number; // 기본 0.8
  radius?: number; // 기본 28
};

export type EffectItem = TextItem | ImageItem | ArrowItem | IconItem | PanelItem;

export type EffectsConfig = {
  name: string; // 그림 폴더 이름(public/effects/<name>/)
  video?: string; // 효과를 얹을 완성본 경로(저장소 기준) — 합성 스크립트가 읽는다
  preview?: string; // Studio 미리보기에서 밑에 깔 영상(public 기준 경로). 렌더할 때는 쓰지 않는다
  width: number;
  height: number;
  fps: number;
  duration: number; // 초
  ink?: string; // 글자·선 색, 기본 #22242A
  accent?: string; // 색칠 색, 기본 라임
  items: EffectItem[];
};
