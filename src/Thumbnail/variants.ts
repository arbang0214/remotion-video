// 유튜브 롱폼 썸네일(다크 차콜) — "테스트 및 비교"에 거는 문구 묶음.
// 한 줄 안에서 [[ ]] 로 감싼 부분만 강조색. 줄 위치(top)·크기(size)는 1280×720 기준 px.
export type ThumbLine = { text: string; top: number; size: number };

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
  name?: string;
  photo?: ThumbPhoto;
};

// 쇼츠 썸네일과 같은 강조색
export const ACCENTS = {
  lime: "#CDEC6A",
  coral: "#EC8484",
  mint: "#A2E2B0",
  orange: "#E0835F",
  sky: "#93D9F0",
} as const;

// 임시 인물 컷: KMO·KJMO 촬영본 한 장면에서 배경을 딴 것. 최종본이 오면 photo.src 만 바꾼다.
// 얼굴이 화면 높이의 약 1/3, 머리끝 y≈160, 얼굴 중심 x≈1030(참고 이미지와 같은 자리).
// 이 컷은 여백 없이 잘라 둔 622×715 이라 폭 700 이면 지시문의 "약 780×1040 캔버스"와 같은 인물 크기가 된다.
export const KMO_PHOTO: ThumbPhoto = { src: "thumb/teacher_kmo_cutout.png", width: 700, left: 687, top: 160 };

export const KMO_VARIANTS: { id: string; props: ThumbnailProps }[] = [
  {
    id: "A-lime",
    props: {
      accent: ACCENTS.lime,
      kicker: "KMO · KJMO 학부모 FAQ",
      lines: [
        { text: "초등 경시,", top: 250, size: 104 },
        { text: "[[이것부터]]", top: 370, size: 132 },
        { text: "하세요", top: 510, size: 104 },
      ],
    },
  },
  {
    id: "B-coral",
    props: {
      accent: ACCENTS.coral,
      kicker: "KMO · KJMO 학부모 FAQ",
      lines: [
        { text: "KMO vs KJMO", top: 250, size: 100 },
        { text: "우리 아이는", top: 370, size: 104 },
        { text: "[[뭐부터?]]", top: 490, size: 132 },
      ],
    },
  },
  {
    id: "C-orange",
    props: {
      accent: ACCENTS.orange,
      kicker: "학부모님이 제일 많이 묻는 9가지",
      lines: [
        { text: "경시 시작 전,", top: 250, size: 104 },
        { text: "[[이것부터]]", top: 370, size: 132 },
        { text: "확인하세요", top: 510, size: 104 },
      ],
    },
  },
  {
    id: "D-mint",
    props: {
      accent: ACCENTS.mint,
      kicker: "수학경시 학부모 FAQ",
      lines: [
        { text: "선행 안 끝나도", top: 270, size: 112 },
        { text: "경시 [[가능할까?]]", top: 405, size: 112 },
      ],
    },
  },
  {
    id: "E-sky",
    props: {
      accent: ACCENTS.sky,
      kicker: "수학경시 학부모 FAQ",
      lines: [
        { text: "KMO·KJMO", top: 250, size: 104 },
        { text: "[[차이,]]", top: 370, size: 132 },
        { text: "초등은 여기부터", top: 510, size: 96 },
      ],
    },
  },
];
