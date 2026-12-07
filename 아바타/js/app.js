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

// 💾 PNG 저장
document.getElementById("download-btn").addEventListener("click", () => {
  // 흰 바탕 그림판을 하나 더 만들고, 그 위에 캐릭터를 옮겨 그려서 저장
  const saveCanvas = document.createElement("canvas");
  saveCanvas.width = avatarCanvas.width;
  saveCanvas.height = avatarCanvas.height;
  const ctx = saveCanvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, saveCanvas.width, saveCanvas.height);
  ctx.drawImage(avatarCanvas, 0, 0);

  const link = document.createElement("a");
  link.download = "my-kbo-avatar.png";
  link.href = saveCanvas.toDataURL("image/png");
  link.click();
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
