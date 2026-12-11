// 입 5개
// 그림은 24x34칸 격자예요. pixels의 글자 하나가 한 칸이고 '.'은 투명이에요.
// 색을 바꾸려면 colors에서 그 글자의 색 값을 고치면 돼요. (K = 테두리)
const MOUTHS = [
  {
    id: "smile",
    name: "미소",
    x: 10, y: 14,
    colors: {"K": "#2a1a14"},
    pixels: [
      "K..K",
      ".KK.",
    ],
  },
  {
    id: "flat",
    name: "일자 입",
    x: 11, y: 14,
    colors: {"K": "#2a1a14"},
    pixels: [
      "KK",
    ],
  },
  {
    id: "cheer",
    name: "환호",
    x: 10, y: 13,
    colors: {"K": "#2a1a14", "1": "#d9505a", "2": "#b6434b"},
    pixels: [
      ".KK.",
      "K12K",
      ".KK.",
    ],
  },
  {
    id: "grit",
    name: "이 악문 입",
    x: 10, y: 13,
    colors: {"K": "#2a1a14", "1": "#ffffff", "2": "#d6d6d6"},
    pixels: [
      "KKKK",
      "K12K",
      "KKKK",
    ],
  },
  {
    id: "oh",
    name: "놀란 입",
    x: 11, y: 14,
    colors: {"K": "#2a1a14"},
    pixels: [
      "KK",
      "KK",
    ],
  },
];
