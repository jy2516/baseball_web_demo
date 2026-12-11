// =========================================================
// parts.js : 고를 수 있는 파츠를 카테고리(탭)로 묶기
// ---------------------------------------------------------
// 파츠 데이터는 common 폴더(얼굴형, 눈, 입, 헤어, 몸, 신발)와
// teams 폴더(팀별 유니폼, 모자)에 있어요. 정장 같은 다른 의상은 common/outfit 폴더에 있어요. 여기서는 모으기만 합니다.
//
// ★ 진짜 그림으로 바꾸려면: 24x34 크기의 투명 PNG를 만들고
//   해당 파츠에 image: "경로" 한 줄을 추가하면 pixels 대신 그 그림을 그려요.
// =========================================================

const FIXED_PARTS = { body: BODY, shoes: SHOES }; // 항상 그려지는 파츠

const CATEGORIES = [
  { id: "uniform",    label: "의상",   items: [...TEAMS.map((t) => t.uniform), ...OUTFITS] },
  { id: "hair",       label: "헤어",   items: [...TEAMS.map((t) => t.cap), ...HAIRSTYLES] },
  { id: "eyes",       label: "눈",     items: EYES },
  { id: "mouth",      label: "입",     items: MOUTHS },
  { id: "faceShape",  label: "얼굴형", items: FACE_SHAPES },
];

// 그리는 순서 (앞에 있을수록 먼저 그려져서 뒤에 깔림)
const LAYER_ORDER = ["body", "shoes", "uniform", "faceShape", "eyes", "mouth", "hair"];
