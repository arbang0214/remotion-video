import type { ListReelProps } from "./index";

// 목록 카드형 릴스 편별 데이터. 새 편은 여기에 하나 더 쓰고 Root.tsx 에 컴포지션을 추가하거나,
// `--props` 로 title·items·videoSrc 만 바꿔 ListReel 을 다시 렌더한다.
// 강조색: 코랄 #EC8484(기본) · 라임 #CDEC6A · 민트 #A2E2B0 · 오렌지 #E0835F · 하늘 #93D9F0

export const REEL_CALC: ListReelProps = {
  videoSrc: "reel/calc.mp4",
  // 원본: 2026-10-09 08-07-47.mp4 의 0:50:08~0:50:28 을 잘라 둔 것(캠 칸의 학원 이름 글자는 배경색으로 덮음)
  videoStartSec: 10,
  videoLoopSec: 7.5,
  videoCrop: { x: 290, y: 0, w: 1620, h: 1080 },
  title: "KAIST 박사가 본 초등 계산 실수 진짜 원인 8가지",
  accent: "#EC8484",
  durationSec: 15,
  showGuide: false,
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
};
