// 유튜브 롱폼 썸네일(다크 차콜) — "테스트 및 비교"에 거는 문구 묶음.
// 한 줄 안에서 [[ ]] 로 감싼 부분만 강조색. 크기(size)는 1280×720 기준 px.
// 줄 위치는 적지 않는다: 키커·헤드라인·이름 묶음을 세로 가운데에 놓아 위·아래 여백이 같아진다.
export type ThumbLine = {
  text: string;
  size: number;
  weight?: 500 | 700 | 900; // 기본 900. 작은 앞줄은 700 으로 두면 큰 줄과 대비가 난다
  dim?: boolean; // 흰색 80% — 큰 줄을 돋보이게 하는 앞줄용
};

// noto: 고딕(기본) · ssurround: 쇼츠 제목 글꼴(둥근) · jua: 둥근 붓 · serif: 명조 · gaegu: 손글씨
export type ThumbFont = "noto" | "ssurround" | "jua" | "serif" | "gaegu";

export type ThumbPhoto = {
  src: string; // public/ 기준 경로(배경 없는 PNG)
  width: number; // 화면에 놓는 폭(px)
  left: number;
  top: number;
};

export type ThumbnailProps = {
  lines: ThumbLine[];
  accent: string;
  kicker: string;
  name?: string; // "" 이면 이름 줄을 뺀다
  photo?: ThumbPhoto;
  underline?: boolean | "crayon"; // 강조 단어 밑줄 — true: 곧은 띠, crayon: 크레파스로 그은 듯한 선
  font?: ThumbFont;
  kickerStyle?: "plain" | "tape"; // tape: 부제를 마스킹 테이프 띠 위에
  profile?: { name: string; lines: string[] }; // 인물 오른쪽 어깨 옆 작은 포스트잇: 굵은 이름 + 작은 줄(손글씨), 위에 인물을 가리키는 화살표
  maxWidth?: number; // 헤드라인 폭 한도(px), 기본 680. 얼굴에 닿지 않는 만큼만 넓힌다
};

// 쇼츠 썸네일과 같은 강조색
export const ACCENTS = {
  lime: "#CDEC6A",
  coral: "#EC8484",
  mint: "#A2E2B0",
  orange: "#E0835F",
  sky: "#93D9F0",
} as const;

// 인물 컷(임시본): 촬영본 한 장면에서 배경을 딴 것, 여백 없이 잘라 둠. 최종본이 오면 photo.src 만 바꾼다.
// 얼굴이 화면 높이의 약 1/3. 롱폼 고정 디자인은 얼굴 중심 x≈965(오른쪽 200px 은 포스트잇 자리).
export const KMO_PHOTO: ThumbPhoto = { src: "thumb/teacher_kmo_cutout.png", width: 700, left: 687, top: 160 };
// 1120 촬영본 정면 컷(손짓 없음, 눈 또렷한 프레임)
export const L03_PHOTO: ThumbPhoto = { src: "thumb/teacher_1120_cutout.png", width: 780, left: 558, top: 130 };

export type ThumbVariant = { id: string; props: ThumbnailProps };

// KMO·KJMO 핵심 질문 9가지(kj_L02)
export const KMO_VARIANTS: ThumbVariant[] = [
  {
    id: "A-lime",
    props: {
      accent: ACCENTS.lime,
      kicker: "KMO · KJMO 학부모 FAQ",
      lines: [
        { text: "초등 경시,", size: 104 },
        { text: "[[이것부터]]", size: 132 },
        { text: "하세요", size: 104 },
      ],
    },
  },
  {
    id: "B-coral",
    props: {
      accent: ACCENTS.coral,
      kicker: "KMO · KJMO 학부모 FAQ",
      lines: [
        { text: "KMO vs KJMO", size: 100 },
        { text: "우리 아이는", size: 104 },
        { text: "[[뭐부터?]]", size: 132 },
      ],
    },
  },
  {
    id: "C-orange",
    props: {
      accent: ACCENTS.orange,
      kicker: "학부모님이 제일 많이 묻는 9가지",
      lines: [
        { text: "경시 시작 전,", size: 104 },
        { text: "[[이것부터]]", size: 132 },
        { text: "확인하세요", size: 104 },
      ],
    },
  },
  {
    id: "D-mint",
    props: {
      accent: ACCENTS.mint,
      kicker: "수학경시 학부모 FAQ",
      lines: [
        { text: "선행 안 끝나도", size: 112 },
        { text: "경시 [[가능할까?]]", size: 112 },
      ],
    },
  },
  {
    id: "E-sky",
    props: {
      accent: ACCENTS.sky,
      kicker: "수학경시 학부모 FAQ",
      lines: [
        { text: "KMO·KJMO", size: 104 },
        { text: "[[차이,]]", size: 132 },
        { text: "초등은 여기부터", size: 96 },
      ],
    },
  },
];

