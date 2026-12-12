import type { ListReelProps } from "./index";

// 목록 카드형 릴스 편별 데이터. 새 편은 여기에 하나 더 쓰고 Root.tsx 에 컴포지션을 추가하거나,
// `--props` 로 headlineLines·items·videoSrc 등만 바꿔 ListReel 을 다시 렌더한다.
// 강조색: 코랄 #EC8484(기본) · 라임 #CDEC6A · 민트 #A2E2B0 · 오렌지 #E0835F · 하늘 #93D9F0

export const REEL_CALC: ListReelProps = {
  // 원본: 2026-10-17 16-29-13.mp4 의 0:39:28~0:39:52 를 잘라 둔 것 (public/reel/calc-v2.mp4)
  videoSrc: "reel/calc-v2.mp4",
  videoStartSec: 3, // = 원본 0:39:31. 첫 1초부터 "= 28 × 42" 필기가 시작된다
  videoLoopSec: 19, // 전체 길이와 같아 영상 안에서는 반복이 없다(끝 5초는 고개를 들고 OK 손짓)
  // 웹캠 칸(원본 x 1454~1920, y 0~262) 안에서 얼굴 쪽 세로 영역. 확대 배율 540÷262 = 2.06
  faceCrop: { x: 1575, y: 0, w: 204, h: 262 },
  // 웹캠을 뺀, 필기가 써지는 오른쪽 풀이 칸. 마지막 줄이 원본 맨 아래라 영역을 아래로 내리고(원본 높이 1080 밖 110px),
  // 넘친 부분은 종이 색으로 채워 이름표 칩이 필기를 가리지 않게 한다
  worksheetCrop: { x: 1130, y: 650, w: 540, h: 540 },
  worksheetBg: "#fefefe",
  faceSrc: null,
  faceStartSec: null,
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
  highlightTag: "가장 흔해요",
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
  ctaLead: "우리 아이 얘기 같다면,",
  ctaItems: [
    { icon: "bookmark", text: "저장해 두고 하나씩 체크해 보세요" },
    { icon: "send", text: "같은 고민 하는 학부모님께 보내 주세요" },
    // 다음 편 주제는 미정 → 특정 편을 예고하지 않고 "체크리스트 시리즈"로 팔로우를 권한다
    { icon: "follow", text: "수학 공부 체크리스트, 다음 편도 이어져요", sub: "놓치지 않으려면 팔로우하세요" },
    // 초등 학부모 오픈카톡방 (litt.ly/klee_castle 에 걸린 주소, 2026-09 확인분)
    { icon: "chat", text: "초등 학부모 카톡방에서도 만나요", sub: "프로필 링크 · open.kakao.com/o/giv5x7Ai" },
  ],
  handle: "@klee_castle",
  listSec: 14,
  ctaSec: 5,
  showGuide: false,
};
