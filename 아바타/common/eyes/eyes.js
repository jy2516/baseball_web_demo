// 눈 5개 (점눈 스타일)
// 그림은 24x34칸 격자예요. pixels의 글자 하나가 한 칸이고 '.'은 투명이에요.
// 색을 바꾸려면 colors에서 그 글자의 색 값을 고치면 돼요. (K = 테두리)
const EYES = [
  {
    id: "dot",
    name: "기본 점눈",
    x: 8, y: 11,
    colors: {"K": "#2a1a14"},
    pixels: [
      "K......K",
      "K......K",
    ],
  },
  {
    id: "focus",
    name: "진지한 눈",
    x: 7, y: 10,
    colors: {"1": "#3a2418", "K": "#2a1a14"},
    pixels: [
      "111....111",
      "..........",
      ".K......K.",
    ],
  },
  {
    id: "smile",
    name: "웃는 눈",
    x: 7, y: 11,
    colors: {"K": "#2a1a14"},
    pixels: [
      ".K......K.",
      "K.K....K.K",
    ],
  },
  {
    id: "calm",
    name: "무심한 눈",
    x: 7, y: 12,
    colors: {"K": "#2a1a14"},
    pixels: [
      "KK......KK",
    ],
  },
  {
    id: "wide",
    name: "놀란 눈",
    x: 7, y: 11,
    colors: {"K": "#2a1a14"},
    pixels: [
      "KK......KK",
      "KK......KK",
    ],
  },
];