// 수학 선행 핵심 질문 7가지(kj_L03, 11/20 촬영본 29~35편) — 문구는 편 안에 실제로 나오는 이야기만
const L03_KICKER = "수학 선행 학부모 질문 7가지";
export const L03_VARIANTS: ThumbVariant[] = [
  {
    // 30편: 고3 과정까지 끝내고 전교 3등으로 입학한 친구
    id: "L03-A-lime",
    props: {
      accent: ACCENTS.lime,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      lines: [
        { text: "선행 다 끝낸", size: 104 },
        { text: "전교 3등이", size: 104 },
        { text: "[[무너진 이유]]", size: 132 },
      ],
    },
  },
  {
    // 30·31편: 선행이 빨랐는데 고등에서 무너지는 경우
    id: "L03-B-coral",
    props: {
      accent: ACCENTS.coral,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      lines: [
        // 사용자 확정(2026-12-11): 두 줄. 둘 다 길어서 폭 한도(680px)에 맞춰 자동으로 줄어든다
        { text: "수학 선행 빨랐던 아이가", size: 112 },
        { text: "고등에서 [[무너지는 이유]]", size: 112 },
      ],
    },
  },
  {
    // 31편: 유형 암기식 공부
    id: "L03-C-orange",
    props: {
      accent: ACCENTS.orange,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      lines: [
        { text: "수학 선행,", size: 104 },
        { text: "[[이렇게 하면]]", size: 132 },
        { text: "무너집니다", size: 104 },
      ],
    },
  },
  {
    // 34편: 초4~5에 출발해도 늦지 않다
    id: "L03-D-mint",
    props: {
      accent: ACCENTS.mint,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      lines: [
        { text: "초5에 시작한 선행,", size: 112 },
        { text: "[[늦은 걸까요?]]", size: 112 },
      ],
    },
  },
  {
    // 30편: 고3 과정까지 끝내고 입학했는데 좋은 성적을 거두지 못함
    id: "L03-E-sky",
    props: {
      accent: ACCENTS.sky,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      lines: [
        { text: "고3 과정까지", size: 104 },
        { text: "끝내고도", size: 104 },
        { text: "[[성적이 안 나온 이유]]", size: 132 },
      ],
    },
  },
];

// B안 문구의 배치 시안 — "글자가 빽빽하고 심심하다"는 의견에 대한 비교용
export const L03B_VARIANTS: ThumbVariant[] = [
  {
    // 1: 문구 그대로, 앞줄은 작게·핵심 두 줄은 크게, 이름 줄 뺌
    id: "L03-B1",
    props: {
      accent: ACCENTS.coral,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      name: "",
      underline: true,
      lines: [
        { text: "수학 선행 빨랐던 아이가", size: 54, weight: 700, dim: true },
        { text: "고등에서", size: 116 },
        { text: "[[무너지는 이유]]", size: 136 },
      ],
    },
  },
  {
    // 2: 문구를 줄인 판
    id: "L03-B2",
    props: {
      accent: ACCENTS.coral,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      name: "",
      lines: [
        { text: "선행 빨랐는데", size: 108 },
        { text: "[[왜 무너질까?]]", size: 140 },
      ],
    },
  },
  {
    // 3: 확정한 두 줄 그대로, 이름 줄만 빼고 밑줄
    id: "L03-B3",
    props: {
      accent: ACCENTS.coral,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      name: "",
      underline: true,
      lines: [
        { text: "수학 선행 빨랐던 아이가", size: 112 },
        { text: "고등에서 [[무너지는 이유]]", size: 112 },
      ],
    },
  },
  {
    // 4(사용자 제안): 윗줄 작게, "고등에서 무너지는 이유" 한 줄 크게
    id: "L03-B4",
    props: {
      accent: ACCENTS.coral,
      kicker: L03_KICKER,
      photo: L03_PHOTO,
      name: "",
      maxWidth: 810,
      lines: [
        { text: "수학 선행 빨랐던 아이가", size: 56, weight: 700, dim: true },
        { text: "고등에서 [[무너지는 이유]]", size: 112 },
      ],
    },
  },
];

// B1 확정(2026-12-11) 뒤 글꼴 후보 — 부제는 마스킹 테이프
const L03_B1 = L03B_VARIANTS[0].props;
export const L03F_VARIANTS: ThumbVariant[] = (["ssurround", "jua", "serif", "gaegu"] as const).map((font) => ({
  id: `L03-F-${font}`,
  props: { ...L03_B1, font, kickerStyle: "tape" as const },
}));

