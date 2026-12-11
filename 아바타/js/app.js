// =========================================================
// app.js : 화면 동작 (탭, 옵션 버튼, 랜덤, 저장)
// =========================================================

const PREVIEW_SCALE = 12; // 미리보기 확대 배율 (1칸 = 12px)
const THUMB_SCALE = 4;   // 옵션 버튼 속 작은 그림 배율

// 지금 고른 파츠들 (처음엔 각 카테고리의 첫 번째)
const selection = {};
CATEGORIES.forEach((c) => {
  selection[c.id] = c.items[0].id;
});
// 아직 고른 적이 없으면 유니폼(과 같은 구단 모자)은 10개 구단 중 무작위로 시작
{
  const u = CATEGORIES.find((c) => c.id === "uniform");
  const teamUniforms = u.items.filter((i) => i.id.startsWith("uniform-")); // 정장 같은 다른 의상은 빼고
  const pick = teamUniforms[Math.floor(Math.random() * teamUniforms.length)].id;
  selection.uniform = pick;
  const cap = "cap-" + pick.replace("uniform-", "");
  if (CATEGORIES.find((c) => c.id === "hair").items.some((i) => i.id === cap)) selection.hair = cap;
}

// 고른 파츠를 이 브라우저에 저장해 두고 다음에 열면 그대로 보여 줌.
// 홈 '이번주 미니게임'은 여기서 저장한 작은 그림(qrun-avatar-png)으로 타자를 그려요.
const SAVE_KEY = "qrun-avatar";
const PNG_KEY = "qrun-avatar-png";
try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
  CATEGORIES.forEach((c) => {
    if (c.items.some((i) => i.id === saved[c.id])) selection[c.id] = saved[c.id];
  });
} catch (e) {}
function saveAvatar() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(selection));
    const small = document.createElement("canvas"); // 1칸 = 1px 투명 그림
    drawAvatar(small, selection, 1);
    localStorage.setItem(PNG_KEY, small.toDataURL("image/png"));
  } catch (e) {} // 저장이 막힌 브라우저(사생활 보호 모드 등)는 그냥 넘어감
}

let currentTab = CATEGORIES[0].id;

const avatarCanvas = document.getElementById("avatar-canvas");
const tabsEl = document.getElementById("tabs");
const optionsEl = document.getElementById("options");
const summaryEl = document.getElementById("summary");

// 큰 미리보기 다시 그리기
function renderPreview() {
  drawAvatar(avatarCanvas, selection, PREVIEW_SCALE);
  if (renderPreview.ready) saveAvatar(); // 처음 열 때는 저장하지 않고, 사용자가 고른 뒤부터 저장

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
renderPreview.ready = true;
