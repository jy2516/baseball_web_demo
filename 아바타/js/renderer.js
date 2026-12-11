// =========================================================
// renderer.js : 파츠를 canvas에 그리는 기능
// =========================================================

const GRID_WIDTH = 24;  // 캐릭터 가로 칸 수
const GRID_HEIGHT = 34; // 캐릭터 세로 칸 수
const MARGIN = 1;       // 캐릭터 둘레 여백 칸 수 (그림판 가장자리에 붙지 않게)

// 진짜 그림(PNG)을 한 번만 불러오도록 저장해 두는 곳
const imageCache = {};
// 그림 불러오기가 끝나면 다시 그리기 위해 app.js가 채워 넣는 함수
let onImageLoaded = function () {};

// id로 파츠 찾기 (예: findPart("hair", "bowl"))
function findPart(categoryId, itemId) {
  const category = CATEGORIES.find((c) => c.id === categoryId);
  return category.items.find((item) => item.id === itemId);
}

// 글자로 된 픽셀 그림을 그리기
function drawPixels(ctx, part, scale) {
  part.pixels.forEach((row, rowIndex) => {
    for (let col = 0; col < row.length; col++) {
      const ch = row[col];
      if (ch === ".") continue; // 투명 칸은 건너뜀

      // 파츠 전용 색(팀 색 등)이 있으면 그걸 먼저 쓰고, 없으면 기본 팔레트
      const color = (part.colors && part.colors[ch]) || PALETTE[ch];
      if (!color) continue;

      ctx.fillStyle = color;
      ctx.fillRect((part.x + col) * scale, (part.y + rowIndex) * scale, scale, scale);
    }
  });
}

// 파츠 하나 그리기: image가 있으면 그림 파일, 없으면 픽셀 글자
function drawPart(ctx, part, scale) {
  if (part.image) {
    let img = imageCache[part.image];
    if (!img) {
      img = new Image();
      img.onload = () => onImageLoaded();
      img.src = part.image;
      imageCache[part.image] = img;
    }
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, GRID_WIDTH * scale, GRID_HEIGHT * scale);
      return;
    }
    // 그림을 아직 불러오는 중이면 임시로 픽셀 그림을 그림
  }
  if (part.pixels) drawPixels(ctx, part, scale);
}

// 캐릭터 전체 그리기
//   selection 예: { faceShape: "round", eyes: "dot", mouth: "smile", uniform: "uniform-lg", hair: "bowl" }
function drawAvatar(canvas, selection, scale) {
  canvas.width = (GRID_WIDTH + MARGIN * 2) * scale;
  canvas.height = (GRID_HEIGHT + MARGIN * 2) * scale;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false; // 픽셀이 흐려지지 않게
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(MARGIN * scale, MARGIN * scale); // 여백만큼 안쪽에서 그리기

  LAYER_ORDER.forEach((layer) => {
    const part = FIXED_PARTS[layer] || findPart(layer, selection[layer]);
    if (part) drawPart(ctx, part, scale);
  });
}