// ── 롱폼 썸네일 고정 디자인(사용자 확정 2026-12-11) ──
// 앞줄 작게 → 큰 두 줄(마지막 줄은 강조색 + 크레파스 밑줄), 써라운드 글꼴, 부제는 마스킹 테이프, 이름 줄 없음.
// 강조색은 쇼츠와 같은 6색을 같은 순서로 돌려 쓴다(shorts-remaster/scripts/build.py 의 ROTATION 과 같은 값·순서).
export const LONGFORM_ROTATION = [
  { name: "머스타드", color: "#E0A526" },
  { name: "아이스블루", color: "#8FD3F4" },
  { name: "테라코타", color: "#D9825B" },
  { name: "민트", color: "#9BD8B0" },
  { name: "코랄", color: "#F28B82" },
  { name: "라임", color: "#C5E063" },
] as const;

// 롱폼 번호(kj_L03 → 3) → 강조색. 이 디자인을 처음 쓴 L03 이 코랄이라 거기서부터 순서대로: L04 라임, L05 머스타드, …
export const longformAccent = (no: number) => LONGFORM_ROTATION[(((no + 1) % 6) + 6) % 6].color;

// 프로필 포스트잇(사용자 확정 2026-12-11): 이름 + 한 줄만. "카이스트 수학 박사"·긴 경력 줄은 쓰지 않는다
export const LONGFORM_PROFILE = { name: "이강준T", lines: ["카이스트 박사"] };

export const longformThumb = (o: {
  id: string;
  no: number; // 롱폼 번호
  kicker: string; // 테이프 위 부제
  lead: string; // 작은 앞줄
  big: string; // 큰 흰 줄
  highlight: string; // 큰 강조색 줄(밑줄)
  photo: ThumbPhoto; // 정면, 눈 또렷한 컷
}): ThumbVariant => ({
  id: o.id,
  props: {
    accent: longformAccent(o.no),
    kicker: o.kicker,
    photo: o.photo,
    name: "",
    font: "ssurround",
    kickerStyle: "tape",
    underline: "crayon",
    profile: LONGFORM_PROFILE,
    lines: [
      { text: o.lead, size: 54, weight: 700, dim: true },
      { text: o.big, size: 116 },
      { text: `[[${o.highlight}]]`, size: 136 },
    ],
  },
});

export const L03_FINAL = longformThumb({
  id: "L03-final",
  no: 3,
  kicker: L03_KICKER,
  lead: "수학 선행 빨랐던 아이가",
  big: "고등에서",
  highlight: "무너지는 이유",
  photo: L03_PHOTO,
});

// 유튜브 "테스트 및 비교"용 두 번째 문구(사용자 확정 2026-12-11) — 사진·색은 같게, 문구만 다르게
export const L03_FINAL_B = longformThumb({
  id: "L03-final-B",
  no: 3,
  kicker: L03_KICKER,
  lead: "수학 선행",
  big: "초5에 시작하면",
  highlight: "늦은 걸까요?",
  photo: L03_PHOTO,
});

export const THUMB_SETS = { kmo: KMO_VARIANTS, l03: L03_VARIANTS, l03b: L03B_VARIANTS, l03f: L03F_VARIANTS } as const;

// kj_L02(KMO·KJMO 핵심 질문 9가지) — 고정 디자인으로 썸네일 교체용 2종(2026-12-11). 강조색은 돌려쓰기 순서대로 민트
export const L02_PHOTO: ThumbPhoto = { src: "thumb/teacher_kmo_cutout.png", width: 700, left: 620, top: 160 };

export const L02_FINAL = longformThumb({
  id: "L02-final",
  no: 2,
  kicker: "수학경시 핵심 질문 9가지",
  lead: "입시에 못 쓰는데도",
  big: "KMO·KJMO를",
  highlight: "준비하는 이유",
  photo: L02_PHOTO,
});

export const L02_FINAL_B = longformThumb({
  id: "L02-final-B",
  no: 2,
  kicker: "수학경시 핵심 질문 9가지",
  lead: "KMO·KJMO",
  big: "선행 안 끝나도",
  highlight: "시작해도 될까?",
  photo: L02_PHOTO,
});

// kj_L04(겨울방학 문제집 질문 4가지, 1219 촬영본 C0957 246.0초 컷) — 문구 시안 3종(2026-12-20). 강조색은 돌려쓰기 순서대로 라임
export const L04_PHOTO: ThumbPhoto = { src: "thumb/teacher_1219_c0957_cutout.png", width: 700, left: 622, top: 125 };
const L04_KICKER = "겨울방학 문제집 질문 4가지";

