// =========================================================
// app.js : 화면 동작 (탭, 옵션 버튼, 랜덤, 저장)
// =========================================================

const PREVIEW_SCALE = 6; // 미리보기 확대 배율 (1칸 = 6px)
const THUMB_SCALE = 2;   // 옵션 버튼 속 작은 그림 배율

// 지금 고른 파츠들 (처음엔 각 카테고리의 첫 번째)
const selection = {};
CATEGORIES.forEach((c) => {
  selection[c.id] = c.items[0].id;
});

let currentTab = CATEGORIES[0].id;

const avatarCanvas = document.getElementById("avatar-canvas");
const tabsEl = document.getElementById("tabs");
const optionsEl = document.getElementById("options");
const summaryEl = document.getElementById("summary");

// 큰 미리보기 다시 그리기
function renderPreview() {
  drawAvatar(avatarCanvas, selection, PREVIEW_SCALE);

  // 아래에 "둥근형 · 점눈 · ..." 처럼 고른 것 표시
  summaryEl.textContent = CATEGORIES
    .map((c) => findPart(c.id, selection[c.id]).name)
    .join(" · ");
}

// 탭 버튼 만들기
function renderTabs() {
  tabsEl.innerHTML = "";
  CATEGORIES.forEach((c) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = c.label + ' <span class="count">(' + c.items.length + ")</span>";
    if (c.id === currentTab) btn.classList.add("active");
    btn.addEventListener("click", () => {
      currentTab = c.id;
      renderTabs();
      renderOptions();
    });
    tabsEl.appendChild(btn);
  });
}

// 지금 탭의 옵션 버튼들 만들기 (각 버튼에 "이걸 고르면 이렇게 돼요" 미리보기)
function renderOptions() {
  optionsEl.innerHTML = "";
  const category = CATEGORIES.find((c) => c.id === currentTab);

  category.items.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option";
    if (selection[category.id] === item.id) btn.classList.add("selected");

    const thumb = document.createElement("canvas");
    drawAvatar(thumb, { ...selection, [category.id]: item.id }, THUMB_SCALE);

    const label = document.createElement("span");
    label.textContent = item.name;

    btn.appendChild(thumb);
    btn.appendChild(label);
    btn.addEventListener("click", () => {
      selection[category.id] = item.id;
      renderPreview();
      renderOptions();
    });
    optionsEl.appendChild(btn);
  });
}

// 🎲 랜덤
document.getElementById("random-btn").addEventListener("click", () => {
  CATEGORIES.forEach((c) => {
    const randomItem = c.items[Math.floor(Math.random() * c.items.length)];
    selection[c.id] = randomItem.id;
  });
  renderPreview();
  renderOptions();
});

// 📋 복사: 배경 없는(투명) 캐릭터 그림을 클립보드에 넣어요. 카톡·인스타에 붙여넣어 스티커처럼 쓰기.
// 아이폰 사파리는 누른 순간에 바로 clipboard.write를 불러야 해서, 그림(blob)은 Promise로 넘겨요.
const copyBtn = document.getElementById("copy-btn");
function avatarBlob() {
  const c = document.createElement("canvas"); // 하늘·잔디는 화면 꾸밈(CSS)이라 그림에 안 들어가요
  c.width = avatarCanvas.width;
  c.height = avatarCanvas.height;
  c.getContext("2d").drawImage(avatarCanvas, 0, 0);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("그림 만들기 실패"))), "image/png"));
}
function copyFeedback(text) {
  copyBtn.textContent = text;
  clearTimeout(copyFeedback.t);
  copyFeedback.t = setTimeout(() => (copyBtn.textContent = "📋 복사"), 1800);
}
copyBtn.addEventListener("click", () => {
  if (!navigator.clipboard || !window.ClipboardItem) {
    copyFeedback("이 브라우저는 복사를 지원하지 않아요");
    return;
  }
  navigator.clipboard
    .write([new ClipboardItem({ "image/png": avatarBlob() })])
    .then(() => copyFeedback("✅ 복사됨"))
    .catch(() => copyFeedback("복사하지 못했어요"));
});

// 진짜 그림 파일이 늦게 불러와지면 화면을 다시 그림
onImageLoaded = function () {
  renderPreview();
  renderOptions();
};

// 처음 화면 그리기
renderTabs();
renderOptions();
renderPreview();
