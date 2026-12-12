import type { ListReelProps } from "./index";
import reelsJson from "../../data/reels.json";

// 목록 카드형 릴스 편별 데이터.
// - 첫 편(계산 실수 원인 8가지)은 아래 REEL_CALC.
// - 체크리스트 10편은 data/reels.json — 편마다 바뀌는 값만 적고, 나머지(CTA 4줄 등)는 REEL_DEFAULTS 를 쓴다.
// 강조색: 라임 #CDEC6A · 코랄 #EC8484 · 민트 #A2E2B0 · 오렌지 #E0835F · 하늘 #93D9F0

export const REEL_DEFAULTS = {
  videoStartSec: 0,
  videoLoopSec: 19,
  faceCrop: { x: 1575, y: 0, w: 204, h: 262 },
  worksheetCrop: { x: 690, y: 270, w: 540, h: 540 },
  worksheetBg: "#fefefe",
  faceSrc: null,
  faceStartSec: null,
  captions: null,
  videoBadge: null,
  highlightIndex: -1,
  highlightLabel: "가장 흔해요",
  checkGuide: "우리 아이에게 해당되는 번호를 세어 보세요",
  checkResult: null,
  layout: "split",
  singleCrop: null,
  draft: false,
  accent: "#EC8484",
  ctaLead: "우리 아이 얘기 같다면,",
  ctaItems: [
    { icon: "bookmark", text: "저장해 두고 하나씩 체크해 보세요" },
    { icon: "send", text: "같은 고민 하는 학부모님께 보내 주세요" },
    // 특정 편을 예고하지 않고 "체크리스트 시리즈"로 팔로우를 권한다
    { icon: "follow", text: "수학 공부 체크리스트, 다음 편도 이어져요", sub: "놓치지 않으려면 팔로우하세요" },
    // 초등 학부모 오픈카톡방 — 화면에는 주소를 적지 않고 프로필 링크로 안내한다
    { icon: "chat", text: "초등 학부모 카톡방에서도 만나요", sub: "프로필 링크에서 들어오세요" },
  ],
  handle: "@klee_castle",
  listSec: 14,
  ctaSec: 5,
  showGuide: false,
} satisfies Partial<ListReelProps>;

type ReelRequired = Pick<ListReelProps, "slug" | "videoSrc" | "kicker" | "headlineLines" | "items">;
export type ReelEntry = ReelRequired & Partial<ListReelProps> & { no: string; note?: string };

export const reelProps = (e: ReelEntry): ListReelProps => {
  // no·note 는 파일명·기록용이라 컴포넌트에는 넘기지 않는다
  const rest: Partial<ReelEntry> = { ...e };
  delete rest.no;
  delete rest.note;
  return { ...REEL_DEFAULTS, ...(rest as ReelRequired & Partial<ListReelProps>) };
};

export const REELS = reelsJson as ReelEntry[];
export const reelId = (e: ReelEntry) => `Reel-${e.no}-${e.slug}`;

export const REEL_CALC: ListReelProps = reelProps({
  no: "00",
  slug: "calc",
  // 원본: 2026-10-17 16-29-13.mp4 의 0:39:28~0:39:52 를 잘라 둔 것 (public/reel/calc-v2.mp4)
  videoSrc: "reel/calc-v2.mp4",
  videoStartSec: 3, // = 원본 0:39:31. 첫 1초부터 "= 28 × 42" 필기가 시작된다
  // 웹캠 칸(원본 x 1454~1920, y 0~262) 안에서 얼굴 쪽 세로 영역. 확대 배율 540÷262 = 2.06
  faceCrop: { x: 1575, y: 0, w: 204, h: 262 },
  // 필기가 써지는 오른쪽 풀이 칸. 마지막 줄이 원본 맨 아래라 영역을 아래로 내리고 넘친 부분은 종이 색으로 채운다
  worksheetCrop: { x: 1130, y: 650, w: 540, h: 540 },
  // 선생님 말 받아쓰기(소리는 끄고 자막으로). 시각은 영상 0초 기준
  captions: [
    { from: 0.9, to: 4.1, text: "[[28 × 42]]이고요" },
    { from: 4.1, to: 10.4, text: "이거를 하면 [[1176㎠]]" },
    { from: 10.6, to: 13.2, text: "이렇게 답이 됩니다" },
    { from: 13.4, to: 15.5, text: "자, 좀 이해가 됐을까요?" },
    { from: 15.5, to: 19, text: "두 개 비교하는 거,\n이해됐을까요?" },
  ],
  videoBadge: "실제 수업 영상",
  kicker: "초등 계산 실수",
  headlineLines: ["KAIST 박사가 본", "계산 실수 진짜 원인 8가지"],
  accent: "#EC8484",
  highlightIndex: 0,
  highlightLabel: "가장 흔해요",
  items: [
    "계산 실수는 대부분 집중력이 아니라 습관 문제",
    "실수가 잦은 아이일수록 암산을 너무 많이 함",
    "연습장 쓰는 법을 한 번도 배운 적이 없음",
    "자기가 쓴 숫자를 자기가 잘못 읽음 (6과 0, 1과 7)",
    "빨리 푸는 게 잘하는 거라고 생각함",
    "\"실수였어\"라고 넘기는 순간 절대 안 고쳐짐",
    "문제를 더 푸는 것보다 틀린 줄 찾는 연습이 먼저",
    "고학년 실수는 개념이 흔들린다는 신호일 때가 많음",
  ],
});