export const L04_VARIANTS: ThumbVariant[] = [
  longformThumb({ id: "L04-A", no: 4, kicker: L04_KICKER, lead: "겨울방학 새 문제집,", big: "사기 전에", highlight: "이것부터", photo: L04_PHOTO }),
  longformThumb({ id: "L04-B", no: 4, kicker: L04_KICKER, lead: "겨울방학 수학 복습,", big: "새 문제집", highlight: "사지 마세요", photo: L04_PHOTO }),
  longformThumb({ id: "L04-C", no: 4, kicker: L04_KICKER, lead: "개념서? 심화서? 연산책?", big: "우리 아이", highlight: "문제집 고르는 법", photo: L04_PHOTO }),
];

// 사용자 지정 문구(2026-12-20): "개념서? 심화서? 연산책? / 우리 아이 겨울방학, / 문제집 고르는 법" — 크기 배치 시안
const L04_C = longformThumb({ id: "L04-C1", no: 4, kicker: L04_KICKER, lead: "개념서? 심화서? 연산책?", big: "우리 아이 겨울방학,", highlight: "문제집 고르는 법", photo: L04_PHOTO });
const l04c = (id: string, big: number, hi: number, maxWidth?: number): ThumbVariant => ({
  id,
  props: { ...L04_C.props, maxWidth, lines: [L04_C.props.lines[0], { ...L04_C.props.lines[1], size: big }, { ...L04_C.props.lines[2], size: hi }] },
});
export const L04C_VARIANTS: ThumbVariant[] = [L04_C, l04c("L04-C2", 70, 136), l04c("L04-C3", 116, 136, 780)];

// kj_L05(집 공부 고민 5가지, 1219 촬영본 C0958 611.6초 컷) — 문구 시안 3종(2026-12-23). 강조색은 돌려쓰기 순서대로 머스타드
export const L05_PHOTO: ThumbPhoto = { src: "thumb/teacher_1219_c0958_cutout.png", width: 700, left: 622, top: 125 };
const L05_KICKER = "초등 집 공부 질문 5가지"; // 확정(2026-12-23): L05-A, 부제는 앞선 롱폼과 같은 "질문 N가지" 꼴
const l05 = (id: string, lead: string, big: string, highlight: string, bigSize?: number): ThumbVariant => {
  const v = longformThumb({ id, no: 5, kicker: L05_KICKER, lead, big, highlight, photo: L05_PHOTO });
  return bigSize ? { id, props: { ...v.props, lines: [v.props.lines[0], { ...v.props.lines[1], size: bigSize }, v.props.lines[2]] } } : v;
};
export const L05_VARIANTS: ThumbVariant[] = [
  l05("L05-A", "옆에 있어야만 공부하는 아이,", "하루 10분이면", "달라집니다"),
  l05("L05-B", "집에서 공부 봐 줄 때", "도와줄 것과", "기다려 줄 것"),
  l05("L05-C", "혼자 공부? 풀이? 계산 실수?", "우리 아이 집 공부,", "이렇게 잡아 주세요", 70),
];

// kj_L06(수학 선행 기준, 1219 촬영본 C0960 143.4초 컷) — 문구 시안 3종(2026-12-25). 강조색은 돌려쓰기 순서대로 아이스블루
export const L06_PHOTO: ThumbPhoto = { src: "thumb/teacher_1219_c0960_cutout.png", width: 700, left: 622, top: 125 };
const L06_KICKER = "수학 선행 기준 6가지"; // 확정(2026-12-25): L06-C. L03 의 "수학 선행 학부모 질문 7가지"와 구분
const l06 = (id: string, lead: string, big: string, highlight: string, bigSize?: number): ThumbVariant => {
  const v = longformThumb({ id, no: 6, kicker: L06_KICKER, lead, big, highlight, photo: L06_PHOTO });
  return bigSize ? { id, props: { ...v.props, lines: [v.props.lines[0], { ...v.props.lines[1], size: bigSize }, v.props.lines[2]] } } : v;
};
export const L06_VARIANTS: ThumbVariant[] = [
  l06("L06-A", "수학 선행의 가장 큰 효과는", "실력이 아니라", "시간입니다"),
  l06("L06-B", "대치동 초등 수학 선행,", "6학년에", "어디까지 갈까"),
  l06("L06-C", "언제부터? 어디까지? 얼마나 깊이?", "수학 선행,", "여기까지만 하세요", 100),
];
