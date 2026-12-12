/* ============================================================
   소보로섬 - 1단계 (서버 없이 화면만, 가짜 데이터)
   - 마을 지도 / 내 캐릭터 이동 / 시설 카드 / 소품 입기
   ============================================================ */
"use strict";

/* ---------- 기본 설정 ---------- */
const TILE = 40;            // 타일 한 칸 크기(px)
const COLS = 48, ROWS = 42; // 마을 크기(타일 수). 34~35줄 모래, 36줄 데크, 37줄부터 아래쪽 바다
const WORLD_W = COLS * TILE, WORLD_H = ROWS * TILE;
const CHAR_SIZE = 72;       // 캐릭터 그리는 크기(px)
const PLAYER_SPEED = 200;   // 초당 px
const NPC_SPEED = 85;

const OUTLINE = "#4A2E14";  // 진한 테두리 색(초코)

/* ---------- 서버 연결 설정 (2단계) ----------
   Apps Script 웹 앱 주소를 아래 따옴표 안에 붙여 넣는다.
   예: const API_URL = "https://script.google.com/macros/s/XXXX/exec";
   비워 두면 서버 없이 혼자 보는 모드(1단계)로 돌아간다. */
const API_URL = "https://script.google.com/macros/s/AKfycbxFSjzw_LqL6lQYBBmXxOO8lyC2MoQJDNZ9yLiBwG3kBgjwjDQ2-ZS-0kDd6oDp2HMl/exec";
// 주소의 class 값: 반 별명도 받아 준다 (?class=berry → A반)
const RAW_CLASS = new URLSearchParams(location.search).get("class") || "";
const CLASS_ALIAS = { BERRY: "A", GRAPE: "B" };
const CLASS = CLASS_ALIAS[RAW_CLASS.toUpperCase()] || (RAW_CLASS.toUpperCase() === "B" ? "B" : "A");
const ONLINE = () => API_URL.length > 0;
const SAVE_KEY = "happybread_me_" + CLASS; // 반마다 따로 기억한다
// 마을 미술관 안에 있는지 + 미술관 방 정보 (자세한 것은 "마을 미술관" 부분)
const GAL = { on: false, kind: "art", works: null, ver: "", loading: false, failed: false, K: 3, cols: 18, slots: null, back: null, cache: {} };

/* ---------- 가짜 데이터: 시설 ----------
   roof: 가게마다 다른 차양(천막) 색 */
const FACILITIES = [
  { id: "plaza",   name: "마을 사무소", emoji: "🏠", open: true,
    task: "마을에 온 걸 환영해요!\n오늘의 공지를 확인해요.", link: "",
    roof: "#F77C9A", wall: "#FBEFD7", c0: 21, r0: 8 },
  // (케이크 공방은 없앴다. 그 자리는 작은 숲 — 아래 TREES)
  { id: "dessert", name: "디저트 전시관", emoji: "🍮", open: false,
    task: "친구들이 개발한 디저트를 구경해요.", link: "",
    roof: "#F4A6BE", wall: "#FBEFD7", c0: 5,  r0: 17 },
  { id: "photo",   name: "마을 미술관", emoji: "🖼️", open: false,
    task: "친구들의 작품을 감상해요.", link: "",
    roof: "#8FBFE8", wall: "#FBEFD7", c0: 36, r0: 6 },
  { id: "music",   name: "마을 음악당", emoji: "🎵", open: false,
    task: "친구들이 만든 음악을 들어요.", link: "",
    roof: "#FFB35C", wall: "#FBEFD7", c0: 12, r0: 24 },
  { id: "studio",  name: "소보로 공방", emoji: "🧁", open: false, // 예전 방송국 자리 (시트 id는 studio 그대로)
    task: "케이크를 꾸미고 소금빵·쿠키를 구워요.", link: "",
    roof: "#9FDCC2", wall: "#FBEFD7", c0: 31, r0: 24 },
  { id: "cafe",    name: "소보로 빵집", emoji: "🥐", open: true,
    task: "진저브레드 쿠키를 구워요.", link: "",
    roof: "#C98A6B", wall: "#FBEFD7", c0: 13, r0: 17 },
  { id: "board",   name: "마을 게시판", emoji: "📌", open: true,
    task: "여기에 중요한 공지를 적어요.", link: "",
    board: true, c0: 27, r0: 9, w: 2, h: 3 },
];
// 시설 건물 크기: 가로 5칸, 세로 4칸. 문 앞 칸 = (c0+2, r0+4)

/* ---------- 가짜 데이터: 빵 캐릭터 / 색 / 소품 ---------- */
const BREADS = [
  { id: "bun",       name: "단팥빵" },
  { id: "loaf",      name: "식빵" },
  { id: "croissant", name: "크루아상" },
  { id: "donut",     name: "도넛" },
  // 아래 둘은 고르기에서는 보이지 않지만, 이미 만든 친구는 그대로 보인다
  { id: "bagel",     name: "베이글",  hidden: true },
  { id: "baguette",  name: "바게트",  hidden: true },
];

const COLORS = [
  { hex: "#F6C244", name: "버터" },
  { hex: "#F77C9A", name: "딸기" },
  { hex: "#B5793F", name: "초코" },
  { hex: "#8FD7BB", name: "민트" },
  { hex: "#F3D9A4", name: "크림" },
  { hex: "#C9A7E6", name: "포도" },
];

// 소품: 1단계에서는 배지 3개를 받은 상태라고 가정(가짜)
const PROPS = [
  { id: "ribbon",    name: "리본",     emoji: "🎀", unlocked: true },
  { id: "chefhat",   name: "셰프 모자", emoji: "✨", unlocked: true },
  { id: "headphone", name: "헤드폰",   emoji: "🎧", unlocked: false },
  { id: "cape",      name: "별 망토",  emoji: "⭐", unlocked: false, slot: "bag" }, // 어깨 칸 (백팩·크로스백과 하나만)
  // 어깨 (가방) · 발 (신발): 머리 소품과 함께 쓸 수 있다
  { id: "backpack",    name: "백팩",     emoji: "🎒", unlocked: false, slot: "bag" },
  { id: "crossbag",    name: "크로스백", emoji: "👜", unlocked: false, slot: "bag" },
  { id: "furboots",    name: "털부츠",   emoji: "👢", unlocked: false, slot: "shoe" },
  { id: "ribbonshoes", name: "리본 구두", emoji: "🎀", unlocked: false, slot: "shoe" },
  { id: "sneakers",    name: "운동화",   emoji: "👟", unlocked: false, slot: "shoe" },
];
// 소품 칸: 머리(prop) · 어깨(bagProp) · 발(shoeProp). 칸마다 하나씩
const SLOT_FIELD = { head: "prop", bag: "bagProp", shoe: "shoeProp" };
const SLOT_NAME = { head: "머리", bag: "어깨", shoe: "발" };
const slotOf = (id) => { const pp = PROPS.find((v) => v.id === id); return pp && pp.slot ? pp.slot : "head"; };
// 그 칸에 맞는 소품 id만 (모르는 값·다른 칸 값은 null)
const gearOk = (id, slot) => (id && PROPS.some((v) => v.id === id && (v.slot || "head") === slot) ? id : null);
// 없앤 소품 (카메라·마이크): 예전에 쓰던 학생도 원래 모습으로 보인다 (시트 값은 그대로 둔다)
const REMOVED_PROPS = ["camera", "mic"];
const keepProp = (id) => (id && !REMOVED_PROPS.includes(id) ? id : null);

/* ============================================================
   지도 데이터 만들기 (빵나라 섬)
   ground: 0 식빵 들판, 1 쿠키 길, 2 와플 광장, 3 바다, 5 모래사장, 6 나무 선착장
   blocked: 지나갈 수 없는 칸
   ============================================================ */
const ground = [], blocked = [];
for (let r = 0; r < ROWS; r++) {
  ground.push(new Array(COLS).fill(0));
  blocked.push(new Array(COLS).fill(false));
}

function carveH(r, c1, c2) { for (let c = Math.min(c1,c2); c <= Math.max(c1,c2); c++) ground[r][c] = 1; }
function carveV(c, r1, r2) { for (let r = Math.min(r1,r2); r <= Math.max(r1,r2); r++) ground[r][c] = 1; }

// 큰길 (쿠키 조각 타일)
carveH(16, 6, 42);          // 가로 큰길 (바닷가까지)
carveV(24, 13, 28);         // 세로 큰길
carveH(28, 14, 33);         // 아랫길 (음악 제작소 ~ 방송국)
carveH(21, 7, 36);          // 중간 아랫길 (연구소 ~ 농장 왼쪽 출입구)
// 시설 문 앞 길
carveV(23, 12, 16);         // 마을 사무소
carveV(9, 10, 16);          // 예전 케이크 공방 자리의 작은 숲으로 가는 길
carveV(38, 10, 16);         // 신메뉴 기획단

// 와플 광장(원 모양)
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const dx = c - 24, dy = r - 17;
  if (dx * dx / 20 + dy * dy / 13 <= 1) ground[r][c] = 2;
}

// 오른쪽 가장자리: 바다 + 설탕 가루 모래사장 + 나무 선착장
for (let r = 0; r < ROWS; r++) {
  for (let c = 44; c < COLS; c++) { ground[r][c] = 3; blocked[r][c] = true; } // 바다 (못 들어감)
  if (r >= 2 && r < 34) ground[r][43] = 5;                                    // 모래사장 한 줄
}
for (let r = 15; r <= 16; r++) {
  for (let c = 44; c <= 46; c++) { ground[r][c] = 6; blocked[r][c] = false; } // 선착장 (걸을 수 있음)
}
const DOCK_SIGN = { c: 43, r: 14 };          // "소보로섬 선착장" 나무 팻말: 선착장 나무판 왼쪽 위 (선착장으로 가는 길은 막지 않게 한 칸 위)
blocked[DOCK_SIGN.r][DOCK_SIGN.c] = true; blocked[DOCK_SIGN.r][DOCK_SIGN.c - 1] = true; blocked[DOCK_SIGN.r][DOCK_SIGN.c - 2] = true; // 소보로빵 팻말이 덮는 세 칸 (다리는 빵 가운데 아래)

// 아래쪽 바닷가: 모래사장 2줄(34~35) + 데크 줄(36, 8~37열은 나무 데크) + 바다(37줄부터 아래 끝까지)
const SHORE = { sandTop: 34, deckRow: 36, seaTop: 37, deckC0: 8, deckC1: 37 };
for (let r = SHORE.sandTop; r <= SHORE.deckRow; r++) for (let c = 2; c <= 43; c++) ground[r][c] = 5;
for (let c = SHORE.deckC0; c <= SHORE.deckC1; c++) ground[SHORE.deckRow][c] = 6; // 데크 (걸을 수 있음)
for (let r = SHORE.seaTop; r < ROWS; r++) for (let c = 0; c < COLS; c++) { ground[r][c] = 3; blocked[r][c] = true; }
// 왼쪽 아래 내리는 선착장: 배를 타는 중 [내리기]를 누르면 가까운 선착장(오른쪽 / 왼쪽 아래)에 내린다
const PIER_B = { c0: 3, c1: 4, r0: 37, r1: 38 };
for (let r = PIER_B.r0; r <= PIER_B.r1; r++) for (let c = PIER_B.c0; c <= PIER_B.c1; c++) { ground[r][c] = 6; blocked[r][c] = false; }

// 가장자리 숲 (위·왼쪽만, 오른쪽과 아래는 바다)
const borderTrees = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    if (ground[r][c] >= 3) continue; // 바다·모래·선착장은 그대로
    if (r < 2 || c < 2) {
      blocked[r][c] = true;
      if ((c * 7 + r * 5) % 2 === 0) borderTrees.push([c, r]);
    }
  }
}
// 오른쪽 모래사장 위쪽 끝은 숲으로 막는다 (아래쪽 끝은 아래 모래사장과 이어진다)
for (const r of [0, 1]) { blocked[r][43] = true; ground[r][43] = 0; }
borderTrees.push([43, 0]);

// 나무 18그루: kind P=프레첼 나무, B=딸기 덤불 / fruit 1=열매 나무 (모두 흔들 수 있다)
const TREES = [
  { c: 4,  r: 4,  kind: "P", fruit: 1 }, { c: 15, r: 4,  kind: "P", fruit: 1 },
  { c: 28, r: 4,  kind: "P", fruit: 1 }, { c: 3,  r: 12, kind: "P", fruit: 1 },
  { c: 14, r: 12, kind: "P", fruit: 1 }, { c: 31, r: 19, kind: "P", fruit: 1 },
  { c: 4,  r: 24, kind: "P", fruit: 1 }, { c: 29, r: 24, kind: "P", fruit: 1 },
  { c: 10, r: 31, kind: "B", fruit: 1 }, { c: 21, r: 32, kind: "B", fruit: 1 }, // (긴 식탁 아래 의자 끝에 붙지 않게 한 칸 옆)
  { c: 36, r: 32, kind: "B", fruit: 1 }, { c: 9,  r: 25, kind: "B", fruit: 1 },
  { c: 41, r: 5,  kind: "B", fruit: 1 },
  { c: 5,  r: 31, kind: "P", fruit: 1 }, { c: 27, r: 32, kind: "B", fruit: 1 },
  { c: 16, r: 13, kind: "B", fruit: 1 }, { c: 40, r: 28, kind: "P", fruit: 1 },
  { c: 40, r: 31, kind: "B", fruit: 1 },
  // 예전 케이크 공방 자리: 열매 없는 작은 숲 (흔들기 없음)
  { c: 7,  r: 7,  kind: "P", fruit: 0 }, { c: 9,  r: 6,  kind: "P", fruit: 0 }, { c: 11, r: 7,  kind: "P", fruit: 0 },
  { c: 8,  r: 9,  kind: "B", fruit: 0 }, { c: 10, r: 9,  kind: "B", fruit: 0 },
];
const treeAt = {};      // "c,r" -> 나무 정보
const fruitSet = new Set(); // 열매 나무 자리
for (const t of TREES) {
  blocked[t.r][t.c] = true;
  treeAt[t.c + "," + t.r] = t;
  if (t.fruit) fruitSet.add(t.c + "," + t.r);
}

// 돌 장애물: 마카롱·도넛 모양 (크게, 지나갈 수 없음)
const ROCKS = [
  { c: 30, r: 12, kind: "macaron" }, { c: 33, r: 14, kind: "donut" },
  { c: 5,  r: 22, kind: "macaron" }, { c: 22, r: 30, kind: "donut" }, // 긴 식탁 오른쪽 풀밭 (긴 의자에 겹치지 않게)
  { c: 29, r: 31, kind: "macaron" }, { c: 12, r: 13, kind: "donut" },
];
for (const k of ROCKS) blocked[k.r][k.c] = true;
const MACARON_LIFT = 40; // 마카롱 위에 앉을 때 캐릭터를 올려 그리는 높이(px)

// 모두 모이는 긴 식탁: 가운데 큰 테이블, 위·아래 긴 의자에 7명씩 14명이 앉는다
// 광장에서 떨어진 아래쪽 들판에 둔다 (처음 들어온 화면에는 안 보인다)
const LONG_TABLE = { c0: 13, r0: 31, w: 7 }; // 음악당 문 앞 길과 위쪽 긴 의자 사이에 한 줄 띄운다 (문을 누르다 의자에 앉지 않게)

// 바게트 벤치: 마을 3개 + 긴 식탁의 긴 의자 2개 + 전망대 선착장 1개 + 아래쪽 데크의 낚시 자리 6개
const BENCHES = [
  { c: 28, r: 22 }, { c: 8, r: 13 }, // (제빵소·음악당 사이 의자는 뺐다)
  { c: LONG_TABLE.c0, r: LONG_TABLE.r0 - 1, w: LONG_TABLE.w, long: true, exitUp: true },
  // 아래쪽 의자는 식탁을 바라보고 앉아서 뒷모습이 보인다
  { c: LONG_TABLE.c0, r: LONG_TABLE.r0 + 1, w: LONG_TABLE.w, long: true, sitUp: true },
  // (오른쪽 선착장 끝 의자는 뺐다. 그 자리 아래에 배를 매어 둔다 — "배 타기")
];
// 낚시 자리 6개: 데크(36줄) 위, 5칸 간격. 일어나면 위쪽 모래(35줄)로 올라서고, 바로 아래 칸이 바다다
for (const c of [10, 15, 20, 25, 30, 35]) BENCHES.push({ c, r: SHORE.deckRow, fishing: true, exitUp: true });
// 마카롱 돌 3개: 모양은 그대로, 위에 한 사람이 올라앉는 의자로도 쓴다 (도넛은 장애물 그대로)
for (const k of ROCKS) if (k.kind === "macaron") BENCHES.push({ c: k.c, r: k.r, macaron: true });
for (const b of BENCHES) {
  b.w = b.w || 1;
  for (let i = 0; i < b.w; i++) blocked[b.r][b.c + i] = true;
  if (b.fishing) {
    // 낚시 자리: 방석 한 자리
    b.seats = [{ x: (b.c + 0.5) * TILE, y: b.r * TILE + TILE / 2 - 4 }];
  } else if (b.macaron) {
    // 마카롱 의자: 한 자리. 그리는 순서가 마카롱 뒤가 되게 칸 아래쪽에 두고, 그림만 위로 올려 앉힌다
    b.seats = [{ x: (b.c + 0.5) * TILE, y: (b.r + 1) * TILE + 1 }];
  } else if (b.long) {
    // 긴 의자: 칸마다 한 자리씩 (7자리)
    b.seats = [];
    for (let i = 0; i < b.w; i++)
      b.seats.push({ x: (b.c + i + 0.5) * TILE, y: b.r * TILE + TILE / 2 - 4 });
  } else {
    // 앉는 자리 2칸 (왼쪽·오른쪽)
    b.seats = [
      { x: b.c * TILE + TILE / 2 - 9, y: b.r * TILE + TILE / 2 - 4 },
      { x: b.c * TILE + TILE / 2 + 9, y: b.r * TILE + TILE / 2 - 4 },
    ];
  }
}
// 바게트 벤치(2인용)는 그림이 양옆으로 반 칸씩 더 길다 → 양옆 칸도 막아서 벤치 끝을 걸어서 통과하지 않게
for (const b of BENCHES) {
  if (b.long || b.fishing || b.macaron) continue;
  for (const c of [b.c - 1, b.c + 1]) if (c >= 0 && c < COLS) blocked[b.r][c] = true;
}
// 긴 식탁 테이블 자리도 막는다
for (let c = LONG_TABLE.c0; c < LONG_TABLE.c0 + LONG_TABLE.w; c++) blocked[LONG_TABLE.r0][c] = true;

/* ---------- 농장: 울타리 + 젖소·닭 (사진관 아래 들판) ----------
   동물 자리는 시곗바늘(Date.now())만으로 정해지는 사인 곡선이라
   모든 학생 화면에서 같은 동물이 같은 자리에 보인다. */
// 안쪽 4칸 × 4칸. 출입구는 왼쪽 벽 (흙길이 끝나는 곳). 방송국과 한 칸 띄워서 모퉁이 길이 트이게
const FARM = { c0: 37, r0: 17, c1: 42, r1: 22, gate: { c: 37, r: 21 } };
const FARM_FENCE = []; // { c, r, horiz }
const isGate = (c, r) => c === FARM.gate.c && r === FARM.gate.r; // 출입구는 막지 않는다
for (let c = FARM.c0; c <= FARM.c1; c++) for (const r of [FARM.r0, FARM.r1]) {
  if (!isGate(c, r)) FARM_FENCE.push({ c, r, horiz: true });
}
for (let r = FARM.r0 + 1; r < FARM.r1; r++) {
  if (!isGate(FARM.c0, r)) FARM_FENCE.push({ c: FARM.c0, r, horiz: false });
  if (!isGate(FARM.c1, r)) FARM_FENCE.push({ c: FARM.c1, r, horiz: false });
}
for (const f of FARM_FENCE) blocked[f.r][f.c] = true;

// 동물 길: 가운데(cx,cy) + 사인 두 개의 합 (주기 ms, 느리고 작게). 울타리 안에만 머문다
// 젖소는 농장 왼쪽 절반, 닭은 오른쪽 절반에서만 돌아다닌다 (버튼이 안 섞이게)
const ANIMALS = [
  // 안쪽: 가로 1520~1680px, 세로 720~880px (발 위치 기준으로 울타리에 닿지 않게)
  { id: "cow1", kind: "cow", cx: 1570, cy: 795, x: [[12, 46000, 0.3], [4, 29000, 2.0]], y: [[26, 41000, 1.1], [8, 23000, 0.2]] },
  { id: "cow2", kind: "cow", cx: 1580, cy: 840, x: [[10, 52000, 3.4], [4, 31000, 0.9]], y: [[22, 47000, 4.0], [8, 27000, 2.6]] },
  { id: "hen1", kind: "hen", cx: 1640, cy: 780, x: [[14, 17000, 1.0], [6, 9000, 0.0]], y: [[20, 15000, 2.2], [6, 8000, 1.4]] },
  { id: "hen2", kind: "hen", cx: 1645, cy: 825, x: [[12, 19000, 4.2], [5, 11000, 2.8]], y: [[18, 17000, 0.6], [6, 9000, 3.3]] },
  { id: "hen3", kind: "hen", cx: 1630, cy: 860, x: [[10, 21000, 2.4], [4, 12000, 5.1]], y: [[10, 16000, 3.8], [4, 7000, 0.9]] },
];

function animalPosAt(a, t) {
  if (REDUCED) t = 0; // 동작 줄이기: 제자리에 있는다
  const sum = (terms, tt) => terms.reduce((s, [A, P, ph]) => s + A * Math.sin((2 * Math.PI * tt) / P + ph), 0);
  const x = a.cx + sum(a.x, t);
  const y = a.cy + sum(a.y, t);
  // 바라보는 쪽: 가로 속도의 부호 (아주 느리면 조금 앞 시각을 본다 — 깜빡임 방지)
  let dir = "right";
  for (let i = 0; i < 20; i++) {
    const v = a.x.reduce((s, [A, P, ph]) => s + A * (2 * Math.PI / P) * Math.cos((2 * Math.PI * (t - i * 600)) / P + ph), 0) * 1000;
    if (Math.abs(v) > 2) { dir = v >= 0 ? "right" : "left"; break; }
  }
  return { x, y, dir };
}

// 젖소: 크림색 몸 + 초코 얼룩 (30x20을 2배로)
let cowCv = null;
function cowSprite() {
  if (cowCv) return cowCv;
  const W = 30, H = 20;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  const g = Array.from({ length: H }, () => new Array(W).fill(0));
  const rect = (c0, r0, w, h) => {
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++)
      if (c >= 0 && r >= 0 && c < W && r < H) g[r][c] = 1;
  };
  rect(4, 6, 20, 9);   // 몸
  rect(22, 3, 6, 8);   // 머리 (오른쪽)
  rect(21, 1, 2, 3);   // 귀
  rect(2, 7, 2, 6);    // 꼬리
  rect(6, 15, 3, 4); rect(12, 15, 3, 4); rect(17, 15, 3, 4); rect(21, 15, 3, 4); // 다리
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (!g[r][c]) continue;
    x.fillStyle = r === 18 ? "#5B3A1E" : "#FFF6E6"; // 발굽만 어둡게
    x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#8A5A33"; // 초코 얼룩
  x.fillRect(8, 8, 5, 4); x.fillRect(16, 10, 4, 3); x.fillRect(12, 6, 3, 2);
  x.fillStyle = "#F7B6C2"; // 분홍 코
  x.fillRect(26, 8, 2, 3);
  x.fillStyle = "#3B2512"; // 눈
  x.fillRect(24, 5, 2, 2);
  x.fillStyle = OUTLINE;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  cowCv = cv;
  return cv;
}

// 닭: 흰 몸 + 노란 부리 + 볏 (14x14를 2배로)
let henCv = null;
function henSprite() {
  if (henCv) return henCv;
  const W = 14, H = 14;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  const g = Array.from({ length: H }, () => new Array(W).fill(0));
  const rect = (c0, r0, w, h) => {
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++)
      if (c >= 0 && r >= 0 && c < W && r < H) g[r][c] = 1;
  };
  rect(2, 6, 8, 6);   // 몸
  rect(1, 4, 3, 4);   // 꼬리
  rect(9, 3, 4, 5);   // 머리 (오른쪽)
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (!g[r][c]) continue;
    x.fillStyle = "#FFFFFF";
    x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#E8453C"; x.fillRect(10, 2, 2, 1);  // 볏
  x.fillStyle = "#F6C244"; x.fillRect(13, 5, 1, 2);  // 부리
  x.fillStyle = "#3B2512"; x.fillRect(10, 4, 1, 1);  // 눈
  x.fillStyle = "#F6A23C"; x.fillRect(4, 12, 1, 2); x.fillRect(7, 12, 1, 2); // 다리
  x.fillStyle = OUTLINE;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  henCv = cv;
  return cv;
}

// 울타리 한 칸 (나무 말뚝 + 가로장)
function drawFenceCell(f) {
  const x = f.c * TILE - cam.x, y = (f.r + 1) * TILE - cam.y;
  if (x < -50 || x > canvas.width + 50 || y < -60 || y > canvas.height + 60) return;
  ctx.fillStyle = "rgba(60,40,20,0.14)";
  ctx.beginPath(); ctx.ellipse(x + 20, y - 2, 18, 4, 0, 0, Math.PI * 2); ctx.fill();
  const post = (px) => {
    ctx.fillStyle = "#A96A4D"; ctx.fillRect(px, y - 32, 8, 30);
    ctx.fillStyle = "#C98A6B"; ctx.fillRect(px + 1, y - 31, 2, 28);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(px, y - 32, 8, 30);
  };
  if (f.horiz) {
    ctx.fillStyle = "#C98A6B";
    ctx.fillRect(x, y - 26, 40, 6); ctx.fillRect(x, y - 14, 40, 6);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.strokeRect(x, y - 26, 40, 6); ctx.strokeRect(x, y - 14, 40, 6);
    post(x + 4);
  } else {
    ctx.fillStyle = "#C98A6B";
    ctx.fillRect(x + 8, y - 40, 5, 40); ctx.fillRect(x + 24, y - 40, 5, 40);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.strokeRect(x + 8, y - 40, 5, 40); ctx.strokeRect(x + 24, y - 40, 5, 40);
    post(x + 14);
  }
}

function drawAnimalAt(a, p, now) {
  const x = p.x - cam.x, y = p.y - cam.y;
  const bob = REDUCED ? 0 : Math.sin(now / 420 + a.cx) * 1.2;
  const big = a.kind === "cow";
  ctx.fillStyle = "rgba(60,40,20,0.16)";
  ctx.beginPath(); ctx.ellipse(x, y + 2, big ? 24 : 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  if (p.dir === "left") { ctx.translate(x * 2, 0); ctx.scale(-1, 1); }
  if (big) ctx.drawImage(cowSprite(), x - 30, y - 38 + bob, 60, 40);
  else ctx.drawImage(henSprite(), x - 14, y - 26 + bob, 28, 28);
  ctx.restore();
  // 이 종류가 쉬는 중이면 머리 위에 작은 새싹 (나무가 쉴 때와 같은 표시)
  if (VILLAGE_CFG.gatherOpen && coolLeft("a_" + a.kind) > 0) {
    const sy = y - (big ? 52 : 38) + (REDUCED ? 0 : Math.sin(now / 300) * 2);
    ctx.drawImage(uiIcon("sprout"), x - 9, sy - 9, 18, 18);
  }
}

/* ============================================================
   바다 동물 — 상어 "부캉이", 돌고래 한 쌍, 갈매기 4마리
   - 위치는 시곗바늘(Date.now())만으로 정해져서 모든 학생에게 같은 장면이 보인다.
   - 상어·돌고래는 아래쪽 넓은 바다에서 옆으로 길게 헤엄치고, 바라보는 쪽은 가는 방향과 같다.
   - 갈매기는 아래쪽 바다 위 3마리, 오른쪽 바다 위 1마리.
   - 동작 줄이기면 점프·날갯짓·헤엄 모두 멈추고 제자리에 있다.
   ============================================================ */
const SEA_TAU = Math.PI * 2;
const SHARK_NAME = "부캉이";
// [진폭(px), 주기(ms), 위상]. 아래쪽 넓은 바다(37줄~, y 1480~1680)에서 원본처럼 옆으로 길게 헤엄친다.
// 찌가 떨어지는 37줄(y 1480~1520)은 점프 꼭대기까지 넣어도 닿지 않는다.
// 상어: x 160~1760 (꼬리·주둥이 포함 116~1804), y 1631~1659 (등지느러미+점프 꼭대기 ≥ 1561)
const SEA_SHARK = { cx: 960, x: [[650, 220000, 0], [150, 130000, 1.3]], cy: 1645, y: [[10, 70000, 0.7], [4, 41000, 2.1]] };
// 돌고래: x 150~1850, y 1589~1611 (둘째는 2.5초 늦게 같은 길을 따라온다)
const SEA_DOLPHIN = { cx: 1000, x: [[700, 190000, 0], [150, 100000, 0.4]], cy: 1600, y: [[8, 60000, 1.9], [3, 37000, 0]] };
const SEA_GULLS = [
  { cx: 1840, cy: 300,  rx: 44, ry: 22, P: 26000, ph: 0.0, wing: 0.0 },  // 오른쪽 바다 위
  { cx: 380,  cy: 1615, rx: 130, ry: 22, P: 31000, ph: 2.1, wing: 0.5 }, // 아래쪽 바다 위 3마리
  { cx: 980,  cy: 1625, rx: 150, ry: 20, P: 24000, ph: 4.0, wing: 0.25 },
  { cx: 1560, cy: 1612, rx: 130, ry: 24, P: 34000, ph: 5.3, wing: 0.75 },
];
const SHARK_JUMP = { slotMs: 25000, ms: 1200, px: 48 };
const DOLPHIN_JUMP = { slotMs: 18000, ms: 1000, px: 40 };

function seaHash(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 13; h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const seaSines = (terms, t) => terms.reduce((s, [A, P, ph]) => s + A * Math.sin((SEA_TAU * t) / P + ph), 0);
const seaDSines = (terms, t) => terms.reduce((s, [A, P, ph]) => s + A * (SEA_TAU / P) * Math.cos((SEA_TAU * t) / P + ph) * 1000, 0);
// 가로 속도가 애매하면 조금 앞 시각으로 물러나 방향을 찾는다 (방향이 깜빡이지 않는다)
function seaDir(dx, t) {
  for (let i = 0; i < 40; i++) {
    const v = dx(t - i * 700);
    if (Math.abs(v) > 2) return v > 0 ? "right" : "left";
  }
  return "right";
}
function seaJumpAt(t, J, salt, chance) {
  const k = Math.floor(t / J.slotMs);
  if (seaHash(k, salt) < chance) {
    const start = k * J.slotMs + 2000 + seaHash(k, salt + 1) * (J.slotMs - 4000 - J.ms);
    if (t >= start && t < start + J.ms) return { lift: J.px * Math.sin(Math.PI * (t - start) / J.ms), jumping: true };
  }
  return { lift: 0, jumping: false };
}
function seaSwimmer(t, P, J, salt, chance) {
  if (REDUCED) t = 0; // 동작 줄이기: 제자리
  const jump = REDUCED ? { lift: 0, jumping: false } : seaJumpAt(t, J, salt, chance);
  return { x: P.cx + seaSines(P.x, t), y: P.cy + seaSines(P.y, t), dir: seaDir((s) => seaDSines(P.x, s), t), ...jump };
}
function sharkAt(t) { return seaSwimmer(t, SEA_SHARK, SHARK_JUMP, 1, 0.55); }
function dolphinsAt(t) {
  const a = seaSwimmer(t, SEA_DOLPHIN, DOLPHIN_JUMP, 3, 0.6);
  const b = seaSwimmer(t - 2500, SEA_DOLPHIN, DOLPHIN_JUMP, 3, 0.6);
  return [a, b];
}
function gullsAt(t) {
  if (REDUCED) t = 0;
  return SEA_GULLS.map((g) => {
    const a = (SEA_TAU * t) / g.P + g.ph;
    const n = Math.floor(t / 400 + g.wing);
    return {
      x: g.cx + g.rx * Math.cos(a), y: g.cy + g.ry * Math.sin(a),
      dir: seaDir((s) => -g.rx * (SEA_TAU / g.P) * 1000 * Math.sin((SEA_TAU * s) / g.P + g.ph), t),
      wing: REDUCED ? 0 : ((n % 2) + 2) % 2,
    };
  });
}

// ---- 그림 (원본 도트 그림, 2배. 오른쪽을 보는 모양을 그리고 왼쪽이면 뒤집는다) ----
const SEA_U = 2;
const SEA_INK = "#2A3A4A", SEA_MOUTH = "#4A5A6A", SEA_BLUSH = "#F2B8C0", SEA_LINE = "#4E6E85", SEA_DEEP = "#58AFCE";
const seaDot = (c2, x, y, w, h, col, u = SEA_U) => { c2.fillStyle = col; c2.fillRect(x * u, y * u, w * u, h * u); };
const seaRows = (c2, list, col, u = SEA_U) => { c2.fillStyle = col; for (const [y, a, b] of list) c2.fillRect(a * u, y * u, (b - a) * u, u); };
const seaOutline = (c2, list) => {
  const o = [];
  for (const [y, a, b] of list) o.push([y, a - 1, b + 1], [y - 1, a, b], [y + 1, a, b]);
  seaRows(c2, o, SEA_LINE);
};
function seaPlace(sx, sy, dir, draw) {
  ctx.save();
  ctx.translate(Math.round(sx), Math.round(sy));
  if (dir === "left") ctx.scale(-1, 1);
  draw(ctx);
  ctx.restore();
}
function seaSubmerge(c2, bodyRows, extra, x0, x1, line) { // 몸 아래쪽은 물에 잠겨 보인다
  c2.globalAlpha = 0.55;
  seaRows(c2, bodyRows.filter((r) => r[0] >= line), SEA_DEEP);
  for (const [x, y, w, h] of extra) seaDot(c2, x, y, w, h, SEA_DEEP);
  c2.globalAlpha = 1;
  seaDot(c2, x0, line, 3, 1, "#BFE8F5");
  seaDot(c2, x1 - 3, line, 3, 1, "#BFE8F5");
}
const SHARK_ROWS = [
  [-7, -8, 6], [-6, -11, 10], [-5, -13, 12], [-4, -14, 14], [-3, -15, 15], [-2, -15, 16], [-1, -16, 16],
  [0, -16, 16], [1, -16, 16], [2, -15, 15], [3, -14, 14], [4, -13, 12], [5, -11, 10], [6, -8, 6],
];
const SHARK_DORSAL = [[-8, -2, 3], [-9, -1, 2], [-10, -1, 1], [-11, 0, 1]];
const DOLPHIN_ROWS = [
  [-5, -6, 4], [-4, -9, 7], [-3, -11, 8], [-2, -12, 9], [-1, -12, 9], [0, -12, 14], [1, -11, 13],
  [2, -10, 7], [3, -8, 5],
];
const DOLPHIN_DORSAL = [[-7, -1, 1], [-6, -1, 2]];
function drawSeaShark(sx, sy, dir, lift, jumping) {
  seaPlace(sx, sy - Math.round(lift || 0), dir, (c2) => {
    seaOutline(c2, SHARK_ROWS);
    seaOutline(c2, SHARK_DORSAL);
    seaOutline(c2, [[-3, -18, -15], [-7, -21, -18], [-6, -21, -18], [-5, -21, -18], [-4, -21, -18], [-3, -21, -18]]);
    seaDot(c2, -18, -3, 3, 6, "#8FB3C9");
    seaDot(c2, -21, -7, 3, 5, "#7A9DB4");
    seaDot(c2, -21, 2, 3, 4, "#7A9DB4");
    seaRows(c2, SHARK_ROWS, "#8FB3C9");
    seaRows(c2, [[1, -12, 14], [2, -12, 13], [3, -11, 12], [4, -9, 10], [5, -7, 8]], "#F4ECDD");
    seaRows(c2, SHARK_DORSAL, "#7A9DB4");
    seaRows(c2, [[3, -1, 3], [4, 0, 3]], "#7A9DB4");
    seaDot(c2, 8, -3, 2, 2, SEA_INK); seaDot(c2, 8, -3, 1, 1, "#FFFFFF");
    seaDot(c2, 6, 0, 2, 1, SEA_BLUSH);
    seaDot(c2, 9, 1, 1, 1, SEA_MOUTH); seaDot(c2, 10, 2, 3, 1, SEA_MOUTH); seaDot(c2, 13, 1, 1, 1, SEA_MOUTH);
    if (!jumping) seaSubmerge(c2, SHARK_ROWS, [[-21, 3, 3, 3]], -22, 18, 3);
  });
}
function drawSeaDolphin(sx, sy, dir, lift, jumping) {
  seaPlace(sx, sy - Math.round(lift || 0), dir, (c2) => {
    seaOutline(c2, DOLPHIN_ROWS);
    seaOutline(c2, DOLPHIN_DORSAL);
    seaOutline(c2, [[-4, -16, -13], [-3, -16, -13], [-2, -16, -13], [-1, -14, -11], [0, -14, -11]]);
    seaDot(c2, -14, -1, 3, 2, "#9CC8E0");
    seaDot(c2, -16, -4, 3, 3, "#7FAECB");
    seaDot(c2, -16, 1, 3, 3, "#7FAECB");
    seaRows(c2, DOLPHIN_ROWS, "#9CC8E0");
    seaRows(c2, [[1, -9, 8], [2, -8, 6], [3, -6, 4]], "#EAF4F8");
    seaRows(c2, DOLPHIN_DORSAL, "#7FAECB");
    seaDot(c2, 0, 2, 3, 2, "#7FAECB");
    seaDot(c2, 5, -2, 2, 2, SEA_INK); seaDot(c2, 5, -2, 1, 1, "#FFFFFF");
    seaDot(c2, 3, 0, 2, 1, SEA_BLUSH);
    seaDot(c2, 8, 1, 4, 1, SEA_MOUTH); seaDot(c2, 12, 0, 1, 1, SEA_MOUTH);
    if (!jumping) seaSubmerge(c2, DOLPHIN_ROWS, [[-16, 2, 3, 2]], -14, 14, 2);
  });
}
function drawSeaGull(sx, sy, dir, wing) {
  const G = 3;
  seaPlace(sx, sy, dir, (c2) => {
    seaRows(c2, [[-1, -3, 3], [0, -4, 4], [1, -4, 4], [2, -3, 2]], "#FFFFFF", G);
    seaRows(c2, [[3, -3, 2]], "#8C99A6", G);
    seaDot(c2, 3, -2, 3, 3, "#FFFFFF", G);
    seaDot(c2, 6, -1, 2, 1, "#F2C230", G);
    seaDot(c2, 4, -1, 1, 1, SEA_INK, G);
    seaDot(c2, -6, 0, 2, 1, "#9AA6B2", G);
    if (wing === 1) seaRows(c2, [[1, -5, 2], [2, -6, 1], [3, -5, 0], [4, -4, -1]], "#9AA6B2", G);
    else seaRows(c2, [[-4, -2, 1], [-3, -3, 2], [-2, -4, 2], [-1, -3, 1]], "#9AA6B2", G);
  });
}

// 바닥 바로 위에 그린다 (선착장·캐릭터·낚싯대·버튼보다 항상 아래)
let seaShark = null; // 이름표 자리 계산에 쓴다
// 배(나와 친구들)에서 멀수록 1, 가까우면 0 (천천히 흐려진다. 깜빡이지 않는다)
function seaBoatFade(x, y) {
  let f = 1;
  const boats = [];
  if (me.boat) boats.push(me);
  for (const fr of friends) if (fr.boat) boats.push(fr);
  for (const b of boats) {
    const d = Math.hypot(x - b.x, (y - b.y) * 1.6);
    f = Math.min(f, Math.max(0, Math.min(1, (d - 110) / 110)));
  }
  return f;
}
// 배가 지나간 자리에 동그란 물결이 생겨 천천히 퍼지며 사라진다 (나와 친구 배 모두. 동작 줄이기면 만들지 않는다)
const WAKES = [];
const WAKE_LIFE = 1.8, WAKE_EVERY = 0.18;
function updateWakes(dt) {
  if (!(dt > 0)) return;
  for (let i = WAKES.length - 1; i >= 0; i--) { WAKES[i].t += dt; if (WAKES[i].t >= WAKE_LIFE) WAKES.splice(i, 1); }
  if (REDUCED || GAL.on) return;
  for (const c of [me, ...friends]) if (!(c === me ? me.boat : c.boat)) c._wkX = undefined; // 내리면 다음에 탈 때 처음부터
  const boats = [];
  if (me.boat) boats.push(me);
  for (const fr of friends) if (fr.boat) boats.push(fr);
  for (const b of boats) {
    const x = dispX(b), y = dispY(b) + 26; // 물에 닿는 줄
    if (b._wkX === undefined) { b._wkX = x; b._wkY = y; b._wkT = 0; }
    b._wkT += dt;
    const moved = Math.hypot(x - b._wkX, y - b._wkY);
    if (moved > 6 && b._wkT >= WAKE_EVERY) {
      const ux = (x - b._wkX) / moved;
      if (Math.abs(ux) > 0.5) WAKES.push({ x: x - Math.sign(ux) * 46, y, t: 0, b });   // 옆으로 갈 때: 고물 뒤에 남는다
      else { b._wkSide = -(b._wkSide || 1); WAKES.push({ x: x + b._wkSide * 50, y, t: 0, b }); } // 위아래로 갈 때: 배 양옆에서 번갈아
      b._wkX = x; b._wkY = y; b._wkT = 0;
      if (WAKES.length > 80) WAKES.shift();
    }
  }
}
function drawWakes() {
  for (const w of WAKES) {
    // 물결 높이는 배가 떠 있는 물 높이에 맞춘다 (위아래로 갈 때 사람 머리 위로 쌓이지 않게)
    const onB = w.b && (w.b === me ? me.boat : w.b.boat);
    const wy = onB ? dispY(w.b) + 26 : w.y;
    const k = Math.max(0, Math.min(1, w.t / WAKE_LIFE)), x = w.x - cam.x, y = wy - cam.y;
    if (x < -60 || x > canvas.width + 60 || y < -30 || y > canvas.height + 30) continue;
    ctx.strokeStyle = "rgba(255,255,255," + (0.85 * (1 - k)).toFixed(3) + ")";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y, 10 + 34 * k, 3 + 9 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
}
function drawSeaAnimals() {
  const t = Date.now();
  const onScreen = (wx, wy, m) => wx - cam.x > -m && wx - cam.x < canvas.width + m && wy - cam.y > -m && wy - cam.y < canvas.height + m;
  for (const d of dolphinsAt(t)) {
    const fa = seaBoatFade(d.x, d.y);
    if (fa > 0.02 && onScreen(d.x, d.y, 80)) { ctx.save(); ctx.globalAlpha = fa; drawSeaDolphin(d.x - cam.x, d.y - cam.y, d.dir, d.lift, d.jumping); ctx.restore(); }
  }
  seaShark = sharkAt(t);
  seaShark.fade = seaBoatFade(seaShark.x, seaShark.y);
  if (seaShark.fade > 0.02 && onScreen(seaShark.x, seaShark.y, 100)) {
    ctx.save(); ctx.globalAlpha = seaShark.fade;
    drawSeaShark(seaShark.x - cam.x, seaShark.y - cam.y, seaShark.dir, seaShark.lift, seaShark.jumping);
    ctx.restore();
  }
  for (const g of gullsAt(t)) {                                   // 갈매기도 배가 가까우면 비켜서 흐려진다
    const fa = seaBoatFade(g.x, g.y);
    if (fa > 0.02 && onScreen(g.x, g.y, 40)) { ctx.save(); ctx.globalAlpha = fa; drawSeaGull(g.x - cam.x, g.y - cam.y, g.dir, g.wing); ctx.restore(); }
  }
}

// 모래사장 꾸밈: 조개와 불가사리
const SHELLS = [
  { c: 43, r: 8,  k: "shell" }, { c: 43, r: 10, k: "star" }, // 불가사리는 팻말(43,12) 다리와 겹치지 않게 위로
  { c: 43, r: 21, k: "star" }, { c: 43, r: 28, k: "shell" },
  // 아래쪽 모래사장 (장식이라 막지 않는다)
  { c: 6, r: 34, k: "shell" }, { c: 13, r: 35, k: "star" }, { c: 23, r: 34, k: "star" },
  { c: 33, r: 35, k: "shell" }, { c: 40, r: 34, k: "shell" },
];

// 건물 자리 막기 + 문 앞 칸 기록
for (const f of FACILITIES) {
  f.w = f.w || 5; f.h = f.h || 4; // 건물은 5x4칸, 게시판은 2x3칸
  for (let r = f.r0; r < f.r0 + f.h; r++)
    for (let c = f.c0; c < f.c0 + f.w; c++) blocked[r][c] = true;
  // 화면에서 차지하는 영역(클릭 판정용)
  if (f.board) f.rect = { x: f.c0 * TILE - 8, y: (f.r0 + f.h) * TILE - 128, w: 96, h: 128 };
  else f.rect = { x: f.c0 * TILE - 12, y: f.r0 * TILE - 48, w: 224, h: 208 };
  f.doorC = f.c0 + Math.floor(f.w / 2);              // 문 앞 칸
  f.doorR = f.r0 + f.h;
  f.doorX = f.rect.x + f.rect.w / 2;                 // 문 앞 기준점(px)
  f.doorY = (f.doorR + 0.5) * TILE;
  f.baseY = (f.r0 + f.h) * TILE;                     // 그리는 순서 정하기용
}

const isBlocked = (c, r) => GAL.on ? galBlocked(c, r) : (c < 0 || r < 0 || c >= COLS || r >= ROWS) ? true : blocked[r][c];

/* ============================================================
   픽셀 그림 도구 (20x20 격자에 직접 점을 찍어 만든다)
   ============================================================ */
function newGrid(n = 20) { return Array.from({ length: n }, () => new Array(n).fill(0)); }
function gEllipse(g, cx, cy, rx, ry, v = 1) {
  for (let r = 0; r < g.length; r++) for (let c = 0; c < g.length; c++) {
    const dx = (c - cx) / rx, dy = (r - cy) / ry;
    if (dx * dx + dy * dy <= 1) g[r][c] = v;
  }
}
function gRect(g, c0, r0, w, h, v = 1) {
  for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++)
    if (r >= 0 && c >= 0 && r < g.length && c < g.length) g[r][c] = v;
}

function shadeHex(hex, f) { // f<1 어둡게, f>1 밝게
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f <= 1) { r *= f; g *= f; b *= f; }
  else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
  return `rgb(${Math.round(Math.min(255,r))},${Math.round(Math.min(255,g))},${Math.round(Math.min(255,b))})`;
}

/* ---------- 빵 캐릭터 스프라이트 (빵 머리 + 작은 몸) ----------
   - 32픽셀 기준. 머리 2 : 몸 1, 짧은 팔다리.
   - 고른 색은 옷 색이고, 빵 머리는 원래 빵 색이다.
   - dir: down(앞) / up(뒤, 얼굴 없음) / side(옆, 왼쪽은 뒤집어 그림)
   - frame: 0 멈춤, 1·2 걸을 때 다리가 번갈아 움직임
   - blink: 눈 감은 모습 / sit: 벤치에 앉은 모습 */
const BREAD_COLORS = {
  bun:       { main: "#E2A968", light: "#F4C88F", dark: "#BB8146" },
  loaf:      { main: "#F2DBAC", light: "#FBEDCD", dark: "#D9A05F" },
  croissant: { main: "#E8B878", light: "#F6D3A0", dark: "#C08A4A" },
  donut:     { main: "#E8C08A", light: "#F5D8AC", dark: "#C49A5E", glaze: "#F08BA6", glazeDark: "#D86E8C" },
  bagel:     { main: "#DCAB6E", light: "#EEC995", dark: "#B8864C" },
  baguette:  { main: "#E6BE84", light: "#F4DCAE", dark: "#BD9154" },
};

// 신발 소품 색 (h: 높이 칸 수, sole: 밑창, top: 맨 윗줄, bow: 리본 구두의 리본, stripe: 운동화 줄)
const SHOE_STYLES = {
  furboots:    { h: 4, main: "#A0643A", top: "#FFF6EC", sole: "#6E4326" }, // 다리 4칸 높이까지 올라오는 부츠
  ribbonshoes: { h: 2, main: "#F75E8E", sole: "#C9436E", bow: "#FFE08A" },
  sneakers:    { h: 2, main: "#7EC8F2", sole: "#FFFFFF", stripe: "#FFFFFF" },
};
const spriteCache = {};
// bag: 백팩·크로스백 / shoe: 신발 소품 (캐릭터 그림 안에 함께 그려서 걸음·앉기·춤을 그대로 따라간다)
// 발레에서 위로 든 팔 (오른쪽 기준): 팔꿈치 폭 ew, 아랫팔·손의 칸 x, 손 높이 hy, 아랫팔 길이 fh
// 크루아상은 머리 양끝이 넓게 내려와서, 손을 머리 끝 아래 바깥에 둔다 (손이 머리를 잡은 것처럼 보이지 않게)
function musArmUp(bread, stage) { // 위로 드는 팔(오른쪽) 세 단계. diag: [칸, 윗줄] 두 칸 두께의 팔, hand: 손 왼쪽 위 칸
  // 1: 옆으로 뻗은 채 손끝만 들린다 → 2: 팔꿈치에서 굽혀 아랫팔이 올라간다 → 3: 팔꿈치가 조금 올라가며 살짝 펴진다 (곧게 뻗은 만세는 아니다)
  if (bread === "croissant") return [null, // 크루아상은 귀가 넓어서 손이 귀 아래 옆에
    { diag: [[23, 19], [24, 19], [25, 19], [26, 19], [27, 19]], hand: [28, 18] },
    { diag: [[23, 19], [24, 19], [25, 19], [26, 19], [27, 19], [28, 18]], hand: [28, 16] },
    { diag: [[23, 19], [24, 18], [25, 18], [26, 18], [27, 17], [28, 16]], hand: [28, 14] }][stage];
  return [null,
    { diag: [[23, 19], [24, 19], [25, 19], [26, 19]], hand: [27, 18] },
    { diag: [[23, 19], [24, 19], [25, 19], [26, 18], [27, 17]], hand: [27, 15] },
    { diag: [[23, 19], [24, 18], [25, 18], [26, 17], [27, 16]], hand: [27, 14] }][stage];
}
function charSprite(bread, clothes, dir, frame, blink, sit, bag, shoeId, pose) {
  const poses = String(pose || "").split(" ");
  const upStage = (t) => poses.includes(t + "1") ? 1 : poses.includes(t + "2") ? 2 : poses.includes(t) ? 3 : 0; // up1/up2/up, haut1/haut2/haut: 팔이 올라가는 단계
  const upS = upStage("up"), hautS = upStage("haut");
  const armsUp = upS > 0 && dir === "down";                 // 발레 4번: 오른팔 위로 (앞모습)
  const armsOut = poses.includes("out") || (upS > 0 && dir !== "down"); // 발레: 두 팔을 옆으로 쭉 (옆모습은 앞으로)
  const armsFront = poses.includes("front") && dir === "down"; // 발레: 두 손을 배 앞에 둥글게 모은다 (앞모습)
  const armsWing = poses.includes("wing") && dir === "down";   // 발레 인사: 백조 날개처럼 두 팔을 아래 옆으로 펼친다 (앞모습)
  const armsChest = poses.includes("chest") && dir === "down"; // 발레리노 인사: 한 손은 가슴에, 다른 팔은 옆으로 펼친다 (앞모습)
  const armsHaut = hautS > 0 && dir === "down";              // 발레 5번 자세 (앙 오): 두 팔을 어깨에서 둥글게 굽혀 머리 양옆 위로 (앞모습)
  const armsSecond = poses.includes("second") && dir === "down"; // 발레 2번 자세 (알 라 스콩드): 두 팔을 옆으로 둥글게, 손은 어깨보다 살짝 낮게 (앞모습)
  // 발레 아라베스크 (옆모습): 앞팔은 앞으로, 뒷팔은 뒤로 쭉, 뒷다리를 뒤로 들고 앞손 쪽을 본다
  // 다리는 한 번에 차올리지 않고 천천히 든다: arab1 발끝을 바닥에 대고 뒤로 뻗기 → arab2 반쯤 → arab 엉덩이 높이보다 살짝 위로
  const arabLv = dir !== "side" ? 0 : poses.includes("arab") ? 3 : poses.includes("arab2") ? 2 : poses.includes("arab1") ? 1 : 0;
  const arab = arabLv > 0;
  const tutu = poses.includes("tutu");                    // 공연 의상: 여자 발레복 (소매 없는 흰 발레복 + 가슴에 작은 금색 V + 금색 테두리 튀튀 + 아주 연한 타이츠 + 연한 분홍 토슈즈, 맨팔)
  if (tutu) clothes = "#F7F8FC";
  const tux = poses.includes("tux");                      // 공연 의상: 턱시도 (검은 정장 + 나비넥타이)
  if (tux) clothes = "#2F2F3B";
  const balletM = poses.includes("balletm");              // 공연 의상: 남자 발레복 (흰 윗옷 + 파란 장식 + 검은 바지 + 하얀 슈즈)
  if (balletM) clothes = "#F4F6FB";
  const dress = poses.includes("dress");                  // 공연 의상: 드레스 (발목까지 오는 하늘색 긴 드레스)
  if (dress) clothes = "#6FB6E8";
  const play = !!(sit && sit.faceLeft) && dir === "side"; // 피아노 의자: 팔을 앞(건반)으로 뻗는다
  const key = [bread, clothes, dir, frame, blink ? 1 : 0, play ? 2 : sit ? 1 : 0, bag || "-", shoeId || "-", pose || ""].join("_");
  if (spriteCache[key]) return spriteCache[key];

  const N = 32;
  const G = Array.from({ length: N }, () => new Array(N).fill(null));
  const bc = BREAD_COLORS[bread] || BREAD_COLORS.bun;
  const clD = shadeHex(clothes, 0.72), clL = shadeHex(clothes, 1.2);
  const side = dir === "side", back = dir === "up";
  const cx = 16; // 머리 가운데 (옆모습도 몸 위에 바로 얹는다)
  const set = (c, r, col) => { c = Math.round(c); r = Math.round(r); if (c >= 0 && r >= 0 && c < N && r < N) G[r][c] = col; };
  const el = (ecx, ecy, rx, ry, col) => {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const dx = (c - ecx) / rx, dy = (r - ecy) / ry;
      if (dx * dx + dy * dy <= 1) G[r][c] = col;
    }
  };
  const rc = (c0, r0, w, h, col) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) set(c, r, col); };
  const sx = side ? 0.9 : 1; // 옆모습은 머리를 살짝 좁게

  // ---- 다리 (frame: 0 멈춤 / 1·2 번갈아) ----
  const legCol = balletM ? "#2B3354" : tutu ? "#E9E6EF" : clD, shoe = balletM ? "#FFFFFF" : tutu ? "#F4C2D3" : "#8A5A33"; // 남자 발레복: 남색 바지 + 하얀 슈즈 / 여자 발레복: 아주 연한 회색 타이츠 + 연한 분홍 토슈즈
  const armC = tutu ? bc.main : clothes, armD = tutu ? bc.dark : clD; // 팔: 여자 발레복은 맨팔
  if (sit && play) { // 피아노 의자 (옆모습): 허벅지는 앞으로, 종아리는 아래로 접어 앉는다
    rc(13, 23, 8, 2, legCol); rc(13, 24, 8, 1, shadeHex(legCol, 0.85)); // 허벅지
    rc(19, 25, 2, 2, legCol);                                          // 종아리
    rc(19, 27, 3, 1, shoe);                                            // 발
  } else if (sit) {
    if (!back) { // 앞으로 접은 다리 (뒤에서는 몸에 가려 안 보인다)
      rc(12, 23, 3, 3, legCol); rc(17, 23, 3, 3, legCol);
      rc(12, 26, 3, 1, shoe);   rc(17, 26, 3, 1, shoe);
    }
  } else {
    const dl = frame === 1 ? -1 : frame === 2 ? 1 : 0;
    const dr = -dl;
    if (arab) { // 아라베스크: 앞다리 하나로 서고, 뒷다리는 엉덩이 높이에서 뒤로 쭉 (치마 아래로 나와서 치마와 섞이지 않게)
      rc(17, 24, 3, 5, legCol); rc(17, 28, 3, 1, shoe);           // 서 있는 다리
      if (arabLv === 1) {        // 발끝을 바닥에 대고 뒤로 쭉 (탄뒤)
        rc(13, 24, 3, 2, legCol); rc(11, 25, 3, 2, legCol); rc(10, 26, 2, 2, legCol);
        rc(9, 27, 2, 1, shoe); rc(8, 28, 2, 1, shoe);            // 뾰족한 발끝이 바닥에 닿는다 (서 있는 다리와 비슷한 길이)
      } else if (arabLv === 2) { // 반쯤 들어 올린 다리
        rc(11, 24, 4, 2, legCol); rc(8, 25, 3, 2, legCol);
        rc(6, 26, 2, 1, shoe); set(5, 27, shoe);                 // 발끝을 쭉 편다
      } else {                   // 엉덩이 높이보다 살짝 위로 길게 뻗은 다리 (치마 아래로 나와 섞이지 않게)
        rc(10, 24, 5, 2, legCol); rc(8, 23, 2, 2, legCol);
        rc(6, 23, 2, 1, shoe); set(5, 22, shoe);                 // 발끝을 쭉 편다 (뾰족하게, 살짝 위로). 몸 밖 길이 7칸 = 서 있는 다리와 같게
      }
    } else if (side) {
      rc(13 + dl, 24 + Math.max(0, dl), 3, 5 - Math.abs(dl), legCol);
      rc(17 + dr, 24 + Math.max(0, dr), 3, 5 - Math.abs(dr), legCol);
      rc(13 + dl, 28 + Math.min(1, Math.max(0, dl)), 3, 1, shoe);
      rc(17 + dr, 28 + Math.min(1, Math.max(0, dr)), 3, 1, shoe);
    } else { // 앞·뒷모습: 두 다리 사이를 넓게 띄워서 (외곽선 사이로 바닥이 보이게) 걸을 때도 다리 두 개가 또렷하게
      rc(11, 24 + Math.max(0, dl), 3, 5 - Math.abs(dl), legCol);
      rc(18, 24 + Math.max(0, dr), 3, 5 - Math.abs(dr), legCol);
      rc(11, 28 + Math.max(0, dl), 3, 1, shoe);
      rc(18, 28 + Math.max(0, dr), 3, 1, shoe);
    }
  }

  // ---- 신발 소품 ----
  const shoeSt = SHOE_STYLES[shoeId];
  if (shoeSt) {
    // c0: 다리 왼쪽 칸, rb: 발 맨 아래 줄, out: 바깥쪽으로 한 칸 넓힐 방향(-1 왼쪽, 1 오른쪽)
    const putShoe = (c0, rb, out) => {
      const cs = out < 0 ? c0 - 1 : c0, w = 4;
      for (let k = 0; k < shoeSt.h; k++) {
        const r = rb - k;
        const col = k === 0 ? shoeSt.sole : (k === shoeSt.h - 1 && shoeSt.top) ? shoeSt.top : shoeSt.main;
        rc(cs, r, w, 1, col);
      }
      if (shoeSt.bow) set(cs + (out < 0 ? 2 : 1), rb - 1, shoeSt.bow);       // 리본 구두: 발등의 작은 리본
      if (shoeSt.stripe) set(cs + (out < 0 ? 1 : 2), rb - 1, shoeSt.stripe); // 운동화: 하얀 줄
    };
    if (sit && play) putShoe(19, 27, 1); // 피아노 의자: 앞으로 내민 발
    else if (sit) {
      if (!back) { putShoe(12, 26, -1); putShoe(17, 26, 1); }
    } else {
      const dl = frame === 1 ? -1 : frame === 2 ? 1 : 0, dr = -dl;
      if (arab) putShoe(17, 28, 1); // 아라베스크: 서 있는 발만 (든 발은 발레 슈즈 그대로)
      else if (side) { // 옆모습: 앞(오른쪽)으로 길게
        putShoe(13 + dl, 28 + Math.min(1, Math.max(0, dl)), 1);
        putShoe(17 + dr, 28 + Math.min(1, Math.max(0, dr)), 1);
      } else {
        putShoe(11, 28 + Math.max(0, dl), -1);
        putShoe(18, 28 + Math.max(0, dr), 1);
      }
    }
  }

  // ---- 몸(옷) + 팔 ----
  if (side) { // 옆모습은 몸통을 좁게
    if (arab) { rc(6, 19, 6, 2, armC); rc(6, 20, 6, 1, armD); rc(4, 19, 2, 2, bc.main); } // 아라베스크 뒷팔: 어깨에서 뒤로 쭉 (몸 뒤에서 나온다)
    rc(12, 18, 8, 7, clothes);
    rc(12, 24, 8, 1, clD);       // 옷 아랫단만 살짝 어둡게
    rc(12, 18, 8, 1, clL);       // 어깨선 밝게
    if ((armsOut || arab) && !play) { // 발레: 앞팔을 앞으로 쭉 뻗는다 (살짝 위로)
      rc(18, 19, 6, 2, armC); rc(18, 20, 6, 1, armD);
      set(24, 18, bc.main); set(24, 19, bc.main); set(25, 18, bc.main); set(25, 19, bc.main); // 손
    } else if (play && poses.includes("keyA")) { // 피아노 박자 (앞손 차례): 앞손이 건반을 꾹 누른다 (한 칸 아래)
      rc(18, 20, 5, 2, armC); rc(18, 21, 5, 1, armD);
      rc(23, 21, 2, 2, bc.main); // 손 (발레 손과 같은 2칸×2칸, 한 칸 아래로 내려가 건반을 누른다)
    } else if (play && poses.includes("keyB")) { // 피아노 박자 (뒷손 차례): 앞손은 제자리 (위로 들지 않는다), 앞팔 아래로 뒷손이 건반을 누른다
      rc(18, 20, 5, 2, armC); rc(18, 21, 5, 1, armD);
      rc(23, 20, 2, 2, bc.main); // 앞손 (제자리. 발레 손과 같은 2칸×2칸)
    } else if (play) { // 피아노 치기: 앞팔을 건반 쪽으로 뻗는다
      rc(18, 20, 5, 2, armC); rc(18, 21, 5, 1, armD);
      rc(23, 20, 2, 2, bc.main); // 손 (발레 손과 같은 2칸×2칸)
    } else { // 앞팔: 몸 앞쪽에 붙어 있고, 몸과 사이에 접힌 줄이 있어서 팔로 보인다
      rc(19, 19, 2, 4, armC); rc(18, 19, 1, 4, clD); rc(20, 19, 1, 4, armD);
      set(19, 23, bc.main); set(20, 23, bc.main); // 손
    }
  } else {
    rc(11, 18, 10, 7, clothes);
    rc(11, 24, 10, 1, clD);      // 옷 아랫단만 살짝 어둡게
    rc(11, 18, 10, 1, clL);      // 어깨선 밝게
    if (!armsUp && !armsOut && !armsFront && !armsWing && !armsChest && !armsHaut && !armsSecond) { rc(9, 19, 2, 4, armC); rc(21, 19, 2, 4, armC); } // 양팔 (두 팔 위로·옆으로·앞으로 모으기면 따로 그린다)
    if (armsOut) { // 발레: 두 팔을 양옆으로 쭉 (끝이 살짝 위로)
      rc(5, 19, 6, 2, armC); rc(21, 19, 6, 2, armC);
      rc(5, 20, 6, 1, armD); rc(21, 20, 6, 1, armD);
      rc(3, 18, 2, 2, bc.main); rc(27, 18, 2, 2, bc.main); // 손
    }
    if (!back && !armsUp && !armsOut && !armsFront && !armsWing && !armsChest && !armsHaut && !armsSecond) {
      set(9, 23, bc.main); set(10, 23, bc.main); set(21, 23, bc.main); set(22, 23, bc.main); // 손
    }
  }

  // ---- 가방 소품 ----
  if (bag === "backpack") { // 백팩: 뒤에서는 등에 크게, 앞에서는 어깨끈 두 줄, 옆에서는 등 뒤로 볼록
    const M = "#7E8C52", D = "#5F6B3A", L = "#97A468", S = "#4E3B26"; // 차분한 올리브 카키 (가방다운 색)
    if (back) {
      rc(11, 18, 10, 7, M); rc(11, 18, 10, 2, D);     // 가방 + 덮개
      rc(13, 21, 6, 3, L);                              // 앞주머니
      set(15, 20, "#FFE08A"); set(16, 20, "#FFE08A");   // 버클
    } else if (side) {
      rc(8, 18, 4, 7, M); rc(8, 18, 4, 2, D); rc(8, 21, 2, 3, L); // 등 뒤로 볼록
      rc(12, 18, 1, 5, S);                                         // 어깨끈
    } else { // 앞모습: 끈은 어깨에만 짧게 (멜빵처럼 보이지 않게) + 몸 양옆으로 가방이 살짝 보인다
      set(12, 18, S); set(12, 19, S); set(11, 20, S);   // 왼쪽 어깨끈 (겨드랑이 쪽으로)
      set(19, 18, S); set(19, 19, S); set(20, 20, S);   // 오른쪽 어깨끈
      rc(8, 19, 1, 5, M); rc(23, 19, 1, 5, M);          // 팔 바깥으로 삐져나온 가방
      set(8, 23, D); set(23, 23, D);
    }
  } else if (bag === "crossbag") { // 크로스백: 끈이 몸을 가로지르고, 허리 옆에 작은 가방 (누구나 어울리는 남색)
    const P = "#5B7DB1", D = "#3F5E8F", S = "#8A5A33";
    if (side) {
      for (let i = 0; i < 5; i++) set(14 + i, 18 + i, S);
      rc(17, 22, 4, 3, P); rc(17, 22, 4, 1, D); set(19, 23, "#FFE08A");
    } else if (back) {
      for (let i = 0; i < 6; i++) set(19 - i, 18 + i, S); // 뒤에서는 반대 방향 대각선
      rc(9, 23, 4, 3, P); rc(9, 23, 4, 1, D);
    } else {
      for (let i = 0; i < 6; i++) set(12 + i, 18 + i, S); // 왼쪽 어깨 → 오른쪽 허리
      rc(18, 23, 4, 3, P); rc(18, 23, 4, 1, D); set(20, 24, "#FFE08A"); // 가방 + 덮개 + 단추
    }
  }

  // ---- 남자 발레복 (무대 왕자 옷): 흰 긴팔 윗옷 + 금색 목둘레, 남색 바지 (윗옷이 바지까지 내려와 배가 보이지 않게) ----
  if (balletM) {
    const NV = "#2B3354", NVL = "#3A4468", GD = "#E2B33C"; // 남색 바지 + 금색 목둘레
    if (side) {
      rc(12, 23, 8, 2, NV); rc(12, 23, 8, 1, NVL);  // 바지 (허리까지)
      rc(15, 18, 4, 1, GD);                         // 목둘레 금색 줄
    } else {
      rc(11, 23, 10, 2, NV); rc(11, 23, 10, 1, NVL);
      if (!back) rc(13, 18, 6, 1, GD);              // 목둘레 금색 줄
    }
  }
  // ---- 드레스: 허리에서 넓게 퍼지는 공주 드레스 (치맛단 물결 + 반짝이, 허리에 얇은 리본 띠) ----
  if (dress) {
    const D = "#6FB6E8", DD = "#3F86C2", DL = "#A9D8F5", SP = "#FFFFFF", RB = "#E8F6FF";
    const rows = sit ? [[10, 12], [9, 14], [8, 16], [8, 16]]                                      // 앉으면 무릎까지만
                     : [[10, 12], [9, 14], [8, 16], [7, 18], [6, 20], [6, 20], [5, 22]];            // [시작 칸, 너비]
    const last = rows.length - 1;
    rows.forEach(([c0, w], i) => {
      const cc = side ? c0 + 2 : c0, ww = side ? w - 4 : w;
      rc(cc, 21 + i, ww, 1, D);
      set(cc, 21 + i, DD); set(cc + ww - 1, 21 + i, DD);       // 치마 양옆 그림자
      if (i === last) for (let c = cc; c < cc + ww; c++) set(c, 21 + i, (c - cc) % 3 === 1 ? DL : DD); // 치맛단 물결
    });
    if (!back) { // 치마에 반짝이
      set(side ? 14 : 12, 24, SP); set(side ? 17 : 19, 23, SP); if (!sit) { set(side ? 15 : 9, 26, SP); set(side ? 18 : 22, 26, SP); set(side ? 16 : 15, 25, SP); }
      if (!side) { set(14, 18, "#FFFFFF"); set(16, 18, "#FFFFFF"); set(18, 18, "#FFFFFF"); } // 진주 목걸이
    }
    if (side) rc(12, 21, 8, 1, RB); else rc(11, 21, 10, 1, RB); // 허리 리본 띠 (얇게, 매듭 없이)
  }
  // ---- 발레 튀튀: 허리에 둥글게 퍼진 하얀 치마 (윗줄 금색 테두리 → 흰색·연분홍 주름 → 맨 아래 금색 테두리) ----
  if (tutu) {
    const T = "#FFFFFF", TD = "#F4D3E0", GO = "#E2B33C"; // 하얀 튀튀 + 아주 연한 분홍 그림자 + 금색 테두리
    if (side) {
      rc(10, 21, 12, 1, GO); rc(9, 22, 14, 1, T); rc(10, 23, 12, 1, GO); // 윗줄 금색 테두리 (팔과 나뉘게) / 맨 아래 금색 테두리
      for (let c = 10; c < 22; c += 2) set(c, 22, TD);                  // 흰색과 연분홍이 번갈아 (주름)
    } else {
      rc(9, 21, 14, 1, GO); rc(7, 22, 18, 1, T); rc(8, 23, 16, 1, GO);
      for (let c = 8; c < 24; c += 2) set(c, 22, TD);
      if (!armsUp && !armsOut && !armsFront && !armsWing && !armsChest && !armsHaut && !armsSecond && !back) { // 팔과 손은 치마 위로
        rc(9, 19, 2, 3, armC); rc(21, 19, 2, 3, armC);
        set(9, 22, bc.main); set(10, 22, bc.main); set(21, 22, bc.main); set(22, 22, bc.main);
      }
    }
    const SK = bc.main; // V자로 파인 목: 목걸이처럼 보이지 않게 선 대신 살이 보인다
    if (side) set(19, 18, SK);
    else if (!back) {
      rc(14, 18, 4, 1, SK); rc(15, 19, 2, 1, SK); // 너무 깊지 않게 (두 줄만)
      set(14, 19, GO); set(17, 19, GO); rc(15, 20, 2, 1, GO); // 가슴에 작은 금색 V
    }
  }
  // ---- 머리 (빵, 몸 위에 겹쳐 그림) ----
  if (bread === "loaf") {
    if (side) { // 옆모습: 앞쪽 귀는 얼굴 쪽 모서리에, 뒤쪽 귀는 작게 뒤로 살짝만 보인다
      rc(cx + 5, 1, 4, 4, bc.main);                               // 앞쪽 귀 (앞모습 귀와 같은 크기)
      rc(cx - 9, 2, 3, 3, bc.main); rc(cx - 9, 2, 1, 3, bc.dark); // 뒤쪽 귀 (작게, 조금 낮게)
    } else {
      rc(cx - 11, 2, 4, 4, bc.main); rc(cx + 7, 2, 4, 4, bc.main); // 네모 귀
    }
    el(cx, 6.5, 10 * sx, 4, bc.main);
    rc(Math.round(cx - 10 * sx), 6, Math.round(20 * sx), 11, bc.main);
    el(cx, 5.5, 8 * sx, 2.5, bc.light); // 윗면 밝게
  } else if (bread === "croissant") {
    if (side) { // 옆모습은 둥글게 (끝 조각이 부리처럼 튀어나오지 않게)
      el(cx, 9.5, 9.5 * sx, 7.8, bc.main);
      el(cx, 5.5, 5 * sx, 2.2, bc.light);
    } else {
      el(cx, 9.5, 8 * sx, 7.5, bc.main);          // 가운데가 가장 높고 통통하게
      el(cx - 7.5 * sx, 10.5, 4.8, 5.5, bc.main); // 옆 결은 한 단 낮게 (푸들처럼 둥글게)
      el(cx + 7.5 * sx, 10.5, 4.8, 5.5, bc.main);
      el(cx - 12 * sx, 11, 2.2, 2.6, bc.main);    // 끝은 옆으로 뾰족한 초승달 끝
      el(cx + 12 * sx, 11, 2.2, 2.6, bc.main);
      el(cx, 5.5, 5 * sx, 2.2, bc.light);
    }
  } else if (bread === "bun") {
    el(cx, 9.3, 10 * sx, 7.9, bc.main);        // 동글동글한 단팥빵 (턱선이 보이게)
    el(back ? cx : cx - 3, 4.5, 5 * sx, 2.5, bc.light); // 뒷모습은 윗면 빛을 가운데로
  } else if (bread === "baguette") {
    el(cx, 9.5, 8.5 * sx, 9, bc.main);
    el(back ? cx : cx - 2, 4, 4 * sx, 2.5, bc.light);
  } else { // donut, bagel
    el(cx, 9.5, 11 * sx, 8, bc.main);
    el(back ? cx : cx - 3, 4.5, 5 * sx, 2.5, bc.light);
  }
  if (side) { // 옆모습: 뒤통수는 둥근 그대로 두고, 뒤쪽 가장자리에 그늘을 넣어 얼굴이 앞(오른쪽)을 보게
    for (let r = 3; r <= 15; r++) {
      let c0 = -1;
      for (let c = 0; c < cx; c++) if (G[r][c]) { c0 = c; break; }
      if (c0 >= 0) { G[r][c0] = bc.dark; if (r >= 6 && r <= 12 && G[r][c0 + 1]) G[r][c0 + 1] = bc.dark; }
    }
  }
  // 아래 가장자리 그늘
  for (let c = 0; c < N; c++) for (let r = N - 1; r > 0; r--) {
    if (G[r][c] && !G[r + 1]?.[c] && r >= 12 && r <= 18) { set(c, r, bc.dark); break; }
  }

  // ---- 빵마다 특징 하나 ----
  if (bread === "donut") {
    for (let r = 0; r <= 9; r++) for (let c = 0; c < N; c++) if (G[r][c]) G[r][c] = bc.glaze;
    for (let c = 0; c < N; c++) if (G[10][c] && c % 3 !== 0) G[10][c] = bc.glaze; // 물결 글레이즈
    const sp = ["#FFF4E0", "#9FDCC2", "#F6C244", "#FFFFFF"];
    [[11, 5], [16, 3], [21, 5], [13, 8], [19, 8]].forEach(([c, r], i) => { if (G[r][c]) G[r][c] = sp[i % 4]; });
  } else if (bread === "croissant") {
    if (side) {
      // 옆모습: 뒤쪽에 늘어진 결 하나가 보인다 (앞모습의 푸들 귀와 이어지게)
      el(cx - 8, 12, 3.6, 4.6, bc.main);
      for (let r = 8; r <= 15; r++) { // 결 경계 줄 (얼굴 쪽은 깨끗하게)
        const bow = Math.round((r - 8) * 0.4);
        if (G[r][cx - 3 - bow]) G[r][cx - 3 - bow] = bc.dark;
      }
    } else {
      for (let r = 7; r <= 15; r++) { // 가운데와 옆 결 사이의 줄 (아래로 갈수록 바깥으로)
        const bow = Math.round((r - 7) * 0.5);
        if (G[r][cx - 5 - bow]) G[r][cx - 5 - bow] = bc.dark;
        if (G[r][cx + 5 + bow]) G[r][cx + 5 + bow] = bc.dark;
      }
      for (let r = 11; r <= 15; r++) { // 옆 결과 끝 사이의 짧은 줄
        const c2 = Math.round(10 + (r - 11) * 0.45);
        if (G[r][cx - c2]) G[r][cx - c2] = bc.dark;
        if (G[r][cx + c2]) G[r][cx + c2] = bc.dark;
      }
    }
  } else if (bread === "bagel" && back) { // 뒷모습: 가운데 고리 없이 정수리에 깨만 (얼굴 자리에 무늬가 남지 않게)
    [[cx - 3, 4], [cx, 3], [cx + 3, 4]].forEach(([c, r]) => { if (G[r]?.[c]) G[r][c] = bc.dark; });
  } else if (bread === "bagel") {
    el(cx, 8.5, 6 * sx, 4, bc.light); // 가운데 고리
    [[cx - 6, 5], [cx, 3], [cx + 6, 5], [cx - 4, 8], [cx + 4, 8]].forEach(([c, r]) => { if (G[r]?.[c]) G[r][c] = bc.dark; }); // 깨
  } else if (bread === "baguette" && !back) { // 칼집은 앞에서만 (뒤에서는 금 간 것처럼 보인다)
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
      const c = cx - 5 + k + i * 3, r = 4 + i * 4 + k;
      if (G[r]?.[c]) G[r][c] = bc.light; // 칼집
    }
  } else if (bread === "bun") {
    // 정수리의 깨 다섯 알 (꽃 모양)
    [[cx, 3], [cx - 3, 4], [cx + 3, 4], [cx - 2, 6], [cx + 2, 6]].forEach(([c, r]) => {
      if (G[r]?.[c]) G[r][c] = "#5A3A1E";
    });
  }

  // ---- 얼굴 (뒷모습에는 없음) ----
  if (!back) {
    const dark = "#3B2512", blushC = "#F79FB0";
    const drawEye = (ec) => {
      if (blink) { rc(ec, 10, 3, 1, dark); return; }
      rc(ec, 9, 3, 3, dark);
      set(ec, 9, "#FFFFFF");
    };
    if (side) {
      drawEye(19);                     // 눈은 얼굴 앞쪽
      rc(17, 12, 2, 2, blushC);        // 볼은 눈 아래 뒤쪽
      set(22, 13, dark); set(23, 13, dark); // 입은 얼굴 앞 끝 가까이
    } else {
      drawEye(11); drawEye(18);
      rc(8, 12, 2, 2, blushC); rc(22, 12, 2, 2, blushC);
      set(15, 14, dark); set(16, 14, dark);
    }
  }

  // ---- 발레: 두 팔을 머리 위로 (앞모습만). 머리 양옆으로 팔이 올라가고 손이 머리 위에서 가까워진다 ----
  if (tux && !back) { // 턱시도: 흰 셔츠 앞판 + 목에 빨간 나비넥타이
    const W = "#FFFFFF", R = "#D63A55", RD = "#A3243C";
    if (side) {
      rc(19, 18, 1, 5, W);                                   // 셔츠 앞자락
      set(20, 18, R); set(20, 19, R); set(21, 18, R); set(21, 19, RD); // 나비넥타이 (옆에서 본 모양)
    } else {
      rc(14, 19, 4, 2, W); rc(15, 21, 2, 2, W);              // 셔츠 앞판 (V자 옷깃 사이)
      rc(12, 18, 3, 2, R); rc(17, 18, 3, 2, R);              // 나비넥타이 양 날개
      set(12, 19, RD); set(19, 19, RD);
      rc(15, 18, 2, 2, RD);                                  // 가운데 매듭
    }
  }
  const armUpDraw = (mirror, stage) => { // 위로 드는 팔 한쪽: 어깨 → 팔 → 손. mirror면 왼쪽
    const U = musArmUp(bread, stage), X = (c) => mirror ? 31 - c : c;
    rc(X(mirror ? 22 : 21), 19, 2, 1, armC); rc(X(mirror ? 22 : 21), 20, 2, 1, armD); // 어깨
    for (const [c, r] of U.diag) { set(X(c), r, armC); set(X(c), r + 1, armD); }     // 팔 (위 밝게, 아래 어둡게)
    rc(mirror ? 30 - U.hand[0] : U.hand[0], U.hand[1], 2, 2, bc.main);               // 손
  };
  if (armsUp) { // 발레 4번: 오른팔은 굽혀 위로(단계별), 왼팔은 옆으로
    armUpDraw(false, upS);
    rc(7, 19, 4, 2, armC); rc(7, 20, 4, 1, armD); rc(5, 18, 2, 2, bc.main); // 왼팔: 옆으로, 왼손
  }
  if (armsHaut) { // 발레 5번: 오른팔은 다 올라가 있고, 왼팔이 단계별로 올라간다
    armUpDraw(false, 3); armUpDraw(true, hautS);
  }
  if (armsSecond) { // 2번 자세: 어깨에서 옆으로, 팔꿈치 뒤로 한 칸 내려가 둥글게
    rc(21, 19, 4, 2, armC); rc(21, 20, 4, 1, armD); rc(25, 20, 2, 2, armC); rc(25, 21, 2, 1, armD); rc(27, 21, 2, 2, bc.main);
    rc(7, 19, 4, 2, armC); rc(7, 20, 4, 1, armD); rc(5, 20, 2, 2, armC); rc(5, 21, 2, 1, armD); rc(3, 21, 2, 2, bc.main);
  }
  if (armsFront) { // 발레 첫 자세: 어깨에서 팔이 둥글게 내려와 치마 위에서 두 손이 만난다 (선생님이 그려 준 그림처럼)
    const arm = tutu ? bc.main : clothes;                      // 발레 치마는 맨팔, 다른 옷은 위쪽이 소매
    const low = balletM ? clothes : bc.main;                   // 아랫팔: 남자 발레복은 긴팔이라 손목까지 소매
    // 브라 바: 팔꿈치를 살짝 바깥으로 둥글게 굽혀 (팔과 몸 사이가 둥근 달걀 모양), 두 손은 몸 앞 아래에서 손끝만 마주 본다
    rc(9, 19, 2, 1, arm); rc(21, 19, 2, 1, arm);               // 어깨 아래
    rc(8, 20, 2, 1, low); rc(22, 20, 2, 1, low);               // 윗팔: 몸에 붙이지 않고 살짝 바깥으로 (둥근 팔꿈치)
    set(10, 20, OUTLINE); set(21, 20, OUTLINE);                // 팔과 몸 사이 틈 (둥근 모양이 보이게)
    rc(9, 21, 3, 1, low); rc(20, 21, 3, 1, low);               // 아랫팔이 안쪽으로 둥글게 모인다
    rc(12, 22, 3, 1, bc.main); rc(17, 22, 3, 1, bc.main);      // 두 손: 몸 앞에서 손끝만 마주 본다 (가운데 살짝 띄움)
  }
  if (armsWing) { // 발레 인사: 어깨에서 비스듬히 아래 옆으로 날개처럼 펼친다 (치마 위로)
    for (let i = 0; i < 4; i++) { set(10 - i, 19 + i, armC); set(9 - i, 19 + i, armC); set(21 + i, 19 + i, armC); set(22 + i, 19 + i, armC); }
    rc(4, 22, 2, 2, bc.main); rc(26, 22, 2, 2, bc.main);       // 두 손 (날개 끝)
  }
  if (armsChest) { // 발레 인사: 한 팔은 비스듬히 아래 옆으로 펼치고, 다른 손은 가슴에 얹는다
    for (let i = 0; i < 4; i++) { set(10 - i, 19 + i, armC); set(9 - i, 19 + i, armC); }
    rc(4, 22, 2, 2, bc.main);                                  // 펼친 손
    rc(21, 19, 2, 2, armC);                                    // 윗팔: 어깨에서 아래로 (몸 바깥)
    rc(21, 21, 2, 1, balletM ? clothes : bc.main);             // 팔꿈치 (남자 발레복은 긴팔 소매)
    rc(19, 21, 2, 1, balletM ? clothes : bc.main);             // 아랫팔이 몸 앞으로 꺾인다
    rc(17, 20, 2, 2, bc.main);                                 // 가슴에 얹은 손 (원래 손 크기)
    set(17, 19, OUTLINE); set(18, 19, OUTLINE); set(19, 20, OUTLINE); set(20, 20, OUTLINE); // 팔 위 선 (옷과 나뉘게)
    set(16, 20, OUTLINE); set(16, 21, OUTLINE);                // 손끝 선
    rc(17, 22, 4, 1, OUTLINE);                                 // 팔 아래 선
  }
  // (남자 발레복은 흰 긴팔: 팔은 손목까지 소매 색 그대로, 손만 빵 색)
  // ---- 여자 발레복: 두 칸 높이 연한 분홍 토슈즈 (리본 점무늬는 촌스러워 보여서 뺐다) ----
  if (tutu && !sit) {
    for (let c = 4; c < 28; c++) for (let r = N - 1; r > 1; r--) {
      if (G[r][c] === shoe && G[r - 1][c] === legCol) { G[r - 1][c] = shoe; break; } // 슈즈를 한 칸 높게
    }
  }
  // ---- 인사 (발레 공연이 끝나고 박수 받을 때): 머리를 두 칸 아래로 숙인다 (앞모습, 턱은 어깨 뒤로 들어가고 어깨와 팔은 그대로) ----
  if (poses.includes("bow") && dir === "down") {
    const top = G.slice(0, 18).map((row) => row.slice());
    for (let r = 0; r < 18; r++) G[r].fill(null);
    for (let r = 0; r < 18; r++) for (let c = 0; c < N; c++) if (top[r][c] && (r + 2 < 18 || !G[r + 2][c])) G[r + 2][c] = top[r][c];
  }
  // ---- 어두운 외곽선 ----
  const cv = document.createElement("canvas");
  cv.width = N; cv.height = N;
  const x = cv.getContext("2d");
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (G[r][c]) { x.fillStyle = G[r][c]; x.fillRect(c, r, 1, 1); continue; }
    const near = G[r - 1]?.[c] || G[r + 1]?.[c] || G[r][c - 1] || G[r][c + 1];
    if (near) { x.fillStyle = OUTLINE; x.fillRect(c, r, 1, 1); }
  }
  spriteCache[key] = cv;
  return cv;
}

/* ---------- 빵 캐릭터 + 소품 함께 그리기 ----------
   - 소품: 리본·모자·헤드폰은 머리에, 망토는 몸에 붙는다.
   - 뒷모습(up)에서는 뒤에서 보이는 것만 그린다 (머리 소품·망토 O). */
const HEAD_PROPS = ["ribbon", "chefhat", "headphone"];
const HAT_LIFT = { bdayhat: -6, snowhatg: -9.4, snowhatgy: -9.4, snowhatr: -9.4 }; // 머리 소품을 그리는 높이 (기본 -3). 고깔모자는 머리 꼭대기에 얹히게 더 위로. 눈꽃털모자는 방울 자리 때문에 그림 안에서 4줄 내려 그렸으니 그만큼(4줄 = 6.4칸) 더 올린다
// 머리 위 그림을 고친 소품도 이름표 옆 아이콘은 예전 그림 그대로 쓴다
const ICON_SRC = { bdayhat: "bdayhat_icon", flowerpin: "flowerpin_icon" };
const ICON_ONLY = { bdayhat_icon: 1, flowerpin_icon: 1 };
function drawBread(x, breadId, clothesHex, propId, sx, sy, S, dir = "down", frame = 0, blink = false, sit = false) {
  const gear = propId && typeof propId === "object" ? propId : { head: propId }; // 머리 소품 하나만 줘도 된다
  propId = keepProp(gear.head); // 없앤 소품은 그리지 않는다 (아직 새로고침하지 않은 친구가 보내도)
  const costume = /(^| )(tutu|tux|balletm|dress)( |$)/.test(gear.pose || ""); // 공연 의상을 입으면 모자·어깨(망토·가방)·신발 소품은 잠깐 벗는다
  if (costume) propId = null;
  const capeOn = !costume && (gear.bag === "cape" || propId === "cape"); // 별 망토는 어깨 칸 (예전 기록은 머리 칸에 있을 수 있다)
  if (propId === "cape") propId = null;
  const scale = S / 32;
  const back = dir === "up";
  // 앉으면 몸을 웅크려 조금 낮아진다 (발 위치는 그대로)
  const squash = sit ? 0.86 : 1;
  // 피아노 의자(옆모습): 다리를 앞으로 접어 몸 아래가 짧아지므로, 그만큼 내려 방석에 딱 앉게 한다
  const sitDrop = sit && sit.faceLeft && dir === "side" ? 4 : 0;
  const draw = (img, dx, dy) => x.drawImage(img, sx + dx * scale, sy + (dy + 32 * (1 - squash) + sitDrop) * scale, S, S * squash);
  if (capeOn && !back) draw(propSprite(dir === "side" ? "cape_side" : "cape_front"), 0, 6); // 앞에서는 어깨 뒤로 살짝, 옆에서는 등 뒤로만
  const bagId = capeOn || costume ? null : gearOk(gear.bag, "bag"); // 어깨 칸: 망토면 가방은 없다
  draw(charSprite(breadId, clothesHex, dir, frame, blink, sit, bagId, costume ? null : gearOk(gear.shoe, "shoe"), gear.pose || ""), 0, 0); // 가방·신발은 캐릭터 그림 안에
  if (propId === "scarf") draw(propSprite(back ? "scarf_back" : "scarf"), 0, 0); // 목도리는 앞·뒤 모두 목에 두른다 (늘어진 끝은 앞에서만)
  else if (propId) {
    const headProp = HEAD_PROPS.includes(propId);
    if (!back || headProp) { // 뒤에서는 머리 소품만 보인다
      if (propId === "headphone" && dir === "side") draw(propSprite("headphone_side"), 2, -1); // 옆모습 전용 헤드폰
      else draw(propSprite(propId), headProp && dir === "side" ? 2 : 0, headProp ? (HAT_LIFT[propId] || -3) : 4);
    }
  }
  if (capeOn && back) draw(propSprite("cape"), 0, 6); // 뒤에서는 망토가 몸을 덮는다
}

/* ---------- 소품 스프라이트 (캐릭터 위에 겹쳐 그림) ---------- */
const propCache = {};
function propSprite(id) {
  if (propCache[id]) return propCache[id];
  const cv = document.createElement("canvas");
  cv.width = 20; cv.height = 20;
  const x = cv.getContext("2d");
  const O = OUTLINE;

  const px = (c, r, col) => { x.fillStyle = col; x.fillRect(c, r, 1, 1); };
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };

  if (id === "ribbon") { // 머리 오른쪽 위에 묶은 나비 리본 (고리 두 개 + 가운데 매듭 + 꼬리 두 개)
    const g = newGrid(), col = {};
    const put = (c, r, color) => { g[r][c] = 1; col[r + "," + c] = color; };
    const P = "#F75E8E", D = "#D13A6A", L = "#FFA3C0";
    // 머리 꼭대기 오른쪽에 옆으로 넓은 나비 모양 (가운데가 잘록해서 하트처럼 보이지 않게, 눈보다 한참 위)
    [[9, 2], [10, 2], [14, 2], [15, 2], [9, 3], [10, 3], [11, 3], [13, 3], [14, 3], [15, 3], [9, 4], [10, 4], [14, 4], [15, 4]].forEach(([c, r]) => put(c, r, P));
    put(12, 3, D);                 // 가운데 매듭
    put(11, 5, D); put(13, 5, D);  // 짧은 꼬리 (양옆으로 벌어진다)
    put(9, 2, L); put(14, 2, L);   // 반짝
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) if (g[r][c]) px(c, r, col[r + "," + c]);
    x.fillStyle = O;
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      if (g[r][c]) continue;
      const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
      if (near) x.fillRect(c, r, 1, 1);
    }
  } else if (id === "chefhat") {
    // 하얀 셰프 모자: 위가 둥글게 부푼 모양 + 아래 띠
    const g = newGrid();
    gEllipse(g, 10, 3, 5.6, 2.9);     // 가운데 돔
    gEllipse(g, 5.8, 4.2, 2.7, 2.2);  // 왼쪽 부푼 부분
    gEllipse(g, 14.2, 4.2, 2.7, 2.2); // 오른쪽 부푼 부분
    gRect(g, 6, 5, 9, 2);             // 아래 띠
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      if (!g[r][c]) continue;
      let col = "#FFFFFF";
      if (r >= 5) col = "#EFE6D6";                     // 띠는 살짝 크림색
      else if (!((g[r + 1] || [])[c])) col = "#E3D9C6"; // 아래쪽 그늘
      px(c, r, col);
    }
    x.fillStyle = O;
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      if (g[r][c]) continue;
      const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
      if (near) x.fillRect(c, r, 1, 1);
    }
  } else if (id === "headphone") {
    box(5, 1, 10, 1, "#F75E8E"); box(4, 2, 1, 2, "#F75E8E"); box(15, 2, 1, 2, "#F75E8E");
    box(3, 8, 3, 4, "#D13A6A"); box(14, 8, 3, 4, "#D13A6A");
    box(3, 7, 3, 1, O); box(14, 7, 3, 1, O); box(3, 12, 3, 1, O); box(14, 12, 3, 1, O);
    box(2, 8, 1, 4, O); box(17, 8, 1, 4, O);
    box(4, 4, 1, 4, "#F75E8E"); box(15, 4, 1, 4, "#F75E8E");
  } else if (id === "headphone_side") {
    // 옆모습: 머리띠가 정수리에서 내려와 보이는 쪽 귀 하나만 덮는다
    // (머리 뒤쪽 가운데 = 귀 자리, 눈을 가리지 않게 작게)
    box(6, 2, 3, 1, "#F75E8E");                       // 정수리 머리띠
    box(7, 3, 1, 4, "#F75E8E");                       // 귀까지 내려오는 띠
    box(6, 7, 3, 4, "#D13A6A");                       // 귀마개 하나
    box(6, 8, 1, 2, "#F75E8E");                       // 귀마개 하이라이트
    box(6, 1, 3, 1, O); box(5, 2, 1, 1, O); box(9, 2, 1, 1, O);
    box(6, 3, 1, 4, O); box(8, 3, 1, 4, O);
    box(5, 7, 1, 4, O); box(9, 7, 1, 4, O); box(6, 11, 3, 1, O);
  } else if (isGiftProp(id) || ICON_ONLY[id] || id === "scarf_back") { // 선생님 선물 소품 (아이콘 전용 예전 그림, 목도리 뒷모습 포함)
    drawGiftSprite(x, id);
  } else if (id === "cape" || id === "cape_front" || id === "cape_side") { // 별 망토: 뒤에서는 어깨~다리 위, 앞에서는 어깨~허리, 옆에서는 등 뒤로 (발에 밟히지 않게)
    const g = newGrid();
    const front = id === "cape_front", side = id === "cape_side";
    if (side) { // 옆모습: 목 뒤에서 시작해 등을 따라 뒤쪽(왼쪽)으로 살짝 퍼지며 내려온다
      [[7, 7, 2], [8, 6, 3], [9, 6, 3], [10, 5, 4], [11, 5, 4], [12, 4, 5]].forEach(([r, c0, w]) => {
        for (let c = c0; c < c0 + w; c++) g[r][c] = 1;
      });
    } else for (let r = 7; r <= (front ? 10 : 12); r++) {
      const half = front ? 4 + Math.ceil((r - 7) * 0.67) : 3 + Math.floor((r - 7) * 0.65);
      for (let c = 10 - half; c < 10 + half; c++) g[r][c] = 1;
    }
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      if (!g[r][c]) continue;
      px(c, r, r === 7 ? "#4B3FB5" : r === (front ? 10 : 12) ? "#5546C9" : "#6C5CE7"); // 깃은 진하게, 아랫단은 살짝 그늘
    }
    (front ? [[4, 9], [15, 9]] : side ? [[6, 9], [5, 11]] : [[5, 11], [14, 11], [9, 9], [11, 11]]).forEach(([c, r]) => px(c, r, "#FFE066")); // 별
    x.fillStyle = O;
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      if (g[r][c]) continue;
      const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
      if (near) x.fillRect(c, r, 1, 1);
    }
  }
  propCache[id] = cv;
  return cv;
}

/* ---------- 어깨·발 소품 아이콘 (20x20, 테두리 자동) ---------- */
const GEAR_ICON = {
  backpack(put) { // 올리브 카키 백팩: 손잡이 + 덮개 + 앞주머니
    put(8, 3, 4, 1, "#4E3B26"); put(5, 5, 10, 11, "#7E8C52"); put(5, 5, 10, 3, "#5F6B3A");
    put(7, 10, 6, 4, "#97A468"); put(9, 8, 2, 1, "#FFE08A");
  },
  crossbag(put) { // 남색 크로스백: 둥근 끈 + 작은 가방 + 단추
    put(5, 3, 10, 1, "#8A5A33"); put(4, 4, 1, 6, "#8A5A33"); put(15, 4, 1, 6, "#8A5A33");
    put(4, 10, 12, 6, "#5B7DB1"); put(4, 10, 12, 2, "#3F5E8F"); put(9, 12, 2, 1, "#FFE08A");
  },
  furboots(put) { // 털부츠 한 켤레
    for (const c0 of [2, 11]) { put(c0, 4, 5, 2, "#FFF6EC"); put(c0, 6, 5, 7, "#A0643A"); put(c0, 13, 7, 2, "#A0643A"); put(c0, 15, 7, 1, "#6E4326"); }
  },
  ribbonshoes(put) { // 분홍 리본 구두 한 켤레
    for (const c0 of [1, 11]) { put(c0, 10, 8, 4, "#F75E8E"); put(c0, 14, 8, 1, "#C9436E"); put(c0 + 3, 9, 3, 2, "#FFE08A"); }
  },
  sneakers(put) { // 하늘색 운동화 한 켤레 + 하얀 밑창·줄
    for (const c0 of [1, 11]) { put(c0, 9, 7, 5, "#7EC8F2"); put(c0, 14, 8, 2, "#FFFFFF"); put(c0 + 2, 10, 3, 1, "#FFFFFF"); }
  },
};
function gearIcon(id) {
  const cv = document.createElement("canvas");
  cv.width = 20; cv.height = 20;
  const x = cv.getContext("2d");
  const g = newGrid(), col = {};
  const put = (c, r, w, h, color) => {
    for (let rr = r; rr < r + h; rr++) for (let cc = c; cc < c + w; cc++) if (rr >= 0 && rr < 20 && cc >= 0 && cc < 20) { g[rr][cc] = 1; col[rr + "," + cc] = color; }
  };
  GEAR_ICON[id](put);
  for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) if (g[r][c]) { x.fillStyle = col[r + "," + c]; x.fillRect(c, r, 1, 1); }
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
    if (g[r][c]) continue;
    if ((g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1]) x.fillRect(c, r, 1, 1);
  }
  return cv;
}

/* ---------- 소품 아이콘 (소품함, 이름표용: 그림을 가운데로 모아 그린다) ---------- */
const propIconCache = {};
function propIcon(id) {
  if (propIconCache[id]) return propIconCache[id];
  if (GEAR_ICON[id]) { propIconCache[id] = gearIcon(id); return propIconCache[id]; }
  if (id === "headphone") {
    // 헤드폰은 머리에 쓴 그림이 작아지면 점처럼 보여서, 아이콘 전용 그림을 따로 그린다
    const cv2 = document.createElement("canvas");
    cv2.width = 20; cv2.height = 20;
    const h2 = cv2.getContext("2d");
    const box = (c, r, w, h, col) => { h2.fillStyle = col; h2.fillRect(c, r, w, h); };
    box(5, 3, 10, 2, "#F75E8E");                              // 머리띠
    box(3, 5, 2, 4, "#F75E8E"); box(15, 5, 2, 4, "#F75E8E");  // 띠 양옆
    box(2, 9, 4, 7, "#D13A6A"); box(14, 9, 4, 7, "#D13A6A");  // 귀마개
    box(3, 10, 1, 4, "#F75E8E"); box(15, 10, 1, 4, "#F75E8E");
    const O2 = OUTLINE;
    box(5, 2, 10, 1, O2); box(4, 3, 1, 2, O2); box(15, 3, 1, 2, O2);
    box(2, 5, 1, 4, O2); box(17, 5, 1, 4, O2);
    box(1, 9, 1, 7, O2); box(6, 9, 1, 7, O2); box(13, 9, 1, 7, O2); box(18, 9, 1, 7, O2);
    box(2, 8, 4, 1, O2); box(14, 8, 4, 1, O2); box(2, 16, 4, 1, O2); box(14, 16, 4, 1, O2);
    propIconCache[id] = cv2;
    return cv2;
  }
  const src = propSprite(ICON_SRC[id] || id); // 이름표·소품함 아이콘은 예전 그림 그대로 (머리 위 그림만 고쳤다)
  const d = src.getContext("2d").getImageData(0, 0, 20, 20).data;
  let minX = 20, minY = 20, maxX = -1, maxY = -1;
  for (let yy = 0; yy < 20; yy++) for (let xx = 0; xx < 20; xx++) {
    if (d[(yy * 20 + xx) * 4 + 3] > 0) {
      if (xx < minX) minX = xx; if (xx > maxX) maxX = xx;
      if (yy < minY) minY = yy; if (yy > maxY) maxY = yy;
    }
  }
  const cv = document.createElement("canvas");
  cv.width = 20; cv.height = 20;
  const x2 = cv.getContext("2d");
  if (maxX >= 0) {
    const dx = Math.floor((20 - (maxX - minX + 1)) / 2) - minX;
    const dy = Math.floor((20 - (maxY - minY + 1)) / 2) - minY;
    x2.drawImage(src, dx, dy);
  }
  propIconCache[id] = cv;
  return cv;
}

/* ============================================================
   선생님 선물 소품 — 시트 마을 탭 "선물소품"에 적은 소품을 학생에게 선물한다
   - 학생이 들어오면 선물 카드가 한 번 뜬다 (공지 → 오늘의 미션 대화 → 선물 카드, 하나씩 차례로)
   - 한 번 받으면 계속 내 소품함에 남는다 (선물소품을 비워도). 받은 목록은 시트 친구들 탭 "선물" 칸 + 이 컴퓨터
   - 시트로 그림을 만들 수는 없어서, 미리 그려 둔 6가지 중에서 골라 쓴다
   ============================================================ */
const GIFTS = [
  { id: "santahat",  name: "산타 모자",     emoji: "🎅", head: true, ko: ["산타모자", "산타"] },
  { id: "antlers",   name: "루돌프 머리띠", emoji: "🦌", head: true, ko: ["루돌프머리띠", "루돌프", "사슴뿔"] },
  { id: "scarf",     name: "목도리",        emoji: "🧣", head: false, ko: ["목도리"] },
  { id: "bdayhat",   name: "생일 고깔모자", emoji: "🎉", head: true, ko: ["생일고깔모자", "고깔모자", "생일모자"] },
  { id: "flowerpin", name: "꽃 머리핀",     emoji: "🌸", head: true, ko: ["꽃머리핀", "머리핀", "꽃핀"] },
  { id: "gradcap",   name: "졸업 학사모",   emoji: "🎓", head: true, ko: ["졸업학사모", "학사모"] },
  // 눈꽃털모자 3색 (시트 드롭다운 이름: "눈꽃털모자(초록)" 등). id는 영어·숫자만 (시트 "선물" 칸에 그대로 저장)
  { id: "snowhatg",  name: "눈꽃털모자(초록)", emoji: "🧶", head: true, ko: ["눈꽃털모자(초록)", "눈꽃털모자초록", "초록털모자"] },
  { id: "snowhatgy", name: "눈꽃털모자(회색)", emoji: "🧶", head: true, ko: ["눈꽃털모자(회색)", "눈꽃털모자회색", "회색털모자"] },
  { id: "snowhatr",  name: "눈꽃털모자(빨강)", emoji: "🧶", head: true, ko: ["눈꽃털모자(빨강)", "눈꽃털모자빨강", "빨강털모자", "빨간털모자"] },
];
// 소품함·이름표가 함께 쓰도록 기존 소품 목록 뒤에 붙인다 (선물은 시트 O/X로 잠기지 않는다)
for (const g of GIFTS) PROPS.push({ id: g.id, name: g.name, emoji: g.emoji, unlocked: true, gift: true });
for (const g of GIFTS) if (g.head) HEAD_PROPS.push(g.id);
const isGiftProp = (id) => GIFTS.some((g) => g.id === id);

// 시트에 적은 이름 → 선물 (띄어쓰기는 무시). 모르는 이름이면 null
function giftFromName(name) {
  const k = String(name || "").replace(/\s/g, "");
  if (!k) return null;
  return GIFTS.find((g) => g.ko.includes(k) || g.name.replace(/\s/g, "") === k || g.id === k) || null;
}
function parseGifts(text) {
  return new Set(String(text || "").split(",").map((s) => s.trim()).filter(isGiftProp));
}

// 눈꽃털모자 색: 세이지 초록 · 회색 · 딸기 빨강 (털방울은 모자 색이 살짝 섞인 연한 색 + 그보다 조금 진한 그림자)
const SNOWHAT = {
  snowhatg:  { main: "#6F9E7A", light: "#8DB897", dark: "#4E7A5A", rib: "#5F8C6A", pom: "#EEF4EA", pomShade: "#C9DCC6", dot: "#E6F1E6" },
  snowhatgy: { main: "#9C9AA3", light: "#B7B5BE", dark: "#77757F", rib: "#8A8892", pom: "#F1F0F3", pomShade: "#D2D0D8", dot: "#EEEDF2" },
  snowhatr:  { main: "#C95B5E", light: "#DC7E7F", dark: "#9C4146", rib: "#B34E53", pom: "#FBECE8", pomShade: "#EBC3C1", dot: "#F6DCDC" },
};
// 선물 소품 도트 그림 (20x20, 캐릭터 위에 겹쳐 그림. 머리 소품은 -3칸 위로 올려 그려진다)
function drawGiftSprite(x, id) {
  const g = newGrid(), col = Array.from({ length: 20 }, () => new Array(20).fill(null));
  const put = (c, r, w, h, color) => {
    for (let rr = r; rr < r + h; rr++) for (let cc = c; cc < c + w; cc++) {
      if (rr >= 0 && rr < 20 && cc >= 0 && cc < 20) { g[rr][cc] = 1; col[rr][cc] = color; }
    }
  };
  if (id === "santahat") { // 빨간 산타 모자: 오른쪽으로 접힌 끝 + 하얀 방울 + 하얀 털 띠
    put(7, 2, 6, 1, "#D9443F"); put(6, 3, 8, 1, "#E8534C"); put(5, 4, 10, 1, "#E8534C");
    put(9, 1, 5, 1, "#D9443F"); put(13, 2, 2, 1, "#D9443F"); put(15, 3, 1, 1, "#D9443F");
    put(15, 4, 2, 2, "#FFFFFF");                             // 방울
    put(4, 5, 12, 2, "#FFFFFF"); put(5, 5, 4, 1, "#F2EEE8"); // 털 띠
    put(8, 3, 2, 1, "#F2756E");                              // 반짝
  } else if (id === "antlers") { // 루돌프 머리띠: 머리 꼭대기를 따라 얇게 두른 띠 + 작은 뿔 두 개
    put(7, 3, 6, 1, "#8A5A33"); put(5, 4, 2, 1, "#8A5A33"); put(13, 4, 2, 1, "#8A5A33"); // 둥근 머리를 따라 휜 띠
    put(7, 0, 1, 3, "#C08A52"); put(6, 1, 1, 1, "#C08A52"); put(5, 0, 1, 1, "#C08A52");   // 왼쪽 뿔 (바깥으로 한 갈래)
    put(12, 0, 1, 3, "#C08A52"); put(13, 1, 1, 1, "#C08A52"); put(14, 0, 1, 1, "#C08A52"); // 오른쪽 뿔
  } else if (id === "scarf" || id === "scarf_back") { // 목도리: 빨강·초록 줄무늬, 앞으로 내려온 끝 (뒷모습에서는 끝이 몸 앞이라 안 보인다)
    put(5, 11, 10, 2, "#D9443F"); for (let c = 6; c < 15; c += 3) put(c, 11, 1, 2, "#58B368");
    if (id === "scarf") {
      put(11, 13, 3, 3, "#D9443F"); put(11, 14, 3, 1, "#58B368");    // 끝을 한 칸 짧게 (발이 살짝 보이게)
      put(11, 16, 1, 1, "#F2EEE8"); put(13, 16, 1, 1, "#F2EEE8");  // 술
    }
  } else if (id === "bdayhat") { // 생일 고깔모자: 머리 꼭대기에 얹은 작은 고깔, 오른쪽으로 살짝 기울임 (더 위에 그린다)
    put(13, 1, 1, 1, "#7FC6E8");                         // 방울
    put(12, 2, 1, 1, "#F7A8C4");                         // 꼭대기
    put(11, 3, 2, 1, "#FFE08A");
    put(10, 4, 3, 1, "#F7A8C4");
    put(9, 5, 4, 1, "#FFE08A");
    put(8, 6, 6, 1, "#F77C9A");                          // 머리에 닿는 띠 (머리 폭보다 좁게)
  } else if (id === "bdayhat_icon") { // (아이콘 전용) 예전 생일 고깔모자 그림
    for (let r = 1; r <= 6; r++) {
      const half = Math.floor((r - 1) * 0.7);
      put(10 - half, r, half * 2 + 1, 1, r % 2 ? "#F7A8C4" : "#FFE08A");
    }
    put(9, 0, 3, 1, "#7FC6E8"); put(10, -1, 1, 1, "#7FC6E8");
    put(6, 7, 9, 1, "#F77C9A");
  } else if (id === "flowerpin_icon") { // (아이콘 전용) 예전 꽃 머리핀 그림
    put(13, 2, 2, 1, "#F7A8C4"); put(13, 5, 2, 1, "#F7A8C4"); put(12, 3, 1, 2, "#F7A8C4"); put(15, 3, 1, 2, "#F7A8C4");
    put(13, 3, 2, 2, "#FFE08A");
    put(11, 5, 1, 2, "#58B368");
  } else if (id === "flowerpin") { // 꽃 머리핀: 머리 오른쪽 위 작은 꽃 (잎까지 눈보다 한참 위에)
    put(13, 1, 2, 1, "#F7A8C4"); put(13, 4, 2, 1, "#F7A8C4"); put(12, 2, 1, 2, "#F7A8C4"); put(15, 2, 1, 2, "#F7A8C4");
    put(13, 2, 2, 2, "#FFE08A");
    put(11, 3, 1, 2, "#58B368");                             // 잎
  } else if (SNOWHAT[id]) { // 눈꽃털모자: 동그란 털방울 + 둥근 털실 모자 + 접어 올린 단. 산타 모자처럼 이마 위까지만 (얼굴은 그대로)
    const C = SNOWHAT[id], W = "#FFFFFF", o = 4; // o: 방울 자리를 위해 모자를 4줄 내려 그린다 (대신 HAT_LIFT로 그만큼 올려 화면 위치는 그대로)
    // 털방울: 작은 공 (위아래 3칸, 가운데 5칸). 모자 꼭대기에 바로 붙어 달려 있고, 바깥 둘레에만 테두리가 생긴다
    put(8, 1, 3, 1, C.pom); put(7, 2, 5, 2, C.pom); put(8, 4, 3, 1, C.pom);
    put(11, 3, 1, 1, C.pomShade); put(9, 4, 2, 1, C.pomShade);             // 오른쪽 아래 그림자
    put(7, 1 + o, 6, 1, C.main); put(7, 1 + o, 1, 1, C.light);              // 둥근 꼭대기 (방울이 여기에 달리고, 눈꽃 무늬와는 떨어진다)
    put(6, 2 + o, 8, 1, C.main); put(5, 3 + o, 10, 1, C.main); put(4, 4 + o, 12, 1, C.main); // 둥근 몸통
    put(6, 2 + o, 2, 1, C.light); put(5, 3 + o, 2, 1, C.light);            // 왼쪽 위 밝은 빛
    // 우리 마을 눈꽃: 열십자 + 네 모서리 점
    put(9, 2 + o, 1, 1, W); put(8, 3 + o, 3, 1, W); put(9, 4 + o, 1, 1, W);
    put(7, 2 + o, 1, 1, C.dot); put(11, 2 + o, 1, 1, C.dot); put(7, 4 + o, 1, 1, C.dot); put(11, 4 + o, 1, 1, C.dot);
    put(4, 5 + o, 12, 2, C.dark);                                          // 접어 올린 단
    for (let c = 5; c < 16; c += 2) put(c, 5 + o, 1, 2, C.rib);             // 세로 골
    for (let c = 4; c < 16; c += 3) put(c, 5 + o, 1, 1, W);                 // 단 위쪽 하얀 점 (빵가루 느낌)
  } else if (id === "gradcap") { // 졸업 학사모: 납작한 판 + 모자 + 노란 술
    put(3, 2, 14, 2, "#3B3B4A"); put(4, 2, 12, 1, "#55556A");
    put(6, 4, 8, 3, "#2E2E3C");
    put(10, 2, 1, 1, "#F6C244"); put(15, 3, 1, 4, "#F6C244"); put(15, 7, 1, 1, "#FFE08A");
  }
  for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
    if (g[r][c]) { x.fillStyle = col[r][c]; x.fillRect(c, r, 1, 1); }
  }
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
}

/* ---------- 선물 카드: 공지 → 오늘의 미션 대화 → 선물 카드 순서로 하나씩 ----------
   공지 말풍선이 사라지고, 미션 대화·다른 창·칭찬 배너가 없고, 그 뒤 1.5초가 지나야 뜬다 */
let giftOffer = null;       // 지금 시트에 켜진 선물 { gift, text }
let entryBusyAt = 0;        // 마지막으로 무언가(대화·창·배너)가 떠 있던 때
function applyGiftOffer(v) { // v: 서버의 village.gift ({name, text}) — 없거나 이름이 틀리면 선물 없음
  const gift = v ? giftFromName(v.name) : null;
  giftOffer = gift ? { gift, text: String(v.text || "").trim() || "선생님이 소품을 선물했어요!" } : null;
}
function missionDueNearby() {
  let seen = "";
  try { seen = localStorage.getItem(MISSION_SEEN_KEY) || ""; } catch (e) { /* 무시 */ }
  return seen !== todayStr() && Math.hypot(me.x - NPCS[0].x, me.y - NPCS[0].y) < TILE * 2.4;
}
function updateGiftOffer(now) {
  if (villageEl.classList.contains("hidden")) return;
  const busy = !$("notice").classList.contains("fade") || !$("dialog").classList.contains("hidden") || dialog || rippleGame
    || !noModalOpen() || praiseShowing || !$("fishCard").classList.contains("hidden");
  if (busy) { entryBusyAt = now; return; }
  if (!giftOffer || me.gifts.has(giftOffer.gift.id)) return;
  if (now - entryBusyAt < 1500 || missionDueNearby()) return; // 미션 대화가 먼저
  showGiftCard(giftOffer);
}
function showGiftCard(offer) {
  const g = offer.gift;
  // 카드를 보는 순간 받은 것으로 친다 (나중에를 눌러도 소품함에 남는다)
  me.gifts.add(g.id);
  saveGifts();
  buildPropList();
  $("giftText").textContent = offer.text;
  $("giftName").textContent = g.name;
  const cv = $("giftCanvas"), x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, cv.width, cv.height);
  x.drawImage(propIcon(g.id), 0, 0, cv.width, cv.height);
  $("giftWear").onclick = () => { $("giftCard").classList.add("hidden"); wearProp(g.id); };
  $("giftLater").onclick = () => { $("giftCard").classList.add("hidden"); showToast("소품함에 넣어 두었어요."); };
  $("giftCard").classList.remove("hidden");
  playTone("dex");
}
function saveGifts() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    saved.gifts = [...me.gifts];
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch (e) { /* 무시 */ }
  if (ONLINE() && me.id) api({ action: "gift", class: CLASS, id: me.id, gifts: [...me.gifts].join(",") }); // 받을 때 한 번만
}
// 서버의 선물 목록 + 이 컴퓨터에 남은 같은 학생 기록을 합친다 (새 Code.gs 배포 전에 받은 것도 잃지 않게)
function applyServerGifts(res) {
  let local = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (saved && saved.id === res.id) local = parseGifts((saved.gifts || []).join(","));
  } catch (e) { /* 무시 */ }
  const server = parseGifts(res.gifts);
  me.gifts = new Set([...server, ...local]);
  buildPropList();
  if (local.size && [...local].some((id) => !server.has(id)) && ONLINE() && res.id && res.gifts !== undefined) {
    api({ action: "gift", class: CLASS, id: res.id, gifts: [...me.gifts].join(",") }); // 이 컴퓨터에만 있던 선물을 시트로
  }
}

/* ---------- 화면 아이콘 (이모지 대신 코드로 그린 도트 그림) ---------- */
const uiIconCache = {};
function uiIcon(name) {
  if (uiIconCache[name]) return uiIconCache[name];
  const cv = document.createElement("canvas");
  cv.width = 16; cv.height = 16;
  const x = cv.getContext("2d");
  const O = OUTLINE;
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };

  if (name === "door") { // 들어가기
    box(4, 3, 8, 11, "#8A5A33");
    box(5, 2, 6, 1, "#8A5A33");
    box(5, 3, 1, 11, "#A96A4D");
    box(10, 8, 1, 2, "#F6C244"); // 손잡이
    box(3, 3, 1, 11, O); box(12, 3, 1, 11, O); box(4, 2, 1, 1, O); box(11, 2, 1, 1, O);
    box(5, 1, 6, 1, O); box(4, 14, 8, 1, O);
  } else if (name === "frame") { // 작품 보기: 나무 액자 안 그림
    box(1, 2, 14, 12, "#B8864E");
    box(3, 4, 10, 8, "#FFF8EC");
    box(3, 8, 10, 4, "#9FDCC2"); box(5, 6, 3, 3, "#F6C244"); box(9, 7, 3, 5, "#7FB35B");
    box(1, 1, 14, 1, O); box(1, 14, 14, 1, O); box(0, 2, 1, 12, O); box(15, 2, 1, 12, O);
  } else if (name === "talk") { // 이야기하기: 말풍선 + 점 세 개
    box(2, 3, 12, 8, "#FFFFFF");
    box(2, 2, 12, 1, O); box(2, 11, 12, 1, O); box(1, 3, 1, 8, O); box(14, 3, 1, 8, O);
    box(4, 12, 2, 1, "#FFFFFF"); box(4, 12, 1, 2, O); box(6, 12, 1, 1, O); box(5, 13, 1, 1, O); // 꼬리
    box(4, 6, 2, 2, "#8A5A33"); box(7, 6, 2, 2, "#8A5A33"); box(10, 6, 2, 2, "#8A5A33");
  } else if (name === "pin") { // 게시판 압정
    box(5, 3, 6, 5, "#E8453C"); box(4, 4, 8, 3, "#E8453C");
    box(5, 4, 2, 1, "#F58A7E");
    box(4, 3, 1, 1, O); box(11, 3, 1, 1, O); box(3, 4, 1, 3, O); box(12, 4, 1, 3, O);
    box(5, 2, 6, 1, O); box(5, 8, 6, 1, O);
    box(7, 9, 2, 4, "#8C8CA0"); box(7, 13, 2, 1, O); box(6, 9, 1, 4, O); box(9, 9, 1, 4, O);
  } else if (name === "cone") { // 준비 중 고깔
    for (let r = 3; r < 12; r++) { const half = 1 + Math.floor((r - 3) * 0.55); box(8 - half, r, half * 2, 1, r === 7 || r === 8 ? "#FFFFFF" : "#F2823C"); }
    box(3, 12, 10, 2, "#F2823C");
    box(2, 12, 1, 2, O); box(13, 12, 1, 2, O); box(3, 14, 10, 1, O); box(3, 11, 1, 1, O); box(12, 11, 1, 1, O);
    box(7, 2, 2, 1, O);
  } else if (name === "shake") { // 흔들기(작은 나무)
    box(4, 3, 8, 6, "#79B868"); box(3, 4, 10, 4, "#79B868"); box(4, 3, 4, 2, "#8FCB7C");
    box(7, 9, 2, 5, "#8A5A33");
    box(2, 4, 1, 4, O); box(13, 4, 1, 4, O); box(4, 2, 8, 1, O); box(4, 9, 3, 1, O); box(9, 9, 3, 1, O);
    box(6, 9, 1, 5, O); box(9, 9, 1, 5, O); box(7, 14, 2, 1, O);
  } else if (name === "rod") { // 낚싯대와 찌
    box(3, 10, 2, 2, "#B8864C"); box(5, 8, 2, 2, "#B8864C"); box(7, 6, 2, 2, "#B8864C"); box(9, 4, 2, 2, "#B8864C"); // 비스듬한 낚싯대
    box(2, 11, 1, 2, O); box(11, 3, 1, 2, O);
    box(11, 5, 1, 5, "#FFFFFF"); // 낚싯줄
    box(10, 11, 3, 2, "#F77C9A"); box(10, 13, 3, 2, "#FFFFFF"); // 찌
    box(9, 11, 1, 4, O); box(13, 11, 1, 4, O); box(10, 10, 3, 1, O); box(10, 15, 3, 1, O);
  } else if (name === "scoop") { // 건지기(양동이)
    box(4, 6, 8, 7, "#8C8CA0"); box(4, 6, 8, 2, "#7EC8DF");
    box(5, 8, 1, 4, "#A8A8BC");
    box(3, 6, 1, 7, O); box(12, 6, 1, 7, O); box(4, 13, 8, 1, O); box(4, 5, 8, 1, O);
    box(5, 3, 1, 2, O); box(10, 3, 1, 2, O); box(6, 2, 4, 1, O); // 손잡이
  } else if (name === "bag") { // 소품함
    box(4, 5, 8, 9, "#F75E8E"); box(5, 4, 6, 1, "#F75E8E");
    box(5, 8, 6, 3, "#FFD9E3");
    box(5, 5, 1, 8, "#FA87AC");
    box(3, 5, 1, 9, O); box(12, 5, 1, 9, O); box(4, 14, 8, 1, O); box(4, 4, 1, 1, O); box(11, 4, 1, 1, O); box(5, 3, 6, 1, O);
    box(5, 8, 6, 1, O); box(5, 11, 6, 1, O);
  } else if (name === "book") { // 재료 도감
    box(3, 3, 10, 10, "#A96A4D");
    box(11, 4, 2, 9, "#FFF4E0");
    box(5, 5, 5, 1, "#FFF4E0"); box(5, 7, 5, 1, "#FFF4E0");
    box(2, 3, 1, 10, O); box(13, 3, 1, 10, O); box(3, 2, 10, 1, O); box(3, 13, 10, 1, O);
    box(10, 4, 1, 9, O);
  } else if (name === "megaphone") { // 공지
    for (let r = 4; r < 11; r++) { const half = 1 + Math.floor((r - 4) * 0.7); box(9 - half, r, half + 3, 1, "#F6C244"); }
    box(11, 3, 2, 10, "#F2A33C");
    box(13, 3, 1, 10, O); box(11, 2, 2, 1, O); box(11, 13, 2, 1, O);
    box(3, 9, 3, 4, "#8A5A33"); box(2, 9, 1, 4, O); box(6, 11, 1, 2, O); box(3, 13, 3, 1, O);
  } else if (name === "move") { // 움직이는 법 (방향 십자)
    box(7, 2, 2, 12, "#8A5A33"); box(2, 7, 12, 2, "#8A5A33");
    box(6, 3, 1, 1, O); box(9, 3, 1, 1, O); box(7, 1, 2, 1, O);
    box(6, 12, 1, 1, O); box(9, 12, 1, 1, O); box(7, 14, 2, 1, O);
    box(1, 7, 1, 2, O); box(14, 7, 1, 2, O);
  } else if (name === "camera") { // 사진 찍기
    box(2, 5, 12, 8, "#5A5A6E");
    box(2, 5, 12, 2, "#73738C");
    box(10, 3, 3, 2, "#5A5A6E");
    box(6, 7, 4, 4, "#2E2E3C");
    box(7, 8, 2, 2, "#9FDCC2");
    box(1, 5, 1, 8, O); box(14, 5, 1, 8, O); box(2, 13, 12, 1, O); box(2, 4, 8, 1, O);
    box(10, 2, 3, 1, O); box(13, 3, 1, 2, O);
  } else if (name === "cup") { // 벤치·카페 (김이 나는 컵)
    box(3, 6, 9, 7, "#FFF6E6");
    box(3, 6, 9, 2, "#C98A6B");
    box(2, 6, 1, 7, O); box(12, 6, 1, 7, O); box(3, 13, 9, 1, O); box(3, 5, 9, 1, O);
    box(12, 8, 2, 3, "#FFF6E6"); box(14, 8, 1, 3, O); box(12, 7, 2, 1, O); box(12, 11, 2, 1, O); // 손잡이
    box(5, 2, 1, 2, "#C9B89B"); box(8, 1, 1, 2, "#C9B89B"); // 김
  } else if (name === "heart") { // 음악당 박수 (하트)
    box(2, 3, 4, 2, O); box(10, 3, 4, 2, O); box(1, 5, 14, 4, O); box(2, 9, 12, 2, O); box(4, 11, 8, 2, O); box(6, 13, 4, 2, O);
    box(3, 4, 3, 2, "#F47C9C"); box(10, 4, 3, 2, "#F47C9C"); box(2, 6, 12, 3, "#F47C9C"); box(3, 9, 10, 2, "#F47C9C"); box(5, 11, 6, 2, "#F47C9C"); box(7, 13, 2, 1, "#F47C9C");
    box(4, 5, 2, 2, "#FFFFFF");
  } else if (name === "jump") { // 점프 (위 화살표)
    box(7, 1, 2, 1, O); box(6, 2, 4, 1, O); box(5, 3, 6, 1, O); box(4, 4, 8, 1, O); box(3, 5, 10, 2, O); box(6, 7, 4, 7, O);
    box(7, 2, 2, 1, "#FFB347"); box(6, 3, 4, 1, "#FFB347"); box(5, 4, 6, 1, "#FFB347"); box(4, 5, 8, 1, "#FFB347"); box(7, 6, 2, 7, "#FFB347");
    box(2, 14, 12, 1, "#C9B89B"); // 바닥
  } else if (name === "snow") { // 눈 뭉치기 (하얀 눈 공)
    box(5, 2, 6, 1, O); box(3, 3, 2, 1, O); box(11, 3, 2, 1, O); box(2, 4, 1, 2, O); box(13, 4, 1, 2, O);
    box(1, 6, 1, 4, O); box(14, 6, 1, 4, O); box(2, 10, 1, 2, O); box(13, 10, 1, 2, O);
    box(3, 12, 2, 1, O); box(11, 12, 2, 1, O); box(5, 13, 6, 1, O);
    box(5, 3, 6, 10, "#FFFFFF"); box(3, 4, 10, 8, "#FFFFFF"); box(2, 6, 12, 4, "#FFFFFF");
    box(4, 10, 8, 2, "#CFE8F5"); box(5, 12, 6, 1, "#CFE8F5"); box(5, 4, 2, 2, "#EAF6FC");
  } else if (name === "mic") { // 음악당 무대 (마이크)
    box(5, 1, 6, 7, O); box(6, 2, 4, 5, "#9A8FA3"); box(7, 3, 1, 3, "#D9D2E0");
    box(7, 8, 2, 5, O); box(4, 13, 8, 2, O);
  } else if (name === "note") { // 음악당 노래 고르기 (음표)
    const P = "#7E5BA6";
    box(9, 1, 2, 11, O);                                   // 기둥
    box(11, 2, 1, 1, O); box(12, 3, 1, 1, O); box(13, 4, 1, 2, O); box(14, 6, 1, 3, O); box(13, 9, 1, 1, O); // 깃발 (아래로 휘어짐)
    box(11, 3, 1, 2, P); box(12, 4, 1, 3, P); box(13, 6, 1, 3, P);
    box(5, 10, 4, 1, O); box(4, 11, 1, 1, O); box(3, 12, 1, 2, O); box(4, 14, 4, 1, O); box(8, 13, 1, 1, O); // 동그란 머리 테두리
    box(5, 11, 4, 1, P); box(4, 12, 5, 1, P); box(4, 13, 4, 1, P);
  } else if (name === "spark") { // 반짝이는 재료 줍기
    box(7, 2, 2, 12, "#F6C244");
    box(2, 7, 12, 2, "#F6C244");
    box(5, 5, 6, 6, "#FFD66B");
    box(7, 1, 2, 1, O); box(7, 14, 2, 1, O); box(1, 7, 1, 2, O); box(14, 7, 1, 2, O);
    box(7, 7, 2, 2, "#FFFFFF");
  } else if (name === "sound-on") { // 소리 켜짐 (스피커 + 소리 물결)
    box(2, 6, 3, 4, "#8A5A33");
    box(5, 4, 3, 8, "#A96A4D");
    box(1, 6, 1, 4, O); box(2, 5, 3, 1, O); box(2, 10, 3, 1, O);
    box(5, 3, 1, 1, O); box(7, 2, 1, 2, O); box(8, 3, 1, 10, O); box(7, 12, 1, 2, O); box(5, 12, 1, 1, O);
    box(10, 6, 1, 4, "#F6C244"); box(12, 4, 1, 8, "#F6C244"); box(14, 2, 1, 12, "#F2A33C");
  } else if (name === "sound-off") { // 소리 꺼짐 (스피커 + X)
    box(2, 6, 3, 4, "#B9AE9C");
    box(5, 4, 3, 8, "#CFC6B4");
    box(1, 6, 1, 4, O); box(2, 5, 3, 1, O); box(2, 10, 3, 1, O);
    box(5, 3, 1, 1, O); box(7, 2, 1, 2, O); box(8, 3, 1, 10, O); box(7, 12, 1, 2, O); box(5, 12, 1, 1, O);
    box(10, 5, 2, 2, "#E8453C"); box(13, 5, 2, 2, "#E8453C");
    box(11, 7, 3, 2, "#E8453C");
    box(10, 9, 2, 2, "#E8453C"); box(13, 9, 2, 2, "#E8453C");
  } else if (name === "basket") { // 우리 반 바구니 (손잡이 달린 짚 바구니)
    box(4, 2, 8, 1, O); box(3, 3, 1, 4, O); box(12, 3, 1, 4, O); // 손잡이
    box(4, 3, 1, 4, "#C98A4B"); box(11, 3, 1, 4, "#C98A4B");
    box(1, 7, 14, 1, O);
    box(2, 8, 12, 5, "#D9A060");
    box(2, 8, 12, 1, "#E8C07A");
    box(4, 9, 1, 4, "#B07A3E"); box(7, 9, 1, 4, "#B07A3E"); box(10, 9, 1, 4, "#B07A3E"); // 짚 무늬
    box(2, 11, 12, 1, "#B07A3E");
    box(1, 8, 1, 5, O); box(14, 8, 1, 5, O); box(2, 13, 12, 1, O);
    box(5, 5, 3, 2, "#E8453C"); box(8, 6, 3, 1, "#F6D44C"); // 안에 든 재료
  } else if (name === "sprout") { // 쉬는 중 새싹
    box(7, 8, 2, 5, "#58B368");
    box(3, 6, 4, 3, "#7CC576"); box(9, 6, 4, 3, "#7CC576");
    box(4, 5, 2, 1, "#9BDB8E"); box(10, 5, 2, 1, "#9BDB8E");
    box(2, 6, 1, 3, O); box(13, 6, 1, 3, O); box(3, 5, 4, 1, O); box(9, 5, 4, 1, O);
    box(3, 9, 4, 1, O); box(9, 9, 4, 1, O); box(6, 8, 1, 5, O); box(9, 8, 1, 5, O);
    box(5, 13, 6, 2, "#8A5A33"); box(4, 13, 1, 2, O); box(11, 13, 1, 2, O); box(5, 15, 6, 1, O);
  }
  uiIconCache[name] = cv;
  return cv;
}

// 스프라이트를 화면에 넣을 작은 캔버스로 복사
function mkIcon(src, cls) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0);
  c.className = cls || "ui-ico";
  return c;
}

// 버튼 내용을 "도트 아이콘 + 글자"로 채우기
function setBtnIcon(btn, iconName, text) {
  btn.innerHTML = "";
  // 이름(문자)이면 공통 아이콘, 캔버스면 그 그림 그대로
  if (iconName) btn.appendChild(mkIcon(typeof iconName === "string" ? uiIcon(iconName) : iconName));
  btn.appendChild(document.createTextNode(" " + text));
}

/* ---------- 마카롱 버튼 (색 고르기) ----------
   옆에서 본 동그란 마카롱: 위아래 껍질이 그 색,
   가운데 얇은 크림 줄은 연한 색. 색이 버튼 대부분을 차지한다. */
const macaronCache = {};
function macaronIcon(hex) {
  if (macaronCache[hex]) return macaronCache[hex];
  const cv = document.createElement("canvas");
  cv.width = 16; cv.height = 16;
  const x = cv.getContext("2d");
  const dark = shadeHex(hex, 0.75), light = shadeHex(hex, 1.22);
  const cream = shadeHex(hex, 1.55); // 가운데 크림 줄 (연한 색)

  // 1 = 위 껍질, 2 = 크림 줄, 3 = 아래 껍질
  const g = Array.from({ length: 16 }, () => new Array(16).fill(0));
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      const dxT = (c - 8) / 6.8, dyT = (r - 6.5) / 4.6;
      if (r <= 6 && dxT * dxT + dyT * dyT <= 1) g[r][c] = 1;       // 위 껍질(둥근 돔)
      if ((r === 7 || r === 8) && Math.abs(c - 8) <= 6.4) g[r][c] = 2; // 얇은 크림 줄
      const dxB = (c - 8) / 6.8, dyB = (r - 9.5) / 4.6;
      if (r >= 9 && dxB * dxB + dyB * dyB <= 1) g[r][c] = 3;       // 아래 껍질
    }
  }

  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      if (!g[r][c]) continue;
      let col;
      if (g[r][c] === 2) col = cream;
      else {
        col = hex;
        if (g[r][c] === 1 && r <= 3 && c < 10) col = light;            // 윗면 밝게
        if (g[r][c] === 3 && !((g[r + 1] || [])[c])) col = dark;       // 아래 가장자리 그늘
        if (g[r][c] === 1 && r === 6 && c % 2 === 0) col = dark;       // 마카롱 발(주름)
        if (g[r][c] === 3 && r === 9 && c % 2 === 1) col = dark;
      }
      x.fillStyle = col;
      x.fillRect(c, r, 1, 1);
    }
  }
  // 테두리
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  macaronCache[hex] = cv;
  return cv;
}

/* ---------- 효과음 (WebAudio, 파일 없이 코드로) ----------
   - 부드러운 둥근 톤, 짧게, 낮은 볼륨
   - 소리 나는 곳: 재료 획득, 미션 도착, 도감 완성 (딱 3곳)
   - 들어올 때마다 시트의 "소리기본"으로 시작한다 (X면 늘 꺼진 채로. 조용해야 하는 곳이 있어서)
   - 스피커를 눌러 켜면 그동안 들을 수 있다. 켜고 끈 것은 기억하지 않는다 (다음에 들어오면 다시 소리기본) */
let audioCtx = null;
let soundPref = null; // 이번에 들어와서 스피커를 누른 값 (null이면 소리기본)
try { localStorage.removeItem("happybread_sound_" + CLASS); } catch (e) { /* 무시 */ } // 예전 버전이 남긴 기록은 지운다

function soundEnabled() {
  return soundPref === null ? VILLAGE_CFG.soundDefault !== false : soundPref;
}

function playTone(kind) {
  if (!soundEnabled()) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = kind === "mission" ? [659, 880] : kind === "dex" ? [523, 659, 784, 1047] : kind === "drop" ? [392] : kind === "ding" ? [784, 1047] : kind === "nope" ? [247] : [523, 784];
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = audioCtx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(audioCtx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch (e) { /* 소리가 안 나도 기능은 그대로 */ }
}

// 브라우저는 학생이 화면을 한 번도 누르지 않았을 때 소리를 잠가 둔다 (파티 음악이 먼저 시작되면 조용한 채로 남는다)
// → 화면을 누르거나 키를 누를 때마다 잠긴 소리를 깨운다. 소리 켜기/끄기 설정은 그대로
// 휴대폰(특히 아이폰)은 누르는 그 순간에 소리 장치를 만들고 깨우고, 아주 짧은 무음을 한 번 틀어야 소리가 풀린다
let audioUnlocked = false;
function wakeAudio() {
  // 아이폰(iOS 17 이상): 소리를 "음악 재생"으로 알려서 무음 스위치가 켜져 있어도 앱에서 켠 소리는 들리게
  try { if (soundEnabled() && navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback"; } catch (e) { /* 무시 */ }
  try {
    if (!audioCtx) {
      if (!soundEnabled()) return; // 소리가 꺼져 있으면 장치를 만들지 않는다 (켤 때 만든다)
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "closed") return;
    if (audioCtx.state !== "running") audioCtx.resume();
    if (!audioUnlocked) { // 무음 한 조각 (아이폰 잠금 풀기)
      const b = audioCtx.createBuffer(1, 1, 22050), src = audioCtx.createBufferSource();
      src.buffer = b; src.connect(audioCtx.destination); src.start(0);
      audioUnlocked = true;
    }
  } catch (e) { /* 무시 */ }
}
["pointerdown", "touchend", "keydown", "click"].forEach((ev) => document.addEventListener(ev, wakeAudio, true));

function updateSoundBtn() {
  const btn = $("soundBtn");
  btn.innerHTML = "";
  btn.appendChild(mkIcon(uiIcon(soundEnabled() ? "sound-on" : "sound-off")));
}

function setupSoundBtn() { // (화면 요소가 준비된 뒤 시작 부분에서 연결)
  $("soundBtn").addEventListener("click", () => {
    soundPref = !soundEnabled();
    updateSoundBtn();
    showToast(soundPref ? "소리를 켰어요." : "소리를 껐어요.");
    if (soundPref) { wakeAudio(); playTone("gather"); } // 켜는 그 순간에 소리 장치를 깨운다 (휴대폰)
    else { updatePartyBgm(); gbgmStop(true); carol.wanted = false; carolStop(); } // 파티 음악·미술관 음악·캐롤도 바로 끈다
  });
  updateSoundBtn();
}

/* ---------- 나무·덤불·밀 이삭 스프라이트 (빵나라 식물) ---------- */
const plantCache = {};
function plantSprite(kind, golden) {
  const key = kind + (golden ? "_g" : "");
  if (plantCache[key]) return plantCache[key];
  const cv = document.createElement("canvas");
  const x = cv.getContext("2d");
  const outlinePass = (g, W, H) => {
    x.fillStyle = OUTLINE;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (g[r][c]) continue;
      const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
      if (near) x.fillRect(c, r, 1, 1);
    }
  };

  if (kind === "P") { // 프레첼 나무: 꽈배기 줄기 + 둥근 잎
    cv.width = 18; cv.height = 24;
    const g = Array.from({ length: 24 }, () => new Array(18).fill(0));
    const el = (cx, cy, rx, ry) => {
      for (let r = 0; r < 24; r++) for (let c = 0; c < 18; c++) {
        const dx = (c - cx) / rx, dy = (r - cy) / ry;
        if (dx * dx + dy * dy <= 1) g[r][c] = 1;
      }
    };
    el(9, 7, 6, 6); el(5, 11, 4.6, 4.2); el(13, 11, 4.6, 4.2);
    for (let r = 0; r < 24; r++) for (let c = 0; c < 18; c++) {
      if (!g[r][c]) continue;
      x.fillStyle = (r > 10 || (c > 11 && r > 6)) ? "#5E9C4F" : "#79B868";
      if (r < 5 && c < 10) x.fillStyle = "#8FCB7C";
      x.fillRect(c, r, 1, 1);
    }
    // 프레첼 줄기 (꼬인 무늬 + 굵은 소금)
    x.fillStyle = "#A96A4D"; x.fillRect(7, 15, 4, 8);
    x.fillStyle = "#C98A6B";
    x.fillRect(7, 16, 2, 1); x.fillRect(9, 18, 2, 1); x.fillRect(7, 20, 2, 1); x.fillRect(9, 22, 2, 1);
    x.fillStyle = "#FFF6E6";
    x.fillRect(8, 17, 1, 1); x.fillRect(10, 20, 1, 1);
    x.fillStyle = OUTLINE; x.fillRect(6, 15, 1, 8); x.fillRect(11, 15, 1, 8); x.fillRect(7, 23, 4, 1);
    for (let r = 15; r < 24; r++) { g[r][7] = g[r][8] = g[r][9] = g[r][10] = 1; } // 외곽선 계산용
    outlinePass(g, 18, 24);
  } else if (kind === "B") { // 딸기 덤불: 낮고 둥근 수풀 (아래 외곽선까지 보이게 한 줄 여유)
    cv.width = 20; cv.height = 14;
    const g = Array.from({ length: 14 }, () => new Array(20).fill(0));
    const el = (cx, cy, rx, ry) => {
      for (let r = 0; r < 14; r++) for (let c = 0; c < 20; c++) {
        const dx = (c - cx) / rx, dy = (r - cy) / ry;
        if (dx * dx + dy * dy <= 1) g[r][c] = 1;
      }
    };
    el(10, 7, 9, 4.6); el(4.5, 8, 4.4, 3.4); el(15.5, 8, 4.4, 3.4); el(10, 4.5, 5.5, 3.2);
    for (let r = 0; r < 14; r++) for (let c = 0; c < 20; c++) {
      if (!g[r][c]) continue;
      x.fillStyle = r > 7 ? "#58984A" : (r < 4 && c < 12 ? "#8FCB7C" : "#79B868");
      x.fillRect(c, r, 1, 1);
    }
    outlinePass(g, 20, 14);
  } else { // W: 밀 이삭 묶음 (golden이면 잘 익은 황금색)
    cv.width = 16; cv.height = 18;
    const g = Array.from({ length: 18 }, () => new Array(16).fill(0));
    const stalk = golden ? "#C9A850" : "#8FA85C";
    const head = golden ? "#E8C060" : "#AEBE74";
    const headL = golden ? "#F6DC90" : "#C6D492";
    const put = (c, r) => { if (c >= 0 && r >= 0 && c < 16 && r < 18) g[r][c] = 1; };
    const drawStalk = (cx, lean) => {
      for (let r = 7; r < 17; r++) {
        const c = cx + Math.round(lean * (r - 7) / 10);
        put(c, r);
        x.fillStyle = stalk; x.fillRect(c, r, 1, 1);
      }
      for (let r = 1; r < 8; r++) { // 이삭 머리
        const w = r < 3 || r > 6 ? 1 : 2;
        for (let k = 0; k < w; k++) {
          put(cx - (w > 1 ? 1 : 0) + k, r);
          x.fillStyle = (r + k) % 2 === 0 ? head : headL;
          x.fillRect(cx - (w > 1 ? 1 : 0) + k, r, 1, 1);
        }
      }
    };
    drawStalk(4, -1); drawStalk(8, 0); drawStalk(12, 1);
    outlinePass(g, 16, 18);
  }
  plantCache[key] = cv;
  return cv;
}

/* ---------- 마카롱·도넛 돌 장애물 ---------- */
const rockCache = {};
function rockSprite(kind, variant) {
  const key = kind + "_" + variant;
  if (rockCache[key]) return rockCache[key];
  const cv = document.createElement("canvas");
  const x = cv.getContext("2d");
  if (kind === "macaron") {
    cv.width = 22; cv.height = 15;
    const hex = variant % 2 === 0 ? "#F4A8BC" : "#9FDCC2";
    const dark = shadeHex(hex, 0.75), cream = "#FFF6E6";
    const g = Array.from({ length: 15 }, () => new Array(22).fill(0));
    for (let r = 0; r < 15; r++) for (let c = 0; c < 22; c++) {
      const dT = ((c - 11) / 9.6) ** 2 + ((r - 5) / 4.4) ** 2;
      const dB = ((c - 11) / 9.6) ** 2 + ((r - 9.5) / 4.2) ** 2;
      if ((r <= 6 && dT <= 1) || (r >= 8 && dB <= 1)) g[r][c] = 1;
      if ((r === 7) && Math.abs(c - 11) <= 9) g[r][c] = 2;
    }
    for (let r = 0; r < 15; r++) for (let c = 0; c < 22; c++) {
      if (!g[r][c]) continue;
      let col = g[r][c] === 2 ? cream : hex;
      if (g[r][c] === 1 && !((g[r + 1] || [])[c])) col = dark;
      if (g[r][c] === 1 && r <= 2 && c < 12) col = shadeHex(hex, 1.2);
      if (g[r][c] === 1 && (r === 6 || r === 8) && c % 2 === 0) col = dark; // 마카롱 발
      x.fillStyle = col; x.fillRect(c, r, 1, 1);
    }
    x.fillStyle = OUTLINE;
    for (let r = 0; r < 15; r++) for (let c = 0; c < 22; c++) {
      if (g[r][c]) continue;
      const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
      if (near) x.fillRect(c, r, 1, 1);
    }
  } else { // donut: 가운데 구멍이 뚫린 도넛
    cv.width = 20; cv.height = 16;
    const g = Array.from({ length: 16 }, () => new Array(20).fill(0));
    for (let r = 0; r < 16; r++) for (let c = 0; c < 20; c++) {
      const dO = ((c - 10) / 9.4) ** 2 + ((r - 8) / 7) ** 2;
      const dI = ((c - 10) / 3.4) ** 2 + ((r - 8) / 2.4) ** 2;
      if (dO <= 1 && dI > 1) g[r][c] = 1;
    }
    for (let r = 0; r < 16; r++) for (let c = 0; c < 20; c++) {
      if (!g[r][c]) continue;
      let col = r <= 8 ? "#F08BA6" : "#D9A05F"; // 위는 글레이즈
      if (r === 9 && c % 3 !== 0) col = "#F08BA6";
      if (!((g[r + 1] || [])[c]) && r > 8) col = "#B5793F";
      x.fillStyle = col; x.fillRect(c, r, 1, 1);
    }
    const sp = ["#FFF4E0", "#9FDCC2", "#F6C244"];
    [[6, 3], [12, 2], [15, 5], [4, 6], [10, 5]].forEach(([c, r], i) => {
      if (g[r][c]) { x.fillStyle = sp[i % 3]; x.fillRect(c, r, 1, 1); }
    });
    x.fillStyle = OUTLINE;
    for (let r = 0; r < 16; r++) for (let c = 0; c < 20; c++) {
      if (g[r][c]) continue;
      const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
      if (near) x.fillRect(c, r, 1, 1);
    }
  }
  rockCache[key] = cv;
  return cv;
}

/* ---------- 바게트 벤치 ---------- */
let benchSpriteCv = null;
function benchSprite() {
  if (benchSpriteCv) return benchSpriteCv;
  const cv = document.createElement("canvas");
  cv.width = 26; cv.height = 12;
  const x = cv.getContext("2d");
  const g = Array.from({ length: 12 }, () => new Array(26).fill(0));
  for (let r = 0; r < 12; r++) for (let c = 0; c < 26; c++) {
    if (((c - 13) / 12) ** 2 + ((r - 4) / 3) ** 2 <= 1) g[r][c] = 1;
  }
  for (let r = 0; r < 12; r++) for (let c = 0; c < 26; c++) {
    if (!g[r][c]) continue;
    let col = "#E6BE84";
    if (!((g[r + 1] || [])[c])) col = "#BD9154";
    if (r <= 2) col = "#F4DCAE";
    x.fillStyle = col; x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#F4DCAE"; // 바게트 칼집
  [[6, 3], [12, 2], [18, 3]].forEach(([c, r]) => { x.fillRect(c, r, 2, 1); x.fillRect(c + 1, r + 1, 2, 1); });
  // 나무 다리
  x.fillStyle = "#8A5A33"; x.fillRect(4, 7, 3, 4); x.fillRect(19, 7, 3, 4);
  for (let r = 7; r < 11; r++) { g[r][4] = g[r][5] = g[r][6] = 1; g[r][19] = g[r][20] = g[r][21] = 1; }
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 12; r++) for (let c = 0; c < 26; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  benchSpriteCv = cv;
  return cv;
}

// 긴 바게트 의자 (긴 식탁용): 가운데는 길게, 양 끝은 둥글게
let longBenchCv = null;
function longBenchSprite(wTiles) {
  if (longBenchCv) return longBenchCv;
  const W = Math.round((wTiles * TILE) / 3) + 2; // 3배로 키워 그린다
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = 12;
  const x = cv.getContext("2d");
  const g = Array.from({ length: 12 }, () => new Array(W).fill(0));
  for (let r = 1; r <= 7; r++) for (let c = 1; c < W - 1; c++) {
    const dx = c < 8 ? 8 - c : c > W - 9 ? c - (W - 9) : 0;
    if ((dx / 7) ** 2 + ((r - 4) / 3) ** 2 <= 1) g[r][c] = 1;
  }
  for (let r = 0; r < 12; r++) for (let c = 0; c < W; c++) {
    if (!g[r][c]) continue;
    let col = "#E6BE84";
    if (!((g[r + 1] || [])[c])) col = "#BD9154";
    if (r <= 2) col = "#F4DCAE";
    x.fillStyle = col; x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#F4DCAE"; // 바게트 칼집
  for (let c = 8, i = 0; c < W - 9; c += 9, i++) {
    const r = 2 + (i % 2);
    x.fillRect(c, r, 2, 1); x.fillRect(c + 1, r + 1, 2, 1);
  }
  // 나무 다리 3쌍
  x.fillStyle = "#8A5A33";
  for (const lc of [6, Math.floor(W / 2) - 1, W - 9]) {
    x.fillRect(lc, 7, 3, 4);
    for (let r = 7; r < 11; r++) { g[r][lc] = g[r][lc + 1] = g[r][lc + 2] = 1; }
  }
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 12; r++) for (let c = 0; c < W; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  longBenchCv = cv;
  return cv;
}

/* ---------- 낚시 자리: 딸기 방석 + 노란 깃발 (선착장 위, 한 자리) ----------
   28x20 격자. 방석은 가운데(앉은 캐릭터 엉덩이 밑), 깃발은 왼쪽 (낚싯대를 든 오른손과 겹치지 않게). */
let fishSpotCv = null;
function fishSpotSprite() {
  if (fishSpotCv) return fishSpotCv;
  const W = 28, H = 20;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  const g = Array.from({ length: H }, () => new Array(W).fill(0));
  const put = (c, r, v) => { if (c >= 0 && r >= 0 && c < W && r < H) g[r][c] = v; };
  // 방석 (둥근 네모): 1
  for (let r = 13; r <= 18; r++) for (let c = 8; c <= 23; c++) {
    const corner = (r === 13 || r === 18) && (c === 8 || c === 23);
    if (!corner) put(c, r, 1);
  }
  // 깃대: 2 / 깃발(세모): 3
  for (let r = 3; r <= 17; r++) put(3, r, 2);
  for (let r = 3; r <= 8; r++) {
    const w = r <= 5 ? r - 2 : 9 - r; // 1,2,3,3,2,1
    for (let k = 0; k < w; k++) put(4 + k, r, 3); // 깃대 오른쪽으로 펄럭인다
  }
  const colors = { 1: "#F77C9A", 2: "#8A5A33", 3: "#F6C244" };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const v = g[r][c];
    if (!v) continue;
    let col = colors[v];
    if (v === 1 && r === 13) col = "#FBA9BE";                       // 방석 윗면 밝게
    if (v === 1 && r === 18) col = "#D9577A";                       // 방석 아래 그늘
    if (v === 3 && r === 3) col = "#FFE08A";
    x.fillStyle = col; x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#FFF4E0"; // 방석 가운데 단추와 바느질 점
  x.fillRect(15, 15, 2, 2);
  [[10, 15], [21, 15], [10, 17], [21, 17]].forEach(([c, r]) => x.fillRect(c, r, 1, 1));
  x.fillStyle = OUTLINE;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  fishSpotCv = cv;
  return cv;
}

/* ============================================================
   크리스마스 꾸미기 (시트 마을 탭의 "크리스마스" O/X로 켜고 끈다)
   - 빵·과자 장식: 광장 쿠키 트리, 건물 지붕 슈가파우더 눈 + 전구 줄 + 리스,
     진저브레드·지팡이 사탕, 슈크림 눈사람, 천천히 내리는 눈
   - 동작 줄이기(기기 설정)가 켜져 있으면 눈 내리기와 전구 움직임이 멈춘다
   - 주소에 ?xmas=1 을 붙이면 시트와 상관없이 켜져서 미리 볼 수 있다
   ============================================================ */
let XMAS = false;
const XMAS_FORCE = new URLSearchParams(location.search).get("xmas") === "1";
const XMAS_TREE = { c: 26, r: 14 };     // 광장 오른쪽 위 (사무소 문 앞 길·큰길·촌장 자리를 피한 자리)
const XMAS_SNOWMEN = [                  // 눈사람 3개 (길·벤치·식탁 가는 길을 피한 들판)
  { c: 22, r: 25 }, { c: 31, r: 20 }, { c: 36, r: 26 },
];
// 켜져 있을 때만 막는 칸: 트리(그림이 서 있는 3칸, 선물 상자 포함) + 눈사람들
const XMAS_BLOCKS = [
  { c: XMAS_TREE.c - 1, r: XMAS_TREE.r }, { c: XMAS_TREE.c, r: XMAS_TREE.r }, { c: XMAS_TREE.c + 1, r: XMAS_TREE.r },
  ...XMAS_SNOWMEN,
];
const REDUCED = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const XMAS_BULBS = ["#FFD45C", "#7FD8BE", "#7EC8F2", "#F7A8C8", "#C3A6F0"]; // 파스텔 전구 5색

// 크리스마스: 눈이 소복이 쌓인 들판 (몇 군데 눈밭). 칸 단위로 반듯하게 자르지 않고, 4px 점 단위로 구불구불한 가장자리를 만든다
//   길·광장·모래·물은 덮지 않는다 (그 가까이에서는 눈밭이 자연스럽게 줄어든다). 칸마다 한 번만 그려서 기억해 둔다
const XMAS_SNOW_PX = 4, xmasSnowTileCache = new Map();
function xmasSnowAt(px, py) { // 섬 위 한 점(px, py: 화면 아닌 섬 좌표)에 눈이 쌓였나
  const c = Math.floor(px / TILE), r = Math.floor(py / TILE);
  if (!ground[r] || ground[r][c] !== 0) return false;
  const u = px / TILE, v = py / TILE;
  let n = Math.sin(u * 0.43 + 0.2) + Math.sin(v * 0.57 + 0.8) + Math.sin((u - v) * 0.29 + 1.95) + 0.5 * Math.sin((u + v) * 0.9 - 0.9);
  n += 0.22 * Math.sin(u * 2.9 + v * 1.7) + 0.16 * Math.sin(u * 4.3 - v * 3.1 + 1.2); // 가장자리가 구불구불하게
  // 길·광장 같은 다른 바닥 가까이에서는 눈이 줄어든다 (경계에서 반듯하게 잘리지 않게)
  const fx = u - c, fy = v - r, edge = 0.45;
  const near = (dc, dr, d) => (ground[r + dr]?.[c + dc] !== 0 && d < edge ? (edge - d) * 2.2 : 0);
  n -= Math.max(near(-1, 0, fx), near(1, 0, 1 - fx), near(0, -1, fy), near(0, 1, 1 - fy));
  return n > 1.35;
}
function xmasSnowField(c, r) { return xmasSnowAt((c + 0.5) * TILE, (r + 0.5) * TILE); } // 그 칸 가운데에 눈이 있나 (눈 밟는 곳 판단용)
function xmasSnowTile(c, r) { // 한 칸 그림 (눈이 없으면 null)
  const key = c + "," + r;
  if (xmasSnowTileCache.has(key)) return xmasSnowTileCache.get(key);
  const P = XMAS_SNOW_PX, N = TILE / P, X0 = c * TILE, Y0 = r * TILE;
  const at = (i, j) => xmasSnowAt(X0 + (i + 0.5) * P, Y0 + (j + 0.5) * P); // i, j: 칸 안 4px 점 (바깥도 볼 수 있다)
  let any = false;
  const cv = document.createElement("canvas"); cv.width = TILE; cv.height = TILE;
  const x = cv.getContext("2d");
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let col = null;
    if (at(i, j)) {
      any = true;
      if (!at(i, j + 1)) col = "#C9D7E6";                         // 눈 두께 (아래로 보이는 옆면)
      else if (!at(i, j + 2)) col = "#E3EBF4";                    // 옆면 바로 위 둥근 그늘
      else if (!at(i, j - 1) || !at(i - 1, j) || !at(i + 1, j)) col = "#F7FAFD"; // 가장자리
      else col = "#FFFFFF";                                        // 눈 윗면
    } else if (at(i, j - 1)) { col = "rgba(120,86,48,0.20)"; any = true; } // 눈 더미 아래 바닥 그림자
    if (col) { x.fillStyle = col; x.fillRect(i * P, j * P, P, P); }
  }
  if (any) { // 윗면 위의 솟은 눈덩이 (아래쪽이 푸르스름하게 그늘져서 솟아 보인다): 둘레가 모두 눈인 자리에만
    const h = hash2(c, r);
    const spots = [[1 + (h % 5), 1 + ((h >> 4) % 4)], [4 + ((h >> 7) % 4), 5 + ((h >> 10) % 3)]];
    for (const [i, j] of spots) {
      let ok = true;
      for (let dj = -1; dj <= 3 && ok; dj++) for (let di = -1; di <= 4 && ok; di++) if (!at(i + di, j + dj)) ok = false;
      if (!ok) continue;
      const mx = i * P, my = j * P;
      x.fillStyle = "#DCE6F0"; x.fillRect(mx, my + 6, 16, 3); x.fillRect(mx + 2, my + 9, 12, 1);
      x.fillStyle = "#FFFFFF"; x.fillRect(mx + 1, my + 1, 14, 5); x.fillRect(mx + 4, my - 1, 8, 2);
      x.fillStyle = "#EEF3F9"; x.fillRect(mx + 11, my + 2, 2, 3);
    }
  }
  const out = any ? cv : null;
  xmasSnowTileCache.set(key, out);
  return out;
}
// 눈 밟는 소리: 크리스마스에 내가 눈밭 위를 걸을 때만 걸음마다 "뽀드득" (친구들 걸음은 소리 없음). 스피커를 끄면 안 난다
// 진짜 녹음: 눈 덮인 길을 걷는 소리 (Corsica_S 녹음, Iwan Gabovitch가 한 걸음씩 자름 — OpenGameArt "42 Snow and Gravel Footsteps", CC0)
// sfx/snow_step_1~4.wav (한 걸음 0.36초). 처음 눈을 밟을 때 한 번만 받아 두고, 같은 소리가 연달아 나지 않게 번갈아 튼다
const SNOW_STEP_VOL = 0.2; // 들리는 크기가 알림 소리(띵동)의 절반쯤 (녹음은 순간만 크고 전체는 작게 들린다)
let snowStepT = 0, snowStepBufs = null, snowStepLoading = false, snowStepFailAt = -Infinity, snowStepLast = -1; // 처음엔 바로 받는다
function loadSnowSteps() {
  if (snowStepLoading || performance.now() - snowStepFailAt < 30000) return; // 못 받았으면 30초 뒤에 다시
  snowStepLoading = true;
  Promise.all([1, 2, 3, 4].map((i) => fetch("sfx/snow_step_" + i + ".wav")
    .then((r) => { if (!r.ok) throw new Error("no file"); return r.arrayBuffer(); })
    .then((b) => new Promise((res, rej) => audioCtx.decodeAudioData(b, res, rej)))))
    .then((list) => { snowStepBufs = list; })
    .catch(() => { snowStepLoading = false; snowStepFailAt = performance.now(); });
}
function snowStepSound(dt) {
  if (!XMAS || !me.moving || me.sitting || !xmasSnowAt(me.x, me.y)) { snowStepT = 0.15; return; }
  snowStepT -= dt;
  if (snowStepT > 0) return;
  snowStepT = 0.36;
  if (!soundEnabled()) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (!snowStepBufs) { loadSnowSteps(); return; }
    let k = Math.floor(Math.random() * snowStepBufs.length);
    if (k === snowStepLast) k = (k + 1) % snowStepBufs.length;
    snowStepLast = k;
    const src = audioCtx.createBufferSource(), g = audioCtx.createGain();
    src.buffer = snowStepBufs[k];
    src.playbackRate.value = 0.95 + Math.random() * 0.1; // 걸음마다 살짝 다르게
    g.gain.value = SNOW_STEP_VOL * (0.85 + Math.random() * 0.15);
    src.connect(g).connect(audioCtx.destination);
    src.start();
  } catch (e) { /* 소리가 안 나도 기능은 그대로 */ }
}
function applyChristmas(on) {
  on = !!on || XMAS_FORCE;
  if (on === XMAS) return;
  XMAS = on;
  snowSetBlocks(on); // 내가 만든 눈사람 자리도 켜져 있을 때만 막는다
  for (const t of XMAS_BLOCKS) {
    blocked[t.r][t.c] = on; // 켜져 있을 때만 그 칸을 막는다
    // 마침 그 칸에 서 있었으면 옆으로 한 칸 비켜난다
    if (on && Math.floor(me.x / TILE) === t.c && Math.floor(me.y / TILE) === t.r) {
      for (const [dc, dr] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nc = t.c + dc, nr = t.r + dr;
        if (blocked[nr] && !blocked[nr][nc]) { me.x = (nc + 0.5) * TILE; me.y = (nr + 0.5) * TILE; break; }
      }
    }
  }
}

// 전구 한 알: 2초에 한 번 부드럽게 밝아졌다 어두워진다 (전구마다 위상이 달라 물결처럼 지나간다)
// 크리스마스 전등 켜기·끄기: 트리 앞에서 [전등 끄기]/[전등 켜기]. 내 화면에서만 바뀐다 (이 컴퓨터가 기억)
const XMAS_LIGHT_KEY = "happybread_lights_" + CLASS;
let xmasLightsOn = true;
try { xmasLightsOn = localStorage.getItem(XMAS_LIGHT_KEY) !== "X"; } catch (e) { /* 무시 */ }
let xmasLightK = xmasLightsOn ? 1 : 0; // 0 꺼짐 ~ 1 켜짐 (천천히 바뀐다. 깜빡이지 않는다)
let xmasLightT = performance.now();
function xmasLightLevel(now) {
  const dt = Math.min(0.1, Math.max(0, (now - xmasLightT) / 1000)); xmasLightT = now;
  const want = xmasLightsOn ? 1 : 0;
  if (REDUCED) xmasLightK = want;
  else xmasLightK += Math.sign(want - xmasLightK) * Math.min(Math.abs(want - xmasLightK), dt * 2.2);
  return xmasLightK;
}
function toggleXmasLights() {
  xmasLightsOn = !xmasLightsOn;
  try { localStorage.setItem(XMAS_LIGHT_KEY, xmasLightsOn ? "O" : "X"); } catch (e) { /* 무시 */ }
  showToast(xmasLightsOn ? "크리스마스 전등을 켰어요." : "크리스마스 전등을 껐어요.");
  if (xmasLightsOn) playTone("gather");
}
function bulbAlpha(i, now) {
  if (REDUCED) return 0.85;
  return 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (now / 2000 - i / 10)));
}
function drawBulb(px, py, i, now, big) {
  const R = big ? 3.6 : 2.5, H = big ? 11 : 6; // big: 트리 전구 (조금 크게)
  const k = xmasLightK;
  // 꺼진 전구: 빛 없는 작은 회색 알 (장식은 그대로 보인다)
  if (k < 1) { ctx.globalAlpha = 0.85 * (1 - k); ctx.fillStyle = "#8F887E"; ctx.beginPath(); ctx.arc(px, py, R, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  if (k <= 0) return;
  const w = bulbAlpha(i, now), a = (big ? 0.75 + (w - 0.55) / 0.45 * 0.25 : w) * k; // 트리 전구는 가장 어두울 때도 환하게
  ctx.fillStyle = XMAS_BULBS[i % XMAS_BULBS.length];
  ctx.globalAlpha = a * (big ? 0.4 : 0.35);
  ctx.beginPath(); ctx.arc(px, py, H, 0, Math.PI * 2); ctx.fill(); // 후광
  ctx.globalAlpha = a;
  ctx.beginPath(); ctx.arc(px, py, R, 0, Math.PI * 2); ctx.fill(); // 알
  if (big) { ctx.fillStyle = "#FFFFFF"; ctx.globalAlpha = a * 0.9; ctx.fillRect(px - 1.5, py - 1.5, 2, 2); } // 트리 전구: 가운데가 하얗게 환하다
  ctx.globalAlpha = 1;
}

// 광장 쿠키 트리 + 트리 밑 케이크 상자 선물 (72x72를 2배로 그린다)
let xmasTreeCv = null;
function xmasTreeSprite() {
  if (xmasTreeCv) return xmasTreeCv;
  const cv = document.createElement("canvas");
  cv.width = 72; cv.height = 72;
  const x = cv.getContext("2d");
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  const O = OUTLINE;
  // 쿠키 줄기
  box(32, 58, 8, 10, "#A96A4D"); box(31, 58, 1, 10, O); box(40, 58, 1, 10, O); box(32, 68, 8, 1, O);
  // 마카롱 3층 (아래가 가장 넓다) + 하얀 아이싱 끝단
  const tier = (c0, r0, w, h) => {
    box(c0, r0, w, h, "#58984A");
    box(c0 + 2, r0, w - 4, 3, "#79B868");               // 윗면 밝게
    for (let c = c0; c < c0 + w; c += 5) box(c + 1, r0 + h - 3, 3, 3, "#FFF6E6"); // 아이싱 방울
    box(c0 - 1, r0, 1, h, O); box(c0 + w, r0, 1, h, O);
    box(c0, r0 - 1, w, 1, O); box(c0, r0 + h, w, 1, O);
  };
  tier(14, 44, 44, 14);
  tier(20, 30, 32, 14);
  tier(26, 17, 20, 13);
  // 장식: 사탕·젤리 점 + 작은 도넛
  const deco = [[20, 50, "#F77C9A"], [30, 53, "#F6C244"], [44, 49, "#7EC8F2"], [50, 52, "#C9A7E6"],
                [25, 36, "#F6C244"], [38, 34, "#F77C9A"], [45, 38, "#7FD8BE"],
                [30, 22, "#7EC8F2"], [40, 24, "#F6C244"]];
  for (const [c, r, col] of deco) { box(c, r, 4, 4, col); box(c, r, 4, 1, "#FFFFFF"); }
  // 작은 도넛 2개 (고리 모양)
  for (const [c, r] of [[36, 48], [28, 39]]) {
    box(c, r, 6, 6, "#E8C08A"); box(c + 2, r + 2, 2, 2, "#58984A");
    box(c, r, 6, 1, "#F5D8AC");
  }
  // 꼭대기 별 모양 쿠키 (꼭짓점 다섯 개짜리 별, 13x13)
  const STAR = [
    "......X......",
    ".....XXX.....",
    ".....XXX.....",
    "....XXXXX....",
    "XXXXXXXXXXXXX",
    ".XXXXXXXXXXX.",
    "..XXXXXXXXX..",
    "...XXXXXXX...",
    "...XXXXXXX...",
    "..XXXX.XXXX..",
    "..XXX...XXX..",
    ".XXX.....XXX.",
    ".XX.......XX.",
  ];
  const sx0 = 30, sy0 = 5, isStar = (c, r) => r >= 0 && r < 13 && c >= 0 && c < 13 && STAR[r][c] === "X";
  for (let r = -1; r <= 13; r++) for (let c = -1; c <= 13; c++) { // 테두리: 별 둘레 한 칸
    if (isStar(c, r)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => isStar(c + dc, r + dr))) box(sx0 + c, sy0 + r, 1, 1, O);
  }
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) if (isStar(c, r)) box(sx0 + c, sy0 + r, 1, 1, r >= 3 && r <= 8 && c >= 4 && c <= 8 ? "#FFE08A" : "#F6C244"); // 가운데는 밝은 노랑
  // 트리 밑 케이크 상자 선물 2개
  const gift = (c0, r0, col, ribbon) => {
    box(c0, r0, 14, 10, col);
    box(c0 + 6, r0, 2, 10, ribbon); box(c0, r0 + 4, 14, 2, ribbon);
    box(c0 + 4, r0 - 3, 3, 3, ribbon); box(c0 + 8, r0 - 3, 3, 3, ribbon); // 리본 매듭
    box(c0 - 1, r0, 1, 10, O); box(c0 + 14, r0, 1, 10, O);
    box(c0, r0 - 1, 14, 1, O); box(c0, r0 + 10, 14, 1, O);
  };
  gift(2, 60, "#F77C9A", "#FFF6E6");
  gift(55, 61, "#9FDCC2", "#FFFFFF");
  xmasTreeCv = cv;
  return cv;
}

// 슈크림 눈사람 (22x28을 2배로) — 목도리가 눈사람마다 다르다
const snowmanCache = {};
function snowmanSprite(v) {
  v = (v || 0) % 3;
  if (snowmanCache[v]) return snowmanCache[v];
  const cv = document.createElement("canvas");
  cv.width = 22; cv.height = 28;
  const x = cv.getContext("2d");
  const g = Array.from({ length: 28 }, () => new Array(22).fill(0));
  const el = (cx, cy, rx, ry) => {
    for (let r = 0; r < 28; r++) for (let c = 0; c < 22; c++) {
      const dx = (c - cx) / rx, dy = (r - cy) / ry;
      if (dx * dx + dy * dy <= 1) g[r][c] = 1;
    }
  };
  el(11, 8, 6, 6);    // 머리 (슈크림 한 덩이)
  el(11, 19, 8, 8);   // 몸 (큰 슈크림)
  for (let r = 0; r < 28; r++) for (let c = 0; c < 22; c++) {
    if (!g[r][c]) continue;
    x.fillStyle = r < 5 || (r > 12 && r < 16) ? "#FFFFFF" : "#FFF6E6";
    x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#3B2512"; // 초코 눈
  x.fillRect(8, 7, 2, 2); x.fillRect(13, 7, 2, 2);
  x.fillStyle = "#F0607A"; // 딸기 코
  x.fillRect(10, 9, 2, 2);
  // 목도리: 색·줄무늬·늘어뜨린 방향이 눈사람마다 다르다
  const scarf = [
    { main: "#F77C9A", tail: 13, stripe: null },
    { main: "#7FD8BE", tail: 6,  stripe: "#FFF6E6" },
    { main: "#7EC8F2", tail: 13, stripe: "#F6C244" },
  ][v];
  x.fillStyle = scarf.main;
  x.fillRect(6, 12, 10, 3); x.fillRect(scarf.tail, 15, 3, 5);
  if (scarf.stripe) {
    x.fillStyle = scarf.stripe;
    x.fillRect(8, 13, 2, 1); x.fillRect(12, 13, 2, 1); x.fillRect(scarf.tail + 1, 17, 1, 2);
  }
  x.fillStyle = "#A96A4D"; // 프레첼 막대 팔
  x.fillRect(2, 15, 4, 2); x.fillRect(16, 15, 4, 2);
  x.fillStyle = "#3B2512"; // 초코 단추
  x.fillRect(10, 18, 2, 2); x.fillRect(10, 22, 2, 2);
  const o = cv.getContext("2d");
  o.fillStyle = OUTLINE;
  for (let r = 0; r < 28; r++) for (let c = 0; c < 22; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) o.fillRect(c, r, 1, 1);
  }
  snowmanCache[v] = cv;
  return cv;
}

// 문에 거는 리스 (도넛 / 프레첼, 14x14를 그릴 때 키운다)
const wreathCache = {};
function wreathSprite(kind) {
  if (wreathCache[kind]) return wreathCache[kind];
  const cv = document.createElement("canvas");
  cv.width = 14; cv.height = 14;
  const x = cv.getContext("2d");
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  const body = kind === "donut" ? "#F4A8BC" : "#C98A6B";
  // 둥근 고리
  box(4, 1, 6, 2, body); box(4, 11, 6, 2, body);
  box(1, 4, 2, 6, body); box(11, 4, 2, 6, body);
  box(2, 2, 3, 3, body); box(9, 2, 3, 3, body);
  box(2, 9, 3, 3, body); box(9, 9, 3, 3, body);
  if (kind === "donut") { // 스프링클
    box(5, 1, 1, 1, "#FFF6E6"); box(11, 5, 1, 1, "#7FD8BE"); box(8, 11, 1, 1, "#F6C244"); box(2, 7, 1, 1, "#7EC8F2");
  } else { // 굵은 소금
    box(5, 1, 1, 1, "#FFF6E6"); box(11, 6, 1, 1, "#FFF6E6"); box(7, 11, 1, 1, "#FFF6E6"); box(2, 5, 1, 1, "#FFF6E6");
  }
  box(6, 0, 2, 2, "#E8453C"); box(4, 0, 2, 1, "#E8453C"); box(8, 0, 2, 1, "#E8453C"); // 리본
  wreathCache[kind] = cv;
  return cv;
}

// 진저브레드 쿠키 사람 (12x16) / 지팡이 사탕 (8x18)
let gingerCv = null, caneCv = null;
function gingerSprite() {
  if (gingerCv) return gingerCv;
  const cv = document.createElement("canvas");
  cv.width = 12; cv.height = 16;
  const x = cv.getContext("2d");
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  box(3, 1, 6, 5, "#C98A6B");                 // 머리
  box(2, 6, 8, 5, "#C98A6B");                 // 몸+팔
  box(0, 6, 2, 3, "#C98A6B"); box(10, 6, 2, 3, "#C98A6B");
  box(3, 11, 2, 4, "#C98A6B"); box(7, 11, 2, 4, "#C98A6B"); // 다리
  box(4, 3, 1, 1, "#3B2512"); box(7, 3, 1, 1, "#3B2512");   // 눈
  box(5, 4, 2, 1, "#FFF6E6");                 // 아이싱 입
  box(5, 7, 1, 1, "#F77C9A"); box(5, 9, 1, 1, "#7FD8BE");   // 단추
  box(2, 6, 8, 1, "#FFF6E6");                 // 아이싱 장식
  gingerCv = cv;
  return cv;
}
function caneSprite() {
  if (caneCv) return caneCv;
  const cv = document.createElement("canvas");
  cv.width = 10; cv.height = 18;
  const x = cv.getContext("2d");
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  box(3, 2, 3, 15, "#FFFFFF");               // 기둥
  box(3, 0, 6, 3, "#FFFFFF"); box(8, 1, 2, 4, "#FFFFFF"); // 갈고리
  x.fillStyle = "#F0607A";                   // 딸기 줄무늬
  for (let r = 3; r < 17; r += 4) x.fillRect(3, r, 3, 2);
  x.fillRect(5, 0, 2, 2);
  x.fillStyle = OUTLINE;
  x.fillRect(2, 2, 1, 15); x.fillRect(6, 5, 1, 12); x.fillRect(3, 17, 3, 1);
  caneCv = cv;
  return cv;
}

// 건물 겉 꾸미기: 지붕 슈가파우더 눈 + 전구 줄 + 문 리스 + 문 옆 과자 (간판은 안 가린다)
function drawXmasOnBuilding(f, x, y, idx, now) {
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  if (f.id === "photo") {
    // 미술관: 삼각 지붕 비탈을 따라 계단처럼 쌓인 눈 (지붕 모양 그대로)
    const kx = f.rect.w / 56, ky = f.rect.h / 52;
    ctx.fillRect(x + 25 * kx, y - ky * 0.6, 6 * kx, ky * 1.1);             // 꼭대기
    for (let i = 1; i < 9; i++) {
      const half = 3 + i * 3, w = 3 * kx + 2, h = ky * 0.9;
      ctx.fillRect(x + (28 - half - 1) * kx, y + (1 + i) * ky - h * 0.5, w, h);   // 왼쪽 비탈
      ctx.fillRect(x + (28 + half - 2) * kx - 2, y + (1 + i) * ky - h * 0.5, w, h); // 오른쪽 비탈
    }
  } else {
    // 지붕턱 위 슈가파우더 눈 (흰 띠 + 흘러내린 방울)
    ctx.fillRect(x + 24, y + 6, 176, 8);
    for (let i = 0; i < 6; i++) ctx.fillRect(x + 34 + i * 30 + (idx * 7) % 12, y + 14, 10, 5);
  }
  // 차양 위 가장자리 전구 줄 (간판보다 위)
  for (let i = 0; i < 9; i++) drawBulb(x + 20 + i * 23, y + 36, i + idx * 3, now);
  // 문 리스 (문 위쪽, 간판 아래) — 건물마다 종류가 다르다
  ctx.drawImage(wreathSprite(idx % 2 === 0 ? "donut" : "pretzel"), x + 98, y + 134, 28, 28);
  // 문 옆 장식 — 건물마다 다르다: 진저브레드 / 지팡이 사탕 / 케이크 상자 선물
  const v = idx % 3;
  if (v === 0) ctx.drawImage(gingerSprite(), x + 142, y + 156, 24, 32);
  else if (v === 1) ctx.drawImage(caneSprite(), x + 144, y + 152, 20, 36);
  else {
    ctx.fillStyle = "#7EC8F2"; ctx.fillRect(x + 142, y + 166, 26, 20);
    ctx.fillStyle = "#FFF6E6"; ctx.fillRect(x + 153, y + 166, 4, 20); ctx.fillRect(x + 142, y + 173, 26, 4);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x + 142, y + 166, 26, 20);
  }
}

// 광장 트리 (장식 전구 포함)와 눈사람 그리기
function drawXmasTree(now) {
  const k = xmasLightLevel(now); // 트리가 화면 밖이어도 전등 밝기는 계속 바뀐다 (가게 전구도 함께)
  const x = (XMAS_TREE.c + 0.5) * TILE - cam.x;
  const y = (XMAS_TREE.r + 1) * TILE - cam.y;
  if (x < -90 || x > canvas.width + 90) return;
  ctx.fillStyle = "rgba(60,40,20,0.18)";
  ctx.beginPath(); ctx.ellipse(x, y - 4, 42, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (k > 0) { // 전등이 켜져 있으면 트리 둘레가 따뜻하게 밝다 (움직이지 않는다)
    ctx.save(); ctx.translate(x, y - 70); ctx.scale(1, 1.25);
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 95);
    g.addColorStop(0, "rgba(255,232,150," + (0.75 * k) + ")"); g.addColorStop(1, "rgba(255,232,150,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 95, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  const sx = x, sy = y - 116; // 꼭대기 별 쿠키의 가운데
  const breath = REDUCED ? 1 : 0.8 + 0.2 * Math.sin(2 * Math.PI * now / 3000); // 3초에 한 번 천천히 숨 쉬듯 (깜빡이지 않는다)
  if (k > 0) { // 별 뒤로 퍼지는 따뜻한 빛
    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 40);
    g.addColorStop(0, "rgba(255,236,150," + (0.85 * k * breath) + ")"); g.addColorStop(1, "rgba(255,236,150,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 40, 0, Math.PI * 2); ctx.fill();
  }
  ctx.drawImage(xmasTreeSprite(), x - 72, y - 138, 144, 144);
  if (k > 0) { // 별 쿠키 자체도 환하게 (빛을 더한다)
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 16);
    g.addColorStop(0, "rgba(255,220,120," + (0.55 * k * breath) + ")"); g.addColorStop(1, "rgba(255,220,120,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (!REDUCED) [[-24, -10, 0], [22, -16, 0.37], [18, 14, 0.71]].forEach(([dx, dy, ph]) => { // 별 둘레 작은 반짝이 (가끔 하나씩 반짝)
      const v = Math.pow(Math.max(0, Math.sin(2 * Math.PI * (now / 2600 + ph))), 6) * k;
      if (v < 0.05) return;
      ctx.globalAlpha = v; ctx.fillStyle = "#FFF6D0";
      ctx.fillRect(sx + dx - 1, sy + dy - 4, 2, 8); ctx.fillRect(sx + dx - 4, sy + dy - 1, 8, 2);
      ctx.globalAlpha = 1;
    });
  }
  // 트리 전구 몇 알 (꼭대기 별 위에는 달지 않는다: 별빛이 가려지지 않게)
  const spots = [[-36, -44], [-12, -48], [14, -46], [36, -42], [-28, -70], [-4, -74], [22, -70], [-18, -96], [6, -100], [-8, -84], [28, -58]];
  spots.forEach(([dx, dy], i) => drawBulb(x + dx, y + dy, i * 2 + 1, now, true));
}
function drawSnowman(pos, v) {
  const x = (pos.c + 0.5) * TILE - cam.x;
  const y = (pos.r + 1) * TILE - cam.y;
  if (x < -40 || x > canvas.width + 40) return;
  ctx.fillStyle = "rgba(60,40,20,0.16)";
  ctx.beginPath(); ctx.ellipse(x, y - 3, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.drawImage(snowmanSprite(v), x - 22, y - 56, 44, 56);
}

/* ---------- 눈 뭉치기 → 슈크림 눈사람 (크리스마스 기간, 반 친구들이 함께 본다) ----------
   - 풀밭의 하얀 눈 더미 옆에 서면 [눈 뭉치기] 버튼이 나온다 (길·목장을 막을 수 있는 자리의 눈 더미는 안 된다)
   - 누를 때마다 그 눈 더미가 조금씩 뭉쳐진다: 3번이면 몸통, 3번 더 누르면 머리. 다 되면 목도리 색을 골라 완성
   - 한 사람에 1개 (새로 만들면 전에 만든 눈사람은 녹는다). 시트 "A반눈사람" 탭에 저장, 눈사람 아래에 닉네임 */
const SNOW_STEPS = 3, SNOW_REFRESH_MS = 20000;
const SNOW = { site: null, n: 0, at: 0, men: [], blk: [], fetchAt: 0, fetching: false };
const SCARF_NAMES = ["분홍 목도리", "민트 목도리", "하늘 목도리"];
function snowMyId() { return String(me.id || "local"); }
function snowSetBlocks(on) { // 눈사람이 선 칸 막기 (원래 막혀 있던 칸은 건드리지 않는다)
  for (const t of SNOW.blk) if (blocked[t.r]) blocked[t.r][t.c] = false;
  SNOW.blk = [];
  if (!on) return;
  for (const m of SNOW.men) {
    if (!blocked[m.r] || blocked[m.r][m.c] === undefined || blocked[m.r][m.c]) continue;
    blocked[m.r][m.c] = true; SNOW.blk.push({ c: m.c, r: m.r });
    snowNudge(m);
  }
}
function snowSetList(list) {
  const L = [];
  for (const m of list || []) {
    const c = Math.round(Number(m.c)), r = Math.round(Number(m.r));
    if (!Number.isFinite(c) || !Number.isFinite(r) || !ground[r] || ground[r][c] === undefined) continue;
    L.push({ id: String(m.id || ""), name: String(m.name || "").slice(0, 12), c, r, v: Math.max(0, Math.min(2, Number(m.v) | 0)) });
  }
  SNOW.men = L;
  snowSetBlocks(XMAS);
}
// 눈이 있는 칸 (눈사람은 여기서만 만든다): 눈이 소복이 쌓인 눈밭 칸(칸 가운데에 눈이 있는 곳) + 들판에 따로 그려지는 작은 눈 더미 칸
//   눈밭 가장자리처럼 그림자만 걸친 칸에는 작은 눈 더미도 그려지지 않으니 만들 수 없다
function isSnowPile(c, r) {
  if (!ground[r] || ground[r][c] !== 0) return false;
  if (xmasSnowField(c, r)) return true;
  return hash2(c, r) % 9 === 0 && !xmasSnowTile(c, r);
}
// 눈사람을 세워도 되는 눈 더미: 둘레 8칸이 모두 비어 있는 풀밭 (길·광장·모래·바다가 닿지 않고 다른 것 옆이 아님) + 목장 둘레 밖
function snowSpotOk(c, r) {
  if (!isSnowPile(c, r) || blocked[r][c]) return false;
  if (c >= FARM.c0 - 1 && c <= FARM.c1 + 1 && r >= FARM.r0 - 1 && r <= FARM.r1 + 1) return false;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const g = ground[r + dr] && ground[r + dr][c + dc];
    if (g !== 0 || blocked[r + dr][c + dc]) return false;
  }
  for (const m of SNOW.men) if (m.id !== snowMyId() && Math.abs(m.c - c) <= 1 && Math.abs(m.r - r) <= 1) return false;
  return true;
}
function snowNudge(t) { // 눈사람 칸에 서 있으면 옆으로 한 칸 비켜난다
  if (Math.floor(me.x / TILE) !== t.c || Math.floor(me.y / TILE) !== t.r) return;
  for (const [dc, dr] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const nc = t.c + dc, nr = t.r + dr;
    if (blocked[nr] && !blocked[nr][nc]) { me.x = (nc + 0.5) * TILE; me.y = (nr + 0.5) * TILE; return; }
  }
}
function snowCanUse() {
  return XMAS && !GAL.on && canJump() && !villageEl.classList.contains("hidden");
}
function snowNearPile() { // 내 옆(1칸 반 안)의 눈 더미 중 가장 가까운 곳
  const mc = Math.floor(me.x / TILE), mr = Math.floor(me.y / TILE);
  let best = null, bd = Infinity;
  for (let r = mr - 2; r <= mr + 2; r++) for (let c = mc - 2; c <= mc + 2; c++) {
    if (!snowSpotOk(c, r)) continue;
    const d = Math.hypot(me.x - (c + 0.5) * TILE, me.y - (r + 0.5) * TILE);
    if (d <= TILE * 1.5 && d < bd) { bd = d; best = { c, r }; }
  }
  return best;
}
function snowPuff(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, sp = 40 + Math.random() * 40;
    particles.push({
      x: x + (REDUCED ? Math.cos(a) * 20 : 0), y: y + (REDUCED ? Math.sin(a) * 12 : 0),
      vx: REDUCED ? 0 : Math.cos(a) * sp, vy: REDUCED ? 0 : Math.sin(a) * sp - 30,
      life: 0.5 + Math.random() * 0.3, flake: true, still: REDUCED,
      color: ["#FFFFFF", "#DFF3FF", "#BFE3F2"][i % 3],
    });
  }
}
function snowPress() {
  if (!snowCanUse() || !noModalOpen()) return;
  const now = performance.now();
  if (now - SNOW.at < 280) return; // 너무 빨리 연달아 누르면 한 번으로
  SNOW.at = now;
  let s = SNOW.site;
  // 멀리 걸어왔거나 그 자리가 막혔으면 가까운 눈 더미에서 처음부터
  if (s && (Math.hypot(me.x - (s.c + 0.5) * TILE, me.y - (s.r + 0.5) * TILE) > TILE * 2.2 || !snowSpotOk(s.c, s.r))) { s = SNOW.site = null; SNOW.n = 0; }
  if (!s) {
    s = snowNearPile();
    if (!s) { showToast("하얀 눈 더미 옆에서 뭉칠 수 있어요."); return; }
    SNOW.site = s; SNOW.n = 0;
  }
  if (SNOW.n >= SNOW_STEPS * 2) { openScarfPick(); return; } // 다 뭉쳤으면 목도리 고르기
  me.path = [];
  const sx = (s.c + 0.5) * TILE, sy = (s.r + 0.5) * TILE;
  const dx = sx - me.x, dy = sy - me.y;
  me.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"); // 눈 쪽을 본다
  SNOW.n++;
  me.hopUntil = now + 300;
  snowPuff(sx - cam.x, (s.r + 1) * TILE - cam.y - 14, 8);
  playTone("gather");
  if (SNOW.n === 1) showToast("눈을 뭉쳐요. 3번 누르면 몸통이 돼요.");
  else if (SNOW.n === SNOW_STEPS) showToast("몸통이 생겼어요. 3번 더 누르면 머리가 돼요.");
  else if (SNOW.n === SNOW_STEPS * 2) openScarfPick();
}
function openScarfPick() {
  closeModals();
  const list = $("scarfPickList");
  list.innerHTML = "";
  SCARF_NAMES.forEach((name, v) => {
    const b = document.createElement("button");
    b.className = "song-card";
    const cv = document.createElement("canvas");
    cv.width = 22; cv.height = 28; cv.className = "song-face";
    const x = cv.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(snowmanSprite(v), 0, 0);
    b.appendChild(cv);
    const t = document.createElement("span"); t.className = "song-text";
    const bb = document.createElement("b"); bb.textContent = name; t.appendChild(bb);
    b.appendChild(t);
    b.addEventListener("click", () => snowFinish(v));
    list.appendChild(b);
  });
  $("scarfPick").classList.remove("hidden");
}
async function snowFinish(v) {
  $("scarfPick").classList.add("hidden");
  const s = SNOW.site;
  if (!s || SNOW.n < SNOW_STEPS * 2) return;
  SNOW.site = null; SNOW.n = 0;
  if (!XMAS || !snowSpotOk(s.c, s.r)) { showToast("그 자리가 막혔어요. 다른 눈 더미에서 다시 뭉쳐요."); return; }
  const id = snowMyId();
  const had = SNOW.men.some((m) => m.id === id);
  const prev = SNOW.men.slice();
  // 먼저 내 화면에 세운다 (서버가 느려도 바로 보이게). 전에 만든 내 눈사람은 녹는다
  snowSetList([...SNOW.men.filter((m) => m.id !== id), { id, name: me.name || "", c: s.c, r: s.r, v }]);
  const m = SNOW.men.find((o) => o.id === id);
  if (m) snowmanSparkle(m, (m.c + 0.5) * TILE - cam.x, (m.r + 1) * TILE - 30 - cam.y);
  playTone("gather");
  showToast(had ? "눈사람이 생겼어요! 전에 만든 눈사람은 녹았어요." : "눈사람이 생겼어요! 친구들도 볼 수 있어요.");
  if (!ONLINE() || !me.id) return;
  const res = await api({ action: "snow", class: CLASS, id: me.id, c: s.c, r: s.r, v });
  if (res && res.ok && Array.isArray(res.list)) { snowSetList(res.list); SNOW.fetchAt = performance.now(); }
  else if (res && res.error === "near") { // 그사이 친구가 바로 옆에 만들었다
    snowSetList(Array.isArray(res.list) ? res.list : prev);
    showToast("바로 옆에 친구 눈사람이 있어요. 다른 눈 더미에서 만들어요.");
  }
}
async function snowFetch() {
  if (!ONLINE() || SNOW.fetching) return;
  SNOW.fetching = true; SNOW.fetchAt = performance.now();
  try {
    const res = await apiGet({ action: "snow", class: CLASS });
    if (res && res.ok && Array.isArray(res.list)) snowSetList(res.list);
  } finally { SNOW.fetching = false; }
}
function drawSnowBall(cx, by, R) { // 바닥(by)에 놓인 눈 공
  ctx.fillStyle = "#FFFFFF"; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, by - R, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#CFE8F5"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, by - R, Math.max(1, R - 3), Math.PI * 0.2, Math.PI * 0.8); ctx.stroke(); // 아래쪽 그늘
}
function drawSnowWork() { // 뭉치는 중인 눈
  const s = SNOW.site;
  if (!s || !SNOW.n) return;
  const x = (s.c + 0.5) * TILE - cam.x, y = (s.r + 1) * TILE - cam.y - 3;
  if (x < -40 || x > canvas.width + 40 || y < -60 || y > canvas.height + 40) return;
  ctx.save();
  ctx.fillStyle = "rgba(60,40,20,0.14)";
  ctx.beginPath(); ctx.ellipse(x, y, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  const body = [0, 8, 12, 16][Math.min(SNOW.n, SNOW_STEPS)];
  drawSnowBall(x, y, body);
  if (SNOW.n > SNOW_STEPS) drawSnowBall(x, y - body * 2 + 4, [0, 6, 9, 11][SNOW.n - SNOW_STEPS]);
  ctx.restore();
}
function drawSnowmanName(m) { // 눈사람 발밑에 만든 사람 닉네임 (작게)
  if (!m.name) return;
  const x = (m.c + 0.5) * TILE - cam.x, y = (m.r + 1) * TILE - cam.y + 2;
  if (x < -60 || x > canvas.width + 60 || y < -20 || y > canvas.height + 30) return;
  ctx.save();
  ctx.font = "bold 13px 'Malgun Gothic', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.min(96, ctx.measureText(m.name).width + 12);
  ctx.fillStyle = "rgba(255,250,240,0.9)"; ctx.strokeStyle = "rgba(91,58,30,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, 18, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#5B3A1E"; ctx.fillText(galFitText(m.name, w - 8), x, y + 10);
  ctx.restore();
}
function updateSnowBtn() {
  if (XMAS && !GAL.on && performance.now() - SNOW.fetchAt > SNOW_REFRESH_MS) snowFetch(); // 친구 눈사람 (20초마다)
  const btn = $("snowBtn");
  let spot = null;
  if (snowCanUse()) {
    if (SNOW.site && SNOW.n) { if (Math.hypot(me.x - (SNOW.site.c + 0.5) * TILE, me.y - (SNOW.site.r + 0.5) * TILE) <= TILE * 2.2) spot = SNOW.site; }
    else spot = snowNearPile();
  }
  btn.classList.toggle("hidden", !spot);
  if (!spot) return;
  // 버튼은 그 눈 더미(뭉치는 눈) 바로 위에 뜬다
  btn.style.left = Math.max(90, Math.min(canvas.width - 90, (spot.c + 0.5) * TILE - cam.x)) + "px";
  btn.style.top = Math.max(140, (spot.r + 1) * TILE - 62 - cam.y) + "px";
}

// 천천히 내리는 눈 (동작 줄이기면 안 내린다)
let snowFlakes = null;
function drawSnowfall(dt) {
  if (!XMAS || REDUCED) return;
  if (!snowFlakes) {
    snowFlakes = [];
    for (let i = 0; i < 40; i++) {
      snowFlakes.push({ x: Math.random(), y: Math.random(), v: 14 + Math.random() * 14, p: Math.random() * 6.28, z: 2 + Math.random() * 1.6 });
    }
  }
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const f of snowFlakes) {
    f.y += (f.v * dt) / canvas.height;
    f.p += dt * 0.8;
    if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
    ctx.fillRect(f.x * canvas.width + Math.sin(f.p) * 8, f.y * canvas.height, f.z, f.z);
  }
}

/* ---------- 건물 스프라이트 (차양 달린 빵집 거리 가게) ----------
   모든 건물이 같은 가게 모양이고, 차양(천막) 색만 다르다. */
const bldgCache = {};
// 서버(시트) 소식을 받기 전에는 모든 건물을 "열림" 모습으로 보여 준다
// (앱에 적힌 기본값이 "닫힘"인 건물이 처음 1초쯤 회색 + "준비 중" 팻말로 보였다가 바뀌던 것을 막는다)
function facShownOpen(f) { return !!f.open || !firstStateDone; }
function buildingSprite(f) {
  if (!f.open && !firstStateDone) f = Object.assign({}, f, { open: true });
  const key = f.id + (f.open ? "_o" : "_c");
  if (bldgCache[key]) return bldgCache[key];
  const cv = document.createElement("canvas");
  cv.width = 56; cv.height = 52;
  const x = cv.getContext("2d");
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  // 닫힌 가게도 자기 차양 색을 유지하되, 반쯤 바랜 톤으로 (가게마다 구분되게)
  const blend = (h1, h2, t) => {
    const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const [r1, g1, b1] = p(h1), [r2, g2, b2] = p(h2);
    const q = (v) => Math.round(v).toString(16).padStart(2, "0");
    return "#" + q(r1 + (r2 - r1) * t) + q(g1 + (g2 - g1) * t) + q(b1 + (b2 - b1) * t);
  };
  const accent = f.open ? f.roof : blend(f.roof, "#B9AE9C", 0.45);
  const gray = (col) => (f.open ? col : "#CFC6B4");
  if (f.id === "photo") { museumSprite(x, box, f.open); bldgCache[key] = cv; return cv; }
  const wall = gray("#FBEFD7");
  const wallD = shadeHex(wall, 0.87);

  // 벽
  box(4, 8, 48, 40, wall);
  box(46, 10, 6, 38, wallD); // 오른쪽 그늘
  box(3, 8, 1, 40, OUTLINE); box(52, 8, 1, 40, OUTLINE);
  box(4, 7, 48, 1, OUTLINE); box(4, 47, 48, 1, OUTLINE);

  // 지붕 턱 (차양 위의 낮은 지붕선)
  box(6, 3, 44, 5, shadeHex(accent, 0.72));
  box(6, 3, 44, 1, shadeHex(accent, 1.0));
  box(5, 3, 1, 5, OUTLINE); box(50, 3, 1, 5, OUTLINE); box(6, 2, 44, 1, OUTLINE);

  // 차양 (줄무늬 천막 + 물결 끝, 벽보다 살짝 넓다)
  for (let i = 0, c = 1; i < 9; i++, c += 6) {
    const col = i % 2 === 0 ? accent : gray("#FFF9EC");
    box(c, 9, 6, 8, col);
    box(c + 1, 17, 4, 2, col); // 물결 끝
    box(c + 1, 19, 4, 1, OUTLINE);
    box(c, 17, 1, 1, OUTLINE); box(c + 5, 17, 1, 1, OUTLINE);
  }
  box(1, 9, 54, 1, shadeHex(accent, 1.18)); // 차양 윗면 하이라이트
  box(0, 9, 1, 8, OUTLINE); box(55, 9, 1, 8, OUTLINE); box(1, 8, 54, 1, OUTLINE);

  // 간판 (차양 아래에 걸린 나무판)
  box(8, 20, 40, 8, "#FFF9EC");
  box(7, 20, 1, 8, OUTLINE); box(48, 20, 1, 8, OUTLINE);
  box(8, 19, 40, 1, OUTLINE); box(8, 28, 40, 1, OUTLINE);

  // 진열창 2개: 선반 위에 빵이 놓여 있고 안은 따뜻한 불빛
  for (const wc of [8, 36]) {
    box(wc, 34, 12, 11, f.open ? "#FFE9B8" : "#CFCDC2");
    box(wc, 34, 12, 3, f.open ? "#FFF3D6" : "#DEDCD2");
    if (f.id === "dessert" && wc === 8) { // 디저트 전시관 왼쪽 창: 딸기 케이크
      box(wc + 3, 37, 6, 4, gray("#FFF6EC")); box(wc + 3, 37, 6, 1, gray("#F7A8C4")); box(wc + 3, 39, 6, 1, gray("#F7A8C4"));
      box(wc + 5, 36, 2, 1, gray("#E8534C"));
    } else if (f.id === "studio" && wc === 8) { // 소보로 공방 왼쪽 창: 생크림 케이크
      box(wc + 3, 38, 6, 4, gray("#FFF6EC")); box(wc + 3, 37, 6, 1, gray("#FFFFFF")); box(wc + 4, 36, 1, 1, gray("#E8534C")); box(wc + 7, 36, 1, 1, gray("#6B7FD6"));
    } else if (f.id === "studio") { // 오른쪽 창: 오븐 불빛
      box(wc + 2, 36, 8, 7, gray("#8F949C")); box(wc + 3, 38, 6, 4, f.open ? "#FFB36B" : "#B9AE9C"); box(wc + 3, 37, 6, 1, gray("#5B5E66"));
    } else if (f.id === "dessert") { // 오른쪽 창: 알록달록 마카롱 세 개
      box(wc + 1, 38, 3, 3, gray("#F7A8C4")); box(wc + 5, 38, 3, 3, gray("#9FDCC2")); box(wc + 9, 38, 2, 3, gray("#FFD66B"));
      box(wc + 1, 39, 3, 1, gray("#FFF6EC")); box(wc + 5, 39, 3, 1, gray("#FFF6EC")); box(wc + 9, 39, 2, 1, gray("#FFF6EC"));
    } else {
      box(wc + 2, 38, 3, 3, gray("#D9A05F")); box(wc + 7, 38, 3, 3, gray("#C98A6B")); // 빵 두 개
    }
    box(wc + 1, 41, 10, 1, gray("#C98A6B")); // 선반
    box(wc - 1, 33, 14, 1, OUTLINE); box(wc - 1, 45, 14, 1, OUTLINE);
    box(wc - 1, 34, 1, 11, OUTLINE); box(wc + 12, 34, 1, 11, OUTLINE);
  }

  // 문 (아치)
  box(24, 36, 8, 11, "#8A5A33");
  box(25, 34, 6, 2, "#8A5A33");
  box(23, 36, 1, 11, OUTLINE); box(32, 36, 1, 11, OUTLINE);
  box(24, 34, 1, 2, OUTLINE); box(31, 34, 1, 2, OUTLINE); box(25, 33, 6, 1, OUTLINE);
  box(26, 36, 1, 10, shadeHex("#8A5A33", 1.25));
  box(30, 41, 1, 1, "#F6C244");

  bldgCache[key] = cv;
  return cv;
}

// 마을 미술관: 하얀 돌 벽, 삼각 지붕(박공), 기둥 4개, 지붕 가운데 작은 금색 액자, 문 옆 작은 그림 2점
function museumSprite(x, box, open) {
  const g = (col) => (open ? col : "#CFC6B4");
  const stone = g("#F4EEE4"), stoneD = g("#DCD2C2"), stoneL = g("#FFFBF4"), gold = g("#E0B24A"), roofC = g("#B7A4D9");
  // 벽
  box(4, 18, 48, 30, stone);
  box(46, 18, 6, 30, stoneD);
  box(3, 18, 1, 30, OUTLINE); box(52, 18, 1, 30, OUTLINE); box(4, 47, 48, 1, OUTLINE);
  // 삼각 지붕 (박공)
  for (let i = 0; i < 9; i++) {
    const half = 3 + i * 3;
    box(28 - half, 1 + i, half * 2, 1, i === 0 ? roofC : stone);
    box(28 - half - 1, 1 + i, 1, 1, OUTLINE); box(28 + half, 1 + i, 1, 1, OUTLINE);
  }
  box(25, 0, 6, 1, OUTLINE);
  for (let i = 1; i < 9; i++) { const half = 3 + i * 3; box(28 - half, 1 + i, 2, 1, roofC); box(28 + half - 2, 1 + i, 2, 1, roofC); } // 지붕 테두리
  box(24, 4, 8, 5, gold); box(25, 5, 6, 3, g("#9FDCC2")); box(26, 6, 2, 2, g("#F7A8C4")); // 지붕 가운데 금색 액자
  box(23, 4, 1, 5, OUTLINE); box(32, 4, 1, 5, OUTLINE); box(24, 3, 8, 1, OUTLINE); box(24, 9, 8, 1, OUTLINE);
  // 지붕 아래 띠 (작은 장식 이빨)
  box(1, 10, 54, 6, stoneL); box(1, 15, 54, 2, stoneD);
  for (let c = 3; c < 54; c += 4) box(c, 16, 2, 2, stoneD);
  box(0, 10, 1, 7, OUTLINE); box(55, 10, 1, 7, OUTLINE); box(1, 10, 54, 1, OUTLINE); box(1, 18, 54, 1, OUTLINE);
  // 간판 (글씨는 drawBuilding이 이 자리에 쓴다)
  box(8, 20, 40, 8, g("#FFF9EC"));
  box(7, 20, 1, 8, OUTLINE); box(48, 20, 1, 8, OUTLINE); box(8, 19, 40, 1, OUTLINE); box(8, 28, 40, 1, OUTLINE);
  // 기둥 4개
  for (const cx of [5, 16, 36, 47]) {
    box(cx, 31, 4, 1, stoneD); box(cx - 1, 30, 6, 1, stoneL);          // 기둥머리
    box(cx, 32, 4, 13, stoneL); box(cx + 3, 32, 1, 13, stoneD);         // 기둥
    box(cx - 1, 45, 6, 2, stoneD);                                       // 받침
    box(cx - 1, 29, 6, 1, OUTLINE); box(cx - 2, 30, 1, 17, OUTLINE); box(cx + 5, 30, 1, 17, OUTLINE);
  }
  // 문 옆 작은 그림 2점 (금색 틀)
  for (const [wc, a, b] of [[10, "#7EC8F2", "#F6C244"], [40, "#F7A8C4", "#9FDCC2"]]) {
    box(wc, 33, 6, 7, gold); box(wc + 1, 34, 4, 5, g(a)); box(wc + 2, 36, 2, 3, g(b));
    box(wc - 1, 33, 1, 7, OUTLINE); box(wc + 6, 33, 1, 7, OUTLINE); box(wc, 32, 6, 1, OUTLINE); box(wc, 40, 6, 1, OUTLINE);
  }
  // 문 (아치) + 돌계단
  box(24, 36, 8, 11, "#8A5A33");
  box(25, 34, 6, 2, "#8A5A33");
  box(23, 36, 1, 11, OUTLINE); box(32, 36, 1, 11, OUTLINE);
  box(24, 34, 1, 2, OUTLINE); box(31, 34, 1, 2, OUTLINE); box(25, 33, 6, 1, OUTLINE);
  box(26, 36, 1, 10, shadeHex("#8A5A33", 1.25));
  box(30, 41, 1, 1, "#F6C244");
  box(21, 47, 14, 2, stoneD); box(20, 49, 16, 2, stone);
  box(20, 49, 16, 1, OUTLINE); box(19, 49, 1, 3, OUTLINE); box(36, 49, 1, 3, OUTLINE); box(19, 51, 18, 1, OUTLINE);
}

/* ============================================================
   화면 요소
   ============================================================ */
const $ = (id) => document.getElementById(id);
const entryEl = $("entry"), villageEl = $("village");
const canvas = $("game");
let ctx = canvas.getContext("2d"); // 미술관 안에서는 잠깐 미술관 그림판으로 바꿔 그린다

/* ---------- 내 정보 ---------- */
const me = {
  id: "", name: "", bread: "bun", colorIdx: 0, prop: null,
  x: 24.5 * TILE, y: 17.5 * TILE,
  path: [], moving: false,
  items: new Set(), // 모은 재료
  fish: new Set(),  // 낚은 물고기 (재료 도감과 따로)
  gifts: new Set(), // 선생님께 받은 선물 소품 (한 번 받으면 계속)
  bag: {},          // 가방: 지금 가진 재료 개수 (도감과 따로)
  breads: new Set(),// 빵 도감: 처음 구운 빵
  stamp: false,     // 세 도감을 다 채운 도장
  shelf: [],        // 내 빵 선반 (최근 24개)
};

/* ---------- 친구(가짜 접속자) ---------- */
const friends = [
  { name: "크림이", bread: "bun",       colorIdx: 1, prop: "ribbon", x: 21.5 * TILE, y: 18.5 * TILE, path: [], wanderAt: 0, homeC: 21, homeR: 18 },
  { name: "소라빵", bread: "croissant", colorIdx: 3, prop: null,     x: 27.5 * TILE, y: 18.5 * TILE, path: [], wanderAt: 0, homeC: 27, homeR: 18 },
];

/* ---------- 마을 설정(시트에서 바꿀 수 있는 값) ---------- */
const VILLAGE_CFG = {
  missionName: "반죽 촌장",
  missionLines: ["{닉네임}님, 반가워요!", "오늘 소보로 빵집이 문을 열었어요.", "손님을 받아 볼래요?"],
  missionDest: "cafe",
  gatherOpen: true,    // 쉬는 시간 여부 (시트의 쉬는시간/쉬는시간표로 정해짐)
  restMin: 20,         // 한 사람이 같은 나무에서 다시 딸 수 있을 때까지(분)
  soundDefault: true,  // 효과음 기본값 (시트의 소리기본)
};
// 지난번에 받은 "소리기본"을 기억해 두었다가 처음부터 쓴다 (서버 소식이 오기 전에도 스피커 그림·소리가 시트와 같게)
const SOUND_DEF_KEY = "happybread_sounddef_" + CLASS;
VILLAGE_CFG.soundDefault = false; // 서버 소식이 오기 전에는 조용히 (처음 쓰는 기기도)
try { const d = localStorage.getItem(SOUND_DEF_KEY); if (d === "O" || d === "X") VILLAGE_CFG.soundDefault = d === "O"; } catch (e) { /* 무시 */ }
let birthdays = [];   // 오늘 생일인 친구 닉네임

/* ---------- 사무소 캐릭터 (반죽 촌장) ---------- */
const NPCS = [
  { id: "mission", name: VILLAGE_CFG.missionName, bread: "loaf", colorIdx: 4, clothes: "#8C8CA0", prop: "chefhat", x: 21.5 * TILE, y: 13.6 * TILE, moving: false }, // 촌장은 회색 옷
];
const CHIEF_ON = true; // 촌장 보이기 (false면 파티 사회 볼 때만 나온다)
function chiefShown() { return CHIEF_ON || !!NPCS[0].hosting; }
function activeNpcs() { return GAL.on || !chiefShown() ? [] : NPCS; }

/* ============================================================
   입장 화면
   ============================================================ */
let previewSelected = { bread: "bun", colorIdx: 0 };

function drawMini(cv, breadId, colorHex, propId) {
  const x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, cv.width, cv.height);
  drawBread(x, breadId, colorHex, propId, 0, 0, cv.width);
}

function setupEntry() {
  const bp = $("breadPicker"), cp = $("colorPicker");

  BREADS.filter((b) => !b.hidden).forEach((b) => {
    const btn = document.createElement("button");
    btn.className = "pick-btn";
    btn.title = b.name;
    const mini = document.createElement("canvas");
    mini.width = 40; mini.height = 40;
    btn.appendChild(mini);
    btn.dataset.bread = b.id;
    btn.addEventListener("click", () => {
      previewSelected.bread = b.id;
      refreshEntry();
    });
    bp.appendChild(btn);
  });

  COLORS.forEach((c, i) => {
    const btn = document.createElement("button");
    btn.className = "pick-btn";
    btn.title = c.name;
    btn.appendChild(mkIcon(macaronIcon(c.hex))); // 마카롱 모양 버튼
    btn.dataset.idx = i;
    btn.addEventListener("click", () => {
      previewSelected.colorIdx = i;
      refreshEntry();
    });
    cp.appendChild(btn);
  });

  // 닉네임 칸은 항상 빈칸으로 시작한다.
  // 이 기기에 저장된 정보는 입장 후 소품·재료를 이어 쓰는 데만 쓴다.
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (saved) {
      previewSelected.bread = saved.bread || "bun";
      previewSelected.colorIdx = saved.colorIdx ?? 0;
      me.prop = keepProp(saved.prop);
      me.bagProp = gearOk(saved.bagProp, "bag");
      me.shoeProp = gearOk(saved.shoeProp, "shoe");
      moveCapeToShoulder();
      me.items = migrateItems(new Set(saved.items || []));
      me.fish = parseFish((saved.fish || []).join(","));
      me.gifts = parseGifts((saved.gifts || []).join(","));
    }
  } catch (e) { /* 무시 */ }

  refreshEntry();
  $("enterBtn").addEventListener("click", enterVillage);
  $("nickname").addEventListener("keydown", (e) => { if (e.key === "Enter" && !$("enterBtn").disabled) enterVillage(); });
  $("pin").addEventListener("keydown", (e) => { if (e.key === "Enter" && !$("enterBtn").disabled) enterVillage(); });
  $("nickname").addEventListener("input", updateEnterEnabled);
  $("pin").addEventListener("input", () => {
    $("pin").value = $("pin").value.replace(/[^0-9]/g, "").slice(0, 4); // 숫자만
    updateEnterEnabled();
  });
  $("newCharBtn").addEventListener("click", () => {
    setEntryMode("new");
    $("pin").value = "";
    $("nameHint").textContent = "";
    refreshEntry();
  });
  $("backBtn").addEventListener("click", () => {
    $("pin").value = "";
    if (entryMode === "look") { // 모습 바꾸기 중이었으면 그대로 마을로 돌아간다
      setEntryMode(ONLINE() ? "login" : "new");
      entryEl.classList.add("hidden");
      villageEl.classList.remove("hidden");
      resize();
    } else {
      setEntryMode("login"); // 처음이에요 → 들어가기 화면으로
    }
  });

  // 입장은 매번 이 화면부터 (자동 입장 없음)
  if (ONLINE()) setEntryMode("login");
  else { // 서버 없는 혼자 보기 모드: 빵·색을 바로 고르고 들어간다
    setEntryMode("new");
    $("pinArea").classList.add("hidden");
    $("newCharBtn").classList.add("hidden");
  }

  // 주소 뒤에 &id=... 가 있으면 그 캐릭터로 바로 들어온다 (선생님용 비상 방법)
  const urlId = new URLSearchParams(location.search).get("id");
  if (ONLINE() && urlId) idLogin(urlId);
}

/* ---------- 입장 화면 모드: login(들어가기) / new(처음이에요) / look(모습 바꾸기) ---------- */
let entryMode = "login";

function setEntryMode(m) {
  entryMode = m;
  const isNew = m === "new" || m === "look";
  $("newOnly").classList.toggle("hidden", !isNew);
  $("pinArea").classList.toggle("hidden", m === "look" || !ONLINE());
  $("pinGuide").classList.toggle("hidden", m !== "new");
  $("nickname").disabled = (m === "look");
  $("newCharBtn").classList.toggle("hidden", m !== "login");
  $("backBtn").classList.toggle("hidden", m === "login" || !ONLINE());
  $("nameHint").textContent = m === "look" ? "빵과 색만 바꿀 수 있어요." : "";
  updateEnterEnabled();
}

function updateEnterEnabled() {
  const name = $("nickname").value.replace(/\s/g, "");
  const pin = $("pin").value;
  let ok = name.length >= 2;
  if (ONLINE()) {
    if (entryMode === "new") ok = ok && pin.length === 4;                       // 새로 만들 땐 숫자 4개
    else if (entryMode === "login") ok = ok && (pin.length === 0 || pin.length === 4); // 비밀번호 없는 캐릭터는 빈칸으로
  }
  $("enterBtn").disabled = !ok;
}

/* ---------- ID로 바로 들어오기 (&id=시트의ID) ----------
   훈련생이 다른 PC에 앉았을 때 선생님이 주소를 만들어 준다.
   한 번 들어오면 이 기기에 기억돼서 다음부터는 주소 없이 들어온다. */
async function idLogin(id) {
  $("nameHint").textContent = "캐릭터를 연결하는 중…";
  const res = await api({ action: "join", class: CLASS, id: id });
  if (!res || !res.ok || !res.name) {
    $("nameHint").textContent = "연결할 캐릭터를 찾지 못했어요. 이름으로 들어와 주세요.";
    return;
  }
  me.id = id;
  me.name = String(res.name);
  me.bread = res.bread || "bun";
  me.colorIdx = Math.max(0, Math.min(5, Number(res.color) || 0));
  me.prop = keepProp(res.prop);
  applyServerGear(res);
  me.items = migrateItems(new Set(String(res.items || "").split(",").filter(Boolean)));
  applyServerFish(res);
  applyServerGifts(res);
  applyServerBagBread(res);
  previewSelected.bread = me.bread;
  previewSelected.colorIdx = me.colorIdx;
  $("nickname").value = me.name;
  const sp = randomSpawnInPlaza();
  me.x = sp.x;
  me.y = sp.y;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      id: me.id, name: me.name, bread: me.bread, colorIdx: me.colorIdx, prop: me.prop, items: [...me.items], fish: [...me.fish], gifts: [...me.gifts],
      bag: { ...me.bag }, breadDex: encodeBread(), bagProp: me.bagProp, shoeProp: me.shoeProp,
    }));
  } catch (e) { /* 무시 */ }
  // 주소에서 id를 지워 둔다 (즐겨찾기해도 깨끗하게)
  try { history.replaceState(null, "", location.pathname + (RAW_CLASS ? "?class=" + RAW_CLASS : "")); } catch (e) { /* 무시 */ }
  friends.length = 0;
  startSync();
  sendMyPos(true);
  showVillageScreen(`${me.name}님, 어서 와요!`);
}

/* ---------- 소품함 아래 버튼: 내 모습 바꾸기 ---------- */
$("changeLookBtn").addEventListener("click", () => {
  closeModals();
  villageEl.classList.add("hidden");
  entryEl.classList.remove("hidden");
  $("nickname").value = me.name;
  previewSelected.bread = me.bread;
  previewSelected.colorIdx = me.colorIdx;
  setEntryMode("look"); // 닉네임은 잠그고 빵·색만 고른다
  refreshEntry();
});

function refreshEntry() {
  const colorHex = COLORS[previewSelected.colorIdx].hex;
  document.querySelectorAll("#breadPicker .pick-btn").forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.bread === previewSelected.bread);
    drawMini(btn.querySelector("canvas"), btn.dataset.bread, colorHex, null);
  });
  document.querySelectorAll("#colorPicker .pick-btn").forEach((btn) => {
    btn.classList.toggle("selected", Number(btn.dataset.idx) === previewSelected.colorIdx);
  });
  drawMini($("previewCanvas"), previewSelected.bread, colorHex, null); // 미리보기에는 소품을 보여주지 않는다
}

// 시작 위치: 광장 바닥 안의 걸을 수 있는 칸 중 아무 데나
// - 이미 누가 서 있는 칸은 피하고, 사무소 문 바로 앞은 비워 둔다
function randomSpawnInPlaza() {
  const plaza = FACILITIES.find((f) => f.id === "plaza");
  const cands = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (ground[r][c] !== 2 || blocked[r][c]) continue; // 광장 바닥만
      if (Math.abs(c - plaza.doorC) <= 1 && r <= plaza.doorR + 3) continue; // 사무소 문 앞 통로
      cands.push([c, r]);
    }
  }
  const taken = new Set();
  for (const ch of [...friends, ...NPCS]) {
    taken.add(Math.floor(ch.x / TILE) + "," + Math.floor(ch.y / TILE));
  }
  const free = cands.filter(([c, r]) => !taken.has(c + "," + r));
  const pool = free.length ? free : cands;
  const [c, r] = pool[Math.floor(Math.random() * pool.length)];
  return { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE };
}

async function enterVillage() {
  const raw = $("nickname").value.replace(/\s/g, "");
  const cleaned = raw.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9]/g, "");
  if (cleaned.length < 2 || cleaned.length > 8) {
    $("nameHint").textContent = "이름은 2~8자로 써 주세요. (한글, 영어, 숫자)";
    $("nickname").focus();
    return;
  }
  me.name = cleaned;
  if (entryMode !== "login") {
    me.bread = previewSelected.bread;
    me.colorIdx = previewSelected.colorIdx;
  }
  const pin = $("pin").value;

  // 광장 안에서 무작위로 흩어져 시작한다 (모습만 바꿀 때는 서 있던 자리 그대로)
  if (entryMode !== "look") {
    const sp = randomSpawnInPlaza();
    me.x = sp.x;
    me.y = sp.y;
  }

  if (ONLINE()) {
    $("enterBtn").disabled = true;
    $("nameHint").textContent = "마을에 들어가는 중…";
    let res;
    if (entryMode === "login") {
      // 닉네임 + 마을 비밀번호로 들어가기 (확인은 서버에서만)
      res = await api({ action: "login", class: CLASS, name: me.name, pin: pin,
                        x: Math.round(me.x), y: Math.round(me.y) });
      // 시트가 비밀숫자 앞자리 0을 지워 저장한 경우(0805 → 805) 한 번 더 확인
      if (res && res.error === "wrong_pin" && /^0+\d/.test(pin)) {
        const res2 = await api({ action: "login", class: CLASS, name: me.name, pin: pin.replace(/^0+/, ""),
                                 x: Math.round(me.x), y: Math.round(me.y) });
        if (res2 && res2.ok) res = res2;
      }
    } else {
      // 처음이에요(새 캐릭터) 또는 내 모습 바꾸기
      res = await api({
        action: "join", class: CLASS, id: entryMode === "look" ? me.id : "",
        name: me.name, bread: me.bread, color: me.colorIdx, prop: me.prop || "", pin: pin,
        x: Math.round(me.x), y: Math.round(me.y),
      });
    }
    updateEnterEnabled();
    if (!res || !res.ok) {
      const msgs = {
        no_name: "그런 친구가 없어요. 닉네임을 다시 확인해요",
        wrong_pin: "닉네임이나 마을 비밀번호가 달라요. 다시 해 봐요",
        duplicate: "이미 있는 이름이에요. 다른 이름을 써 주세요",
      };
      $("nameHint").textContent = (res && msgs[res.error]) || "마을과 연결이 안 돼요. 잠시 뒤 다시 눌러 주세요";
      return;
    }
    me.id = res.id;
    if (entryMode === "login") {
      // 시트에 저장된 내 모습 그대로
      me.bread = res.bread || "bun";
      me.colorIdx = Math.max(0, Math.min(5, Number(res.color) || 0));
      me.prop = keepProp(res.prop);
      applyServerGear(res);
      me.items = migrateItems(new Set(String(res.items || "").split(",").filter(Boolean)));
      applyServerFish(res);
      applyServerGifts(res);
      previewSelected.bread = me.bread;
      previewSelected.colorIdx = me.colorIdx;
    } else if (res.items) {
      migrateItems(new Set(String(res.items).split(",").filter(Boolean))).forEach((it) => me.items.add(it));
    }
    if (entryMode !== "look") applyServerBagBread(res); // 가방·빵 도감·선반 (모습 바꾸기 때는 그대로)
    friends.length = 0;   // 가짜 친구 대신 진짜 친구들을 보여 준다
    startSync();
  }

  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      id: me.id, name: me.name, bread: me.bread, colorIdx: me.colorIdx, prop: me.prop,
      items: [...me.items], fish: [...me.fish], gifts: [...me.gifts],
      bag: { ...me.bag }, breadDex: encodeBread(), bagProp: me.bagProp, shoeProp: me.shoeProp,
    }));
  } catch (e) { /* 무시 */ }

  const wasLook = entryMode === "look";
  $("pin").value = "";
  setEntryMode(ONLINE() ? "login" : "new"); // 다음에 입장 화면이 열리면 처음 화면부터
  showVillageScreen(wasLook ? "새 모습으로 바꿨어요!" : `${me.name}님, 어서 와요!`);
  if (ONLINE() && me.id) sendMyPos(true); // 바뀐 모습을 친구 화면에도 바로
}

// 왼쪽 위 공지 말풍선: 5초 보이고 천천히 사라진다 (글이 바뀌면 다시 보인다)
let noticeTimer = 0;
function showNotice() {
  const n = $("notice");
  n.classList.remove("fade");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => n.classList.add("fade"), 5000);
}

function showVillageScreen(msg) {
  updateSoundBtn(); // 스피커 그림을 지금 소리 상태에 맞춘다
  entryEl.classList.add("hidden");
  villageEl.classList.remove("hidden");
  resize();
  showNotice(); // 환영 말풍선은 5초만 보이고 천천히 사라진다
  showToast(msg); // 들어오면 인사 하나만 잠깐 뜬다
  // 안내 문구는 몇 초 뒤에 사라진다 (간판을 가리지 않게)
  setTimeout(() => {
    const tip = document.querySelector(".help-tip");
    if (tip) tip.classList.add("fade-out");
  }, 6000);
}

/* ============================================================
   서버와 주고받기 (2단계)
   - 읽기: GET ?action=state (2.5초마다 한 번, 마을 전체 상태)
   - 쓰기: POST text/plain (CORS 사전 요청이 생기지 않게)
   - 서버가 느려도 나는 계속 움직일 수 있다
   ============================================================ */
async function api(data) {
  try {
    const r = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data),
    });
    return await r.json();
  } catch (e) { return null; }
}

async function apiGet(params) {
  try {
    const r = await fetch(API_URL + "?" + new URLSearchParams(params));
    return await r.json();
  } catch (e) { return null; }
}

let lastStateOk = 0;
let firstStateDone = false;
let lastSentX = -9999, lastSentY = -9999, lastSentAt = 0, lastSentDir = "";
let syncStarted = false;

function startSync() {
  if (syncStarted) return;
  syncStarted = true;
  pollState();
  setInterval(pollState, 2500);  // 마을 전체 상태 받기
  setInterval(sendMyPos, 600);   // 내 위치 보내기(움직였을 때만, 2초에 한 번)
}

async function pollState() {
  const st = await apiGet({ action: "state", class: CLASS });
  const conn = $("connStatus");
  if (!st || !st.ok) {
    // 응답이 늦으면 작게 알려 주고, 혼자서는 계속 움직인다
    if (performance.now() - lastStateOk > 6000) conn.classList.remove("hidden");
    return;
  }
  lastStateOk = performance.now();
  conn.classList.add("hidden");

  // 1) 친구들: 받은 위치까지 부드럽게 걸어간다 (보간)
  const seen = new Set();
  for (const p of st.players || []) {
    if (!p || p.id === me.id) continue;
    if ((p.sc || "") !== (GAL.on ? HALL().sc : "")) continue; // 마을·미술관·디저트 전시관 친구는 같은 곳에 있을 때만 보인다
    if (GAL.on && GAL.kind === "music" && Number(p.y) < MUS_FLOOR * TILE) continue; // 음악당: 객석 친구는 보이고, 무대 위 친구는 안 보인다 (무대는 각자 자기 공연)
    seen.add(p.id);
    let fr = friends.find((f) => f.id === p.id);
    const musTop = GAL.on && GAL.kind === "music" ? (MUS_WALK_TOP + 0.5) * TILE : -Infinity; // 음악당: 무대 앞 조명 줄 위에는 서지 않는다 → 가장 가까운 객석 바닥에
    const py = Math.max(musTop, Number(p.y));
    if (!fr) {
      fr = { id: p.id, remote: true, x: p.x, y: py, path: [], wanderAt: Infinity };
      friends.push(fr);
    }
    fr.name = p.name || "친구";
    fr.bread = p.bread || "bun";
    fr.colorIdx = Math.max(0, Math.min(5, Number(p.color) || 0));
    fr.prop = keepProp(p.prop);
    fr.bagProp = gearOk(p.bagp, "bag");   // 어깨 (백팩·크로스백)
    fr.shoeProp = gearOk(p.shoe, "shoe"); // 발 (신발)
    fr.tx = p.x; fr.ty = py;
    fr.faceTo = ["up", "down", "left", "right"].includes(p.dir) ? p.dir : ""; // 친구가 바라보는 방향 (옛 서버면 빈칸)
    // 친구 낚시: 낚싯대·찌, 새로 낚은 것 (처음 본 기록은 띄우지 않는다. 늦게 받아도 표시가 바뀌었으면 띄운다)
    fr.rod = Number(p.rod) === 1;
    fr.boat = Number(p.boat) === 1; // 배를 타는 중
    const caught = String(p.caught || "");
    if (fr.caught === undefined) fr.caught = caught;
    else if (caught && caught !== fr.caught) {
      fr.caught = caught;
      const sp = caughtSprite(caught);
      if (sp) fr.catchShow = { sprite: sp, t0: performance.now() };
    }
  }
  for (let i = friends.length - 1; i >= 0; i--) {
    if (friends[i].remote && !seen.has(friends[i].id)) friends.splice(i, 1);
  }

  // 2) 마을 설정(사무소 캐릭터, 미션, 쉬는 시간, 소리)과 생일
  if (st.village) {
    const v = st.village;
    if (v.missionName) { VILLAGE_CFG.missionName = v.missionName; NPCS[0].name = v.missionName; }
    if (Array.isArray(v.missionLines)) {
      const lines = v.missionLines.map((s) => String(s || "").trim()).filter(Boolean);
      if (lines.length) VILLAGE_CFG.missionLines = lines;
    }
    if (v.missionDest) VILLAGE_CFG.missionDest = String(v.missionDest).trim();
    const wasBreak = VILLAGE_CFG.gatherOpen;
    VILLAGE_CFG.gatherOpen = v.gatherOpen !== false;
    VILLAGE_CFG.soundDefault = v.soundDefault !== false;
    try { localStorage.setItem(SOUND_DEF_KEY, VILLAGE_CFG.soundDefault ? "O" : "X"); } catch (e) { /* 무시 */ }
    if (Number(v.restMin) > 0) VILLAGE_CFG.restMin = Number(v.restMin);
    if (firstStateDone && !wasBreak && VILLAGE_CFG.gatherOpen) showToast("쉬는 시간이에요! ☕");
    updateSoundBtn();
    applyOpenProps(v.openProps); // 시트의 소품 설정대로 소품 열기
    applyGiftOffer(v.gift);      // 시트의 "선물소품" (비우면 새로 받을 수 없음. 받은 것은 그대로)
    applyChristmas(v.christmas === true); // 시트의 "크리스마스" O/X
  }
  birthdays = st.birthdays || [];
  // 우리 반 바구니 (옛 서버라 basket이 아예 없으면 숨김)
  applyBasket(st.basket === undefined ? null : st.basket);

  // 3) 시설: 이름, 할 일, 링크, 열림을 시트 내용으로 바꾼다
  for (const sf of st.facilities || []) {
    const f = FACILITIES.find((x) => x.id === sf.id);
    if (!f) continue;
    const wasOpen = f.open;
    if (sf.name) f.name = sf.name;
    if (sf.task) f.task = sf.task;
    f.link = sf.link || "";
    f.open = !!sf.open;
    if (firstStateDone && f.open && !wasOpen) showToast(`${josaOf(f.name, "이", "가")} 새로 열렸어요!`);
  }

  // 4) 공지: 시트 내용을 그대로 보여 준다. 공지가 바뀌면 다시 5초 보여 준다
  if (st.notice && $("noticeText").textContent !== st.notice) {
    $("noticeText").textContent = st.notice;
    if (firstStateDone) showNotice();
  }

  // 5) 미술관 안인데 선생님이 작품 시트를 고쳤으면 작품 목록을 다시 받는다
  if (GAL.on && GAL.kind === "music") {
    if (MUS.songs && st.musVer !== undefined && String(st.musVer) !== MUS.ver) musFetch(); // 선생님이 노래 탭을 고쳤다
  } else {
    const hallVer = GAL.kind === "dessert" ? st.desVer : st.artVer;
    if (GAL.on && GAL.works && hallVer !== undefined && String(hallVer) !== GAL.ver) galFetchWorks();
  }

  const firstNow = !firstStateDone;
  firstStateDone = true;
  if (firstNow && facWait) facWaitDone();
}

function sendMyPos(force) {
  if (!ONLINE() || !me.id) return;
  // 마을 화면이 안 보이면(다른 탭·다른 앱·첫 화면) 보내지 않는다 → 친구 화면에서 사라진 채로
  if (document.hidden || villageEl.classList.contains("hidden") || leavingVillage) return;
  if (!$("bake").classList.contains("hidden")) return; // 제빵소 안(굽기 창)에 있는 동안은 친구 화면에서 문 앞에 서 있지 않게 (음악당처럼)
  const now = performance.now();
  const moved = Math.hypot(me.x - lastSentX, me.y - lastSentY) > 4 || (me.dir || "down") !== lastSentDir; // 제자리에서 돌아서기만 해도 알린다
  // 움직였으면 2초에 한 번, 가만히 있어도 40초에 한 번 "여기 있어요" (서버는 1분 30초 동안 기억한다)
  if (!force && (moved ? now - lastSentAt < 2000 : now - lastSentAt < HERE_MS)) return;
  lastSentAt = now; lastSentX = me.x; lastSentY = me.y; lastSentDir = me.dir || "down";
  api({
    action: "move", class: CLASS, id: me.id, name: me.name,
    bread: me.bread, color: me.colorIdx, prop: me.prop || "", bagp: me.bagProp || "", shoe: me.shoeProp || "",
    x: Math.round(me.x), y: Math.round(me.y),
    rod: me.fishing ? 1 : 0, caught: myCaught, // 친구 화면에 낚싯대·찌, 낚은 것 그림
    sc: GAL.on ? HALL().sc : "", // 어느 공간: "" 마을, "gal" 미술관, "des" 디저트 전시관, "mus" 음악당
    boat: me.boat ? 1 : 0,       // 배를 타는 중이면 1 (친구 화면에 배와 함께 보인다)
    dir: me.dir || "down",   // 바라보는 방향 (친구 화면에서 멈춰 있을 때 같은 쪽을 보게)
  });
}
// 마지막으로 낚은 것 "f:물고기id:표시" 또는 "i:재료id:표시". 표시가 바뀌면 친구 화면에 그림이 한 번 뜬다
let myCaught = "";

/* ---------- 나가요: 친구 화면에서 바로 사라지기 ----------
   - 창·탭을 닫거나, 새로고침하거나, 다른 탭·다른 앱으로 가면 "나가요"를 한 번 보낸다 (서버가 내 위치를 지움)
   - 다시 마을 화면으로 돌아오면 바로 위치를 보내서 다시 보인다
   - 신호가 못 가도(와이파이 끊김 등) 1분 30초 뒤에는 서버가 저절로 지운다 */
const HERE_MS = 40000;
let leavingVillage = false; // [나가기]를 눌러 첫 화면으로 가는 중
function inBakery() { return !$("bake").classList.contains("hidden") || !$("work").classList.contains("hidden"); } // 빵집·공방 안에 있으면 마을에 안 보인다
function sendLeave() {
  if (!ONLINE() || !me.id) return;
  const body = JSON.stringify({ action: "leave", class: CLASS, id: me.id });
  let sent = false;
  try { sent = navigator.sendBeacon && navigator.sendBeacon(API_URL, new Blob([body], { type: "text/plain;charset=utf-8" })); } catch (e) { /* 무시 */ }
  if (!sent) {
    try { fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body, keepalive: true }); } catch (e) { /* 무시 */ }
  }
  lastSentAt = 0; lastSentX = -9999; lastSentY = -9999; // 돌아오면 바로 다시 보내게
}
window.addEventListener("pagehide", sendLeave);
// [나가기] → 한 번 묻고 → "나가요" 보내고 처음 화면으로 (주소의 &id=도 빼서 다음 친구가 새로 들어오게)
setBtnIcon($("leaveBtn"), "door", "나가기");
$("leaveBtn").addEventListener("click", () => { closeModals(); $("leaveAsk").classList.remove("hidden"); });
$("leaveNo").addEventListener("click", () => $("leaveAsk").classList.add("hidden"));
$("leaveYes").addEventListener("click", () => {
  leavingVillage = true;
  sendLeave();
  const u = new URL(location.href);
  u.searchParams.delete("id");
  location.replace(u.toString());
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) sendLeave();
  else sendMyPos(true); // 돌아왔어요
});

/* ============================================================
   길찾기 (BFS)
   ============================================================ */
function findPath(c0, r0, c1, r1) {
  if (c0 === c1 && r0 === r1) return [];
  const prev = new Map();
  const PW = GAL.on ? GAL.cols : COLS; // 미술관은 마을보다 가로가 길 수 있다
  const key = (c, r) => r * PW + c;
  const q = [[c0, r0]];
  const seen = new Set([key(c0, r0)]);
  let best = null, bestDist = Infinity;

  while (q.length) {
    const [c, r] = q.shift();
    const d = Math.abs(c - c1) + Math.abs(r - r1);
    if (d < bestDist) { bestDist = d; best = [c, r]; }
    if (c === c1 && r === r1) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (isBlocked(nc, nr) || seen.has(key(nc, nr))) continue;
      seen.add(key(nc, nr));
      prev.set(key(nc, nr), key(c, r));
      q.push([nc, nr]);
    }
  }
  if (!best) return [];
  // 목적지(또는 갈 수 있는 가장 가까운 곳)까지 길 되짚기
  const path = [];
  let k = key(best[0], best[1]);
  while (k !== key(c0, r0)) {
    path.push([k % PW, Math.floor(k / PW)]);
    k = prev.get(k);
    if (k === undefined) return [];
  }
  path.reverse();
  return path;
}

/* ============================================================
   입력 (키보드 / 방향 버튼 / 지도 클릭)
   ============================================================ */
const keys = { up: false, down: false, left: false, right: false };
const KEYMAP = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
  ㅈ: "up", ㄴ: "down", ㅁ: "left", ㅇ: "right", // 한글 자판 상태일 때 WASD 자리
};

window.addEventListener("keydown", (e) => {
  if (!villageEl || villageEl.classList.contains("hidden")) return;
  const dir = KEYMAP[e.key];
  if (dir) {
    if (me.sitting) standUp(); // 방향키를 누르면 벤치에서 일어난다
    keys[dir] = true; me.path = []; pendingFacility = null; pendingNpc = null; pendingBench = null; pendingGal = null;
    e.preventDefault();
  }
  if (e.key === "Escape") { closeModals(); }
  if (rippleGame && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if (!e.repeat) rippleTap(); return; } // 물결 맞추기
  if (e.key !== " " && e.key !== "Enter") return;
  // 대화창이 열려 있으면 스페이스바/엔터로 다음 문장
  if (!$("dialog").classList.contains("hidden")) {
    e.preventDefault();
    if (dialog && dialog.idx >= dialog.lines.length - 1) $("dialogGo").click();
    else advanceDialog();
    return;
  }
  // 문 앞·벤치 앞에서 스페이스바나 엔터로 들어가기/앉기
  if (nearTarget && noModalOpen()) {
    e.preventDefault();
    activateTarget();
    return;
  }
  // 나무·바다·반짝이 앞에서는 스페이스바나 엔터로 줍기
  if (gatherSpot && !$("gatherBtn").classList.contains("hidden") && noModalOpen()) {
    e.preventDefault();
    $("gatherBtn").click();
    return;
  }
  // 그 밖에는 스페이스바로 점프
  if (e.key === " " && noModalOpen()) { e.preventDefault(); if (!e.repeat) doJump(); }
});
window.addEventListener("keyup", (e) => {
  const dir = KEYMAP[e.key];
  if (dir) keys[dir] = false;
});

// 방향 버튼
document.querySelectorAll(".dbtn").forEach((btn) => {
  const dir = btn.dataset.dir;
  const on = (e) => { e.preventDefault(); if (me.sitting) standUp(); keys[dir] = true; me.path = []; pendingFacility = null; pendingNpc = null; pendingBench = null; pendingGal = null; };
  const off = (e) => { e.preventDefault(); keys[dir] = false; };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointercancel", off);
  btn.addEventListener("pointerleave", off);
});

/* ---------- 문 앞 들어가기 / 벤치 앉기 버튼 ----------
   가장 가까운 시설 문이나 벤치에 큰 버튼이 뜬다.
   열린 시설: "들어가기" / 닫힌 시설: "준비 중이에요" / 벤치: "앉기" */
let nearFacility = null; // 미션 도착 판정 등에서 그대로 쓴다
let nearTarget = null;   // { type: "facility"|"bench", ... }
let pendingBench = null;

// 의자 가운데 x좌표 / 나와 가장 가까운 자리까지의 거리
function benchCX(b) { return (b.c + b.w / 2) * TILE; }
function benchDist(b) {
  let d = Infinity;
  for (const s of b.seats) d = Math.min(d, Math.hypot(me.x - s.x, me.y - s.y));
  return d;
}

function sitDown(b) {
  // 빈 자리 중에서 나와 가장 가까운 자리에 앉는다 (친구가 앉은 자리는 비켜 준다)
  let seat = null, best = Infinity;
  for (const s of b.seats) {
    const taken = friends.some((f) => f.remote && Math.hypot(f.x - s.x, f.y - s.y) < 7) || (b.mus && musSeatTaken(s)); // 음악당: NPC 관객 자리는 비켜 앉는다
    if (taken) continue;
    const d = Math.hypot(me.x - s.x, me.y - s.y);
    if (d < best) { best = d; seat = s; }
  }
  if (!seat) seat = b.seats[0];
  me.sitting = { bench: b, seat };
  me.path = [];
  me.fishing = null;
  pendingFacility = null; pendingNpc = null; pendingBench = null;
  me.x = seat.x;
  me.y = seat.y;
  me.dir = b.sitUp ? "up" : "down"; // 식탁을 바라보는 의자는 뒷모습
  if (ONLINE() && me.id) sendMyPos(true);
}

function standUp() {
  if (!me.sitting) return;
  const b = me.sitting.bench, seat = me.sitting.seat;
  me.sitting = null;
  me.fishing = null; // 일어나면 낚시가 멈춘다
  me.x = seat.x;
  // 벤치 앞으로 내려선다 (긴 식탁 위쪽 의자는 뒤쪽이 테이블이라 위로 내려선다)
  me.y = b.exitUp ? (b.r - 0.5) * TILE : (b.r + 1.5) * TILE;
  me.dir = b.exitUp ? "up" : "down";
  if (ONLINE() && me.id) sendMyPos(true);
}

function updateEnterButton() {
  if (GAL.on) { updateGalleryButton(); return; }
  const btn = $("facilityEnterBtn");
  // 배를 타는 동안: [내리기]는 오른쪽 위 고정 버튼 (배와 캐릭터를 가리지 않게)
  if (me.boat || me.boarding) {
    btn.classList.add("hidden");
    nearTarget = me.boat ? { type: "boatOff" } : null; nearFacility = null;
    return;
  }
  const landK = nearestLanding(me.x, me.y), landS = LANDINGS[landK].stand;
  if (!me.sitting && Math.hypot(me.x - landS.x, me.y - landS.y) <= TILE * ((nearTarget && nearTarget.type === "boat") ? 3.0 : 2.6)) {
    const next = me.boat ? { type: "boatOff", label: "내리기" } : { type: "boat", label: "배 타기", k: landK };
    if (!nearTarget || nearTarget.type !== next.type || btn.classList.contains("hidden")) {
      setBtnIcon(btn, me.boat ? "door" : "rod", next.label);
      btn.classList.remove("closed", "gal-exit"); btn.classList.remove("hidden");
    }
    nearTarget = next; nearFacility = null;
    btn.style.left = Math.max(110, Math.min(canvas.width - 110, me.x - cam.x)) + "px";
    btn.style.top = Math.min(canvas.height - 6, me.y + (me.boat ? 104 : 96) - cam.y) + "px"; // 배(사람) 바로 아래 가운데
    return;
  }
  if (me.sitting) {
    nearTarget = null; nearFacility = null;
    btn.classList.add("hidden");
    return;
  }
  // 가장 가까운 시설 문
  let bestF = null, dF = Infinity;
  for (const f of FACILITIES) {
    const d = Math.hypot(me.x - f.doorX, me.y - f.doorY);
    if (d < dF) { dF = d; bestF = f; }
  }
  // 가장 가까운 벤치 (긴 의자는 자리 중 가장 가까운 곳 기준)
  let bestB = null, dB = Infinity;
  for (const b of BENCHES) {
    const d = benchDist(b);
    if (d < dB) { dB = d; bestB = b; }
  }
  // 나타날 때와 사라질 때 거리를 다르게 해서 깜빡임을 막는다
  const fLimit = (nearTarget && nearTarget.f === bestF) ? TILE * 2.6 : TILE * 2.2;
  const bLimit = (nearTarget && nearTarget.b === bestB) ? TILE * 2.2 : TILE * 1.8;
  const fOk = bestF && dF <= fLimit;
  const bOk = bestB && dB <= bLimit;
  // 반죽 촌장 (파티 중에는 식탁 옆으로 옮겨 가도 따라간다)
  const npc = NPCS[0], dN = Math.hypot(me.x - npc.x, me.y - npc.y);
  const nOk = chiefShown() && dN <= ((nearTarget && nearTarget.type === "npc") ? TILE * 2.6 : TILE * 2.2);
  // 크리스마스 트리 (전등 켜기·끄기)
  const tX = (XMAS_TREE.c + 0.5) * TILE, tY = (XMAS_TREE.r + 1) * TILE;
  const dT = XMAS ? Math.hypot(me.x - tX, me.y - tY) : Infinity;
  const tOk = dT <= ((nearTarget && nearTarget.type === "xmas") ? TILE * 2.8 : TILE * 2.4);
  let next = null;
  if (tOk && (!nOk || dT <= dN) && (!fOk || dT <= dF)) {
    next = { type: "xmas", label: xmasLightsOn ? "전등 끄기" : "전등 켜기", x: tX, topY: tY - 150 };
  }
  else if (nOk && (!fOk || dN <= dF)) {
    // 버튼은 촌장 발밑에 (머리 위 말풍선·"!"를 가리지 않게)
    const label = hostTip && performance.now() < hostTip.until ? "미션 다시 듣기" : "이야기하기";
    next = { type: "npc", n: npc, label, x: npc.x, topY: npc.y + 78 };
  }
  else if (fOk) next = { type: "facility", f: bestF, x: bestF.doorX, topY: bestF.rect.y - 8 };
  if (!next && bOk) { // 벤치: [앉기] 버튼 없이 벤치를 누르면 앉는다 (스페이스·엔터로도 그대로 앉는다)
    nearTarget = { type: "bench", b: bestB }; nearFacility = null;
    btn.classList.add("hidden");
    return;
  }
  if (!next) {
    if (nearTarget) { nearTarget = null; nearFacility = null; btn.classList.add("hidden"); }
    return;
  }
  const changed = !nearTarget || nearTarget.type !== next.type ||
    nearTarget.f !== next.f || nearTarget.b !== next.b || nearTarget.label !== next.label || btn.classList.contains("hidden");
  nearTarget = next;
  nearFacility = next.type === "facility" ? next.f : null;
  if (changed) {
    if (next.type === "xmas") setBtnIcon(btn, "spark", next.label);
    else if (next.type === "npc") setBtnIcon(btn, "talk", next.label);
    else if (next.type === "bench") setBtnIcon(btn, "cup", "앉기");
    else if (!facShownOpen(next.f)) setBtnIcon(btn, "cone", "준비 중이에요");
    else if (next.f.board) setBtnIcon(btn, "pin", "게시판 보기");
    else setBtnIcon(btn, "door", "들어가기");
    btn.classList.toggle("closed", next.type === "facility" && !facShownOpen(next.f));
    btn.classList.remove("gal-exit");
    btn.classList.remove("hidden");
  }
  btn.style.left = (next.x - cam.x) + "px";
  btn.style.top = (next.topY - cam.y) + "px";
}

function activateTarget() { // 버튼 클릭과 스페이스/엔터가 함께 쓴다
  if (!nearTarget) return;
  if (nearTarget.type === "boat") { startBoat(nearTarget.k || 0); return; } // 배 타기 (건너편 선착장으로)
  if (nearTarget.type === "boatOff") { endBoat(); return; }              // 배에서 내리기
  if (nearTarget.type === "xmas") { toggleXmasLights(); return; }        // 크리스마스 전등 켜기·끄기
  if (nearTarget.type === "galExit") { exitGallery(); return; }          // 미술관: 마을로 가기
  if (nearTarget.type === "art") { openArtView(nearTarget.s.work); return; } // 미술관: 작품 보기
  if (nearTarget.type === "bench") { sitDown(nearTarget.b); return; }
  if (nearTarget.type === "musStand") { standUp(); return; }              // 음악당: 의자에서 일어나기
  if (nearTarget.type === "npc") { openNpc(nearTarget.n); return; }
  facGo(nearTarget.f);
}

// 시설 열기 전에: 처음 마을 소식(열림·닫힘)을 아직 못 받았으면 "준비 중"이라고 하지 않고 잠깐 기다렸다가 연다
let facWait = null;
function facGo(f) {
  if (f.open) { openFacility(f); return; }
  if (!firstStateDone && ONLINE()) { facWait = f; showToast("잠깐만요! 문을 여는 중이에요."); return; }
  showToast(`${josaOf(f.name, "은", "는")} 아직 준비 중이에요.`);
}
function facWaitDone() { // 첫 마을 소식을 받은 다음: 기다리던 시설을 연다 (문에서 멀어졌으면 열지 않는다)
  const f = facWait; facWait = null;
  if (!f || GAL.on || !noModalOpen()) return;
  if (Math.hypot(me.x - f.doorX, me.y - f.doorY) > TILE * 2.6) return;
  if (f.open) openFacility(f);
  else showToast(`${josaOf(f.name, "은", "는")} 아직 준비 중이에요.`);
}

$("facilityEnterBtn").addEventListener("click", activateTarget);

// 지도 클릭 → 걸어가기 / 시설 열기
let pendingFacility = null;
let walkMarker = null; // {x, y, t}
let downPos = null;

canvas.addEventListener("pointerdown", (e) => {
  if (rippleGame) { rippleTap(); downPos = null; return; } // 물결 맞추기 중: 화면 어디를 눌러도 걷지 않고 맞추기로
  downPos = [e.clientX, e.clientY];
});
canvas.addEventListener("pointerup", (e) => {
  if (!downPos) return;
  const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
  downPos = null;
  if (moved > 10) return;
  if (!$("dialog").classList.contains("hidden")) return; // 대화 중에는 지도를 누르지 않는다

  const wx = e.clientX + cam.x, wy = e.clientY + cam.y;
  if (GAL.on) { galPointer(wx, wy); return; } // 미술관 안
  if (me.boat || me.boarding) return; // 배를 타는 동안에는 걸어가지 않는다 ([내리기]로 내린다)

  // 사무소 캐릭터를 눌렀나?
  for (const npc of activeNpcs()) {
    if (Math.abs(wx - npc.x) < 38 && wy > npc.y - 80 && wy < npc.y + 14) {
      clickNpc(npc);
      return;
    }
  }

  // 친구를 눌렀나? → 짧은 인사 말풍선
  for (const fr of friends) {
    if (Math.abs(wx - dispX(fr)) < 30 && wy > fr.y - 76 && wy < fr.y + 12) {
      friendBubble(fr);
      return;
    }
  }

  // 크리스마스 트리를 눌렀나? → 전등 켜기·끄기 (멀면 트리 앞까지 걸어가서)
  if (XMAS) {
    const tX = (XMAS_TREE.c + 0.5) * TILE, tY = (XMAS_TREE.r + 1) * TILE;
    if (Math.abs(wx - tX) < 60 && wy > tY - 140 && wy < tY + 6) {
      if (Math.hypot(me.x - tX, me.y - tY) <= TILE * 2.6) toggleXmasLights();
      else { walkTo(XMAS_TREE.c, XMAS_TREE.r + 1, null); pendingGal = toggleXmasLights; }
      return;
    }
  }

  // 크리스마스 눈사람을 눌렀나? → 주변에 눈송이 반짝이가 잠깐 퍼진다 (걸어가지 않는다)
  if (XMAS) {
    for (const sm of [...XMAS_SNOWMEN, ...SNOW.men]) {
      const sx = (sm.c + 0.5) * TILE, sy = (sm.r + 1) * TILE;
      if (Math.abs(wx - sx) < 28 && wy > sy - 60 && wy < sy + 6) {
        snowmanSparkle(sm, sx - cam.x, sy - 30 - cam.y);
        return;
      }
    }
  }

  // 건물 문 바로 앞을 눌렀으면 그 건물로 간다 (문 앞에 긴 의자가 있어도 의자에 앉지 않게. 예: 음악당 앞 식탁 의자)
  for (const f of FACILITIES) {
    if (f.board) continue;
    if (Math.abs(wx - f.doorX) <= TILE * 1.2 && wy >= f.doorR * TILE - 4 && wy <= (f.doorR + 1) * TILE + 6) { clickFacility(f); return; }
  }

  // 벤치를 눌렀나?
  for (const b of BENCHES) {
    const bx = b.c * TILE, by = b.r * TILE, bw = b.w * TILE;
    if (wx >= bx - 8 && wx <= bx + bw + 8 && wy >= by - (b.long ? 8 : 26) && wy <= by + TILE) { // 긴 의자는 위쪽 판정을 좁게
      if (benchDist(b) < TILE * 2.2) sitDown(b);
      else {
        // 누른 곳과 가까운 칸 앞으로 걸어가서 앉는다
        const tc = Math.max(b.c, Math.min(b.c + b.w - 1, Math.floor(wx / TILE)));
        walkTo(tc, b.exitUp ? b.r - 1 : b.r + 1, null);
        pendingBench = b;
      }
      return;
    }
  }

  // 건물을 눌렀나?
  for (const f of FACILITIES) {
    const R = f.rect;
    if (wx >= R.x && wx <= R.x + R.w && wy >= R.y && wy <= R.y + R.h) {
      clickFacility(f);
      return;
    }
  }

  const tc = Math.floor(wx / TILE), tr = Math.floor(wy / TILE);
  const clickedWater = ground[tr] && ground[tr][tc] === 3;
  const clickedTree = !!treeAt[tc + "," + tr];

  // 바다를 누르면 낚시 자리를 알려 준다
  if (clickedWater && VILLAGE_CFG.gatherOpen) {
    showToast("선착장의 딸기 방석에 앉으면 낚시할 수 있어요");
  }

  // 수업 시간에 나무나 바다를 누르면 알려 준다
  if (!VILLAGE_CFG.gatherOpen && (clickedTree || clickedWater)) {
    showToast("지금은 수업 시간이에요. 쉬는 시간에 다시 와요");
  }

  // 빈 땅 → 그 자리까지 걸어가기
  walkTo(tc, tr, null);
});

/* ---------- 친구를 누르면 뜨는 짧은 말풍선 ---------- */
const BUBBLE_LINES = ["만나서 반가워요", "오늘도 멋져요", "같이 놀아요", "잘하고 있어요", "반가워요!"];
const bubbles = []; // { ch, text, until }

function friendBubble(fr) {
  const now = performance.now();
  if (fr.lastBubbleAt && now - fr.lastBubbleAt < 3000) return; // 같은 친구에게 3초 안에 다시 안 뜬다
  fr.lastBubbleAt = now;
  bubbles.push({ ch: fr, text: BUBBLE_LINES[Math.floor(Math.random() * BUBBLE_LINES.length)], until: now + 2000 });
}

function drawBubbles(now) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (now > b.until || !friends.includes(b.ch)) { bubbles.splice(i, 1); continue; }
    const x = dispX(b.ch) - cam.x;
    const topY = (b.ch._lbl ? b.ch._lbl.ly : dispY(b.ch) - cam.y - CHAR_SIZE - 4) - 34;
    ctx.font = "bold 14px 'Malgun Gothic', sans-serif";
    const w = ctx.measureText(b.text).width + 20;
    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, topY - 12, w, 24, 11);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath(); // 말풍선 꼬리
    ctx.moveTo(x - 4, topY + 11);
    ctx.lineTo(x, topY + 18);
    ctx.lineTo(x + 5, topY + 11);
    ctx.closePath();
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5B3A1E";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.text, x, topY + 1);
  }
}

function walkTo(c, r, facility) {
  if (me.sitting) standUp(); // 걸어가려면 먼저 일어난다
  me.fishing = null;
  const pc = Math.floor(me.x / TILE), pr = Math.floor(me.y / TILE);
  const path = findPath(pc, pr, c, r);
  me.path = path;
  pendingFacility = facility;
  pendingNpc = null;
  pendingGal = null;
  if (path.length) {
    const last = path[path.length - 1];
    walkMarker = { x: last[0] * TILE + TILE / 2, y: last[1] * TILE + TILE / 2, t: performance.now() };
  }
}

function clickFacility(f) {
  if (!f.open && (firstStateDone || !ONLINE())) { showToast(`${josaOf(f.name, "은", "는")} 아직 준비 중이에요.`); return; }
  if (Math.hypot(me.x - f.doorX, me.y - f.doorY) < TILE * 2.2) {
    facGo(f);
  } else {
    walkTo(f.doorC, f.doorR, f); // 문 앞까지 걸어가서 열기
  }
}

// 시설 열기: 사무소는 미션 대화, 게시판은 게시판 창, 나머지는 시설 카드
const MISSION_ON = false; // 가까이 갈 때 저절로 뜨는 오늘의 미션은 끔. 촌장을 누르면 대화창은 뜬다 (2026-12-10)
function openFacility(f, asMission) {
  if (f.id === "plaza") { startMissionDialog(); return; }
  if (f.id === "studio") { openWorkshop(f); return; } // 소보로 공방: 케이크 꾸미기 · 소금빵 · 쿠키
  if (f.id === "cafe") { $("bakeTitle").textContent = f.name; openBake(); return; } // 마을 제빵소: 진저브레드 굽기 (창 제목은 시트의 이름)
  if (f.id === "photo" || f.id === "dessert" || f.id === "music") { enterGallery(f); return; } // 마을 미술관·디저트 전시관: 걸어 다니는 전시관 안으로
  if (f.board) openBoard(f);
  else openFacilityCard(f, asMission);
}

function clickNpc(npc) {
  if (Math.hypot(me.x - npc.x, me.y - npc.y) < TILE * 2.5) { openNpc(npc); return; }
  walkTo(Math.floor(npc.x / TILE), Math.floor(npc.y / TILE) + 1, null); // 멀면 옆까지 걸어간다
  pendingNpc = npc;
}

function openNpc(npc) {
  pendingNpc = null;
  if (!MISSION_ON) { startMissionDialog(); return; } // 저절로는 안 떠도, 촌장을 누르면 언제든 대화창
  let seen = "";
  try { seen = localStorage.getItem(MISSION_SEEN_KEY) || ""; } catch (e) { /* 무시 */ }
  if (seen === todayStr()) {
    if (hostTip && performance.now() < hostTip.until) { hostTip = null; startMissionDialog(); return; } // 말풍선이 떠 있을 때 또 누르면 미션 다시 듣기
    showHostTip(); // 오늘 미션은 들었으니 도움말 한 줄
    return;
  }
  startMissionDialog();
}

/* ============================================================
   시설 카드 / 소품함 / 토스트
   ============================================================ */
let currentLink = "";

function openFacilityCard(f, asMission) {
  // 카드 아이콘: 이모지 대신 그 시설의 도트 그림
  const slot = $("cardIcon");
  slot.innerHTML = "";
  slot.appendChild(mkIcon(f.board ? boardSprite() : buildingSprite(f), "card-ico"));
  $("cardTitle").textContent = asMission ? "오늘의 미션" : f.name;
  $("cardTask").textContent = f.task;
  currentLink = f.link || "";
  const btn = $("cardLink");
  btn.textContent = asMission ? "만들러 가기" : "열어보기";
  btn.classList.toggle("hidden", !currentLink); // 링크가 없으면 버튼을 숨긴다
  if (currentLink) btn.href = currentLink;
  $("facilityCard").classList.remove("hidden");
}

$("closeCard").addEventListener("click", () => $("facilityCard").classList.add("hidden"));

/* ---------- 마을 게시판 창 ---------- */
function openBoard(f) {
  $("boardNotice").textContent = f.task || "아직 공지가 없어요.";
  // 오늘 마을에 온 친구: 지금 받고 있는 접속자 명단으로
  const names = [me.name, ...friends.map((fr) => fr.name)].filter(Boolean);
  $("boardFriendsTitle").textContent = `오늘 마을에 온 친구 (${names.length}명)`;
  $("boardFriends").textContent = names.join(", ");
  const bd = $("boardBday");
  if (birthdays.length) {
    bd.textContent = birthdays.map((n) => `오늘은 ${n}님의 생일이에요 🎂`).join("\n");
    bd.style.whiteSpace = "pre-line";
    bd.classList.remove("hidden");
  } else {
    bd.classList.add("hidden");
  }
  const lb = $("boardLink");
  lb.classList.toggle("hidden", !f.link);
  if (f.link) lb.href = f.link;
  $("board").classList.remove("hidden");
}
$("closeBoard").addEventListener("click", () => $("board").classList.add("hidden"));

/* ============================================================
   사무소 캐릭터: 오늘의 미션 대화 / 도우미 설명
   ============================================================ */
let pendingNpc = null;
let dialog = null;          // { lines: [], idx: 0 }
let missionTarget = null;   // 화살표가 가리키는 시설
const MISSION_SEEN_KEY = "happybread_missionday_" + CLASS;

function todayStr() {
  const d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
function noModalOpen() { return !document.querySelector(".modal:not(.hidden)"); }

/* 촌장 마을 안내: 누를 때마다 열려 있는 곳을 하나씩 소개하고 "해 볼래요?" 하고 권한다.
   "갈래요!"를 누르면 화살표가 그곳을 가리킨다. 시트의 미션 문구(missionLines)는 첫 번째 안내로 그대로 쓴다 */
let chiefTipIdx = 0;
function chiefGuides() {
  const open = (id) => { const f = FACILITIES.find((x) => x.id === id); return !!(f && f.open); };
  const g = [];
  g.push({ lines: VILLAGE_CFG.missionLines, dest: VILLAGE_CFG.missionDest }); // 시트 문구(없으면 빵집 소개)
  if (open("cafe")) g.push({ lines: ["소보로 빵집엔 마을 친구들이 빵을 사러 와요.", "주문대로 굽고 건네면 하트를 줘요.", "오늘은 몇 개나 팔 수 있을까요?"], dest: "cafe" });
  if (open("photo")) g.push({ lines: ["마을 미술관엔 우리 반 작품이 걸려 있어요.", "친구들 그림을 천천히 구경해 볼래요?"], dest: "photo" });
  if (open("music")) g.push({ lines: ["마을 음악당에선 친구들이 만든 노래가 나와요.", "무대에 올라가 공연도 할 수 있어요."], dest: "music" });
  if (open("dessert")) g.push({ lines: ["디저트 전시관엔 우리가 만든 디저트가 모여 있어요.", "구경하러 가 볼래요?"], dest: "dessert" });
  if (open("board")) g.push({ lines: ["마을 게시판엔 친구들이 남긴 글이 있어요.", "한마디 남겨 볼래요?"], dest: "board" });
  g.push({ lines: ["광장 크리스마스 트리의 전등을 켜 보세요.", "밤이 되면 더 예뻐요."], dest: null });
  g.push({ lines: ["바닷가에선 낚시를 할 수 있어요.", "나무를 흔들면 밀이 떨어지고, 닭과 젖소에게선 달걀과 우유를 얻어요.", "모은 재료는 가방에 쌓여요."], dest: null });
  return g;
}
function startMissionDialog() {
  const guides = chiefGuides();
  const pick = guides[chiefTipIdx % guides.length]; chiefTipIdx++;
  const lines = pick.lines.map((s) => String(s).split("{닉네임}").join(me.name));
  dialog = { lines, idx: 0, dest: pick.dest };
  $("dialogName").textContent = NPCS[0].name;
  renderDialog();
  $("dialog").classList.remove("hidden");
  try { localStorage.setItem(MISSION_SEEN_KEY, todayStr()); } catch (e) { /* 무시 */ }
}
function renderDialog() {
  $("dialogText").textContent = dialog.lines[dialog.idx];
  const last = dialog.idx >= dialog.lines.length - 1;
  $("dialogNext").classList.toggle("hidden", last);
  $("dialogGo").classList.toggle("hidden", !last);
  $("dialogGo").textContent = dialog.dest ? "갈래요!" : "알겠어요";
}
function advanceDialog() {
  if (dialog && dialog.idx < dialog.lines.length - 1) { dialog.idx++; renderDialog(); }
}
$("dialogBox").addEventListener("click", (e) => { if (e.target.id !== "dialogGo" && e.target.id !== "dialogClose") advanceDialog(); });
// ✕를 누르면 대화창이 바로 닫힌다 (사무소 캐릭터를 다시 누르면 또 이야기할 수 있다)
$("dialogClose").addEventListener("click", (e) => {
  e.stopPropagation();
  $("dialog").classList.add("hidden");
  dialog = null;
});
$("dialogGo").addEventListener("click", () => {
  $("dialog").classList.add("hidden");
  const destId = dialog && dialog.dest; dialog = null;
  const dest = destId ? FACILITIES.find((f) => f.id === destId) : null;
  if (dest) { missionTarget = dest; showToast("화살표를 따라가 봐요!"); }
});

function updateMission() {
  // 그날 처음 사무소 캐릭터 가까이 가면 대화가 저절로 시작된다
  // (들어올 때 하나씩 차례로: 공지 말풍선이 사라진 뒤에 미션 대화, 그다음 선물 카드)
  if (!dialog && $("dialog").classList.contains("hidden") && noModalOpen() && $("notice").classList.contains("fade")) {
    let seen = "";
    try { seen = localStorage.getItem(MISSION_SEEN_KEY) || ""; } catch (e) { /* 무시 */ }
    if (MISSION_ON && seen !== todayStr() && Math.hypot(me.x - NPCS[0].x, me.y - NPCS[0].y) < TILE * 2.4) startMissionDialog();
  }
  // 목적지에 도착하면 반짝 효과와 함께 미션 카드가 열린다
  if (missionTarget && Math.hypot(me.x - missionTarget.doorX, me.y - missionTarget.doorY) < TILE * 2.2) {
    const dest = missionTarget;
    missionTarget = null;
    spawnSparkle(dispX(me) - cam.x, dispY(me) - cam.y - 40, 18);
    playTone("mission");
    openFacility(dest, true);
  }
}

/* ---------- 시트의 소품 설정(소품리본~소품별망토 O/X)으로 소품 열고 닫기 ----------
   서버가 O인 소품을 "리본,셰프모자"처럼 쉼표 목록으로 보내 준다.
   비어 있으면 전부 잠김, null/undefined(옛 서버)면 그대로 둔다. */
const PROP_KO = { 리본: "ribbon", 셰프모자: "chefhat", 카메라: "camera", 헤드폰: "headphone", 마이크: "mic", 별망토: "cape",
  백팩: "backpack", 크로스백: "crossbag", 털부츠: "furboots", 리본구두: "ribbonshoes", 운동화: "sneakers" };
let propsApplied = false; // 들어와서 처음 받은 값에는 알림을 띄우지 않는다

function applyOpenProps(text) {
  if (text === undefined || text === null) return; // 시트에 소품 줄이 없으면 그대로 둔다
  const t = String(text).replace(/\s/g, "");
  const open = t ? t.split(",").map((w) => PROP_KO[w]).filter(Boolean) : [];
  let newly = false, changed = false;
  for (const p of PROPS) {
    if (p.gift) continue; // 선물 소품은 시트 O/X로 잠기지 않는다
    const u = open.includes(p.id);
    if (u !== p.unlocked) { changed = true; if (u) newly = true; p.unlocked = u; }
  }
  if (changed) {
    buildPropList();
    // 쓰고 있던 소품이 잠기면 그 칸만 벗는다 (선물 소품은 그대로)
    let off = false;
    for (const field of Object.values(SLOT_FIELD)) {
      const id = me[field];
      if (id && !open.includes(id) && !(isGiftProp(id) && me.gifts.has(id))) { me[field] = null; off = true; }
    }
    if (off) { saveGearLocal(); sendGear(); }
    if (propsApplied && newly) showToast("새 소품이 열렸어요! 🎁");
  }
  propsApplied = true;
}

function setupBag() {
  buildPropList();
  $("bagBtn").addEventListener("click", () => { refreshBag(); $("bag").classList.remove("hidden"); });
  $("closeBag").addEventListener("click", () => $("bag").classList.add("hidden"));
}

// 소품 목록 그리기 (열린 소품이 바뀌면 다시 그린다)
function buildPropList() {
  const root = $("propList");
  root.innerHTML = "";
  const lists = {};
  for (const slot of ["head", "bag", "shoe"]) { // 칸마다 제목 + 버튼 줄
    const sec = document.createElement("div");
    sec.className = "prop-section";
    const h = document.createElement("h3");
    h.className = "prop-sec-title";
    h.textContent = SLOT_NAME[slot];
    const grid = document.createElement("div");
    grid.className = "prop-list";
    sec.append(h, grid);
    root.appendChild(sec);
    lists[slot] = grid;
  }
  PROPS.forEach((p) => {
    if (p.gift && !me.gifts.has(p.id)) return; // 받은 선물만 보인다
    const slot = p.slot || "head", list = lists[slot];
    const btn = document.createElement("button");
    btn.className = "prop-btn" + (p.gift ? " gift" : "");
    btn.dataset.prop = p.id;
    // 소품 그림: 이모지 대신 코드로 그린 도트 그림
    const mini = document.createElement("canvas");
    mini.width = 20; mini.height = 20;
    mini.className = "p-canvas";
    const mx = mini.getContext("2d");
    mx.imageSmoothingEnabled = false;
    mx.drawImage(propIcon(p.id), 0, 0);
    if (!p.unlocked) {
      // 잠긴 소품: 회색으로 흐리게 + 도트 자물쇠
      mx.globalCompositeOperation = "source-atop";
      mx.fillStyle = "rgba(120,112,100,0.8)";
      mx.fillRect(0, 0, 20, 20);
      mx.globalCompositeOperation = "source-over";
      mx.fillStyle = OUTLINE;
      mx.fillRect(8, 5, 5, 1); mx.fillRect(7, 6, 1, 3); mx.fillRect(13, 6, 1, 3); // 고리
      mx.fillRect(6, 9, 9, 6); // 몸통 테두리
      mx.fillStyle = "#F6C244";
      mx.fillRect(7, 10, 7, 4); // 몸통
      mx.fillStyle = OUTLINE;
      mx.fillRect(10, 11, 1, 2); // 열쇠 구멍
    }
    const nameSpan = document.createElement("span");
    nameSpan.className = "p-name";
    nameSpan.textContent = p.name;
    btn.appendChild(mini);
    btn.appendChild(nameSpan);
    btn.addEventListener("click", () => {
      if (!p.unlocked) { showToast("배지를 받으면 열려요!"); return; }
      wearProp(me[SLOT_FIELD[slot]] === p.id ? null : p.id, slot); // 다시 누르면 그 칸만 벗는다 (칸마다 하나씩)
    });
    list.appendChild(btn);
  });
  refreshBag();
}

// 소품 쓰기: 그 칸(머리·어깨·발)에만 (null이면 그 칸을 벗는다). 이 컴퓨터와 시트에 저장하고 친구 화면에도 바로
function wearProp(id, slot) {
  slot = slot || (id ? slotOf(id) : "head");
  const field = SLOT_FIELD[slot];
  const before = PROPS.find((v) => v.id === me[field]);
  me[field] = id || null;
  saveGearLocal();
  sendGear();
  refreshBag();
  const p = PROPS.find((v) => v.id === me[field]);
  showToast(p ? `${p.name} 꾸미기 완료! ${p.emoji}` : before ? `${josaOf(before.name, "을", "를")} 벗었어요.` : "원래 모습이 되었어요.");
}
function saveGearLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    saved.prop = me.prop; saved.bagProp = me.bagProp; saved.shoeProp = me.shoeProp;
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch (e) { /* 무시 */ }
}
// 세 칸을 시트에 (지금 쓰는 소품 저장 요청 그대로, 칸 두 개를 더 실어서) + 친구 화면에 바로
function sendGear() {
  if (!ONLINE() || !me.id) return;
  api({ action: "prop", class: CLASS, id: me.id, prop: me.prop || "", bagp: me.bagProp || "", shoe: me.shoeProp || "" });
  sendMyPos(true);
}
// 예전에 머리 칸("소품")에 쓰던 별 망토는 어깨 칸으로 옮긴다 (어깨가 비어 있을 때)
function moveCapeToShoulder() {
  if (me.prop !== "cape") return;
  me.prop = null;
  if (!me.bagProp) me.bagProp = "cape";
}
// 들어올 때: 시트의 어깨·발 칸 (새 Code.gs 전이면 이 컴퓨터에 남은 같은 학생 기록)
function applyServerGear(res) {
  if (res.bagProp !== undefined || res.shoeProp !== undefined) {
    me.bagProp = gearOk(res.bagProp, "bag");
    me.shoeProp = gearOk(res.shoeProp, "shoe");
    moveCapeToShoulder();
    return;
  }
  let saved = null;
  try { const v = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); if (v && v.id === res.id) saved = v; } catch (e) { /* 무시 */ }
  me.bagProp = saved ? gearOk(saved.bagProp, "bag") : null;
  me.shoeProp = saved ? gearOk(saved.shoeProp, "shoe") : null;
  moveCapeToShoulder();
}

function refreshBag() {
  document.querySelectorAll(".prop-btn").forEach((btn) => {
    btn.classList.toggle("wearing", btn.dataset.prop === me[SLOT_FIELD[slotOf(btn.dataset.prop)]]);
  });
}

/* ============================================================
   재료 줍기와 재료 도감 (요구사항 5-6)
   - 나무 앞 "흔들기", 연못 가장자리 "건지기". 꽝은 없다.
   - 못 모은 재료가 먼저 나온다. 나무와 물가 상태는 사람마다 따로.
   - 열림/닫힘과 쉬는 시간(분)은 시트(마을 탭)에서 바꾼다.
   ============================================================ */
const ITEMS = [
  // 나무·덤불에서 (흔들기)
  { id: "wheat",      name: "밀",       from: "tree",   shape: "egg",   c: "#E8C060", deco: "vein" },
  { id: "strawberry", name: "딸기",     from: "tree",   shape: "drop",  c: "#E8453C", deco: "seeds" },
  { id: "blueberry",  name: "블루베리", from: "tree",   shape: "round", c: "#6B7FD6", deco: "sparkle" },
  { id: "walnut",     name: "호두",     from: "tree",   shape: "round", c: "#B5885C", deco: "vein" },
  { id: "almond",     name: "아몬드",   from: "tree",   shape: "egg",   c: "#D9A868", deco: "vein" },
  { id: "banana",     name: "바나나",   from: "tree",   shape: "flat",  c: "#F6D44C", deco: "stem" },
  { id: "apple",      name: "사과",     from: "tree",   shape: "round", c: "#E0493F", deco: "leaf" },
  { id: "cherry",     name: "체리",     from: "tree",   shape: "round", c: "#C0392B", deco: "stem" },
  // 바다·모래에서 (낚시)
  { id: "salt",       name: "소금",     from: "sea",    shape: "cube",  c: "#F4F0E6", deco: "grains" },
  { id: "kelp",       name: "해초",     from: "sea",    shape: "flat",  c: "#58A06C", deco: "stripes" },
  { id: "shell",      name: "조개",     from: "sea",    shape: "flat",  c: "#F3D9A4", deco: "ridges" },
  { id: "wakame",     name: "미역",     from: "sea",    shape: "flat",  c: "#3F7D55", deco: "vein" },
  { id: "anchovy",    name: "멸치",     from: "sea",    shape: "egg",   c: "#B9C4CC", deco: "sparkle" },
  { id: "honey",      name: "꿀",       from: "sea",    shape: "drop",  c: "#F2A33C", deco: "sparkle" },
  { id: "coconut",    name: "코코넛",   from: "sea",    shape: "round", c: "#8A5A33", deco: "seeds" },
  // 땅·풀밭에서 (반짝이는 곳 줍기)
  { id: "egg",        name: "달걀",     from: "animal", shape: "egg",   c: "#FFF2DC", deco: "sparkle" }, // 닭에서만
  { id: "milk",       name: "우유",     from: "animal", shape: "cube",  c: "#F4F7FA", deco: "stripes" }, // 젖소에서만
  { id: "butter",     name: "버터",     from: "ground", shape: "cube",  c: "#F6D44C", deco: "stripes" },
  { id: "sugar",      name: "설탕",     from: "ground", shape: "cube",  c: "#FFFFFF", deco: "sparkle" },
  { id: "chocolate",  name: "초콜릿",   from: "ground", shape: "cube",  c: "#8A5A33", deco: "stripes" },
];

// 예전 도감 재료를 새 목록으로 자연스럽게 옮긴다 (시트에 저장된 값 포함)
const ITEM_MIGRATE = {
  lemon: "banana", chestnut: "almond", peach: "apple", cinnamon: "chocolate",
  mint: "kelp", pearl: "milk", icecandy: "sugar", jelly: "honey",
  lotus: "wheat", starcandy: "anchovy", seaweed: "wakame",
};
function migrateItems(set) {
  const out = new Set();
  const valid = new Set(ITEMS.map((it) => it.id));
  for (const id of set) {
    const mapped = ITEM_MIGRATE[id] || id;
    if (valid.has(mapped)) out.add(mapped);
  }
  return out;
}

// 재료 도트 그림 (16x16, 코드로 직접 그림)
const itemCache = {};
function itemSprite(id) {
  if (itemCache[id]) return itemCache[id];
  const it = ITEMS.find((v) => v.id === id);
  const cv = document.createElement("canvas");
  cv.width = 16; cv.height = 16;
  const x = cv.getContext("2d");
  const g = Array.from({ length: 16 }, () => new Array(16).fill(0));
  const el = (cx, cy, rx, ry) => {
    for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
      const dx = (c - cx) / rx, dy = (r - cy) / ry;
      if (dx * dx + dy * dy <= 1) g[r][c] = 1;
    }
  };
  const rc = (c0, r0, w, h) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (g[r]) g[r][c] = 1; };

  const sh = it.shape;
  if (sh === "round") el(8, 9, 5.4, 5);
  else if (sh === "egg") el(8, 9, 4.6, 6);
  else if (sh === "flat") el(8, 10, 6, 3.8);
  else if (sh === "cube") rc(4, 5, 8, 8);
  else if (sh === "star") { rc(7, 3, 2, 10); rc(3, 7, 10, 2); rc(5, 5, 6, 6); }
  else if (sh === "drop") {
    el(8, 10.5, 4.6, 4.4);
    for (let r = 3; r < 8; r++) for (let c = 0; c < 16; c++) if (Math.abs(c - 8) <= (r - 2) * 0.85) g[r][c] = 1;
  }

  const shade = shadeHex(it.c, 0.78), light = shadeHex(it.c, 1.25);
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    if (!g[r][c]) continue;
    let col = it.c;
    if (!((g[r + 1] || [])[c])) col = shade;
    else if (r < 8 && c < 9 && !((g[r - 1] || [])[c] && g[r][c - 1])) col = light;
    x.fillStyle = col; x.fillRect(c, r, 1, 1);
  }
  // 꾸밈
  const px = (c, r, col) => { if (g[r] && g[r][c]) { x.fillStyle = col; x.fillRect(c, r, 1, 1); } };
  if (it.deco === "seeds") [[6, 8], [9, 7], [8, 11], [11, 9]].forEach(([c, r]) => px(c, r, light));
  else if (it.deco === "sparkle") { px(6, 6, "#FFFFFF"); px(10, 9, "#FFFFFF"); }
  else if (it.deco === "cap") { for (let r = 0; r < 7; r++) for (let c = 0; c < 16; c++) px(c, r, "#6E4525"); }
  else if (it.deco === "stripes") { for (const r of [7, 10]) for (let c = 0; c < 16; c++) px(c, r, shade); }
  else if (it.deco === "grains") [[6, 7], [9, 9], [7, 11]].forEach(([c, r]) => px(c, r, shade));
  else if (it.deco === "vein") { for (let r = 4; r < 14; r++) px(8, r, shade); }
  else if (it.deco === "ridges") { for (const c of [5, 8, 11]) for (let r = 7; r < 14; r++) px(c, r, shade); }
  else if (it.deco === "leaf") { x.fillStyle = "#58B368"; x.fillRect(9, 2, 2, 2); x.fillStyle = "#6E4525"; x.fillRect(8, 2, 1, 2); }
  else if (it.deco === "stem") { x.fillStyle = "#6E4525"; x.fillRect(8, 1, 1, 4); x.fillStyle = "#58B368"; x.fillRect(9, 1, 2, 2); }
  // 테두리
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  itemCache[id] = cv;
  return cv;
}

// 재료 뽑기: 아직 못 모은 재료가 먼저, 꽝은 없다
// 소금빵 재료는 아직 없으면 그곳에서 가장 먼저 나온다 (그다음부터는 무작위)
const FIRST_PICK = { tree: "wheat", ground: "butter" }; // 바다는 처음에도 정해진 것 없이 확률대로

function pickFrom(fromType) {
  const first = FIRST_PICK[fromType];
  if (first && !me.items.has(first)) return ITEMS.find((it) => it.id === first);
  const pool = ITEMS.filter((it) => it.from === fromType);
  const fresh = pool.filter((it) => !me.items.has(it.id));
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(Math.random() * from.length)];
}

// 땅·풀밭의 반짝이는 재료 자리 (수업 시간에는 안 보임)
let groundSpots = [];
let nextSpotAt = 0;
function updateGroundSpots(now) {
  if (!VILLAGE_CFG.gatherOpen) { groundSpots = []; return; }
  if (groundSpots.length >= 3 || now < nextSpotAt) return;
  for (let tryN = 0; tryN < 25; tryN++) {
    const c = 3 + Math.floor(Math.random() * (COLS - 9));
    const r = 3 + Math.floor(Math.random() * (ROWS - 8));
    if (ground[r][c] !== 0 || blocked[r][c]) continue;
    groundSpots.push({ c, r, seed: Math.random() * 1000 });
    break;
  }
  nextSpotAt = now + 25000;
}

// 떨어지는 열매 (나무에서 떨어져 통통 튄 뒤 가방으로)
const dropAnims = [];

const GATHER_KEY = "happybread_gather_" + CLASS;
const FISH_REST_MIN = 1;   // 낚시 쉬는 시간(분). 나무는 시트의 "열매쉬는분"을 그대로 쓴다
const ANIMAL_REST_MIN = 1; // 젖소·닭 쉬는 시간(분). 같은 종류는 함께 쉰다 (젖소 둘, 닭 셋)
let cooldowns = {};
try { cooldowns = JSON.parse(localStorage.getItem(GATHER_KEY) || "{}"); } catch (e) { /* 무시 */ }
// 예전 버전이 저장해 둔 긴 바다 쉬기 기록은 1분으로 줄인다
// 예전 오른쪽 선착장 자리에 적힌 낚시 쉬기 기록은 새싹 자리를 지운다 (낚시 자리가 아래쪽 데크로 옮겨졌다)
if (cooldowns.sea && typeof cooldowns.sea === "object" && cooldowns.sea.c >= 44) {
  cooldowns.sea.c = undefined; cooldowns.sea.r = undefined;
}
if (cooldowns.sea) {
  const seaCap = Date.now() + FISH_REST_MIN * 60 * 1000;
  if (cooldowns.sea.t && cooldowns.sea.t > seaCap) cooldowns.sea.t = seaCap;
  else if (typeof cooldowns.sea === "number" && cooldowns.sea > seaCap) cooldowns.sea = seaCap;
}
const shakeUntil = {};   // 나무 흔들림 효과
let gatherSpot = null;
let floatItem = null;    // 방금 얻은 재료가 떠오르는 효과

function saveItems(addId) {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    saved.items = [...me.items];
    saved.fish = [...me.fish];
    saved.bag = { ...me.bag };
    saved.breadDex = encodeBread();
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch (e) { /* 무시 */ }
  if (!ONLINE() || !me.id) return;
  // add: 방금 얻은 재료. 도감에 이미 있던 재료여도 보내서 우리 반 바구니에 +1 된다 (요청은 원래 1번 그대로)
  // bag·breadDex: 가방 개수와 빵 도감(구운 빵·도장·선반). 빵을 완성했을 때도 이 요청(add 없이)으로 저장한다
  const req = { action: "items", class: CLASS, id: me.id, items: [...me.items].join(","), fish: [...me.fish].join(","),
                bag: encodeBag(), breadDex: encodeBread() };
  if (addId) req.add = addId;
  api(req).then((r) => { if (r && r.ok && r.basket !== undefined) applyBasket(r.basket); });
}

function findGatherSpot() {
  const pc = Math.floor(me.x / TILE), pr = Math.floor(me.y / TILE);
  // 1) 가까운 열매 나무
  let tree = null, treeD = Infinity;
  for (let r = pr - 2; r <= pr + 2; r++) {
    for (let c = pc - 2; c <= pc + 2; c++) {
      if (!fruitSet.has(c + "," + r)) continue;
      const d = Math.hypot(me.x - (c + 0.5) * TILE, me.y - (r + 0.5) * TILE);
      if (d < treeD) { treeD = d; tree = { type: "tree", key: "t" + c + "_" + r, c, r, tree: treeAt[c + "," + r] }; }
    }
  }
  if (tree && treeD < TILE * 2.1) return tree;
  // 2) 농장 동물: 젖소는 우유, 닭은 달걀 (쉬는 동물은 건너뛴다)
  let an = null, anD = Infinity;
  const nowMs = Date.now();
  for (const a of ANIMALS) {
    if (coolLeft("a_" + a.kind) > 0) continue;
    const p = animalPosAt(a, nowMs);
    const d = Math.hypot(me.x - p.x, me.y - p.y);
    if (d < anD) { anD = d; an = { type: "animal", key: "a_" + a.kind, kind: a.kind }; }
  }
  if (an && anD < TILE * 1.9) return an;
  // 3) 땅의 반짝이는 재료 (바다 낚시는 낚시 자리에 앉아서만 한다: updateFishButton)
  for (const s of groundSpots) {
    const d = Math.hypot(me.x - (s.c + 0.5) * TILE, me.y - (s.r + 0.5) * TILE);
    if (d < TILE * 1.8) return { type: "ground", key: "ground", spot: s, c: s.c, r: s.r };
  }
  return null;
}

function coolLeft(key) { // 쉬는 중이면 남은 시간(ms), 아니면 0
  const v = cooldowns[key];
  const t = v ? (v.t || v) : 0;
  return Math.max(0, t - Date.now());
}

function updateGatherButton(now) {
  const btn = $("gatherBtn");
  if (GAL.on) { gatherSpot = null; btn.classList.add("hidden"); return; } // 음악당·미술관 안에서는 줍기 버튼이 없다 (들어가는 순간 남지 않게)
  // 낚시 자리에 앉아 있으면 던지기/당기기 버튼으로 바뀐다
  if (me.sitting && me.sitting.bench.fishing) { updateFishButton(btn, now); return; }
  const busy = me.sitting || me.fishing || me.boat || me.boarding || dropAnims.length > 0;
  const spot = (VILLAGE_CFG.gatherOpen && !busy) ? findGatherSpot() : null; // 수업 시간에는 버튼이 없다
  // 쉬는 중인 곳이면 버튼을 아예 숨긴다 (새싹 표시만 보임)
  if (!spot || coolLeft(spot.key) > 0) {
    if (gatherSpot) { gatherSpot = null; btn.classList.add("hidden"); }
    return;
  }
  if (!gatherSpot || gatherSpot.key !== spot.key || btn.classList.contains("hidden")) {
    if (spot.type === "tree") setBtnIcon(btn, "shake", "흔들기");
    else if (spot.type === "animal" && spot.kind === "cow") setBtnIcon(btn, itemSprite("milk"), "우유 짜기");
    else if (spot.type === "animal") setBtnIcon(btn, itemSprite("egg"), "달걀 줍기");
    else setBtnIcon(btn, "spark", "줍기");
    btn.classList.remove("closed");
    btn.classList.remove("hidden");
  }
  gatherSpot = spot;
  btn.style.left = (dispX(me) - cam.x) + "px";
  btn.style.top = (dispY(me) - cam.y + 26) + "px";
}

// 쉬는 중인 곳의 새싹 표시를 그리기 순서(items)에 넣는다
// - 나무는 윗부분(연못은 가장자리 물칸)에 붙이고,
// - 같은 자리 기준으로 캐릭터보다 먼저 그려져서 캐릭터를 절대 가리지 않는다
function collectSprouts(items, now) {
  const nowMs = Date.now();
  for (const key in cooldowns) {
    const v = cooldowns[key];
    const t = v ? (v.t || v) : 0;
    if (t <= nowMs) { delete cooldowns[key]; continue; }
    if (!v || v.c === undefined) continue;
    const isTree = key[0] === "t";
    const info = treeAt[v.c + "," + v.r];
    const topOff = !isTree ? 0 : info && info.kind === "B" ? -30 : info && info.kind === "W" ? -48 : -86;
    const sx = (v.c + 0.5) * TILE - cam.x;
    const sy = (isTree ? (v.r + 1) * TILE + topOff : (v.r + 0.5) * TILE) - cam.y + Math.sin(now / 300) * 2;
    if (sx < -30 || sy < -30 || sx > canvas.width + 30 || sy > canvas.height + 30) continue;
    items.push({ y: (v.r + 1) * TILE + 1, draw: () => ctx.drawImage(uiIcon("sprout"), sx - 11, sy - 18, 22, 22) });
  }
}

// 재료를 손에 넣었을 때 공통 처리 (폴짝 + 반짝 + 알림 + 저장 + 도감으로 날아가기 + 중요한 순간 칭찬)
function collectCore(pick, isNew) {
  const before = ITEMS.filter((it) => me.items.has(it.id)).length;
  me.items.add(pick.id);
  bagAdd(pick.id, 1); // 가방에 1개
  saveItems(pick.id);
  me.hopUntil = performance.now() + 300; // 작게 한 번 폴짝
  spawnSparkle(dispX(me) - cam.x, dispY(me) - cam.y - 30, 10);
  playTone("gather");
  showToast(isNew ? `${josaOf(pick.name, "을", "를")} 처음 모았어요! 도감과 가방에 들어갔어요.` : `${josaOf(pick.name, "이", "가")} 또 나왔어요. 가방에 넣었어요.`);
  flyToDex(pick.id, isNew);
  if (!isNew) return;
  // 중요한 순간에만 칭찬 배너 (도감 5·10·15·20개, 소금빵 재료 다 모음)
  const count = ITEMS.filter((it) => me.items.has(it.id)).length;
  if (count > before) {
    if (count === ITEMS.length) {
      showPraise("최고예요!", "재료 도감을 다 채웠어요", true);
    } else if (count % 5 === 0) {
      showPraise("잘했어요!", `재료를 ${count}개 모았어요`);
    }
    const saltIds = SALT_NEEDS.map((n) => n.id);
    if (saltIds.includes(pick.id) && saltIds.every((id) => me.items.has(id))) {
      showPraise("멋져요!", "이제 소금빵을 구울 수 있어요");
    }
  }
  checkStamp(true); // 세 도감을 다 채웠으면 도장
}

/* ---------- 재료가 도감(책) 버튼으로 날아가기 ----------
   솟기 0.25초 → 멈춤 0.3초 → 날아가기 0.6초 → 도감 버튼 통 0.15초 (합 1.3초).
   동작 줄이기면 날지 않고 도감 버튼 옆에 잠깐 나타나고, 버튼은 살짝 밝아지기만 한다. */
const FLY_MS = 1150;
let flyBusyUntil = 0; // 칭찬 배너는 날아가기가 끝난 뒤에 나온다
function flyToDex(itemId, isNew) {
  const btn = $("dexBtn");
  if (!btn || !btn.animate) return;
  const br = btn.getBoundingClientRect();
  const tx = br.left + br.width / 2, ty = br.top + br.height / 2;
  const el = document.createElement("div");
  el.className = "fly-item";
  const cv = document.createElement("canvas");
  cv.width = 16; cv.height = 16;
  const x2 = cv.getContext("2d");
  x2.imageSmoothingEnabled = false;
  x2.drawImage(itemSprite(itemId), 0, 0);
  el.appendChild(cv);
  document.body.appendChild(el);
  const done = () => {
    el.remove();
    btn.classList.remove("dex-bump");
    void btn.offsetWidth; // 다시 통 튀게 애니메이션을 처음부터
    btn.classList.add(REDUCED ? "dex-glow" : "dex-bump");
    setTimeout(() => btn.classList.remove("dex-bump", "dex-glow"), 400);
  };
  if (REDUCED) {
    el.style.left = (tx - 64) + "px"; el.style.top = (ty - 22) + "px";
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
      { duration: 700 }).onfinish = done;
    flyBusyUntil = performance.now() + 700;
    return;
  }
  const sx = dispX(me) - cam.x, sy = dispY(me) - cam.y - CHAR_SIZE - 10;
  el.style.left = (sx - 22) + "px"; el.style.top = (sy - 22) + "px";
  const dx = tx - sx, dy = ty - sy;
  // 날아갈 때 위로 살짝 휘는 곡선 (가운데 지점을 조금 위로)
  const mx = dx * 0.5, my = dy * 0.5 - 60;
  el.animate([
    { transform: "translate(0px, 10px) scale(0.6)", opacity: 0, offset: 0 },
    { transform: "translate(0px, -30px) scale(1)", opacity: 1, offset: 0.22 },  // 톡 솟기
    { transform: "translate(0px, -30px) scale(1)", opacity: 1, offset: 0.48 },  // 잠깐 멈춤
    { transform: `translate(${mx}px, ${my - 30}px) scale(0.8)`, opacity: 1, offset: 0.74 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.9, offset: 1 }, // 도감 버튼
  ], { duration: FLY_MS, easing: "ease-in-out" }).onfinish = done;
  flyBusyUntil = performance.now() + FLY_MS + 150;
}

/* ---------- 칭찬 배너 (중요한 순간에만, 한 번에 하나씩) ----------
   위에서 0.3초 내려오고 2.5초 보였다가 0.3초 사라진다. 누르면 바로 닫힌다. 조작을 막지 않는다. */
const praiseQueue = [];
let praiseShowing = false, praiseTimer = 0;
function showPraise(title, text, big) {
  if (praiseQueue.some((p) => p.text === text)) return; // 같은 칭찬은 한 번만
  if (praiseQueue.length >= 3) return;
  praiseQueue.push({ title, text, big });
  if (!praiseShowing) setTimeout(nextPraise, Math.max(0, flyBusyUntil - performance.now()));
}
function nextPraise() {
  const p = praiseQueue.shift();
  const el = $("praise");
  if (!p) { praiseShowing = false; return; }
  praiseShowing = true;
  $("praiseTitle").textContent = p.title;
  $("praiseText").textContent = p.text;
  el.classList.remove("hidden", "out");
  void el.offsetWidth;
  el.classList.add("in");
  playTone("dex");
  if (p.big) spawnSparkle(canvas.width / 2, canvas.height / 3, 30);
  clearTimeout(praiseTimer);
  praiseTimer = setTimeout(closePraise, 2800);
}
function closePraise() {
  const el = $("praise");
  if (el.classList.contains("hidden")) return;
  clearTimeout(praiseTimer);
  el.classList.remove("in");
  el.classList.add("out");
  setTimeout(() => { el.classList.add("hidden"); el.classList.remove("out"); nextPraise(); }, 300);
}
$("praise").addEventListener("click", closePraise);


/* ============================================================
   물고기 — 낚시로 바다 재료 대신 물고기도 낚여요 (6가지, 꽝 없음)
   - 물고기는 재료 도감(20개)과 따로, 물고기 도감에 모여요.
   - 우리 반 바구니와 제빵소 재료에는 쓰지 않아요. 크기·희귀도·점수는 없어요.
   - 저장: 이 컴퓨터 + 시트 "물고기" 칸 (재료 저장 요청에 함께 실어 보낸다)
   ============================================================ */
const FISH = [
  { id: "bungeo",   name: "붕어빵 물고기" },
  { id: "mackerel", name: "고등어" },
  { id: "seabream", name: "도미" },
  { id: "puffer",   name: "복어" },
  { id: "hairtail", name: "갈치" },
  { id: "flatfish", name: "광어" },
];
const SALT_CHANCE = 0.3; // 던질 때마다 소금 30%
const SEA_WEIGHT = { coconut: 1.5 }; // 다른 바다 재료 중 코코넛만 조금 더 자주
const FISH_CHANCE = 0.3; // 물고기 30% (아직 못 낚은 것이 먼저), 나머지 40%는 다른 바다 재료
function parseFish(text) {
  const valid = new Set(FISH.map((f) => f.id));
  return new Set(String(text || "").split(",").map((s) => s.trim()).filter((s) => valid.has(s)));
}

// 물고기 도트 그림 (16x16, 왼쪽을 본다)
const fishCache = {};
function fishSprite(id) {
  if (fishCache[id]) return fishCache[id];
  const cv = document.createElement("canvas");
  cv.width = 16; cv.height = 16;
  const x = cv.getContext("2d");
  const g = Array.from({ length: 16 }, () => new Array(16).fill(0));
  const col = Array.from({ length: 16 }, () => new Array(16).fill(null));
  const el = (cx, cy, rx, ry, c) => {
    for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) {
      const dx = (q - cx) / rx, dy = (r - cy) / ry;
      if (dx * dx + dy * dy <= 1) { g[r][q] = 1; col[r][q] = c; }
    }
  };
  const px = (q, r, c) => { if (r >= 0 && r < 16 && q >= 0 && q < 16) { g[r][q] = 1; col[r][q] = c; } };
  const tail = (q0, cy, h, c) => { // 오른쪽 꼬리 (세모 두 갈래)
    for (let i = 0; i < 4; i++) for (let d = -Math.min(h, i + 1); d <= Math.min(h, i + 1); d++) {
      if (Math.abs(d) >= i - 1 || i < 2) px(q0 + i, cy + d, c);
    }
  };
  let eye = [4, 7], belly = null, deco = null;
  if (id === "bungeo") { // 붕어빵 물고기: 노릇한 빵, 비늘 무늬 줄, 지느러미까지 빵
    el(7, 8, 6, 4.2, "#D99A4E"); tail(12, 8, 3, "#C9863E");
    px(6, 3, "#C9863E"); px(7, 3, "#C9863E"); px(8, 3, "#C9863E"); px(7, 2, "#C9863E"); // 등지느러미
    deco = () => { // 빵 굽기 무늬 (격자)
      for (const [q, r] of [[6, 7], [8, 7], [10, 7], [7, 9], [9, 9], [5, 9], [8, 11], [6, 5], [9, 5]]) { if (g[r][q]) col[r][q] = "#B87536"; }
      for (let q = 2; q < 12; q++) if (g[6][q] && q % 2) col[6][q] = "#E9B86A";
    };
    eye = [3, 7];
  } else if (id === "mackerel") { // 고등어: 푸른 등 + 검은 물결 줄 + 은빛 배
    el(7, 8, 6.2, 3.4, "#5A8FB8"); tail(12, 8, 3, "#4A7AA0");
    belly = "#DDE6EC";
    deco = () => { for (const [q, r] of [[5, 6], [6, 7], [8, 6], [9, 7], [11, 6], [7, 5], [10, 5]]) if (g[r][q]) col[r][q] = "#2E4E6E"; };
    eye = [3, 7];
  } else if (id === "seabream") { // 도미: 분홍빛 붉은 몸, 높은 등
    el(7, 8, 5.6, 4.6, "#E88A8A"); tail(12, 8, 3, "#D97070");
    for (let q = 5; q <= 9; q++) px(q, 3, "#D97070"); px(7, 2, "#D97070");
    belly = "#F8D2CC";
    deco = () => { for (const [q, r] of [[6, 6], [8, 6], [10, 7], [7, 8]]) if (g[r][q]) col[r][q] = "#7FC6E8"; }; // 푸른 점
    eye = [3, 7];
  } else if (id === "puffer") { // 복어: 동그란 몸 + 작은 점
    el(7, 8, 5.2, 5, "#F2D27A"); tail(12, 8, 2, "#E0B85A");
    belly = "#FFF4D6";
    deco = () => { for (const [q, r] of [[6, 5], [9, 5], [7, 7], [10, 7], [5, 7], [8, 4]]) if (g[r][q]) col[r][q] = "#8A6A3A"; };
    eye = [4, 6];
  } else if (id === "hairtail") { // 갈치: 길고 가는 은빛 몸
    for (let q = 2; q <= 11; q++) { px(q, 6, "#E8EDF3"); px(q, 7, "#D8DEE6"); px(q, 8, "#C3CBD6"); }
    px(1, 7, "#D8DEE6"); px(1, 8, "#C3CBD6"); px(0, 8, "#C3CBD6");           // 뾰족한 입
    for (let q = 12; q <= 13; q++) { px(q, 7, "#D8DEE6"); px(q, 8, "#C3CBD6"); }
    px(14, 8, "#C3CBD6"); px(15, 9, "#C3CBD6");                              // 가늘어지는 꼬리
    for (let q = 4; q <= 11; q++) if (q % 2 === 0) px(q, 5, "#F2E3A6");       // 등지느러미
    eye = [3, 6];
  } else { // 광어: 넓적한 갈색 몸 + 얼룩, 두 눈이 한쪽에
    el(7, 8, 6.4, 4.6, "#A8875E"); tail(13, 8, 2, "#94744E");
    deco = () => { for (const [q, r] of [[6, 6], [9, 7], [7, 10], [10, 10], [4, 9]]) if (g[r][q]) col[r][q] = "#7A5E3E"; };
    eye = [4, 6];
  }
  // 그늘 (아래쪽 가장자리) + 배
  for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) {
    if (!g[r][q]) continue;
    if (belly && r >= 9 && q < 12 && g[r - 1] && g[r - 1][q] && (g[r + 1] || [])[q]) col[r][q] = belly;
  }
  if (deco) deco();
  for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) {
    if (!g[r][q]) continue;
    x.fillStyle = col[r][q]; x.fillRect(q, r, 1, 1);
  }
  // 눈
  x.fillStyle = "#FFFFFF"; x.fillRect(eye[0], eye[1], 2, 2);
  x.fillStyle = OUTLINE; x.fillRect(eye[0], eye[1] + 1, 1, 1);
  if (id === "flatfish") { x.fillStyle = "#FFFFFF"; x.fillRect(eye[0] + 2, eye[1] - 2, 2, 2); x.fillStyle = OUTLINE; x.fillRect(eye[0] + 2, eye[1] - 1, 1, 1); }
  // 테두리
  x.fillStyle = OUTLINE;
  for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) {
    if (g[r][q]) continue;
    const near = (g[r - 1] || [])[q] || (g[r + 1] || [])[q] || g[r][q - 1] || g[r][q + 1];
    if (near) x.fillRect(q, r, 1, 1);
  }
  fishCache[id] = cv;
  return cv;
}

// 낚을 것 고르기: 소금 30% · 물고기 30% · 다른 바다 재료 40% (코코넛은 그중 조금 더 자주)
function pickCatch() {
  const roll = Math.random();
  if (roll < SALT_CHANCE) return { item: ITEMS.find((it) => it.id === "salt") };
  if (roll < SALT_CHANCE + FISH_CHANCE) {
    const fresh = FISH.filter((f) => !me.fish.has(f.id));
    const pool = fresh.length ? fresh : FISH;
    return { fish: pool[Math.floor(Math.random() * pool.length)] };
  }
  const others = ITEMS.filter((it) => it.from === "sea" && it.id !== "salt"); // 아직 못 모은 것이 먼저
  const fresh = others.filter((it) => !me.items.has(it.id));
  const from = fresh.length ? fresh : others;
  // 코코넛은 다른 바다 재료보다 조금 더 자주 (무게 1.5, 나머지는 1)
  const wOf = (it) => SEA_WEIGHT[it.id] || 1;
  let r = Math.random() * from.reduce((n, it) => n + wOf(it), 0);
  for (const it of from) { r -= wOf(it); if (r < 0) return { item: it }; }
  return { item: from[from.length - 1] };
}

/* ---------- 낚아채는 모션 (약 1초, 흔들림·번쩍임 없음) ----------
   0~0.25초 낚싯대를 뒤로 휙 (살짝 휨) · 0.1~0.5초 물보라 · 0.2~0.9초 낚은 것이 포물선으로 캐릭터 머리 위까지.
   동작 줄이기면 모션 없이 바로 결과. */
const CATCH_MS = 950;
let catchAnim = null; // { t0, sprite, bx, by, drops: [] }
function startCatch(got) {
  const finish = () => {
    catchAnim = null;
    if (got.item) collectCore(got.item, !me.items.has(got.item.id));
    else collectFish(got.fish);
  };
  if (REDUCED) { finish(); return; }
  const bx = dispX(me) + 38, by = dispY(me) + 38; // 찌 자리 (월드 좌표)
  const drops = Array.from({ length: 12 }, (_, i) => ({
    a: -Math.PI / 2 + (i / 11 - 0.5) * 2.2, sp: 70 + (i * 37) % 60, c: i % 3 ? "#FFFFFF" : "#BFE3F5",
  }));
  catchAnim = { t0: performance.now(), sprite: got.item ? itemSprite(got.item.id) : fishSprite(got.fish.id), bx, by, drops };
  playTone("gather");
  setTimeout(finish, CATCH_MS);
}
// 낚싯대 끝이 어디까지 젖혀졌는지 (0: 앞, 1: 뒤로 다 젖힘)
function catchJerk(now) {
  if (!catchAnim) return 0;
  const t = (now - catchAnim.t0) / 1000;
  if (t < 0.25) return t / 0.25;                // 휙
  if (t < 0.7) return 1;                         // 젖힌 채로
  return Math.max(0, 1 - (t - 0.7) / 0.25);      // 천천히 돌아옴
}
// 물보라와 날아오는 것 (캐릭터·이름표 위에 그린다)
function drawCatchAnim(now) {
  if (!catchAnim) return;
  const t = (now - catchAnim.t0) / 1000;
  const bx = catchAnim.bx - cam.x, by = catchAnim.by - cam.y;
  if (t > 0.1 && t < 0.55) { // 물보라: 퐁 튀었다가 떨어지며 옅어진다
    const k = (t - 0.1) / 0.45;
    ctx.globalAlpha = 1 - k;
    for (const d of catchAnim.drops) {
      const s = d.sp * k * 0.45;
      ctx.fillStyle = d.c;
      ctx.fillRect(Math.round(bx + Math.cos(d.a) * s) - 2, Math.round(by + Math.sin(d.a) * s + 60 * k * k) - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; ctx.lineWidth = 2; // 물결
    ctx.beginPath(); ctx.ellipse(bx, by + 4, 8 + k * 16, 3 + k * 5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (t > 0.2) { // 포물선: 찌 → 캐릭터 머리 위
    const p = catchObjScreen(now);
    ctx.drawImage(catchAnim.sprite, Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
  }
}
// 낚은 것의 화면 위치 (0.2초 전에는 찌 자리). 낚싯줄도 여기를 따라간다
function catchObjScreen(now) {
  if (!catchAnim) return null;
  const t = (now - catchAnim.t0) / 1000;
  const bx = catchAnim.bx - cam.x, by = catchAnim.by - cam.y;
  const k = Math.max(0, Math.min(1, (t - 0.2) / 0.7));
  const hx = dispX(me) - cam.x, hy = dispY(me) - cam.y - CHAR_SIZE - 14;
  return {
    x: bx + (hx - bx) * k,
    y: by + (hy - by) * k - Math.sin(Math.PI * k) * 70,
    size: 26 + 14 * Math.sin(Math.PI * Math.min(1, k * 1.2)),
  };
}

// 물고기를 손에 넣었을 때: 크게 보여 주기 + 물고기 도감 + 저장 (바구니·제빵소와는 상관없음)
function collectFish(f) {
  const isNew = !me.fish.has(f.id);
  me.fish.add(f.id);
  saveItems(); // 재료와 같은 요청에 물고기 목록도 함께 (바구니에는 세지 않는다)
  me.hopUntil = performance.now() + 300;
  showFishCard(f, isNew);
  if (isNew) checkStamp(true); // 세 도감을 다 채웠으면 도장
}
let fishCardTimer = 0;
function showFishCard(f, isNew) {
  const el = $("fishCard");
  const cv = $("fishCardCanvas");
  const x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, cv.width, cv.height);
  x.drawImage(fishSprite(f.id), 0, 0, cv.width, cv.height);
  $("fishCardTitle").textContent = `${josaOf(f.name, "을", "를")} 낚았어요!`;
  $("fishCardText").textContent = isNew ? "물고기 도감에 들어갔어요." : "또 만났어요. 반가워요!";
  el.classList.remove("hidden", "out");
  void el.offsetWidth;
  el.classList.add("in");
  if (isNew) playTone("dex");
  clearTimeout(fishCardTimer);
  fishCardTimer = setTimeout(closeFishCard, 2600);
}
function closeFishCard() {
  const el = $("fishCard");
  if (el.classList.contains("hidden")) return;
  clearTimeout(fishCardTimer);
  el.classList.remove("in");
  el.classList.add("out");
  setTimeout(() => { el.classList.add("hidden"); el.classList.remove("out"); }, 300);
}

// 서버가 보내 준 물고기 목록 + 이 컴퓨터에 남은 같은 학생의 기록을 합친다
// (새 Code.gs를 배포하기 전에 낚은 물고기도 잃지 않고, 다음 저장 때 시트로 올라간다)
function applyServerFish(res) {
  let local = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (saved && saved.id === res.id) local = parseFish((saved.fish || []).join(","));
  } catch (e) { /* 무시 */ }
  me.fish = new Set([...parseFish(res.fish), ...local]);
}

/* ============================================================
   가방 · 빵 도감 · 내 빵 선반 · 도장
   - 도감(me.items): 한 번이라도 모은 재료의 기록. 줄어들지 않는다.
   - 가방(me.bag): 지금 가진 재료 개수 { wheat: 3, milk: 0 }. 얻을 때 +1, 소금빵·머랭 케이크를 완성하면 쓴 만큼 -1 (0 아래로 안 내려감)
   - 빵 도감(me.breads): 처음 구운 빵 종류. 선반(me.shelf): 최근 24개. 도장(me.stamp): 세 도감을 다 채우면 한 번
   - 저장: 시트 친구들 탭 "가방"·"빵도감" 칸 (재료 저장 요청 action:"items"에 같이 실어 보낸다) + 이 컴퓨터
   ============================================================ */
const BAG_MAX = 999;
const SHELF_MAX = 24;
const BAKED = [
  { id: "cake",   name: "케이크" },
  { id: "salt",   name: "소금빵" },
  { id: "cookie", name: "쿠키" },
];
const bakedId = (k) => (k === "ginger" ? "cookie" : k === "meringue" ? "cake" : k); // 예전 빵 → 지금 도감 칸
const bagCount = (id) => Math.max(0, Number(me.bag[id]) || 0);
function bagAdd(id, n) { me.bag[id] = Math.max(0, Math.min(BAG_MAX, bagCount(id) + n)); }

// 가방 글자: "wheat:3,milk:0" (0개도 남겨 둔다: "처음 시작"과 "다 써서 0개"를 헷갈리지 않게)
function encodeBag() {
  return ITEMS.filter((it) => me.bag[it.id] !== undefined).map((it) => it.id + ":" + bagCount(it.id)).join(",");
}
function parseBag(text) {
  const o = {};
  String(text || "").split(",").forEach((t) => {
    const m = /^([a-z]+):(\d+)$/.exec(t.trim());
    if (m && ITEMS.some((v) => v.id === m[1])) o[m[1]] = Math.min(BAG_MAX, Number(m[2]));
  });
  return o;
}

// 선반의 빵 한 개 ↔ 짧은 글자 (s / g.모양.눈단추입 / m.크림.토핑+토핑.뿌리기)
function shelfToText(e) {
  if (e.kind === "salt") return "s";
  // 케이크·쿠키는 시트가 받는 글자(영문·숫자·-)로 짧게: 재료 1글자(ITEMS 순서, 36진수) + 자리 2글자
  if (e.kind === "cake") return "k." + ((e.tops || []).map((t) => shelfCode(t.id) + shelfPos(t.x) + shelfPos(t.y)).join("") || "-");
  if (e.kind === "cookie") return "c." + (e.tops || []).map((t) => {
    const c = typeof t === "string" ? { shape: "O", top: t } : t || { shape: "O" };
    const f = c.face || {};
    return c.shape === "M" ? "M" + [f.e, f.n, f.m, f.b].map((v) => Math.min(9, v | 0)).join("") : (c.shape || "O") + (c.top ? shelfCode(c.top) : "-");
  }).join("");
  if (e.kind === "meringue") return ["m", e.cream || "-", (e.tops || []).join("+") || "-", e.drizzle || "-"].join(".");
  const d = e.decor || {};
  return ["g", e.shape || "man", `${d.eyes ? 1 : 0}${d.buttons ? 1 : 0}${d.mouth ? 1 : 0}`].join(".");
}
const shelfCode = (id) => Math.max(0, ITEMS.findIndex((v) => v.id === id)).toString(36); // 새 재료는 ITEMS 끝에만 더한다 (순서가 곧 저장 글자)
const shelfId = (ch) => { const i = parseInt(ch, 36); return Number.isNaN(i) || !ITEMS[i] ? null : ITEMS[i].id; };
const shelfPos = (n) => Math.round((Math.max(-100, Math.min(100, n)) + 100) / 200 * 35).toString(36); // -100~100 → 0~z
const shelfUnpos = (ch) => { const i = parseInt(ch, 36); return Number.isNaN(i) ? 0 : Math.round(i / 35 * 200 - 100); };
function shelfFromText(t) {
  const p = String(t || "").split(".");
  if (p[0] === "s") return { kind: "salt" };
  if (p[0] === "k") {
    const v = p[1] || "", tops = [];
    for (let i = 0; i + 2 < v.length && tops.length < 10; i += 3) { const id = shelfId(v[i]); if (id) tops.push({ id, x: shelfUnpos(v[i + 1]), y: shelfUnpos(v[i + 2]) }); }
    return { kind: "cake", tops };
  }
  if (p[0] === "c") {
    const v = p[1] || "", tops = [];
    if (/^[OMSH]/.test(v)) { // 새 글자: 모양 + 재료(또는 얼굴 4자리)
      for (let i = 0; i < v.length && tops.length < 6;) {
        const sh = v[i];
        if (sh === "M") { const d = v.slice(i + 1, i + 5).split("").map((ch) => parseInt(ch, 10) || 0); tops.push({ shape: "M", top: null, face: { e: d[0] || 0, n: d[1] || 0, m: d[2] || 0, b: d[3] || 0 } }); i += 5; }
        else if ("OSH".includes(sh)) { tops.push({ shape: sh, top: shelfId(v[i + 1]), face: null }); i += 2; }
        else i++;
      }
    } else v.slice(0, 6).split("").forEach((ch) => tops.push({ shape: "O", top: ch === "-" ? null : shelfId(ch), face: null })); // 예전 글자: 동그란 쿠키
    return { kind: "cookie", tops };
  }
  if (p[0] === "m") {
    return {
      kind: "meringue",
      cream: CREAMS.some((c) => c.id === p[1]) ? p[1] : null,
      tops: p[2] && p[2] !== "-" ? p[2].split("+").filter((id) => TOPPINGS.includes(id)).slice(0, TOPPING_MAX) : [],
      drizzle: DRIZZLES.some((d) => d.id === p[3]) ? p[3] : null,
    };
  }
  if (p[0] === "g") {
    const f = p[2] || "000";
    return { kind: "ginger", shape: /^[a-z]+$/.test(p[1] || "") ? p[1] : "man", decor: { eyes: f[0] === "1", buttons: f[1] === "1", mouth: f[2] === "1" } };
  }
  return null;
}
// 빵도감 글자: "dex=ginger,salt;stamp=1;shelf=s,g.man.111,m.fresh.strawberry+blueberry.choco"
function encodeBread() {
  return `dex=${BAKED.filter((b) => me.breads.has(b.id)).map((b) => b.id).join(",")};stamp=${me.stamp ? 1 : 0};shelf=${me.shelf.slice(-SHELF_MAX).map(shelfToText).join(",")}`;
}
function parseBread(text) {
  const out = { dex: new Set(), stamp: false, shelf: [] };
  String(text || "").split(";").forEach((part) => {
    const i = part.indexOf("=");
    if (i < 0) return;
    const k = part.slice(0, i), v = part.slice(i + 1);
    if (k === "dex") v.split(",").forEach((id) => { id = bakedId(id); if (BAKED.some((b) => b.id === id)) out.dex.add(id); });
    else if (k === "stamp") out.stamp = v === "1";
    else if (k === "shelf") out.shelf = v.split(",").map(shelfFromText).filter(Boolean).slice(-SHELF_MAX);
  });
  return out;
}

// 내 빵 선반 (예전에는 이 컴퓨터에만 저장했다 → 이제 시트의 "빵도감" 칸에도)
const bakeKey = () => `happybread_bake_${CLASS}_${me.id || me.name || "guest"}`;
function loadOldShelf() { // 예전 버전이 이 컴퓨터에 남긴 선반
  try { const v = JSON.parse(localStorage.getItem(bakeKey()) || "[]"); return Array.isArray(v) ? v.filter((e) => e && e.kind) : []; }
  catch (e) { return []; }
}
function loadBakes() { return me.shelf; }
function saveBakeEntry(entry) {
  me.shelf.push(entry);
  me.shelf = me.shelf.slice(-SHELF_MAX); // 최근 24개까지
}

// 이 컴퓨터에도 함께 기억 (같은 학생이 다시 들어올 때, 새 Code.gs 배포 전에도 잃지 않게)
function saveLocalBag() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    saved.bag = { ...me.bag };
    saved.breadDex = encodeBread();
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch (e) { /* 무시 */ }
}

// 입장할 때: 시트의 가방·빵도감 + 이 컴퓨터에 남은 같은 학생 기록을 합친다
// - 가방: 시트에 있으면 시트 그대로. 없으면 이 컴퓨터 기록, 그것도 없으면 도감 재료를 1개씩 넣고 시작
// - 빵 도감·도장은 합치고, 선반은 시트 → 이 컴퓨터 → 예전 선반 순서로 쓴다
// - 시트에 없던 것이 생겼으면 재료 저장 요청으로 한 번 올려 둔다
function applyServerBagBread(res) {
  let saved = null;
  try { const v = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); if (v && v.id === res.id) saved = v; } catch (e) { /* 무시 */ }
  const serverHas = res.bag !== undefined; // 새 Code.gs + 초기설정 뒤에만 실려 온다
  let push = false;
  if (serverHas && String(res.bag).trim()) me.bag = parseBag(res.bag);
  else {
    me.bag = saved && saved.bag && typeof saved.bag === "object"
      ? parseBag(Object.keys(saved.bag).map((k) => k + ":" + saved.bag[k]).join(","))
      : {};
    push = serverHas;
  }
  for (const id of me.items) {
    if (me.bag[id] === undefined && ITEMS.some((v) => v.id === id)) { me.bag[id] = 1; push = serverHas; } // 도감에 있는 재료는 1개씩
  }
  const sv = parseBread(serverHas ? res.breadDex : "");
  const lv = parseBread(saved && saved.breadDex);
  const old = loadOldShelf();
  me.shelf = sv.shelf.length ? sv.shelf : lv.shelf.length ? lv.shelf : old.slice(-SHELF_MAX);
  me.breads = new Set([...sv.dex, ...lv.dex]);
  for (const e of [...me.shelf, ...old]) if (BAKED.some((b) => b.id === bakedId(e.kind))) me.breads.add(bakedId(e.kind));
  me.stamp = sv.stamp || lv.stamp;
  if (serverHas && encodeBread() !== String(res.breadDex || "")) push = true;
  saveLocalBag();
  if (push) saveItems(); // 이 컴퓨터에만 있던 기록을 시트로 (재료 저장 요청 1번)
  setTimeout(() => checkStamp(true), 2500); // 이미 세 도감을 다 채운 학생은 들어와서 한 번
}

// 세 도감(재료·물고기·빵)을 다 채우면 칭찬과 도장 한 번
function dexAllDone() {
  return ITEMS.every((it) => me.items.has(it.id)) && FISH.every((f) => me.fish.has(f.id)) && BAKED.every((b) => me.breads.has(b.id));
}
function checkStamp(save) {
  if (me.stamp || !dexAllDone()) return false;
  me.stamp = true;
  showPraise("최고예요!", "재료·물고기·빵 도감을 다 채웠어요! 도장을 받았어요", true);
  if (save) saveItems();
  else saveLocalBag();
  return true;
}

// 쓴 재료를 쉬운 말로: "밀 1개, 우유 1개"
function useText(use) {
  return ITEMS.filter((it) => use[it.id]).map((it) => `${it.name} ${use[it.id]}개`).join(", ");
}
// 머랭 케이크에 지금까지 고른 재료 (skip: 그 단계에서 바꾸는 중인 것은 빼고 센다)
function meringueUse(s, skip) {
  const u = {};
  const add = (id) => { u[id] = (u[id] || 0) + 1; };
  MERINGUE_NEEDS.forEach((n) => add(n.id));
  const cr = CREAMS.find((c) => c.id === s.cream);
  if (cr && skip !== "cream") cr.needs.forEach(add);
  (s.tops || []).forEach(add);
  const dz = DRIZZLES.find((d) => d.id === s.drizzle);
  if (dz && skip !== "drizzle") add(dz.need);
  return u;
}
const bagLeft = (s, id, skip) => bagCount(id) - (meringueUse(s, skip)[id] || 0);
// 모자랄 때 안내: 도감에 있으면 "1개 더", 처음이면 "아직 없어요"
function needMore(id) {
  const nm = itemName(id);
  return me.items.has(id) ? `${josaOf(nm, "이", "가")} 1개 더 필요해요. ${itemHint(id)}.` : `${josaOf(nm, "은", "는")} 아직 없어요. ${itemHint(id)}.`;
}

function setCooldown(key, c, r, durMin) {
  cooldowns[key] = { t: Date.now() + durMin * 60 * 1000, c, r };
  try { localStorage.setItem(GATHER_KEY, JSON.stringify(cooldowns)); } catch (e) { /* 무시 */ }
}

// 나뭇잎이 흩날린다
function spawnLeaves(sx, sy, kind) {
  const cols = kind === "B" ? ["#7CC576", "#E8453C", "#58B368"] :
               kind === "W" ? ["#E8C060", "#D9A868", "#F6D44C"] :
                              ["#7CC576", "#58B368", "#9BDB8E"];
  for (let i = 0; i < 9; i++) {
    particles.push({
      x: sx + (Math.random() * 56 - 28), y: sy + Math.random() * 20,
      vx: Math.random() * 40 - 20, vy: 20 + Math.random() * 40,
      life: 0.8 + Math.random() * 0.5,
      color: cols[i % 3],
    });
  }
}

// 나무 흔들기: 흔들림 → 잎 → 열매가 떨어져 통통 → 줍기
function doShake(spot) {
  if (!VILLAGE_CFG.gatherOpen) { showToast("지금은 수업 시간이에요. 쉬는 시간에 다시 와요"); return; }
  if (coolLeft(spot.key) > 0) return;
  const t = spot.tree;
  // 나무마다 쉬는 시간이 ±1~2분씩 조금씩 다르다 (사람마다 따로)
  const durMin = Math.max(1, VILLAGE_CFG.restMin + ((hash2(t.c, t.r) % 5) - 2));
  setCooldown(spot.key, t.c, t.r, durMin);
  me.path = [];
  faceDir(me, (t.c + 0.5) * TILE - me.x, (t.r + 0.5) * TILE - me.y);
  shakeUntil[t.c + "," + t.r] = performance.now() + 700;
  const topY = t.kind === "P" ? (t.r + 1) * TILE - 70 : (t.r + 1) * TILE - 34;
  spawnLeaves((t.c + 0.5) * TILE - cam.x, topY - cam.y, t.kind);
  const pick = pickFrom("tree");
  dropAnims.push({
    pick, isNew: !me.items.has(pick.id),
    x: (t.c + 0.5) * TILE + (Math.random() * 18 - 9),
    y: topY, vy: 20,
    groundY: (t.r + 1) * TILE + 8,
    bounced: false, settleAt: 0, startAt: performance.now() + 420,
  });
}

// 예전 기록이 남아 있어도 낚시 쉬기는 1분을 넘지 않는다
function seaCoolLeft() {
  return Math.min(coolLeft("sea"), FISH_REST_MIN * 60 * 1000);
}

/* ---------- 낚시 (낚시 자리에 앉아서: 던지기 → 찌 4~8초 → 당기기) ----------
   me.fishing: null | { phase: "wait", biteAt, fakeAt } | { phase: "bite" }
   - 기다리는 시간은 매번 4~8초 사이에서 달라져요.
   - 진짜 입질 전에 0~1번 "가짜 입질"(찌가 작게 한 번 톡)이 있어요. "!"·소리·버튼은 없어요.
   - 동작 줄이기면 가짜 입질 없이, 시간이 되면 바로 "!"가 나와요.
   - 당기기 버튼은 계속 기다려요. 늦게 눌러도 놓치지 않아요.
   - 일어나거나 걸으면 낚시가 멈춰요. */
function fishState(now) {
  if (!VILLAGE_CFG.gatherOpen) { // 수업 시간에는 버튼이 없다
    if (me.fishing) { me.fishing = null; sendMyPos(true); } // 친구 화면의 낚싯대도 거둔다
    return null;
  }
  if (catchAnim) return null; // 낚아채는 중에는 버튼을 숨긴다
  if (me.fishing && me.fishing.phase === "game") return null; // 물결 맞추기 중에는 버튼 없이 화면을 누른다
  if (me.fishing && me.fishing.phase === "wait") {
    if (now < me.fishing.biteAt) return null; // 찌를 보며 기다리는 중 (버튼 없음)
    me.fishing = { phase: "bite" };
    playTone("gather"); // 물었다는 알림 소리
  }
  if (me.fishing && me.fishing.phase === "bite") return { mode: "pull" };
  if (dropAnims.length > 0) return null;
  const left = seaCoolLeft();
  if (left > 0) return { mode: "rest", n: Math.ceil(left / 60000) };
  return { mode: "cast" };
}

function updateFishButton(btn, now) {
  const st = fishState(now);
  if (!st) {
    if (gatherSpot) { gatherSpot = null; btn.classList.add("hidden"); }
    return;
  }
  const key = "fish_" + st.mode + "_" + (st.n || 0);
  if (!gatherSpot || gatherSpot.key !== key || btn.classList.contains("hidden")) {
    if (st.mode === "cast") setBtnIcon(btn, "rod", "던지기");
    else if (st.mode === "pull") setBtnIcon(btn, "rod", "당기기");
    else setBtnIcon(btn, "sprout", `${st.n}분 쉬어요`);
    btn.classList.remove("closed");
    btn.classList.remove("hidden");
  }
  gatherSpot = { type: "fish", key, mode: st.mode };
  // 찌와 낚싯줄을 가리지 않게 캐릭터 아래(바다 위)에 띄운다
  btn.style.left = (dispX(me) - cam.x) + "px";
  btn.style.top = (dispY(me) - cam.y + 72) + "px";
}

function fishAction(mode) {
  const b = me.sitting && me.sitting.bench.fishing ? me.sitting.bench : null;
  if (!b) return;
  if (mode === "rest") {
    const n = Math.max(1, Math.ceil(seaCoolLeft() / 60000));
    showToast(`물고기가 쉬고 있어요. ${n}분 뒤에 다시 해 봐요`);
    return;
  }
  if (mode === "cast") {
    if (me.fishing || !VILLAGE_CFG.gatherOpen || seaCoolLeft() > 0) return;
    const t0 = performance.now();
    const biteAt = t0 + 4000 + Math.random() * 4000; // 4~8초
    // 가짜 입질 0~1번: 던지고 1.5초 뒤부터, 진짜 입질 1.5초 전까지 사이 (동작 줄이기면 없음)
    const fakeAt = !REDUCED && Math.random() < 0.5 ? t0 + 1500 + Math.random() * Math.max(0, biteAt - t0 - 3000) : 0;
    me.fishing = { phase: "wait", biteAt, fakeAt };
    sendMyPos(true); // 친구 화면에 낚싯대와 찌
  } else if (mode === "pull") {
    if (!me.fishing || me.fishing.phase !== "bite") return;
    const got = pickCatch(); // 바다 재료 또는 물고기 (꽝 없음)
    if (needsRipple(got)) {
      startRipple(got); // 물고기: 찌 위에서 물결 맞추기 (동그라미 3개를 채우면 낚는다)
    } else {
      me.fishing = null;
      myCaught = (got.item ? "i:" + got.item.id : "f:" + got.fish.id) + ":" + Date.now().toString(36).slice(-5);
      sendMyPos(true); // 친구 화면: 낚싯대가 사라지고 머리 위에 낚은 것
      setCooldown("sea", b.c, b.r + 1, FISH_REST_MIN); // 자리 바로 아래 바다 칸
      startCatch(got);         // 낚아채는 모션 뒤에 결과 (동작 줄이기면 바로)
    }
  } else return;
  gatherSpot = null;
  $("gatherBtn").classList.add("hidden");
}


/* ============================================================
   물결 맞추기 — 물고기를 낚을 때마다 (재료는 한 번에). 찌 위에서 바로
   - 찌 둘레의 반짝이는 목표 원 + 바깥에서 천천히 작아지는 동그란 물결
   - 물결이 목표 원에 겹칠 때 화면 아무 곳이나 / 스페이스바 → "좋아요!" 동그라미 하나
   - 동그라미 3개 → 지금의 낚아채는 모션 그대로
   - 실패 없음: 어긋나면 "다시 와요" + 다음 물결은 20% 느리고 맞는 폭 +3px.
     어긋남이 모두 4번이면 그다음 물결부터는 목표에 닿을 때 저절로 "좋아요!"
   - 시간 제한 없음. 동작 줄이기면 미니게임 없이 바로 낚는다
   ============================================================ */
const RIPPLE = { R0: 72, TARGET: 16, SPEED0: 35, TOL0: 8, TOL_MAX: 17, SLOW: 0.8, GAP_MS: 600, AUTO_AFTER: 4, NEED: 3 };
let rippleGame = null; // { got, filled, misses, speed, tol, waveT0, gapUntil, msg: {text, kind, at}, startAt }
let myFloatPos = null; // 내 찌 자리 (화면 좌표, drawRod가 매 프레임 적는다)

function needsRipple(got) {
  return false; // 동그라미 과녁은 쓰지 않는다: 찌가 쏙 잠기면 당기기 한 번으로 낚는다 (2026-12-11)
}
function startRipple(got) {
  const now = performance.now();
  rippleGame = { got, filled: 0, misses: 0, speed: RIPPLE.SPEED0, tol: RIPPLE.TOL0, waveT0: now + 700, gapUntil: now + 700, msg: null, startAt: now };
  me.fishing = { phase: "game" };
}
function rippleRadius(g, now) { return RIPPLE.R0 - g.speed * Math.max(0, now - g.waveT0) / 1000; }
function rippleNext(g, now, good) {
  g.msg = { text: good ? "좋아요!" : "다시 와요", kind: good ? "good" : "again", at: now };
  if (good) { g.filled++; playTone("gather"); }
  else {
    g.misses++;
    g.speed *= RIPPLE.SLOW;
    g.tol = Math.min(RIPPLE.TOL_MAX, g.tol + 3);
  }
  if (g.filled >= RIPPLE.NEED) { finishRipple(); return; }
  g.gapUntil = now + RIPPLE.GAP_MS;
  g.waveT0 = g.gapUntil;
}
function rippleTap() {
  const g = rippleGame;
  if (!g) return;
  const now = performance.now();
  if (now < g.gapUntil) return; // 다음 물결이 오기 전에는 세지 않는다
  const r = rippleRadius(g, now);
  rippleNext(g, now, Math.abs(r - RIPPLE.TARGET) <= g.tol || g.misses >= RIPPLE.AUTO_AFTER);
}
// 매 프레임: 일어나거나 걸으면 끝(낚지 않음), 물결이 목표를 지나가면 어긋남 / 저절로 맞추기
function updateRipple(now) {
  const g = rippleGame;
  if (!g) return;
  if (!me.fishing || me.fishing.phase !== "game" || !me.sitting || !me.sitting.bench.fishing) { rippleGame = null; return; }
  if (now < g.gapUntil) return;
  const r = rippleRadius(g, now);
  if (g.misses >= RIPPLE.AUTO_AFTER) { if (r <= RIPPLE.TARGET) rippleNext(g, now, true); return; }
  if (r < RIPPLE.TARGET - g.tol) rippleNext(g, now, false); // 누르지 않고 지나갔어요
}
function finishRipple() {
  const g = rippleGame;
  rippleGame = null;
  const b = me.sitting && me.sitting.bench;
  me.fishing = null;
  myCaught = "f:" + g.got.fish.id + ":" + Date.now().toString(36).slice(-5);
  sendMyPos(true); // 친구 화면: 낚싯대가 사라지고 머리 위에 낚은 것
  if (b) setCooldown("sea", b.c, b.r + 1, FISH_REST_MIN);
  startCatch(g.got); // 지금의 낚아채는 모션 그대로
}

// 그리기: 목표 원(반짝이 별 4개가 천천히 돈다) + 작아지는 물결 + 동그라미 3개 + 글씨
function drawRippleGame(now) {
  const g = rippleGame;
  if (!g || !myFloatPos) return;
  const cx = myFloatPos.x, cy = myFloatPos.y + 2;
  // 목표 원
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255, 224, 138, 0.95)";
  ctx.beginPath(); ctx.arc(cx, cy, RIPPLE.TARGET, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.beginPath(); ctx.arc(cx, cy, RIPPLE.TARGET - 3, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = now / 1800 + i * Math.PI / 2;
    const sx = cx + Math.cos(a) * RIPPLE.TARGET, sy = cy + Math.sin(a) * RIPPLE.TARGET;
    ctx.fillStyle = "#FFF4C2"; ctx.fillRect(sx - 1, sy - 4, 2, 8); ctx.fillRect(sx - 4, sy - 1, 8, 2);
  }
  // 물결 (다음 물결 전에는 없음). 목표에 가까워지면 조금 진해진다 (깜빡임 없음)
  if (now >= g.gapUntil) {
    const r = rippleRadius(g, now);
    if (r > 2) {
      const near = Math.abs(r - RIPPLE.TARGET) <= g.tol;
      ctx.lineWidth = 4; ctx.strokeStyle = near ? "rgba(127, 214, 190, 0.98)" : "rgba(159, 220, 194, 0.85)";
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, r - 3), 0, Math.PI * 2); ctx.stroke();
    }
  }
  // 동그라미 3개 (찌 아래 바다 위)
  const dy = cy + RIPPLE.R0 + 22;
  for (let i = 0; i < RIPPLE.NEED; i++) {
    const dx = cx + (i - 1) * 34;
    ctx.lineWidth = 3; ctx.strokeStyle = OUTLINE;
    ctx.fillStyle = i < g.filled ? "#FFD66B" : "rgba(255,255,255,0.9)";
    ctx.beginPath(); ctx.arc(dx, dy, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (i < g.filled) { ctx.fillStyle = "#FFF4C2"; ctx.fillRect(dx - 5, dy - 6, 4, 4); }
  }
  // 글씨: 처음 안내 → 그다음은 "좋아요!" / "다시 와요" (1초)
  let text = "", col = "#5B3A1E";
  if (g.msg && now - g.msg.at < 1000) { text = g.msg.text; col = g.msg.kind === "good" ? "#2F8F6B" : "#7A63B8"; }
  else if (!g.filled && !g.misses) text = "물결이 반짝이 원에 닿을 때 눌러요!";
  if (!text) return;
  ctx.font = "bold 22px 'Malgun Gothic', sans-serif";
  const lines = wrapLines(text, Math.min(300, canvas.width - 40));
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 24, h = lines.length * 30 + 10;
  const bx = Math.max(10, Math.min(canvas.width - w - 10, cx - w / 2)), by = dy + 22;
  ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(bx, by, w, h, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, bx + w / 2, by + 20 + i * 30));
}

// 땅의 반짝이는 재료 줍기
function pickGround(spot) {
  const pick = pickFrom("ground");
  const isNew = !me.items.has(pick.id);
  groundSpots = groundSpots.filter((s) => s !== spot.spot);
  collectCore(pick, isNew);
}

$("gatherBtn").addEventListener("click", () => {
  const spot = gatherSpot;
  if (!spot || GAL.on) return; // 음악당·미술관 안에서는 줍지 않는다
  if (spot.type === "tree") doShake(spot);
  else if (spot.type === "fish") fishAction(spot.mode);
  else if (spot.type === "animal") pickAnimal(spot);
  else pickGround(spot);
});

// 젖소에서 우유, 닭에서 달걀 (동물마다 1분 쉰다)
function pickAnimal(spot) {
  if (coolLeft(spot.key) > 0) return;
  const pick = ITEMS.find((it) => it.id === (spot.kind === "cow" ? "milk" : "egg"));
  const isNew = !me.items.has(pick.id);
  setCooldown(spot.key, undefined, undefined, ANIMAL_REST_MIN);
  collectCore(pick, isNew);
}

/* ============================================================
   마을 제빵소 — 진저브레드 쿠키 굽기 체험
   계량 → 반죽 → 모양 → 굽기 → 꾸미기 → 완성. 실패와 시간 제한이 없다.
   저장은 완성했을 때 한 번, 이 컴퓨터에만 (반·학생마다 따로).
   ============================================================ */
const BAKE_INGS = [         // 진저브레드 계량 재료
  { name: "밀가루", josa: "를" },
  { name: "설탕",   josa: "을" },
];
const SALT_INGS = [         // 소금빵 계량 재료
  { name: "밀가루", josa: "를" },
  { name: "우유",   josa: "를" },
];
// 소금빵에 필요한 도감 재료 (구워도 없어지지 않는다)
const SALT_NEEDS = [
  { id: "wheat",  name: "밀",  ga: "이", hint: "나무를 흔들어 봐요" },
  { id: "butter", name: "버터", ga: "가", hint: "반짝이를 찾아봐요" },
  { id: "milk",   name: "우유", ga: "가", hint: "젖소에게 가 봐요" },
  { id: "egg",    name: "달걀", ga: "이", hint: "닭에게 가 봐요" },
  { id: "salt",   name: "소금", ga: "이", hint: "바다에서 낚시해 봐요" },
];
const BAKE_MAX_G = 160;     // 저울 끝 (10g 단위). 목표가 150g까지라 넘칠 자리를 둔다

// 할 때마다 목표가 바뀐다 (10g 단위, 20~150g). 한 재료는 넘치게 담긴 채로 시작해서 덜기로 맞춘다
function makeBakeRecipe(ings) {
  ings = ings || BAKE_INGS;
  const overIdx = Math.floor(Math.random() * ings.length);
  return ings.map((ing, i) => {
    if (i === overIdx) {
      const target = (2 + Math.floor(Math.random() * 11)) * 10; // 20~120g (넘칠 자리가 있게)
      const maxOver = Math.min(4, (BAKE_MAX_G - target) / 10);
      const start = target + (1 + Math.floor(Math.random() * maxOver)) * 10; // 10~40g 넘치게
      return { ...ing, target, start };
    }
    return { ...ing, target: (2 + Math.floor(Math.random() * 14)) * 10, start: 0 }; // 20~150g
  });
}
const BAKE_OVEN_MS = 5000;  // 오븐 5초
let bake = null;            // { step, ingIdx, grams, needle, knead, shape, decor, ovenT0, saved }

// 내 빵 선반 저장: loadBakes·saveBakeEntry (가방·빵 도감과 함께 시트 "빵도감" 칸에)

// 진저브레드 쿠키 그림 (모양 3가지 × 꾸미기 × 굽기 전/후)
const cookieCache = {};
function cookieSprite(shape, decor, baked) {
  const d = decor || {};
  const key = [shape, d.eyes ? 1 : 0, d.buttons ? 1 : 0, d.mouth ? 1 : 0, baked ? 1 : 0].join("_");
  if (cookieCache[key]) return cookieCache[key];
  const N = 26;
  const cv = document.createElement("canvas");
  cv.width = N; cv.height = N;
  const x = cv.getContext("2d");
  const g = Array.from({ length: N }, () => new Array(N).fill(0));
  const rect = (c0, r0, w, h) => {
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++)
      if (c >= 0 && r >= 0 && c < N && r < N) g[r][c] = 1;
  };
  let face = { ex1: 11, ex2: 14, ey: 4, mx: 12, my: 6, b1: [12, 10], b2: [12, 13] };
  if (shape === "man") {
    rect(9, 1, 8, 7);                     // 머리
    rect(7, 8, 12, 8);                    // 몸
    rect(3, 8, 4, 4); rect(19, 8, 4, 4);  // 팔
    rect(8, 16, 4, 8); rect(14, 16, 4, 8); // 다리
    face = { ex1: 11, ex2: 14, ey: 3, mx: 12, my: 5, b1: [12, 10], b2: [12, 13] };
  } else if (shape === "star") {
    for (let r = 0; r < 21; r++) {        // 네 꼭짓점 별 (마름모)
      const w = 21 - 2 * Math.abs(r - 10);
      if (w > 0) rect(13 - Math.floor(w / 2), 2 + r, w, 1);
    }
    rect(3, 11, 21, 3);
    face = { ex1: 10, ex2: 14, ey: 9, mx: 11, my: 13, b1: [12, 16], b2: [12, 18] };
  } else { // tree
    rect(11, 1, 4, 3);
    rect(8, 4, 10, 5); rect(5, 9, 16, 6); rect(2, 15, 22, 6);
    rect(11, 21, 4, 3);                   // 줄기
    face = { ex1: 10, ex2: 14, ey: 10, mx: 11, my: 13, b1: [8, 17], b2: [17, 17] };
  }
  const body = baked ? "#C98A6B" : "#DFC091";
  const light = baked ? "#D9A05F" : "#EDD4A8";
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (!g[r][c]) continue;
    x.fillStyle = r <= 3 || !(g[r - 1] || [])[c] ? light : body;
    x.fillRect(c, r, 1, 1);
  }
  // 꾸미기: 아이싱 눈 · 사탕 단추 · 웃는 입
  if (d.eyes) {
    x.fillStyle = "#FFF6E6"; x.fillRect(face.ex1, face.ey, 2, 2); x.fillRect(face.ex2, face.ey, 2, 2);
    x.fillStyle = "#3B2512"; x.fillRect(face.ex1 + 1, face.ey + 1, 1, 1); x.fillRect(face.ex2 + 1, face.ey + 1, 1, 1);
  }
  if (d.mouth) {
    x.fillStyle = "#FFF6E6";
    x.fillRect(face.mx, face.my + 1, 1, 1); x.fillRect(face.mx + 1, face.my + 2, 2, 1); x.fillRect(face.mx + 3, face.my + 1, 1, 1);
  }
  if (d.buttons) {
    x.fillStyle = "#F77C9A"; x.fillRect(face.b1[0], face.b1[1], 2, 2);
    x.fillStyle = "#7FD8BE"; x.fillRect(face.b2[0], face.b2[1], 2, 2);
  }
  x.fillStyle = OUTLINE;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  cookieCache[key] = cv;
  return cv;
}

// 큰 저울: 받침 + 반원 눈금판 + 바늘. 목표 칸은 초록 띠 + ✓, 넘친 칸은 회색 점선 (빨강 없음)
function drawBakeScale(x2, w, h, grams, target) {
  const choco = "#5B3A1E";
  const MAXN = BAKE_MAX_G / 10;
  const nOf = (gr) => Math.max(0, Math.min(MAXN, gr / 10));
  const ang = (n) => -Math.PI / 2 + (-Math.PI / 3 + (n / MAXN) * (2 * Math.PI / 3));
  const cx = w / 2;
  const baseH = Math.round(h * 0.16);
  const cy = h - baseH - 8;
  const R = Math.min(w / 2 - 12, cy - 10);
  x2.fillStyle = "#C9A47A"; x2.strokeStyle = choco; x2.lineWidth = 3;
  x2.beginPath(); x2.roundRect(cx - R * 0.8, h - baseH - 4, R * 1.6, baseH, 8); x2.fill(); x2.stroke();
  x2.fillStyle = "#FFF8EA";
  x2.beginPath(); x2.moveTo(cx - R, cy); x2.arc(cx, cy, R, Math.PI, 0); x2.closePath(); x2.fill(); x2.stroke();
  const tN = nOf(target);
  x2.strokeStyle = "#7CC47F"; x2.lineWidth = R * 0.22; // 목표 초록 띠
  x2.beginPath(); x2.arc(cx, cy, R * 0.8, ang(tN - 0.5), ang(tN + 0.5)); x2.stroke();
  if (tN + 0.5 < MAXN) { // 넘친 칸 회색 점선
    x2.strokeStyle = "#A8A29A"; x2.lineWidth = 4; x2.setLineDash([6, 6]);
    x2.beginPath(); x2.arc(cx, cy, R * 0.8, ang(tN + 0.5), ang(MAXN)); x2.stroke();
    x2.setLineDash([]);
  }
  x2.strokeStyle = choco; x2.lineWidth = 3;
  for (let n = 0; n <= MAXN; n++) { // 눈금
    const a = ang(n);
    x2.beginPath();
    x2.moveTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92);
    x2.lineTo(cx + Math.cos(a) * R * (n === tN ? 0.66 : 0.76), cy + Math.sin(a) * R * (n === tN ? 0.66 : 0.76));
    x2.stroke();
  }
  const ta = ang(tN); // 목표 ✓
  x2.fillStyle = "#2F6B33"; x2.font = `900 ${Math.round(R * 0.24)}px sans-serif`;
  x2.textAlign = "center"; x2.textBaseline = "middle";
  x2.fillText("✓", cx + Math.cos(ta) * R * 0.5, cy + Math.sin(ta) * R * 0.5);
  const na = ang(nOf(grams)); // 바늘 + 축
  x2.strokeStyle = choco; x2.lineWidth = 5; x2.lineCap = "round";
  x2.beginPath(); x2.moveTo(cx, cy); x2.lineTo(cx + Math.cos(na) * R * 0.86, cy + Math.sin(na) * R * 0.86); x2.stroke();
  x2.lineCap = "butt";
  x2.fillStyle = "#F6C244";
  x2.beginPath(); x2.arc(cx, cy, 9, 0, Math.PI * 2); x2.fill(); x2.stroke();
}

// 오븐: 몸통 + 손잡이 + 창. 불빛은 투명도만 천천히 변한다 (빨강 없음)
function drawBakeOven(x2, w, h, rise, glow, drawCookieAt) {
  const choco = "#5B3A1E";
  const k = Math.max(0, Math.min(1, rise));
  x2.lineWidth = 4; x2.strokeStyle = choco;
  const bx = 40, by = 6, bw = w - 80, bh = h - 14;
  x2.fillStyle = "#E9D3B0";
  x2.beginPath(); x2.roundRect(bx, by, bw, bh, 18); x2.fill(); x2.stroke();
  const knobY = by + 20;
  x2.fillStyle = "#F6C244";
  for (const kx of [bx + 26, bx + 54]) { x2.beginPath(); x2.arc(kx, knobY, 9, 0, Math.PI * 2); x2.fill(); x2.stroke(); }
  x2.fillStyle = "#C9A47A";
  x2.beginPath(); x2.roundRect(bx + bw * 0.5, knobY - 6, bw * 0.4, 12, 6); x2.fill(); x2.stroke();
  const wx = bx + 20, wy = by + 40, ww = bw - 40, wh = bh - 56;
  x2.fillStyle = "#4A3426";
  x2.beginPath(); x2.roundRect(wx, wy, ww, wh, 12); x2.fill();
  x2.save();
  x2.globalAlpha = glow;
  x2.fillStyle = "#FFB347";
  x2.beginPath(); x2.roundRect(wx, wy, ww, wh, 12); x2.fill();
  x2.restore();
  const rackY = wy + wh - 12;
  x2.strokeStyle = "#A8A29A"; x2.lineWidth = 3;
  x2.beginPath(); x2.moveTo(wx + 8, rackY); x2.lineTo(wx + ww - 8, rackY); x2.stroke();
  const full = Math.min(ww * 0.6, wh * 0.95);
  const size = REDUCED ? full : full * (0.6 + 0.4 * k);
  if (drawCookieAt) drawCookieAt(wx + ww / 2 - size / 2, rackY - size * 0.96, size, REDUCED ? 0.3 + 0.7 * k : 1);
  x2.strokeStyle = choco; x2.lineWidth = 4;
  x2.beginPath(); x2.roundRect(wx, wy, ww, wh, 12); x2.stroke();
}

// 소금빵 (얼굴 없는 진짜 빵 모양, 26x26). salt: 소금 알갱이 0~3단계, baked: 노릇하게 구웠는지
const saltBreadCache = {};
function saltBreadSprite(salt, baked) {
  const key = salt + "_" + (baked ? 1 : 0);
  if (saltBreadCache[key]) return saltBreadCache[key];
  const N = 26;
  const cv = document.createElement("canvas");
  cv.width = N; cv.height = N;
  const x = cv.getContext("2d");
  const g = Array.from({ length: N }, () => new Array(N).fill(0));
  // 돌돌 말린 반달 모양: 가운데가 가장 높고 양 끝으로 갈수록 낮아진다
  for (let c = 2; c < 24; c++) {
    const t = (c - 13) / 11;                       // -1 ~ 1
    const top = Math.round(8 + t * t * 6);         // 가운데 8, 끝 14
    const bot = Math.round(19 - Math.abs(t) * 1);  // 바닥은 거의 평평
    for (let r = top; r <= bot; r++) g[r][c] = 1;
  }
  const body = baked ? "#C98A4A" : "#E9CD96";
  const light = baked ? "#E2A968" : "#F4DFB2";
  const dark = baked ? "#9C6230" : "#CFAE72";
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (!g[r][c]) continue;
    const isTop = !(g[r - 1] || [])[c];
    x.fillStyle = isTop || r <= 10 ? light : body;
    x.fillRect(c, r, 1, 1);
  }
  // 말린 결 (비스듬한 줄 4개)
  x.fillStyle = dark;
  for (const c0 of [6, 10, 15, 19]) {
    for (let k = 0; k < 7; k++) {
      const c = c0 + Math.floor(k / 2), r = 10 + k;
      if (g[r] && g[r][c]) x.fillRect(c, r, 1, 1);
    }
  }
  // 바닥 그늘
  for (let c = 2; c < 24; c++) for (let r = N - 1; r >= 0; r--) {
    if (g[r][c]) { x.fillStyle = dark; x.fillRect(c, r, 1, 1); break; }
  }
  // 소금 알갱이 (단계마다 늘어난다)
  const grains = [[9, 9], [13, 8], [17, 9], [11, 11], [15, 10], [7, 12], [19, 12], [13, 12], [10, 10]];
  x.fillStyle = "#FFFFFF";
  grains.slice(0, salt * 3).forEach(([c, r]) => x.fillRect(c, r, 1, 1));
  x.fillStyle = OUTLINE;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  saltBreadCache[key] = cv;
  return cv;
}

// 소금빵 반죽 그릇: 밀가루·우유·달걀이 들어가고, 누를수록 매끈한 반죽이 된다
function drawSaltBowl(x2, w, h, knead) {
  // 그릇은 1.35배로 크게 (아래쪽 가운데를 기준으로 키운다)
  x2.save();
  x2.translate(w / 2, h - 6);
  x2.scale(1.35, 1.35);
  x2.translate(-w / 2, -(h - 6));
  drawSaltBowlInner(x2, w, h, knead);
  x2.restore();
  // 처음에는 들어가는 재료 그림과 이름을 위에 보여 준다 (움직이지 않는 그림)
  if (knead === 0) {
    const cx = w / 2;
    const icons = [["wheat", "밀가루"], ["milk", "우유"], ["egg", "달걀"]];
    icons.forEach(([id, label], i) => {
      const ix = cx - 110 + i * 110;
      x2.drawImage(itemSprite(id), ix - 24, 6, 48, 48);
      x2.fillStyle = "#5B3A1E";
      x2.font = "bold 20px 'Malgun Gothic', sans-serif";
      x2.textAlign = "center"; x2.textBaseline = "middle";
      x2.fillText(label, ix, 66);
      x2.fillStyle = "#C98A6B"; // 그릇으로 들어가는 화살표
      x2.beginPath(); x2.moveTo(ix - 8, 80); x2.lineTo(ix + 8, 80); x2.lineTo(ix, 92); x2.closePath(); x2.fill();
    });
  }
}
function drawSaltBowlInner(x2, w, h, knead) {
  const cx = w / 2, by = h - 46;
  // 그릇 안 내용물
  if (knead < 2) {
    x2.strokeStyle = OUTLINE; x2.lineWidth = 2;
    x2.fillStyle = "#EFE6D2"; // 밀가루 더미
    x2.beginPath(); x2.ellipse(cx - 30, by - 6, 36, 22, 0, Math.PI, 0); x2.closePath(); x2.fill(); x2.stroke();
    x2.fillStyle = "#FFFFFF"; // 밀가루 가루 반짝임
    x2.fillRect(cx - 44, by - 20, 3, 3); x2.fillRect(cx - 26, by - 24, 3, 3); x2.fillRect(cx - 18, by - 14, 3, 3);
    x2.fillStyle = "#DCEFF8"; // 우유 웅덩이 (옅은 하늘빛)
    x2.beginPath(); x2.ellipse(cx + 40, by - 8, 26, 9, 0, 0, Math.PI * 2); x2.fill(); x2.stroke();
    x2.fillStyle = "#FFFFFF"; // 깨뜨린 달걀 흰자
    x2.beginPath(); x2.ellipse(cx + 8, by - 14, 17, 11, 0, 0, Math.PI * 2); x2.fill(); x2.stroke();
    x2.fillStyle = "#F6C244"; // 노른자
    x2.beginPath(); x2.arc(cx + 8, by - 15, 7, 0, Math.PI * 2); x2.fill(); x2.stroke();
  } else if (knead < 4) {
    x2.fillStyle = "#E9D3A6"; // 몽글몽글 덩어리
    for (const [dx, dy, r2] of [[-24, -6, 16], [2, -12, 18], [26, -6, 15], [-8, 2, 14], [14, 2, 13]]) {
      x2.beginPath(); x2.arc(cx + dx, by + dy, r2, 0, Math.PI * 2); x2.fill();
    }
  } else {
    x2.fillStyle = "#EBD4A4"; // 매끈한 반죽
    x2.beginPath(); x2.ellipse(cx, by - 8, 44, 22, 0, 0, Math.PI * 2); x2.fill();
    x2.strokeStyle = OUTLINE; x2.lineWidth = 3;
    x2.beginPath(); x2.ellipse(cx, by - 8, 44, 22, 0, 0, Math.PI * 2); x2.stroke();
    x2.fillStyle = "#F6E4BE";
    x2.beginPath(); x2.ellipse(cx - 14, by - 18, 14, 6, -0.3, 0, Math.PI * 2); x2.fill();
  }
  // 그릇 (앞면)
  x2.fillStyle = "#9FC7E0";
  x2.beginPath(); x2.moveTo(cx - 80, by - 4); x2.lineTo(cx + 80, by - 4);
  x2.quadraticCurveTo(cx + 70, by + 40, cx, by + 40); x2.quadraticCurveTo(cx - 70, by + 40, cx - 80, by - 4);
  x2.fill();
  x2.strokeStyle = OUTLINE; x2.lineWidth = 3; x2.stroke();
  x2.fillStyle = "#C3E0EF"; x2.fillRect(cx - 80, by - 8, 160, 6);
  x2.strokeRect(cx - 80, by - 8, 160, 6);
}

// 버터 넣고 돌돌 말기 (roll: 0~3)
function drawSaltRoll(x2, w, h, roll) {
  const cx = w / 2, cy = h / 2 + 20;
  if (roll < 3) {
    // 반죽은 1.5배로 크게 (가운데 기준)
    x2.save();
    x2.translate(cx, cy); x2.scale(1.5, 1.5); x2.translate(-cx - 10, -cy + 6);
    drawSaltRollFlat(x2, cx, cy, roll);
    x2.restore();
  } else {
    x2.drawImage(saltBreadSprite(0, false), cx - 78, cy - 90, 156, 156); // 다 말린 소금빵 반죽
  }
}
function drawSaltRollFlat(x2, cx, cy, roll) {
  {
    // 납작한 세모 반죽: 말수록 짧아지고, 말린 부분이 굵어진다
    const len = 150 - roll * 40;
    x2.fillStyle = "#EBD4A4";
    x2.beginPath(); x2.moveTo(cx - 80, cy - 34); x2.lineTo(cx - 80, cy + 34); x2.lineTo(cx - 80 + len, cy); x2.closePath(); x2.fill();
    x2.strokeStyle = OUTLINE; x2.lineWidth = 3; x2.stroke();
    if (roll > 0) { // 말린 부분
      const rr = 14 + roll * 6;
      x2.fillStyle = "#E3C48E";
      x2.beginPath(); x2.ellipse(cx - 80, cy, rr * 0.7, 34 + roll * 2, 0, 0, Math.PI * 2); x2.fill();
      x2.stroke();
      x2.strokeStyle = "#B8935A"; x2.lineWidth = 2;
      for (let k = 1; k <= roll; k++) {
        x2.beginPath(); x2.ellipse(cx - 80, cy, rr * 0.7 - k * 5, 30 - k * 4, 0, 0, Math.PI * 2); x2.stroke();
      }
    }
    if (roll === 0) { // 버터 막대
      x2.fillStyle = "#F6D44C"; x2.fillRect(cx - 74, cy - 8, 30, 16);
      x2.fillStyle = "#FBE88A"; x2.fillRect(cx - 74, cy - 8, 30, 4);
      x2.strokeStyle = OUTLINE; x2.lineWidth = 2; x2.strokeRect(cx - 74, cy - 8, 30, 16);
    }
  }
}


/* ============================================================
   머랭 케이크 — 1층 머랭 받침, 2층 크림, 3층 토핑을 쌓아요
   - 도감에 있는 재료로만 만들고, 구워도 도감 재료는 없어지지 않아요.
   - 실패와 시간 제한이 없어요. 내가 쌓은 모습 그대로 선반에 남아요.
   ============================================================ */
const MERINGUE_INGS = [      // 머랭 계량 재료
  { name: "설탕",    josa: "을" },
  { name: "달걀흰자", josa: "를" },
];
const MERINGUE_NEEDS = [     // 1층 머랭에 필요한 도감 재료
  { id: "egg",   name: "달걀", ga: "이", hint: "닭에게 가 봐요" },
  { id: "sugar", name: "설탕", ga: "이", hint: "반짝이를 찾아봐요" },
];
// 2층 크림 4가지 (도감 재료로만)
const CREAMS = [
  { id: "fresh",  name: "생크림",   needs: ["milk"],               c: "#FFF6E2", hi: "#FFFFFF", sh: "#E6D6B4" },
  { id: "choco",  name: "초코 크림", needs: ["chocolate"],          c: "#9A6238", hi: "#B57A4C", sh: "#6E4326" },
  { id: "butter", name: "버터크림",  needs: ["butter"],             c: "#F8E6A0", hi: "#FFF4C8", sh: "#DEC46E" },
  { id: "berry",  name: "딸기 크림", needs: ["milk", "strawberry"], c: "#F9C6D2", hi: "#FFE2E9", sh: "#E39FB2" },
];
// 3층 토핑 9가지 (3×3 칸 순서). 바다 재료(소금·해초·조개·미역·멸치)는 올리지 않아요
const TOPPINGS = ["strawberry", "blueberry", "cherry", "apple", "banana", "coconut", "walnut", "almond", "honey", "chocolate"];
const TOPPING_MAX = 5; // 같은 토핑을 여러 번 올려도 된다 (앞줄 3개 + 뒷줄 2개)
// 마지막 뿌리기 (하나만 고르거나 안 뿌려도 된다). need: 도감에 있어야 하는 재료
const DRIZZLES = [
  { id: "sugar", name: "슈가파우더", need: "sugar" },
  { id: "choco", name: "초코 시럽", need: "chocolate", syrup: true, c: "#5A3520", hi: "#8A5A38" },
  { id: "honey", name: "꿀 시럽",   need: "honey",     syrup: true, c: "#F2B33D", hi: "#FFDA7A" },
];

// 받침 글자: 마지막 글자에 받침이 있으면 앞 글자, 없으면 뒤 글자
function josaOf(word, withB, withoutB) {
  const ch = word.charCodeAt(word.length - 1);
  if (ch < 0xAC00 || ch > 0xD7A3) return word + withoutB;
  return word + ((ch - 0xAC00) % 28 ? withB : withoutB);
}
// 재료를 어디서 얻는지
function itemHint(id) {
  if (id === "milk") return "젖소에게 가 봐요";
  if (id === "egg") return "닭에게 가 봐요";
  const it = ITEMS.find((v) => v.id === id);
  if (!it) return "마을을 둘러봐요";
  if (it.from === "tree") return "나무를 흔들어 봐요";
  if (it.from === "sea") return "바다에서 낚시해 봐요";
  return "반짝이를 찾아봐요";
}
const itemName = (id) => (ITEMS.find((v) => v.id === id) || { name: id }).name;

/* 머랭 케이크 그림 (26칸 도트 기준, S배로 그린다)
   o: { base, baked, cream, tops, creamDy, topDy:{id:dy} }  dy는 칸 단위 (위에서 내려앉는 움직임) */
function drawMeringue(x2, ox, oy, S, o) {
  const shapes = [];   // [c, r, w, h, color, dy]
  const outlines = []; // [c, r, w, h, dy]
  const add = (c, r, w, h, col, dy) => shapes.push([c, r, w, h, col, dy || 0]);
  const line = (c, r, w, h, dy) => outlines.push([c - 1, r - 1, w + 2, h + 2, dy || 0]);
  const flush = () => {
    x2.fillStyle = OUTLINE;
    for (const [c, r, w, h, dy] of outlines) x2.fillRect(ox + c * S, oy + (r + dy) * S, w * S, h * S);
    for (const [c, r, w, h, col, dy] of shapes) { x2.fillStyle = col; x2.fillRect(ox + c * S, oy + (r + dy) * S, w * S, h * S); }
    shapes.length = 0; outlines.length = 0;
  };
  // 접시
  if (o.base) {
    line(1, 24, 24, 1); add(1, 24, 24, 1, "#E4DCCF"); flush();
  }
  // 1층: 짤주머니로 짠 무늬가 있는 머랭 받침
  if (o.base) {
    const body = o.baked ? "#FFF7E8" : "#FFFFFF";
    const tip = o.baked ? "#F1D7A6" : "#F4F1EC";
    const ridge = o.baked ? "#EBD9BA" : "#E5E0D8";
    line(3, 18, 20, 6);
    for (const c0 of [3, 7, 11, 15, 19]) { line(c0, 17, 4, 1); line(c0 + 1, 16, 2, 1); }
    add(3, 18, 20, 6, body);
    for (const c0 of [3, 7, 11, 15, 19]) { add(c0, 17, 4, 1, body); add(c0 + 1, 16, 2, 1, tip); }
    for (const c of [5, 9, 13, 17, 21]) add(c, 19, 1, 4, ridge); // 짠 결
    add(3, 23, 20, 1, ridge);                                    // 바닥 그늘
    flush();
  }
  // 2층: 크림 (위에 살짝 뿔, 옆으로 흘러내린 방울)
  const cr = CREAMS.find((v) => v.id === o.cream);
  if (cr) {
    const dy = o.creamDy || 0;
    line(5, 10, 16, 6, dy); line(11, 8, 4, 2, dy); line(12, 7, 2, 1, dy);
    for (const [c, h] of [[7, 2], [11, 1], [15, 2], [19, 1]]) line(c, 16, 1, h, dy);
    add(5, 10, 16, 6, cr.c, dy); add(11, 8, 4, 2, cr.c, dy); add(12, 7, 2, 1, cr.hi, dy);
    for (const [c, h] of [[7, 2], [11, 1], [15, 2], [19, 1]]) { add(c, 16, 1, h, cr.c, dy); add(c, 15 + h, 1, 1, cr.sh, dy); }
    add(6, 10, 5, 1, cr.hi, dy);   // 윗면 반짝임
    add(5, 15, 16, 1, cr.sh, dy);  // 아래 그늘
    flush();
  }
  // 마무리 시럽 (초코·꿀): 맨 윗면에 바르고 옆으로 흘러내린다. 토핑은 그 위에 얹힌다
  const k = o.drizzleK === undefined ? 1 : Math.max(0, Math.min(1, o.drizzleK)); // 흘러내린 정도 (0~1)
  const syrup = DRIZZLES.find((d) => d.id === o.drizzle && d.syrup);
  if (syrup && o.base) {
    const top = cr ? 10 : 18, c0 = cr ? 5 : 3, w = cr ? 16 : 20;
    const drips = cr ? [[6, 3], [9, 2], [13, 4], [17, 2], [20, 3]] : [[4, 2], [8, 3], [12, 2], [16, 3], [21, 2]];
    const dy = cr ? o.creamDy || 0 : 0;
    add(c0, top, w, 1, syrup.c, dy);
    if (cr) { add(11, 8, 4, 1, syrup.c, dy); add(12, 7, 2, 1, syrup.hi, dy); }
    for (const [c, len] of drips) {
      const L = Math.round(len * k);
      if (L > 0) { add(c, top + 1, 1, L, syrup.c, dy); add(c, top + L, 1, 1, syrup.hi, dy); }
    }
    add(c0 + 1, top, 3, 1, syrup.hi, dy); // 반짝
    flush();
  }
  // 3층: 토핑 (최대 5개, 같은 토핑을 여러 번 올려도 된다. 앞줄 3개 → 뒷줄 2개, 도감 그림 그대로)
  const tops = (o.tops || []).slice(0, TOPPING_MAX);
  const topR = cr ? 3 : (o.base ? 9 : 12);
  const front = tops.slice(0, 3), back = tops.slice(3);
  const xsOf = (n) => (n === 1 ? [13] : n === 2 ? [9, 17] : [8, 13, 18]);
  const put = (id, i, xc, r) => {
    const dy = (o.topDy && o.topDy[i]) || 0;
    x2.drawImage(itemSprite(id), ox + (xc - 4) * S, oy + (r + dy) * S, 8 * S, 8 * S);
  };
  const backXs = back.length === 1 ? [13] : [10, 16];
  back.forEach((id, j) => put(id, 3 + j, backXs[j], topR - 3)); // 뒷줄을 먼저 (앞줄에 살짝 가려진다)
  const fxs = xsOf(front.length);
  front.forEach((id, i) => put(id, i, fxs[i], topR - (front.length === 3 && i === 1 ? 1 : 0)));
  // 마무리 슈가파우더: 맨 위에 하얀 가루가 솔솔 (k만큼 늘어난다)
  if (o.drizzle === "sugar" && o.base) {
    const r0 = (tops.length ? topR - (back.length ? 3 : 1) : cr ? 7 : 16), r1 = cr ? 13 : 20;
    const dots = [];
    for (let r = r0; r <= r1; r++) for (let c = 4; c <= 21; c++) {
      if (((c * 7 + r * 13) % 9) === 0) dots.push([c, r]);
    }
    // 케이크·토핑 위에만 (허공에 뜬 가루는 그리지 않는다)
    const on = dots.filter(([c, r]) => {
      try { return x2.getImageData(Math.floor(ox + (c + 0.5) * S), Math.floor(oy + (r + 0.5) * S), 1, 1).data[3] > 0; }
      catch (e) { return true; }
    });
    x2.fillStyle = "#FFFFFF";
    const n = Math.round(on.length * k);
    for (let i = 0; i < n; i++) x2.fillRect(ox + on[i][0] * S, oy + on[i][1] * S, S, S);
  }
}

// 작은 그림 (26x26): 선반·버튼·층 표시용
const meringueCache = {};
function meringueSprite(cream, tops, opt) {
  const o = opt || {};
  const key = [cream || "-", (tops || []).join("+"), o.noBase ? 0 : 1, o.raw ? 0 : 1, o.drizzle || "-"].join("_");
  if (meringueCache[key]) return meringueCache[key];
  const cv = document.createElement("canvas");
  cv.width = 26; cv.height = 26;
  const x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  drawMeringue(x, 0, o.noBase ? 6 : 0, 1, { base: !o.noBase, baked: !o.raw, cream, tops, drizzle: o.drizzle || null });
  meringueCache[key] = cv;
  return cv;
}

// 거품 내기 그릇 (도트 그림): 투명한 흰자 → 하얀 거품 → 매끈한 머랭 → 뿔이 선 머랭 (n: 0~5)
// stirMs: 젓기를 누른 뒤 지난 시간. 0.7초 동안 거품기가 그릇 안을 두 바퀴 돈다 (동작 줄이기면 Infinity → 가만히)
function drawWhiskBowl(x2, w, h, n, stirMs) {
  const P = 6, cx = w / 2;
  const ox = Math.round(cx) - 30 * P, oy = h - 38 * P;
  const px = (c, r, col) => { x2.fillStyle = col; x2.fillRect(ox + c * P, oy + r * P, P, P); };
  const hl = (r, c0, c1, col) => { x2.fillStyle = col; x2.fillRect(ox + c0 * P, oy + r * P, (c1 - c0 + 1) * P, P); };
  const C = 30; // 가운데 칸
  const WH = "#FFFFFF", CREAM = "#F3EEE6", FOAM_SH = "#D9D0C2";
  // 1) 그릇 안쪽 (뒷테두리 + 어두운 안쪽)
  hl(21, C - 18, C + 17, OUTLINE);
  hl(22, C - 21, C + 20, "#6F9FBE"); px(C - 21, 22, OUTLINE); px(C + 20, 22, OUTLINE); hl(22, C - 20, C - 19, OUTLINE); hl(22, C + 18, C + 19, OUTLINE);
  hl(23, C - 23, C + 22, "#6F9FBE"); px(C - 23, 23, OUTLINE); px(C + 22, 23, OUTLINE);
  // 2) 거품기 (그릇 안을 빙글빙글). 아랫부분은 내용물·그릇 앞면에 가려져 담긴 것처럼 보인다
  const t = Math.min(1, stirMs / 700);
  const stirring = t < 1;
  const a = t * Math.PI * 4;
  const dx = stirring ? Math.round(Math.sin(a) * 10) : 2;
  const dy = stirring ? Math.round((1 - Math.cos(a)) * 0.6) : 0;
  const wc = C + 7 + dx, wb = 27 + dy; // 철사 맨 아래 칸 (그릇 오른쪽에 비스듬히)
  const lean = stirring ? (Math.cos(a) > 0 ? 1 : -1) : 1; // 도는 쪽으로 살짝 기운다
  const WIRE = [1, 2, 3, 3, 4, 4, 4, 3, 3, 2, 2, 1]; // 철사 고리 너비 (아래→위)
  const drawWhisk = () => {
    const sx = (k) => wc + lean * Math.floor(k / 4);
    for (let k = 0; k < WIRE.length; k++) {
      const r = wb - k, c = sx(k), hw = WIRE[k];
      px(c - hw, r, "#6E7884"); px(c + hw, r, "#6E7884");
      if (hw >= 3) { px(c - 1, r, "#B9C3CC"); px(c + 1, r, "#9AA5AF"); }
      if (k === 0) hl(r, c - 1, c + 1, "#6E7884");
      if (hw >= 2 && k > 0 && k < 9) px(c - hw + 1, r, "#E3E9EE"); // 반짝
    }
    for (let k = 12; k < 14; k++) { const r = wb - k, c = sx(k); hl(r, c - 1, c + 1, "#7C8690"); px(c - 2, r, OUTLINE); px(c + 2, r, OUTLINE); } // 쇠고리
    for (let k = 14; k < 21; k++) { // 나무 손잡이
      const r = wb - k, c = sx(k);
      px(c - 2, r, OUTLINE); px(c - 1, r, "#E0A985"); px(c, r, "#C98A6B"); px(c + 1, r, "#A86E52"); px(c + 2, r, OUTLINE);
    }
    hl(wb - 21, sx(21) - 1, sx(21) + 1, OUTLINE);
  };
  // 3) 내용물
  const dome = (top, hwMax) => { // 매끈한 머랭 언덕 (아래 23줄까지)
    for (let r = top; r <= 23; r++) {
      const k = (r - top + 1) / (23 - top + 1);
      const hw = Math.min(r === 23 ? 22 : 20, Math.round(hwMax * Math.sqrt(k)));
      hl(r, C - hw, C + hw - 1, WH);
      px(C - hw, r, OUTLINE); px(C + hw - 1, r, OUTLINE);
      if (hw > 6) hl(r, C + hw - 4, C + hw - 2, CREAM); // 오른쪽 그늘
    }
    hl(top - 1, C - Math.max(1, Math.round(hwMax * 0.3)), C + Math.max(1, Math.round(hwMax * 0.3)) - 1, OUTLINE);
    hl(top + 2, C - 9, C - 6, "#F7FBFF"); // 윤기
  };
  const peak = (c, top, base, curl) => { // 뿔: 위로 갈수록 좁아지고 끝이 살짝 휜다
    for (let r = top; r <= base; r++) {
      const hw = Math.floor((r - top) / 2);
      hl(r, c - hw, c + hw, WH); px(c - hw - 1, r, OUTLINE); px(c + hw + 1, r, OUTLINE);
      if (hw >= 1) px(c + hw, r, CREAM);
    }
    px(c, top - 1, OUTLINE); px(c + curl, top - 1, WH); px(c + curl, top - 2, OUTLINE); px(c + curl * 2, top - 1, OUTLINE);
  };
  const bubble = (c, r, rad) => { // 거품 방울 (도트 동그라미)
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
      const d = x * x + y * y;
      if (d <= rad * rad + rad * 0.6) px(c + x, r + y, d >= (rad - 1) * (rad - 1) + (rad - 1) && y >= 0 ? FOAM_SH : WH);
    }
    px(c - Math.max(1, rad - 1), r - Math.max(1, rad - 1), "#F7FBFF");
  };
  drawWhisk();
  if (n < 2) { // 투명한 흰자 + 설탕 알갱이
    hl(22, C - 19, C + 18, "#DCEAF0"); hl(23, C - 22, C + 21, "#E8F2F5");
    hl(22, C - 14, C - 9, WH); hl(23, C + 4, C + 8, "#F6FBFC");
    for (const c of [-16, -5, 3, 11, 17]) px(C + c, 23, WH);
    if (n === 1) for (const c of [-12, 6, 14]) px(C + c, 22, WH);
  } else if (n < 4) { // 하얀 거품 방울 (3번째면 더 수북)
    hl(22, C - 19, C + 18, WH); hl(23, C - 22, C + 21, WH);
    const bs = n === 2 ? [[-14, 21, 2], [-6, 20, 3], [3, 21, 2], [11, 20, 3], [17, 22, 1], [-19, 22, 1]]
                       : [[-15, 20, 3], [-7, 19, 3], [1, 18, 4], [10, 19, 3], [17, 21, 2], [-20, 22, 1], [-2, 21, 2]];
    for (const [c, r, rad] of bs) bubble(C + c, r, rad);
  } else { // 매끈한 머랭 (5번째면 뿔이 선다)
    dome(n >= 5 ? 16 : 17, 20);
    if (n >= 5) { peak(C - 10, 11, 17, -1); peak(C + 1, 8, 16, 1); peak(C + 11, 12, 17, 1); }
  }
  // 4) 젓는 동안 거품이 톡톡 튄다
  if (stirring && n >= 1) {
    for (let i = 0; i < 4; i++) {
      const q = (t * 2 + i * 0.25) % 1;
      const c = C + Math.round(Math.sin(a + i * 1.7) * 14), r = 21 - Math.round(q * 5);
      if (q < 0.85) px(c, r, i % 2 ? WH : "#EAF4FA");
    }
  }
  // 5) 그릇 앞면 (앞테두리 + 몸통 + 받침)
  hl(24, C - 23, C + 22, "#C3E0EF"); px(C - 23, 24, OUTLINE); px(C + 22, 24, OUTLINE);
  hl(25, C - 23, C + 22, OUTLINE);
  const HW = [22, 22, 21, 21, 20, 19, 18, 16, 14, 11]; // 몸통 너비 (위→아래)
  HW.forEach((hw, i) => {
    const r = 26 + i;
    hl(r, C - hw, C + hw - 1, "#9FC7E0");
    if (hw > 6) { hl(r, C + hw - 4, C + hw - 2, "#82B2D0"); }
    if (i >= 1 && i <= 5) hl(r, C - hw + 3, C - hw + 4, "#D4EAF5"); // 반짝
    px(C - hw, r, OUTLINE); px(C + hw - 1, r, OUTLINE);
    const next = HW[i + 1];
    if (next !== undefined && next < hw) { hl(r, C - hw, C - next - 1, OUTLINE); hl(r, C + next, C + hw - 1, OUTLINE); }
  });
  hl(36, C - 11, C + 10, OUTLINE);
  hl(37, C - 8, C + 7, OUTLINE); hl(36, C - 7, C + 6, "#7FAFCB"); // 받침
  // 처음에는 들어가는 재료를 위에 보여 준다 (움직이지 않는 그림)
  if (n === 0) {
    [["sugar", "설탕"], ["egg", "흰자"]].forEach(([id, label], i) => {
      const ix = cx - 150 + i * 300; // 양쪽 끝에 (거품기와 겹치지 않게)
      x2.drawImage(itemSprite(id), ix - 24, 6, 48, 48);
      x2.fillStyle = "#5B3A1E";
      x2.font = "bold 20px 'Malgun Gothic', sans-serif";
      x2.textAlign = "center"; x2.textBaseline = "middle";
      x2.fillText(label, ix, 66);
      x2.fillStyle = "#C98A6B";
      x2.beginPath(); x2.moveTo(ix - 8, 80); x2.lineTo(ix + 8, 80); x2.lineTo(ix, 92); x2.closePath(); x2.fill();
    });
  }
}

// "1층 → 2층 → 3층" 지금 어디인지 (그림 + 글자). 지금 층은 노란 테두리, 끝난 층은 초록 ✓
function renderTiers(s) {
  const el = $("bakeTiers");
  const map = { weigh: 1, weighDone: 1, whisk: 1, oven: 1, tier1: 2, cream: 2, topping: 3, finish: 3, done: 4 };
  const cur = s && s.kind === "meringue" ? map[s.step] : 0;
  if (!cur) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  el.classList.remove("hidden");
  el.innerHTML = "";
  const icons = [meringueSprite(null, []), meringueSprite("fresh", []), meringueSprite("fresh", ["strawberry"])];
  for (let i = 1; i <= 3; i++) {
    if (i > 1) {
      const ar = document.createElement("span");
      ar.className = "tier-arrow"; ar.textContent = "→";
      el.appendChild(ar);
    }
    const chip = document.createElement("span");
    chip.className = "tier-chip" + (i < cur ? " ok" : i === cur ? " cur" : "");
    const cv = document.createElement("canvas");
    cv.width = 26; cv.height = 26;
    const cx = cv.getContext("2d");
    cx.imageSmoothingEnabled = false;
    cx.drawImage(icons[i - 1], 0, 0);
    const t = document.createElement("b");
    t.textContent = (i < cur ? "✓" : "") + i + "층";
    chip.append(cv, t);
    el.appendChild(chip);
  }
}

// 재료 확인 칸: 필요한 재료와 가방에 든 개수 (1개 이상이면 초록 ✓, 0개면 회색 그림자). 예: 밀 x3 ✓
function bakeNeedsRow(list) {
  const row = document.createElement("div");
  row.className = "bake-needs";
  for (const n of list) {
    const have = bagCount(n.id), got = have >= 1;
    const cell = document.createElement("div");
    cell.className = "bake-need" + (got ? " got" : "");
    cell.appendChild(itemCanvas(n.id, !got));
    const label = document.createElement("span");
    label.textContent = `${n.name} x${have}${got ? " ✓" : ""}`;
    cell.appendChild(label);
    cell.setAttribute("aria-label", `${n.name} ${have}개${got ? ", 있어요" : ", 모자라요"}`);
    row.appendChild(cell);
  }
  return row;
}
// 굽기 전 안내: "밀 1개, 우유 1개, ...를 써요."
const willUse = (list) => `${list.map((n) => `${n.name} 1개`).join(", ")}를 써요.`;
function itemCanvas(id, shadow) {
  const cv = document.createElement("canvas");
  cv.width = 16; cv.height = 16;
  const x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.drawImage(itemSprite(id), 0, 0);
  if (shadow) { // 회색 그림자
    x.globalCompositeOperation = "source-atop";
    x.fillStyle = "rgba(150,142,130,0.9)";
    x.fillRect(0, 0, 16, 16);
  }
  return cv;
}

// 머랭 케이크 단계별 화면 (bakeRender에서 부른다). 처리했으면 true
function meringueRender(s, startWeigh) {
  const back = { text: "처음으로", click: () => { s.step = "start"; bakeRender(); } };
  if (s.step === "mCheck") {
    const missing = MERINGUE_NEEDS.filter((n) => bagCount(n.id) < 1);
    if (!missing.length) {
      bakeUI(`재료가 다 있어요! ${willUse(MERINGUE_NEEDS)} 크림·토핑·뿌리기로 고른 재료도 1개씩 써요.`, "", [
        { text: "만들기 시작", primary: true, click: startWeigh }, back,
      ]);
    } else {
      const m = missing[0];
      bakeUI(me.items.has(m.id) ? `${m.name}${m.ga} 1개 더 필요해요. ${m.hint}.` : `${m.name}${m.ga} 필요해요. ${m.hint}.`, "", [
        { text: "마을로 가기", primary: true, click: () => $("bake").classList.add("hidden") }, back,
      ]);
    }
    $("bakeInfo").appendChild(bakeNeedsRow(MERINGUE_NEEDS));
    return true;
  }
  if (s.step === "whisk") {
    const dots = Array.from({ length: 5 }, (_, i) => `<span class="bake-dot${i < s.whisk ? " full" : ""}"></span>`).join("");
    let msg = "그릇에 설탕과 흰자를 넣었어요. 휙휙 젓기를 5번 눌러요.";
    if (s.whisk >= 5) msg = "뿔이 섰어요! 단단한 머랭이 됐어요.";
    else if (s.whisk >= 4) msg = "거품이 단단해지고 있어요. 한 번 더 저어요.";
    else if (s.whisk >= 2) msg = "하얀 거품이 생겼어요. 계속 저어요.";
    else if (s.whisk >= 1) msg = "아직 투명해요. 계속 저어요.";
    bakeUI(msg, `<div class="bake-dots">${dots}</div>`, s.whisk >= 5 ? [] : [{
      text: "휙휙 젓기", primary: true,
      click: () => {
        s.whisk++;
        s.whiskAt = performance.now();
        playTone("gather");
        bakeRender();
        if (s.whisk >= 5) setTimeout(() => { if (bake === s) { s.step = "oven"; s.ovenT0 = performance.now(); bakeRender(); } }, 1200);
      },
    }]);
    return true;
  }
  if (s.step === "tier1") {
    bakeUI("1층이 완성됐어요! 이제 2층에 크림을 올려요.", "", [
      { text: "2층으로", primary: true, click: () => { s.step = "cream"; s.note = ""; bakeRender(); } },
    ]);
    return true;
  }
  if (s.step === "cream") {
    const cur = CREAMS.find((c) => c.id === s.cream);
    const btns = CREAMS.map((cr) => {
      const miss = cr.needs.find((id) => bagLeft(s, id, "cream") < 1); // 가방에 남은 개수로
      return {
        text: cr.name, sprite: meringueSprite(cr.id, [], { noBase: true }), on: s.cream === cr.id, off: !!miss,
        click: () => {
          if (miss) { // 아직 못 만드는 크림: 무엇이 필요한지 알려 준다
            s.note = `${josaOf(cr.name, "을", "를")} 만들려면 ${needMore(miss)}`;
          } else if (s.cream === cr.id) {
            s.cream = null; s.note = "";
          } else {
            s.cream = cr.id; s.creamAt = performance.now(); s.note = ""; playTone("gather");
          }
          bakeRender();
        },
      };
    });
    btns.push({ text: cur ? "3층으로" : "크림 없이 다음으로", primary: true, wide: true,
      click: () => { s.step = "topping"; s.note = ""; bakeRender(); } });
    bakeUI(s.note || (cur ? `${josaOf(cur.name, "을", "를")} 올렸어요! 다시 누르면 내려와요.` : "2층에 올릴 크림을 골라요."), "", btns, "grid2");
    return true;
  }
  if (s.step === "topping") {
    const n = s.tops.length;
    bakeUI(s.note || (n >= TOPPING_MAX ? "토핑을 5개 다 올렸어요! 바꾸고 싶으면 [하나 내리기]를 눌러요."
      : n ? "누를 때마다 하나씩 올라가요. 같은 토핑을 또 올려도 돼요."
      : "토핑을 5개까지 올려요. 같은 토핑을 여러 번 올려도 돼요."), "", [
      { text: "다음으로", primary: true, click: () => { s.step = "finish"; s.note = ""; bakeRender(); } },
    ]);
    const info = $("bakeInfo");
    const count = document.createElement("div");
    count.className = "top-count";
    count.textContent = `올린 토핑 ${n} / ${TOPPING_MAX}`;
    info.appendChild(count);
    const grid = document.createElement("div");
    grid.className = "top-grid";
    for (const id of TOPPINGS) {
      const got = bagLeft(s, id) >= 1; // 가방에 아직 남았나 (크림·뿌리기·이미 올린 토핑을 빼고)
      const many = s.tops.filter((v) => v === id).length; // 이 토핑을 몇 개 올렸나
      const tile = document.createElement("button");
      tile.className = "top-tile" + (many ? " on" : "") + (got || many ? "" : " off");
      tile.appendChild(itemCanvas(id, !got && !many));
      const nm = document.createElement("span");
      nm.textContent = itemName(id);
      tile.appendChild(nm);
      if (many) { // 올린 개수
        const badge = document.createElement("b");
        badge.className = "top-badge";
        badge.textContent = "x" + many;
        tile.appendChild(badge);
      }
      tile.setAttribute("aria-label", itemName(id) + (many ? ` ${many}개 올렸어요` : "") + (got ? "" : " 가방에 없어요"));
      tile.addEventListener("click", () => {
        if (s.tops.length < TOPPING_MAX && !got) s.note = needMore(id);
        else if (s.tops.length >= TOPPING_MAX) s.note = "토핑은 5개까지 올릴 수 있어요. [하나 내리기]로 내려 봐요.";
        else { s.tops.push(id); s.topAt.push(performance.now()); s.note = ""; playTone("gather"); }
        bakeRender();
      });
      grid.appendChild(tile);
    }
    // 마지막 줄: 하나 내리기 (마지막에 올린 토핑부터 내려온다)
    const undo = document.createElement("button");
    undo.className = "top-tile top-undo" + (n ? "" : " off");
    undo.textContent = "하나 내리기";
    undo.addEventListener("click", () => {
      if (!n) { s.note = "아직 올린 토핑이 없어요."; bakeRender(); return; }
      s.tops.pop(); s.topAt.pop(); s.note = "";
      bakeRender();
    });
    grid.appendChild(undo);
    info.appendChild(grid);
    return true;
  }
  if (s.step === "finish") { // 마지막 뿌리기: 하나를 고르거나 안 뿌려도 된다
    const cur = DRIZZLES.find((d) => d.id === s.drizzle);
    const btns = DRIZZLES.map((d) => {
      const got = bagLeft(s, d.need, "drizzle") >= 1;
      return {
        text: d.name, sprite: meringueSprite(s.cream, s.tops, { drizzle: d.id }), on: s.drizzle === d.id, off: !got,
        click: () => {
          if (!got) s.note = `${josaOf(d.name, "을", "를")} 뿌리려면 ${needMore(d.need)}`;
          else if (s.drizzle === d.id) { s.drizzle = null; s.note = ""; }
          else { s.drizzle = d.id; s.drizzleAt = performance.now(); s.note = ""; playTone("gather"); }
          bakeRender();
        },
      };
    });
    btns.push({ text: "안 뿌리기", on: !s.drizzle, click: () => { s.drizzle = null; s.note = ""; bakeRender(); } });
    btns.push({ text: "다 됐어요", primary: true, wide: true, click: () => { s.step = "done"; bakeFinish(); bakeRender(); } });
    bakeUI(s.note || (cur ? `${josaOf(cur.name, "을", "를")} 뿌렸어요! 다시 누르면 지워져요.` : "마지막으로 하나를 골라 뿌려요. 안 뿌려도 돼요."), "", btns, "grid2");
    return true;
  }
  return false;
}

// 머랭 케이크 그림 (매 프레임). 처리했으면 true
function meringueTick(s, x2, w, h, now) {
  const drop = (at) => { // 위에서 내려앉기 (0.3초). 동작 줄이기면 바로
    if (REDUCED || !at) return 0;
    const t = Math.min(1, (now - at) / 300);
    return -(1 - t) * (1 - t) * 6;
  };
  if (s.step === "mCheck") {
    drawMeringue(x2, w / 2 - 91, h - 25 * 7, 7, { base: true, baked: true, cream: "fresh", tops: ["strawberry", "blueberry", "cherry"] });
    return true;
  }
  if (s.step === "whisk") {
    drawWhiskBowl(x2, w, h, s.whisk, REDUCED || !s.whiskAt ? Infinity : now - s.whiskAt); // 누르면 거품기가 빙글빙글
    return true;
  }
  if (s.step === "oven") {
    const k = Math.min(1, (now - s.ovenT0) / BAKE_OVEN_MS);
    const glow = REDUCED ? 0.4 : 0.25 + 0.35 * (0.5 + 0.5 * Math.sin((2 * Math.PI * now) / 1200));
    drawBakeOven(x2, w, h, k, glow, (ox, oy, size, alpha) => {
      x2.save(); x2.globalAlpha = alpha;
      drawMeringue(x2, ox, oy, size / 26, { base: true, baked: k > 0.55 });
      x2.restore();
    });
    const timer = $("bakeTimer");
    if (timer) timer.textContent = `${Math.max(0, Math.ceil((BAKE_OVEN_MS - (now - s.ovenT0)) / 1000))}초`;
    if (k >= 1) { s.step = "tier1"; playTone("gather"); bakeRender(); }
    return true;
  }
  if (["tier1", "cream", "topping", "finish", "done"].includes(s.step)) {
    const S = 8;
    const topDy = s.tops.map((_, i) => drop(s.topAt[i])); // 올린 순서대로 하나씩 내려앉는다
    drawMeringue(x2, w / 2 - 13 * S, h - 26 * S + 4, S, {
      base: true, baked: true,
      cream: s.step === "tier1" ? null : s.cream, creamDy: drop(s.creamAt),
      tops: s.step === "tier1" || s.step === "cream" ? [] : s.tops, topDy,
      // 뿌리기: 시럽은 0.7초 동안 흘러내리고, 슈가파우더는 솔솔 늘어난다 (동작 줄이기면 바로 다 된 모습)
      drizzle: s.step === "finish" || s.step === "done" ? s.drizzle : null,
      drizzleK: REDUCED || !s.drizzleAt ? 1 : Math.min(1, (now - s.drizzleAt) / 700),
    });
    if (s.step === "done") { // 축하 반짝이 (움직이지 않는 별)
      x2.fillStyle = "#F6C244";
      for (const [dx, dy] of [[-130, -60], [130, -48], [-118, 40], [122, 50]]) {
        x2.save(); x2.translate(w / 2 + dx, h / 2 + dy);
        x2.fillRect(-2, -8, 4, 16); x2.fillRect(-8, -2, 16, 4);
        x2.restore();
      }
    }
    return true;
  }
  return false;
}

// 체험 창 UI: 안내 문구 + 버튼 줄 (버튼은 크게)
// layout: 버튼 줄 배치 ("grid2" = 두 칸씩). b.off: 아직 못 쓰는 버튼(회색 그림자, 누르면 안내), b.wide: 한 줄 전체
function bakeUI(msg, infoHTML, btns, layout) {
  $("bakeMsg").textContent = msg;
  $("bakeInfo").innerHTML = infoHTML || "";
  const bb = $("bakeBtns");
  bb.innerHTML = "";
  bb.className = "bake-btns" + (layout ? " " + layout : "");
  for (const b of btns || []) {
    const el = document.createElement("button");
    el.className = "bake-btn" + (b.primary ? " primary" : "") + (b.on ? " on" : "") + (b.off ? " off" : "") + (b.wide ? " wide" : "");
    if (b.sprite) {
      const mini = document.createElement("canvas");
      mini.width = 26; mini.height = 26;
      mini.className = "bake-mini";
      const mx = mini.getContext("2d");
      mx.imageSmoothingEnabled = false;
      mx.drawImage(b.sprite, 0, 0);
      if (b.off) { // 회색 그림자
        mx.globalCompositeOperation = "source-atop";
        mx.fillStyle = "rgba(150,142,130,0.9)";
        mx.fillRect(0, 0, 26, 26);
      }
      el.appendChild(mini);
    }
    const span = document.createElement("span");
    span.textContent = (b.on ? "✓ " : "") + b.text;
    el.appendChild(span);
    el.addEventListener("click", b.click);
    bb.appendChild(el);
  }
}

function openBake() {
  bake = {
    step: "start", kind: "ginger", recipe: makeBakeRecipe(BAKE_INGS), ingIdx: 0, grams: 0, needle: 0, touched: false, knead: 0,
    shape: null, decor: { eyes: false, buttons: false, mouth: false }, ovenT0: 0, saved: false,
    roll: 0, salt: 0,
    whisk: 0, whiskAt: 0, cream: null, creamAt: 0, tops: [], topAt: [], drizzle: null, drizzleAt: 0, note: "", // 머랭 케이크
  };
  $("bake").classList.remove("hidden");
  sendLeave(); // 빵집에 들어가면 친구 화면에서 사라진다
  [2500, 6000].forEach((ms) => setTimeout(() => { if (inBakery()) sendLeave(); }, ms)); // 직전에 보낸 위치가 늦게 도착해도 지워지게
  bake.step = "serve"; serveStart(bake); // 빵집은 손님 받기 하나로 (예전 굽기 화면은 쓰지 않는다)
  const loop = () => {
    if ($("bake").classList.contains("hidden")) { bake = null; sendMyPos(true); return; } // 나오면 다시 보인다
    bakeTick(performance.now());
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function bakeRender() {
  if (!bake) return;
  const s = bake;
  if (s.step === "start") s.step = "serve"; // 빵집은 손님 받기 하나 (선반에서 돌아와도 손님 받기로)
  const startWeigh = () => { s.step = "weigh"; s.ingIdx = 0; s.grams = s.recipe[0].start; s.needle = 0; s.touched = false; bakeRender(); };
  renderTiers(s); // 머랭 케이크: 1층 → 2층 → 3층 표시
  const card = $("bake").querySelector(".bake-card");
  if (card) card.classList.toggle("topping", s.kind === "meringue" && s.step === "topping");
  if (card) card.classList.toggle("shelf", s.step === "shelf"); // 선반 화면에서는 진열장만 크게
  if (card) card.classList.toggle("serve", s.step === "serve"); // 손님 받기 화면
  $("serve").classList.toggle("hidden", s.step !== "serve");
  if (s.step === "serve") { serveRender(); return; }
  if (s.kind === "meringue" && meringueRender(s, startWeigh)) return;
  if (s.step === "start") {
    bakeUI("무엇을 구울까요?", "", [
      { text: "진저브레드 쿠키", sprite: cookieSprite("man", { eyes: true, buttons: true, mouth: true }, true),
        click: () => { s.kind = "ginger"; s.recipe = makeBakeRecipe(BAKE_INGS); startWeigh(); } },
      { text: "소금빵", sprite: saltBreadSprite(3, true),
        click: () => { s.kind = "salt"; s.recipe = makeBakeRecipe(SALT_INGS); s.step = "saltCheck"; bakeRender(); } },
      { text: "머랭 케이크", sprite: meringueSprite("fresh", ["strawberry", "blueberry", "cherry"]),
        click: () => {
          s.kind = "meringue"; s.recipe = makeBakeRecipe(MERINGUE_INGS); s.step = "mCheck";
          s.whisk = 0; s.cream = null; s.tops = []; s.topAt = []; s.drizzle = null; s.drizzleAt = 0; s.note = ""; bakeRender();
        } },
      { text: "내 선반", click: () => { s.step = "shelf"; bakeRender(); } },
    ]);
  } else if (s.step === "saltCheck") {
    const missing = SALT_NEEDS.filter((n) => bagCount(n.id) < 1);
    if (!missing.length) {
      bakeUI(`재료가 다 있어요! ${willUse(SALT_NEEDS)}`, "", [
        { text: "굽기 시작", primary: true, click: startWeigh },
        { text: "처음으로", click: () => { s.step = "start"; bakeRender(); } },
      ]);
    } else {
      const m = missing[0];
      bakeUI(me.items.has(m.id) ? `${m.name}${m.ga} 1개 더 필요해요. ${m.hint}.` : `${m.name}${m.ga} 필요해요. ${m.hint}.`, "", [
        { text: "마을로 가기", primary: true, click: () => $("bake").classList.add("hidden") },
        { text: "처음으로", click: () => { s.step = "start"; bakeRender(); } },
      ]);
    }
    // 재료 다섯 칸: 가방에 든 개수 (1개 이상이면 초록 ✓, 0개면 회색 그림자)
    $("bakeInfo").appendChild(bakeNeedsRow(SALT_NEEDS));
  } else if (s.step === "weigh") {
    const ing = s.recipe[s.ingIdx];
    const add = (n) => () => { s.touched = true; s.grams = Math.min(BAKE_MAX_G, s.grams + n); afterWeighChange(); };
    const sub = () => { s.touched = true; s.grams = Math.max(0, s.grams - 10); afterWeighChange(); };
    let msg = `${ing.name}${ing.josa} ${ing.target}g 맞춰요.`;
    if (!s.touched && s.grams > ing.target) msg = `${s.grams}g이 담겨 있어요. ${ing.target}g으로 맞춰요.`;
    else if (s.grams > ing.target) msg = "조금 넘쳤어요. 덜기를 눌러요.";
    // 소금빵: 도감의 "밀"이 계량에서는 "밀가루"가 된 이유를 한 줄로 이어 준다
    if (s.kind === "salt" && s.ingIdx === 0 && !s.touched) msg = "밀을 곱게 갈아서 밀가루를 만들었어요. " + msg;
    // 머랭 케이크: 도감의 "달걀"에서 흰자만 쓴다는 것을 한 줄로 이어 준다
    if (s.kind === "meringue" && s.ingIdx === 1 && !s.touched) msg = "달걀에서 흰자만 따로 담았어요. " + msg;
    bakeUI(msg,
      `<div class="bake-g">재료 ${s.ingIdx + 1} / ${s.recipe.length} · ${ing.name}<br><b>${s.grams}g</b> <span>/ ${ing.target}g</span></div>`,
      [
        { text: "+10g", click: add(10) },
        { text: "+20g", click: add(20) },
        { text: "+30g", click: add(30) }, // 무거운 재료도 빨리 맞추게
        { text: "덜기 −10g", click: sub },
      ], "grid2");
  } else if (s.step === "weighDone") {
    bakeUI("딱 맞아요!", `<div class="bake-g"><b>${s.recipe[s.ingIdx].target}g</b></div>`, []);
  } else if (s.step === "knead") {
    const dots = Array.from({ length: 5 }, (_, i) => `<span class="bake-dot${i < s.knead ? " full" : ""}"></span>`).join("");
    let kneadMsg = "꾹꾹 반죽하기를 5번 눌러요.";
    if (s.kind === "salt" && s.knead === 0) kneadMsg = "그릇에 밀가루, 우유, 달걀을 넣었어요. 꾹꾹 반죽하기를 5번 눌러요.";
    bakeUI(s.knead >= 5 ? "매끈한 반죽이 됐어요!" : kneadMsg,
      `<div class="bake-dots">${dots}</div>`,
      s.knead >= 5 ? [] : [{
        text: "꾹꾹 반죽하기", primary: true,
        click: () => {
          s.knead++;
          playTone("gather");
          bakeRender();
          const next = s.kind === "salt" ? "roll" : "shape";
          if (s.knead >= 5) setTimeout(() => { if (bake === s) { s.step = next; bakeRender(); } }, 1100);
        },
      }]);
  } else if (s.step === "roll") { // 소금빵: 버터 넣고 돌돌 말기
    const dots = Array.from({ length: 3 }, (_, i) => `<span class="bake-dot${i < s.roll ? " full" : ""}"></span>`).join("");
    bakeUI(s.roll >= 3 ? "예쁘게 말았어요!" : "반죽에 버터를 올렸어요. 돌돌 말기를 3번 눌러요.",
      `<div class="bake-dots">${dots}</div>`,
      s.roll >= 3 ? [] : [{
        text: "돌돌 말기", primary: true,
        click: () => {
          s.roll++;
          playTone("gather");
          bakeRender();
          if (s.roll >= 3) setTimeout(() => { if (bake === s) { s.step = "oven"; s.ovenT0 = performance.now(); bakeRender(); } }, 1100);
        },
      }]);
  } else if (s.step === "sprinkle") { // 소금빵: 소금 뿌리기
    const btns = [];
    if (s.salt < 3) btns.push({ text: "솔솔 뿌리기", primary: true, click: () => { s.salt++; playTone("gather"); bakeRender(); } });
    else btns.push({ text: "다 됐어요", primary: true, click: () => { s.step = "done"; bakeFinish(); bakeRender(); } });
    bakeUI(s.salt >= 3 ? "소금을 골고루 뿌렸어요!" : "솔솔 뿌리기를 눌러서 소금을 뿌려요.", "", btns);
  } else if (s.step === "shape") {
    const pick = (shape) => () => { s.shape = shape; s.step = "oven"; s.ovenT0 = performance.now(); bakeRender(); };
    bakeUI("쿠키 모양을 골라요.", "", [
      { text: "사람", sprite: cookieSprite("man", {}, false), click: pick("man") },
      { text: "트리", sprite: cookieSprite("tree", {}, false), click: pick("tree") },
    ]);
  } else if (s.step === "oven") {
    bakeUI("오븐에서 굽고 있어요.", `<div class="bake-g" id="bakeTimer">5초</div>`, []);
  } else if (s.step === "decor") {
    const tog = (k2) => () => { s.decor[k2] = !s.decor[k2]; bakeRender(); };
    bakeUI("쿠키를 예쁘게 꾸며요. 누르면 붙고, 또 누르면 떼져요.", "", [
      { text: "눈", on: s.decor.eyes, click: tog("eyes") },
      { text: "단추", on: s.decor.buttons, click: tog("buttons") },
      { text: "웃는 입", on: s.decor.mouth, click: tog("mouth") },
      { text: "다 됐어요", primary: true, click: () => { s.step = "done"; bakeFinish(); bakeRender(); } },
    ]);
  } else if (s.step === "done") {
    bakeUI(s.kind === "salt" ? "고소한 소금빵이 완성됐어요! 정말 잘했어요."
      : s.kind === "meringue" ? "층층이 머랭 케이크가 완성됐어요! 정말 멋져요."
      : "참 잘 구웠어요! 멋진 진저브레드예요.",
      (s.firstBake ? `<p class="bake-used new">빵 도감에 들어갔어요!</p>` : "")
      + (s.usedText ? `<p class="bake-used">가방에서 ${s.usedText}를 썼어요.</p>` : ""), [
      { text: "내 선반 보기", primary: true, click: () => { s.step = "shelf"; bakeRender(); } },
      { text: "한 번 더 굽기", click: () => { openBake(); } },
    ]);
  } else if (s.step === "shelf") {
    const list = loadBakes();
    bakeUI(list.length ? `내 빵 선반이에요. 모두 ${list.length}개 구웠어요!` : "아직 구운 빵이 없어요.", "", [
      { text: "새로 굽기", primary: true, click: () => { openBake(); } },
      { text: "닫기", click: () => $("bake").classList.add("hidden") },
    ]);
    // 나무 진열장: 선반 판자 위에 빵이 한 줄에 4개씩 나란히 놓인다 (최근에 구운 것이 맨 위)
    const info = $("bakeInfo");
    info.innerHTML = "";
    const cab = document.createElement("div");
    cab.className = "bake-cabinet";
    const all = list.slice().reverse();
    const rows = Math.max(2, Math.ceil(all.length / 4)); // 비어 있어도 판자 두 칸은 보인다
    for (let r = 0; r < rows; r++) {
      const row = document.createElement("div");
      row.className = "shelf-row";
      const items = document.createElement("div");
      items.className = "shelf-items";
      for (const it of all.slice(r * 4, r * 4 + 4)) {
        const spot = document.createElement("span");
        spot.className = "shelf-spot";
        const sprite = it.kind === "salt" ? saltBreadSprite(3, true)
          : it.kind === "cake" ? cakeSprite(it.tops)
          : it.kind === "cookie" ? cookieTraySprite(it.tops)
          : it.kind === "meringue" ? meringueSprite(it.cream || null, Array.isArray(it.tops) ? it.tops : [], { drizzle: it.drizzle || null })
          : cookieSprite(it.shape, it.decor, true);
        spot.appendChild(shelfCanvas(sprite));
        items.appendChild(spot);
      }
      const plank = document.createElement("div");
      plank.className = "shelf-plank";
      row.append(items, plank);
      cab.appendChild(row);
    }
    info.appendChild(cab);
  }
}

function afterWeighChange() {
  const s = bake;
  const ing = s.recipe[s.ingIdx];
  if (s.grams === ing.target) {
    s.step = "weighDone";
    playTone("gather");
    bakeRender();
    setTimeout(() => {
      if (bake !== s) return;
      if (s.ingIdx + 1 < s.recipe.length) {
        s.ingIdx++;
        s.grams = s.recipe[s.ingIdx].start;
        s.needle = 0;
        s.touched = false;
        s.step = "weigh";
      } else s.step = s.kind === "meringue" ? "whisk" : "knead";
      bakeRender();
    }, 1200);
  } else bakeRender();
}

// 선반용 그림: 빵 아랫부분이 판자에 딱 닿게 아래로 맞춘다 (위에 붕 뜨지 않게)
function shelfCanvas(sprite) {
  const cv = document.createElement("canvas");
  cv.width = 26; cv.height = 26;
  cv.className = "shelf-bread";
  const x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  let bottom = 25;
  try {
    const d = sprite.getContext("2d").getImageData(0, 0, sprite.width, sprite.height).data;
    for (bottom = sprite.height - 1; bottom > 0; bottom--) {
      let hit = false;
      for (let c = 0; c < sprite.width; c++) if (d[(bottom * sprite.width + c) * 4 + 3] > 0) { hit = true; break; }
      if (hit) break;
    }
  } catch (e) { /* 무시 */ }
  x.drawImage(sprite, 0, 25 - bottom);
  return cv;
}

function bakeFinish() { // 완성: 가방에서 재료를 한 번만 빼고, 빵 도감·선반에 넣고, 시트에 저장
  const s = bake;
  if (s.saved) return;
  s.saved = true;
  // 쓴 재료 (진저브레드는 재료 없이). 완성한 이 순간에만 빠진다. 0 아래로는 안 내려간다
  let use = {};
  if (s.kind === "salt") SALT_NEEDS.forEach((n) => { use[n.id] = 1; });
  else if (s.kind === "meringue") use = meringueUse(s);
  for (const id in use) bagAdd(id, -use[id]);
  s.usedText = useText(use);
  s.firstBake = !me.breads.has(s.kind);
  me.breads.add(s.kind);
  if (s.kind === "salt") saveBakeEntry({ kind: "salt", t: Date.now() });
  else if (s.kind === "meringue") saveBakeEntry({ kind: "meringue", cream: s.cream, tops: s.tops.slice(), drizzle: s.drizzle || null, t: Date.now() }); // 쌓은 모습 그대로
  else saveBakeEntry({ kind: "ginger", shape: s.shape, decor: { ...s.decor }, t: Date.now() });
  checkStamp(false);
  saveItems(); // 가방·빵 도감·선반을 시트에: 재료 저장 요청(action "items", add 없음 → 바구니는 그대로) 1번
  spawnSparkle(canvas.width / 2, canvas.height / 2, 24);
  playTone("dex");
}

// 체험 창 그림 (매 프레임): 저울·반죽·오븐·쿠키
function bakeTick(now) {
  const s = bake;
  if (!s) return;
  const cv = $("bakeCanvas");
  const x2 = cv.getContext("2d");
  x2.imageSmoothingEnabled = false;
  x2.clearRect(0, 0, cv.width, cv.height);
  const w = cv.width, h = cv.height;
  const drawCookie = (shape, decor, baked, size, alpha) => {
    x2.save();
    x2.globalAlpha = alpha === undefined ? 1 : alpha;
    x2.drawImage(cookieSprite(shape, decor, baked), w / 2 - size / 2, h / 2 - size / 2 + 8, size, size);
    x2.restore();
  };
  const drawSalt = (salt, baked, size) =>
    x2.drawImage(saltBreadSprite(salt, baked), w / 2 - size / 2, h / 2 - size / 2 + 8, size, size);
  if (s.step === "serve") { serveTick(now); return; } // 손님 받기 화면
  if (s.kind === "meringue" && meringueTick(s, x2, w, h, now)) return; // 머랭 케이크 화면
  if (s.step === "start") { // 세 가지를 나란히
    x2.drawImage(cookieSprite("man", { eyes: true, buttons: true, mouth: true }, true), w / 2 - 172, h / 2 - 52, 104, 104);
    x2.drawImage(saltBreadSprite(3, true), w / 2 - 52, h / 2 - 52, 104, 104);
    x2.drawImage(meringueSprite("fresh", ["strawberry", "blueberry", "cherry"]), w / 2 + 68, h / 2 - 52, 104, 104);
  } else if (s.step === "saltCheck") {
    drawSalt(3, true, 170);
  } else if (s.step === "knead" && s.kind === "salt") {
    drawSaltBowl(x2, w, h, s.knead);
  } else if (s.step === "roll") {
    drawSaltRoll(x2, w, h, s.roll);
  } else if (s.step === "oven" && s.kind === "salt") {
    const k = Math.min(1, (now - s.ovenT0) / BAKE_OVEN_MS);
    const glow = REDUCED ? 0.4 : 0.25 + 0.35 * (0.5 + 0.5 * Math.sin((2 * Math.PI * now) / 1200));
    drawBakeOven(x2, w, h, k, glow, (ox, oy, size, alpha) => {
      x2.save(); x2.globalAlpha = alpha;
      x2.drawImage(saltBreadSprite(0, k > 0.55), ox, oy, size, size);
      x2.restore();
    });
    const timer = $("bakeTimer");
    if (timer) timer.textContent = `${Math.max(0, Math.ceil((BAKE_OVEN_MS - (now - s.ovenT0)) / 1000))}초`;
    if (k >= 1) { s.step = "sprinkle"; playTone("gather"); bakeRender(); }
  } else if (s.step === "sprinkle" || (s.step === "done" && s.kind === "salt")) {
    drawSalt(s.salt, true, 180);
    if (s.step === "done") { // 축하 반짝이 (움직이지 않는 별)
      x2.fillStyle = "#F6C244";
      for (const [dx, dy] of [[-120, -60], [126, -48], [-106, 56], [114, 66], [0, -92]]) {
        x2.save(); x2.translate(w / 2 + dx, h / 2 + dy);
        x2.fillRect(-2, -8, 4, 16); x2.fillRect(-8, -2, 16, 4);
        x2.restore();
      }
    }
  } else if (s.step === "weigh" || s.step === "weighDone") {
    const target = s.step === "weighDone" ? s.recipe[s.ingIdx].target : s.grams;
    s.needle = REDUCED ? target : s.needle + (target - s.needle) * 0.12; // 바늘이 부드럽게 따라간다
    drawBakeScale(x2, w, h, s.needle, s.recipe[s.ingIdx].target);
  } else if (s.step === "knead") {
    // 가루 → 덩어리 → 매끈한 반죽
    const stage = s.knead < 2 ? 0 : s.knead < 4 ? 1 : 2;
    x2.fillStyle = "#DFC091";
    if (stage === 0) {
      for (let i = 0; i < 26; i++) {
        const hx = hash2(i, 7);
        x2.fillRect(w / 2 - 70 + (hx % 140), h / 2 - 10 + ((hx >> 6) % 50), 7, 6);
      }
    } else if (stage === 1) {
      for (const [dx, dy, r2] of [[-26, 14, 30], [20, 10, 34], [0, -12, 28], [-6, 22, 24]]) {
        x2.beginPath(); x2.arc(w / 2 + dx, h / 2 + dy, r2, 0, Math.PI * 2); x2.fill();
      }
      x2.strokeStyle = OUTLINE; x2.lineWidth = 3;
      x2.beginPath(); x2.arc(w / 2, h / 2 + 6, 56, 0, Math.PI * 2); x2.stroke();
    } else {
      x2.beginPath(); x2.ellipse(w / 2, h / 2 + 14, 62, 48, 0, 0, Math.PI * 2); x2.fill();
      x2.strokeStyle = OUTLINE; x2.lineWidth = 3;
      x2.beginPath(); x2.ellipse(w / 2, h / 2 + 14, 62, 48, 0, 0, Math.PI * 2); x2.stroke();
      x2.fillStyle = "#EDD4A8";
      x2.beginPath(); x2.ellipse(w / 2 - 20, h / 2 - 6, 18, 10, -0.5, 0, Math.PI * 2); x2.fill();
    }
  } else if (s.step === "shape") {
    x2.fillStyle = "#DFC091";
    x2.beginPath(); x2.ellipse(w / 2, h / 2 + 14, 62, 48, 0, 0, Math.PI * 2); x2.fill();
    x2.strokeStyle = OUTLINE; x2.lineWidth = 3;
    x2.beginPath(); x2.ellipse(w / 2, h / 2 + 14, 62, 48, 0, 0, Math.PI * 2); x2.stroke();
  } else if (s.step === "oven") {
    const k = Math.min(1, (now - s.ovenT0) / BAKE_OVEN_MS);
    const glow = REDUCED ? 0.4 : 0.25 + 0.35 * (0.5 + 0.5 * Math.sin((2 * Math.PI * now) / 1200));
    drawBakeOven(x2, w, h, k, glow, (ox, oy, size, alpha) => {
      x2.save(); x2.globalAlpha = alpha;
      x2.drawImage(cookieSprite(s.shape, {}, k > 0.55), ox, oy, size, size);
      x2.restore();
    });
    const timer = $("bakeTimer");
    if (timer) timer.textContent = `${Math.max(0, Math.ceil((BAKE_OVEN_MS - (now - s.ovenT0)) / 1000))}초`;
    if (k >= 1) { s.step = "decor"; playTone("gather"); bakeRender(); }
  } else if (s.step === "decor" || s.step === "done") {
    drawCookie(s.shape, s.decor, true, 160);
    if (s.step === "done") { // 축하 반짝이 (움직이지 않는 별)
      x2.fillStyle = "#F6C244";
      for (const [dx, dy] of [[-110, -60], [116, -48], [-96, 56], [104, 66], [0, -92]]) {
        x2.save(); x2.translate(w / 2 + dx, h / 2 + dy);
        x2.fillRect(-2, -8, 4, 16); x2.fillRect(-8, -2, 16, 4);
        x2.restore();
      }
    }
  } else if (s.step === "shelf") {
    x2.drawImage(cookieSprite("man", { eyes: true, buttons: true, mouth: true }, true), w / 2 - 150, h / 2 - 40, 90, 90);
    x2.drawImage(saltBreadSprite(3, true), w / 2 - 45, h / 2 - 40, 90, 90);
    x2.drawImage(meringueSprite("fresh", ["strawberry", "blueberry", "cherry"]), w / 2 + 60, h / 2 - 40, 90, 90);
  }
}

/* ---------- 소보로 빵집 · 토스트 철판 (1인칭 알바 방식) ----------
   90초 한 판. 손님이 주문하면 재료통을 눌러 철판에 올리고(식빵·달걀·햄은 익는 시간이 있다), 다 익은 칸을 누르면 접시로 옮겨진다.
   치즈·양배추는 굽지 않고 바로 접시로. 접시에 주문 재료가 다 모이면 "건네기!"로 손님에게 준다. 타는 건 없다(실제 작업장에선 안 되는 일이라 게임에도 없다).
   틀린 재료는 흔들리고 한 줄만 나온다. 90초가 끝나면 몇 개 만들었는지와 내 최고 기록. 단골은 주문 재료가 3초 뒤 가려진다. */
const TOAST_ROUND_MS = 90000;
const TOAST_SHOW_MS = 3000;
const TOAST_MELT_MS = 900;   // 식빵을 누르면 버터가 먼저 녹는 시간
const TOAST_BURN_MS = 15000;   // 뒤집을 때·다 익은 뒤 이만큼 그냥 두면 탄다 → 버리고 다시 굽는다 (탄 건 손님에게 안 간다)
const TOAST_ING = [ // 재료통 순서. cook = 철판에서 익는 시간(0이면 바로 접시). prep = 버튼 없이 식빵 올릴 때 저절로 바르는 것(버터)
  { id: "butter",  name: "버터",   cook: 0,    col: "#FFE680", dark: "#D9A400", btn: "#F2C94C", prep: true },
  { id: "bread",   name: "식빵",   cook: 5000, col: "#E8B86D", dark: "#8A5A2B", btn: "#C98A3C" },
  { id: "egg",     name: "달걀",   cook: 6000, col: "#FFD23F", dark: "#E0A000", btn: "#E9B824" },
  { id: "ham",     name: "햄",     cook: 4000, col: "#F29AA6", dark: "#A80F3C", btn: "#D9456E" },
  { id: "cheese",  name: "치즈",   cook: 0,    col: "#FFB000", dark: "#D96A00", btn: "#E8822A" },
  { id: "cabbage", name: "양배추", cook: 0,    col: "#9EDC86", dark: "#3E8A2E", btn: "#3DAA6E" },
  { id: "sauce",   name: "소보로 소스", cook: 0, col: "#FFF1C2", dark: "#C9A86A", btn: "#F3DFAE", sauce: true }, // 빵집 소스: 아래 식빵에 꼭 바른다
  { id: "ketchup", name: "케첩",   cook: 0,    col: "#E53935", dark: "#9B1C1C", btn: "#D94040", sauce: true },   // 강한 소스: 가끔, 맨 위에
  { id: "mustard", name: "머스터드", cook: 0,  col: "#F2C230", dark: "#B8860B", btn: "#E6B422", sauce: true },
];
const TOAST_MENU = [
  { name: "달걀 토스트",     ings: ["bread", "egg", "cabbage"] },
  { name: "햄치즈 토스트",   ings: ["bread", "egg", "ham", "cheese"] },
  { name: "치즈 토스트",     ings: ["bread", "egg", "cheese", "cabbage"] },
  { name: "햄 토스트",       ings: ["bread", "egg", "ham", "cabbage"] },
  { name: "더블햄치즈 토스트", ings: ["bread", "egg", "ham", "ham", "cheese"] },
];
function serveRecipe(simple) { // 주문 한 개: 기본 메뉴에서 출발해 손님마다 쌓는 순서가 다르고, 가끔 "햄 빼고" 같은 부탁과 강한 소스가 붙는다
  const base = simple ? TOAST_MENU[0] : TOAST_MENU[1 + Math.floor(Math.random() * (TOAST_MENU.length - 1))];
  let mid = base.ings.filter((id) => id !== "bread"), tag = "";
  if (!simple) {
    const r = Math.random();
    if (r < 0.15 && mid.filter((x) => x === "ham").length === 1) { mid = mid.filter((x) => x !== "ham"); tag = "햄 빼고"; }
    else if (r < 0.30 && mid.includes("cabbage") && mid.length < 4) { mid.push("cabbage"); tag = "양배추 많이"; }
    else if (r < 0.40 && mid.includes("cheese") && mid.length < 4) { mid.push("cheese"); tag = "치즈 두 장"; }
    for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mid[i], mid[j]] = [mid[j], mid[i]]; } // 쌓는 순서는 매번 다르다
  }
  const strong = !simple && Math.random() < 0.4 ? (Math.random() < 0.5 ? "ketchup" : "mustard") : null;
  const ings = ["bread", "sauce"].concat(mid, strong ? [strong] : []); // 아래 식빵 → 빵집 소스(항상) → 속 → (강한 소스) → 위 식빵
  return { name: base.name, tag, ings, key: ings.join(",") };
}
const TOAST_SLOTS = [[66, 58], [180, 58], [66, 148], [180, 148]]; // 철판 4칸 중심 (캔버스 360×210)
const TOAST_PLATE = [300, 104];
const SERVE_GOAL = 5;         // 오늘 이만큼 팔면 간판에 불
const SERVE_GUESTS = [
  { name: "크림이", bread: "bun",       hex: COLORS[1].hex, prop: "ribbon" },
  { name: "소라빵", bread: "croissant", hex: COLORS[3].hex, prop: null },
  { name: "모카",   bread: "donut",     hex: COLORS[2].hex, prop: "scarf" },
  { name: "꽈배기", bread: "loaf",      hex: COLORS[5].hex, prop: "santahat" },
  { name: "배달 기사님", bread: "bun",  hex: "#2F6FDE", prop: null, helmet: true }, // 배달 앱 주문을 받아 가는 기사님
];
const SERVE_LINES = ["하나 주세요!", "부탁해요.", "포장해 주세요!"];
function drawHelmet(x) { // 40×48 손님 그림 위에 검정 배달 헬멧: 머리 꼭대기만 덮고 눈은 보인다. 흰 줄 + 올려 쓴 바이저
  x.fillStyle = "#121216"; x.fillRect(9, 3, 22, 2); x.fillRect(7, 5, 26, 10); x.fillRect(5, 11, 30, 4);
  x.fillStyle = "#2B2B33"; x.fillRect(11, 3, 18, 2); x.fillRect(9, 5, 22, 8); x.fillRect(7, 11, 26, 2);
  x.fillStyle = "#5A5A66"; x.fillRect(12, 5, 8, 2);        // 빛
  x.fillStyle = "#FFFFFF"; x.fillRect(9, 9, 22, 2);        // 흰 줄
  x.fillStyle = "#7FB3E0"; x.fillRect(9, 13, 22, 2);       // 올려 쓴 바이저 (하늘색 유리)
}
const toastIng = (id) => TOAST_ING.find((t) => t.id === id);
const serveKey = () => `happybread_toast_${CLASS}_${me.id || me.name || "guest"}`;
function serveLoad() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(serveKey()) || "null"); } catch (e) { /* 없으면 새로 */ }
  if (!v || typeof v !== "object") v = {};
  return { n: v.d === todayStr() ? (v.n | 0) : 0, visits: v.visits || {}, best: v.best | 0, fav: v.fav || {} };
}
function serveSave(v) { try { localStorage.setItem(serveKey(), JSON.stringify({ d: todayStr(), n: v.n, visits: v.visits, best: v.best, fav: v.fav })); } catch (e) { /* 저장이 안 돼도 그대로 */ } }
const serveSpriteCache = {};
function serveGuestSprite(g, dir, frame, blink) { // 손님 전신 (40×48)
  const key = [g.name, dir, frame, blink ? 1 : 0].join("_");
  if (serveSpriteCache[key]) return serveSpriteCache[key];
  const cv = document.createElement("canvas");
  cv.width = 40; cv.height = 48;
  const x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  drawBread(x, g.bread, g.hex, { head: g.prop }, 0, 8, 40, dir, frame, blink, false);
  if (g.helmet) drawHelmet(x);
  serveSpriteCache[key] = cv;
  return cv;
}
// 재료 그림 (위에서 내려다본 모습). prog = 익은 정도 0~1
function drawToastIng(x2, cx, cy, id, prog, S) {
  const k = toastIng(id), P = Math.max(1, Math.round(S / 12));
  x2.save(); x2.translate(cx, cy);
  if (id === "bread") {
    const w = S, h = S * 0.9;
    x2.fillStyle = k.dark; x2.fillRect(-w / 2, -h / 2, w, h);
    x2.fillStyle = k.col; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2);
    if (prog > 0) { x2.fillStyle = `rgba(150,80,20,${prog * 0.55})`; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2); }
    if (prog >= 1) { x2.fillStyle = "#6B3A12"; for (let i = -1; i <= 1; i++) x2.fillRect(-w / 2 + P * 3, i * P * 4 - P / 2, w - P * 6, P); } // 구운 자국
  } else if (id === "egg") { // 계란물: 처음엔 물처럼 퍼져 출렁이고 비치다가, 익을수록 굳어 네모 지단이 된다
    const w = S, h = S * 0.8, t = performance.now() / 1000;
    const liq = Math.max(0, 1 - prog * 2);          // 1 = 완전 물, 0 = 다 굳음 (앞면 다 구우면 굳는다)
    const wob = liq * P * 1.2;                        // 출렁임 크기
    x2.globalAlpha = 0.55 + (1 - liq) * 0.45;        // 물일 땐 철판이 비친다
    x2.fillStyle = prog >= 1 ? "#D99A1A" : liq > 0 ? "#F2C94C" : "#E8B82A";
    x2.beginPath(); // 물처럼 퍼진 모양: 네모의 네 변이 출렁인다 (굳으면 반듯해진다)
    const n = 10;
    for (let i = 0; i <= n * 4; i++) {
      const side = Math.floor(i / n), u = (i % n) / n;
      let px, py;
      if (side === 0) { px = -w / 2 + u * w; py = -h / 2; } else if (side === 1) { px = w / 2; py = -h / 2 + u * h; } else if (side === 2) { px = w / 2 - u * w; py = h / 2; } else { px = -w / 2; py = h / 2 - u * h; }
      const d = Math.sin(t * 5 + i * 1.3) * wob + Math.sin(i * 2.1) * wob * 0.8;
      if (side === 0) py -= d + wob * 0.6; else if (side === 1) px += d + wob * 0.6; else if (side === 2) py += d + wob * 0.6; else px -= d + wob * 0.6;
      if (i === 0) x2.moveTo(px, py); else x2.lineTo(px, py);
    }
    x2.closePath(); x2.fill();
    x2.fillStyle = prog >= 1 ? "#FFD23F" : liq > 0 ? "#FFE680" : "#FFDB4D";
    x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2);
    if (liq > 0) { // 물빛: 흘러다니는 하얀 반짝임
      x2.fillStyle = `rgba(255,255,255,${0.5 * liq})`;
      x2.fillRect(-w / 2 + P * 2 + Math.sin(t * 2) * P, -h / 2 + P * 2, w - P * 6, P * 2);
      x2.fillRect(-w / 2 + P * 4, h / 2 - P * 4 + Math.sin(t * 3) * P, P * 5, P);
      x2.fillRect(w / 2 - P * 5, -h / 2 + P * 5, P * 2, P * 2);
    }
    x2.globalAlpha = 1;
    if (prog >= 0.5) { x2.fillStyle = "#F0B429"; for (let i = 0; i < 4; i++) x2.fillRect(-w / 2 + P * 3 + i * (w / 4), -h / 2 + P * 3 + (i % 2) * P * 3, P, P); } // 익은 자국
    if (prog >= 1) { x2.fillStyle = "#C7861A"; x2.fillRect(-w / 2 + P * 2, h / 2 - P * 2, w - P * 4, P); }
  } else if (id === "ham") {
    const w = S, h = S * 0.68;
    x2.fillStyle = k.dark; x2.fillRect(-w / 2, -h / 2, w, h);
    x2.fillStyle = k.col; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2);
    x2.fillStyle = "#FFC2CB"; x2.fillRect(-w / 2 + P * 2, -h / 2 + P * 2, w - P * 4, P);
    if (prog > 0) { x2.fillStyle = `rgba(120,20,50,${prog * 0.4})`; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2); }
    if (prog >= 1) { x2.fillStyle = "#7A1030"; x2.fillRect(-w / 2 + P * 3, -P / 2, w - P * 6, P); x2.fillRect(-w / 2 + P * 3, -h / 2 + P * 3, w - P * 6, P); x2.fillRect(-w / 2 + P * 3, h / 2 - P * 4, w - P * 6, P); }
  } else if (id === "butter") { // 버터 조각
    const w = S * 0.6, h = S * 0.4;
    x2.fillStyle = "#D9A400"; x2.fillRect(-w / 2, -h / 2, w, h);
    x2.fillStyle = "#FFE680"; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2);
    x2.fillStyle = "#FFF6C0"; x2.fillRect(-w / 2 + P * 2, -h / 2 + P, w / 3, P);
  } else if (k.sauce) { // 소스통: 색 병 + 뚜껑 + 하얀 라벨
    const w = S * 0.5, h = S * 0.78;
    x2.fillStyle = k.dark; x2.fillRect(-w / 2, -h / 2 + P * 2, w, h - P * 2);
    x2.fillStyle = k.col; x2.fillRect(-w / 2 + P, -h / 2 + P * 3, w - P * 2, h - P * 4);
    x2.fillStyle = k.dark; x2.fillRect(-P * 2, -h / 2, P * 4, P * 3); x2.fillRect(-P, -h / 2 - P, P * 2, P);
    x2.fillStyle = "#FFFFFF"; x2.fillRect(-w / 2 + P * 2, -P, w - P * 4, P * 3);
    x2.fillStyle = k.dark; x2.fillRect(-w / 2 + P * 3, 0, w - P * 6, P);
  } else if (id === "cheese") {
    const w = S * 0.95, h = S * 0.8;
    x2.fillStyle = k.dark; x2.fillRect(-w / 2, -h / 2, w, h);
    x2.fillStyle = k.col; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2);
    x2.fillStyle = "#FFE05C"; [[-0.25, -0.2], [0.2, 0.1], [-0.05, 0.25]].forEach(([a, b]) => x2.fillRect(a * w, b * h, P * 2, P * 2));
  } else {
    const w = S, h = S * 0.6;
    x2.fillStyle = k.dark; x2.fillRect(-w / 2, -h / 2, w, h);
    x2.fillStyle = k.col; x2.fillRect(-w / 2 + P, -h / 2 + P, w - P * 2, h - P * 2);
    x2.fillStyle = "#D9F5C9"; for (let i = 0; i < 5; i++) x2.fillRect(-w / 2 + P * 2 + i * (w / 5), -h / 2 + P * (2 + (i % 2) * 2), w / 9, P);
  }
  x2.restore();
}
// 옆에서 본 토스트: 아래 식빵 → 속 → 위 식빵. layers는 아래부터
function drawToastSide(x2, cx, baseY, layers, W, alphaOf) { // alphaOf(i): 층마다 진하기 (아직 안 올린 층은 흐리게). 층마다 테두리를 둘러 한눈에 구분되게
  const P = Math.max(2, Math.round(W / 24)), O = "#3B2A1A";
  let y = baseY;
  layers.forEach((id, i) => {
    const k = toastIng(id);
    x2.globalAlpha = alphaOf ? alphaOf(i) : 1;
    if (id === "bread") { // 식빵: 갈색 껍질 + 연한 속, 윗면은 둥글게
      const h = P * 5;
      x2.fillStyle = O; x2.fillRect(cx - W / 2 - P, y - h, W + P * 2, h); x2.fillRect(cx - W / 2, y - h - P, W, P);
      x2.fillStyle = "#8A5A2B"; x2.fillRect(cx - W / 2, y - h, W, h);
      x2.fillStyle = "#F2C27A"; x2.fillRect(cx - W / 2 + P, y - h + P, W - P * 2, h - P * 2);
      x2.fillStyle = "#FFE6B0"; x2.fillRect(cx - W / 2 + P * 2, y - h + P, W - P * 4, P);
      y -= h + P;
    } else if (id === "egg") { // 계란 지단: 노란 네모 띠 (가장자리는 살짝 진하게)
      const h = P * 4;
      x2.fillStyle = O; x2.fillRect(cx - W / 2 - P * 2, y - h, W + P * 4, h);
      x2.fillStyle = "#E0A000"; x2.fillRect(cx - W / 2 - P, y - h + P, W + P * 2, h - P * 2);
      x2.fillStyle = "#FFD23F"; x2.fillRect(cx - W / 2, y - h + P, W, h - P * 3);
      x2.fillStyle = "#FFF0A0"; x2.fillRect(cx - W / 2 + P, y - h + P, W - P * 2, P);
      y -= h;
    } else if (id === "ham") { // 햄: 진분홍, 위에 연한 줄
      const h = P * 4;
      x2.fillStyle = O; x2.fillRect(cx - W / 2 - P * 2, y - h, W + P * 4, h);
      x2.fillStyle = "#E8457A"; x2.fillRect(cx - W / 2 - P, y - h + P, W + P * 2, h - P * 2);
      x2.fillStyle = "#FF9BBF"; x2.fillRect(cx - W / 2 + P, y - h + P, W - P * 2, P);
      x2.fillStyle = "#A80F3C"; x2.fillRect(cx - W / 2 + P, y - P * 2, W - P * 2, P);
      y -= h;
    } else if (k.sauce) { // 소스: 색 띠 + 아래로 흐르는 방울
      const h = P * 4;
      x2.fillStyle = O; x2.fillRect(cx - W / 2 - P, y - h, W + P * 2, h);
      x2.fillStyle = k.dark; x2.fillRect(cx - W / 2, y - h + P, W, h - P * 2);
      x2.fillStyle = k.col; x2.fillRect(cx - W / 2, y - h + P, W, h - P * 3);
      x2.fillStyle = "rgba(255,255,255,0.55)"; x2.fillRect(cx - W / 2 + P * 2, y - h + P, W / 3, P);
      x2.fillStyle = k.col; for (let j = P * 2; j < W - P * 2; j += P * 5) x2.fillRect(cx - W / 2 + j, y, P, P * 2); // 방울
      y -= h;
    } else if (id === "cheese") { // 치즈: 주황, 양옆으로 흘러내린다
      const h = P * 4;
      x2.fillStyle = O; x2.fillRect(cx - W / 2 - P * 3, y - h, W + P * 6, h); x2.fillRect(cx - W / 2 - P * 3, y, P * 3, P * 2); x2.fillRect(cx + W / 2, y, P * 3, P * 2);
      x2.fillStyle = "#FFB000"; x2.fillRect(cx - W / 2 - P * 2, y - h + P, W + P * 4, h - P); x2.fillRect(cx - W / 2 - P * 2, y, P * 2, P); x2.fillRect(cx + W / 2, y, P * 2, P);
      x2.fillStyle = "#FFE05C"; x2.fillRect(cx - W / 2, y - h + P, W, P);
      y -= h;
    } else { // 양배추: 초록, 들쭉날쭉
      const h = P * 4;
      x2.fillStyle = O; x2.fillRect(cx - W / 2 - P * 2, y - h, W + P * 4, h);
      x2.fillStyle = "#3E8A2E"; x2.fillRect(cx - W / 2 - P, y - h + P, W + P * 2, h - P * 2);
      x2.fillStyle = "#9EDC86"; for (let j = 0; j < (W + P * 2) / P; j += 2) x2.fillRect(cx - W / 2 - P + j * P, y - h + P + (j % 4 ? P : 0), P, P);
      y -= h;
    }
  });
  x2.globalAlpha = 1;
  return y;
}
function toastLayers(ings, done) { // 접시 순서: 식빵 아래, 속, 다 모이면 위에 식빵 한 장 더
  const mid = ings.filter((id) => id !== "bread");
  return (ings.includes("bread") ? ["bread"] : []).concat(mid).concat(done && ings.includes("bread") ? ["bread"] : []);
}
function toastLayerDone(v) { return serveLayers(v).map((_, i) => i < v.plate.length); } // 층마다 접시에 올라갔는지
const serveOrderCache = {};
function toastOrderPic(menu) { // 말풍선용 완성 토스트 그림 (48×48)
  const key = menu.key || menu.name;
  if (serveOrderCache[key]) return serveOrderCache[key];
  const cv = document.createElement("canvas"); cv.width = 48; cv.height = 48;
  const layers = toastLayers(menu.ings, true), total = layers.reduce((a, id) => a + (id === "bread" ? 12 : 8), 0), sc = Math.min(1, 46 / total);
  const x2 = cv.getContext("2d"); x2.translate(24, 46); x2.scale(sc, sc);
  drawToastSide(x2, 0, 0, layers, 36);
  serveOrderCache[key] = cv;
  return cv;
}
const serveIconCache = {};
function toastIcon(id) { // 버튼용 32×32
  if (serveIconCache[id]) return serveIconCache[id];
  const cv = document.createElement("canvas"); cv.width = 32; cv.height = 32;
  drawToastIng(cv.getContext("2d"), 16, 16, id, 0, 28);
  serveIconCache[id] = cv;
  return cv;
}
function serveStart(s) {
  const saved = serveLoad();
  s.serve = { q: Math.floor(Math.random() * SERVE_GUESTS.length), n: saved.n, visits: saved.visits, best: saved.best, fav: saved.fav,
    phase: "ready", t0: 0, endAt: 0, made: 0, served: 0, queue: [], order: null, grill: [null, null, null, null], butter: [false, false, false, false], plate: [], hand: null, fly: null, packAt: 0,
    note: "", noteUntil: 0, line: "", regular: false, walk: 0, lastFrame: -1, shake: "", showUntil: Infinity, hidden: false, given: null, result: "" };
  serveNewGuest(s, true);
  if (!s.serveBound) { // 철판 칸 누르기 (한 번만 건다)
    s.serveBound = true;
    $("serveWork").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const cv = $("serveWork"), r = cv.getBoundingClientRect();
      serveTapGrill(bake, (e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height);
    });
  }
}
function serveMakeTicket(v, gi) { // 손님 한 명의 주문서: 토스트 1~2개 (첫 손님은 1개, 배달 기사님은 2개)
  const g = SERVE_GUESTS[gi];
  const n = v.made === 0 && v.queue.length === 0 ? 1 : g.helmet ? 2 : v.made < 2 ? 1 : (Math.random() < 0.45 ? 2 : 1);
  const items = [], first = v.made === 0 && v.queue.length === 0, regular = (v.visits[g.name] | 0) >= 3;
  for (let i = 0; i < n; i++) items.push(first ? serveRecipe(true) : regular && i === 0 && v.fav[g.name] && v.fav[g.name].key ? v.fav[g.name] : serveRecipe(false)); // 단골은 늘 먹던 것
  if (!first && !v.fav[g.name]) v.fav[g.name] = items[0]; // 처음 시킨 걸 기억해 둔다 (단골이 되면 그걸 시킨다)
  return { g: gi, items, done: items.map(() => false), regular };
}
function serveNewGuest(s, first) { // 주문서 줄을 왼쪽으로 당긴다: 첫 장을 떼고 새 손님 주문서를 오른쪽 끝에 붙인다
  const v = s.serve;
  if (!v.queue) v.queue = [];
  if (!first && v.queue.length) v.queue.shift();
  while (v.queue.length < 3) { const last = v.queue.length ? v.queue[v.queue.length - 1].g : (v.q + SERVE_GUESTS.length - 1) % SERVE_GUESTS.length; v.queue.push(serveMakeTicket(v, (last + 1) % SERVE_GUESTS.length)); }
  v.order = v.queue[0]; v.q = v.order.g;
  const g = SERVE_GUESTS[v.q];
  v.regular = v.order.regular;
  v.plate = []; v.grill = [null, null, null, null]; v.butter = [false, false, false, false]; v.note = ""; v.given = null; v.hand = null; v.fly = null; v.packAt = 0;
  v.line = g.helmet ? "배달 주문 왔어요!" : SERVE_LINES[Math.floor(Math.random() * SERVE_LINES.length)];
  const now = performance.now();
  v.walk = now + (first ? 700 : 350);
  v.showUntil = v.regular ? v.walk + TOAST_SHOW_MS : Infinity; v.hidden = false;
  const cust = $("serveCust");
  cust.classList.remove("out"); void cust.offsetWidth; cust.classList.add("in");
  bakeRender();
}
function serveItem(v) { const i = v.order ? v.order.done.indexOf(false) : -1; return i < 0 ? null : v.order.items[i]; } // 지금 만드는 토스트 (주문서에서 아직 안 된 첫 줄)
function serveLayers(v) { const it = serveItem(v); return it ? toastLayers(it.ings, true) : []; } // 주문 그림의 층 (아래부터). 위 식빵은 굽지 않고 마지막에 덮는다
function serveAllDone(v) { return !!v.order && v.order.done.every(Boolean); }
function serveNextId(v) { return serveLayers(v)[v.plate.length + (v.fly ? 1 : 0)] || null; } // 다음에 접시에 올릴 층
function serveNeed(v) { // 철판에 더 올려도 되는 재료 (주문 재료 − 접시 − 철판 − 날아가는 중). 위 식빵은 안 센다
  const need = {}, it = serveItem(v);
  if (it) it.ings.forEach((id) => { need[id] = (need[id] || 0) + 1; });
  v.plate.forEach((id, i) => { if (!(id === "bread" && i > 0)) need[id] = (need[id] || 0) - 1; });
  v.grill.forEach((g) => { if (g && !g.burnt) need[g.id] = (need[g.id] || 0) - 1; });
  if (v.fly) need[v.fly.id] = (need[v.fly.id] || 0) - 1;
  return need;
}
function serveReady(v) { return !!serveItem(v) && !v.fly && v.plate.length >= serveLayers(v).length; } // 지금 토스트가 그림대로 다 쌓였나
function serveMini(sprite, cls) { const c = document.createElement("canvas"); c.width = sprite.width; c.height = sprite.height; const x = c.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(sprite, 0, 0); if (cls) c.className = cls; return c; }
function serveRender() {
  const s = bake, v = s && s.serve;
  if (!v) return;
  const g = SERVE_GUESTS[v.q], now = performance.now();
  $("serveBadge").textContent = v.n >= SERVE_GOAL ? `오늘 판 토스트 ${v.n} ★` : `오늘 판 토스트 ${v.n} / ${SERVE_GOAL}`;
  const shop = $("serve").querySelector(".serve-shop");
  shop.classList.toggle("lit", v.n >= SERVE_GOAL);
  shop.classList.toggle("plant", v.n >= 2);
  shop.classList.toggle("lights", v.n >= 8);
  // 손님
  const cust = $("serveCust");
  cust.innerHTML = ""; cust.appendChild(serveGuestSprite(g, "down", 0, false)); v.lastFrame = -1;
  $("serveName").textContent = `${v.regular ? "단골" : "손님"} · ${g.name}`;
  const wait = $("serveWait"); wait.innerHTML = "";
  const qs = v.queue && v.queue.length ? v.queue.slice(1) : [1, 2, 3].map((i) => ({ g: (v.q + i) % SERVE_GUESTS.length }));
  qs.forEach((t) => wait.appendChild(serveGuestSprite(SERVE_GUESTS[t.g], "down", 0, false)));
  $("serveCnt").textContent = `줄 선 손님 ${qs.length}명`;
  // 말풍선은 시작·끝에만. 하는 중엔 손님 머리 위 한마디 + 주문서 줄
  const bub = $("serveBub");
  bub.innerHTML = "";
  const head = document.createElement("div"); head.className = "head";
  if (v.phase === "ready") { head.textContent = "토스트 알바, 시작해 볼까요?"; const sub = document.createElement("div"); sub.className = "sub"; sub.textContent = v.best ? `내 최고 기록 ${v.best}개` : "90초 동안 몇 개나 만들까요?"; bub.append(head, sub); }
  else if (v.phase === "done") { head.textContent = "수고했어요!"; const sub = document.createElement("div"); sub.className = "sub"; sub.textContent = v.result; bub.append(head, sub); }
  bub.classList.toggle("hidden", v.phase === "play");
  const say = $("serveSay"); say.textContent = v.regular ? "늘 먹던 거요!" : v.line; say.classList.toggle("hidden", v.phase !== "play");
  serveRenderSlips(v);
  const given = $("serveGiven");
  given.classList.toggle("hidden", !v.given || now > v.given.until);
  // 안내 줄
  const msg = $("serveMsg");
  if (v.phase === "ready") msg.textContent = "주문서 그림 순서대로! 식빵 → 소스 → 속 재료. 반짝이면 뒤집고, 다 익으면 눌러 접시로.";
  else if (v.phase === "done") msg.textContent = `이번 판 ${v.made}개 · 오늘 판 토스트 ${v.n}개`;
  else if (v.note && now < v.noteUntil) msg.textContent = v.note;
  else if (serveAllDone(v)) msg.textContent = "주문서 다 됐어요! 건네기를 누르세요.";
  else if (serveReady(v)) msg.textContent = "다 쌓았어요! 봉지에 담아요.";
  else if (v.grill.some((g) => g && g.burnt)) msg.textContent = "괜찮아요! 탄 칸을 눌러서 버리고 다시 구우면 돼요.";
  else if (v.grill.some((g) => g && g.flip)) msg.textContent = "뒤집을 때예요! 파랗게 반짝이는 칸을 누르세요.";
  else {
    const nx = serveNextId(v), n = v.plate.length + (v.fly ? 1 : 0) + 1, top = nx === "bread" && n > 1;
    const onGrill = v.grill.find((g) => g && g.id === nx && !g.burnt);
    msg.textContent = !nx ? "" : top ? `${n}번: 식빵 버튼을 눌러 위에 덮어요` : onGrill ? (onGrill.done ? `${n}번: 익은 ${toastIng(nx).name} 칸을 눌러 접시로` : `${n}번: ${toastIng(nx).name}이 익기를 기다려요`) : nx === "bread" ? "1번: 식빵을 철판에 올려요" : toastIng(nx).sauce ? `${n}번: ${toastIng(nx).name} 버튼을 눌러 뿌려요` : `${n}번: ${toastIng(nx).name}${toastIng(nx).cook ? "을 철판에 올려요" : " 버튼을 눌러 올려요"}`;
  }
  msg.classList.toggle("warn", !!v.note && now < v.noteUntil);
  // 재료통 5개
  const btns = $("serveBtns");
  btns.innerHTML = "";
  const playing = v.phase === "play";
  TOAST_ING.forEach((t) => {
    if (t.prep) return; // 버터는 버튼이 없다 (식빵을 올리면 저절로 먼저 녹인다)
    const wrap = document.createElement("div"); wrap.className = "serve-slot" + (playing ? "" : " dim") + (v.shake === t.id ? " shake" : "");
    const b = document.createElement("button"); b.type = "button"; b.className = "serve-big"; b.style.background = t.btn; b.style.boxShadow = `0 6px 0 ${t.dark}`;
    b.setAttribute("aria-label", t.name);
    b.appendChild(serveMini(toastIcon(t.id)));
    const nm = document.createElement("span"); nm.textContent = t.name; wrap.append(b, nm);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); servePress(s, t.id); });
    btns.appendChild(wrap);
  });
  // 시작 / 건네기 / 다시 하기
  const hand = $("serveHand");
  hand.classList.remove("hidden");
  hand.textContent = v.phase === "ready" ? "시작!" : v.phase === "done" ? "다시 하기 ▶" : "건네기!";
  hand.disabled = v.phase === "play" && !serveAllDone(v);
  hand.classList.toggle("go", v.phase === "play" && serveAllDone(v));
  hand.onclick = () => {
    if (v.phase === "play") { serveHandOver(s); return; }
    v.phase = "play"; v.made = 0; v.result = "";
    v.t0 = performance.now(); v.endAt = v.t0 + TOAST_ROUND_MS;
    serveNewGuest(s, true);
    playTone("gather");
  };
  serveWorkDraw(v, now);
}
function serveRenderSlips(v) { // 주문서 줄: 왼쪽이 첫 번째(지금 만드는 것). 다 되면 떼어지고 다음 장이 당겨진다
  const box = $("serveSlips");
  box.innerHTML = "";
  if (v.phase !== "play" || !v.queue) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  v.queue.slice(0, 2).forEach((t, qi) => { // 지금 주문서 + 다음 한 장 (칸이 좁아 그 뒤는 줄 선 손님으로만 보인다)
    const slip = document.createElement("div"); slip.className = "serve-slip" + (qi === 0 ? " now" : "");
    const tt = document.createElement("div"); tt.className = "t"; tt.textContent = qi === 0 ? "지금 주문" : "다음 주문"; slip.appendChild(tt);
    const cur = qi === 0 ? t.done.indexOf(false) : -1;
    t.items.forEach((m, i) => {
      const row = document.createElement("div"); row.className = "row" + (qi === 0 && t.done[i] ? " ok" : "") + (i === cur ? " cur" : "");
      row.appendChild(serveMini(toastOrderPic(m)));
      const nm = document.createElement("span"); nm.textContent = m.name; if (m.tag) { const tg = document.createElement("em"); tg.textContent = m.tag; nm.appendChild(tg); } row.appendChild(nm);
      const mk = document.createElement("i"); mk.textContent = qi === 0 && t.done[i] ? "✓" : String(i + 1); row.appendChild(mk);
      slip.appendChild(row);
    });
    if (qi === 0 && cur >= 0) { // 지금 만드는 토스트의 층 그림 (번호 + 이름)
      const layers = serveLayers(v), done = toastLayerDone(v), P = 3, hs = layers.map((id) => id === "bread" ? P * 6 : P * 4), tot = hs.reduce((a, b) => a + b, 0);
      const cv = document.createElement("canvas"); cv.className = "serve-ordercv"; cv.width = 164; cv.height = v.hidden ? 96 : Math.max(90, tot + 8);
      const x2 = cv.getContext("2d");
      if (v.hidden) { x2.fillStyle = "#EADFC8"; x2.fillRect(45, 12, 60, 70); x2.fillStyle = "#8A5A33"; x2.font = "800 40px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("?", 75, 62); }
      else {
        drawToastSide(x2, 58, cv.height - 4, layers, 72, null);
        let y = cv.height - 4; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center";
        layers.forEach((id, i) => { const cy = y - hs[i] / 2; x2.fillStyle = done[i] ? "#3DAA6E" : "#8A5A33"; x2.beginPath(); x2.arc(12, cy, 7, 0, Math.PI * 2); x2.fill(); x2.fillStyle = "#FFF"; x2.fillText(done[i] ? "✓" : String(i + 1), 12, cy + 4); x2.textAlign = "left"; x2.fillStyle = done[i] ? "#3DAA6E" : "#5B3A1E"; x2.font = "800 10px Pretendard, 'Malgun Gothic', sans-serif"; x2.fillText(toastIng(id).name, 102, cy + 4); x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; y -= hs[i]; });
      }
      slip.appendChild(cv);
    }
    box.appendChild(slip);
  });
}
function serveNote(v, text, id) {
  v.note = text; v.noteUntil = performance.now() + 1200; v.shake = id || "";
  playTone("nope"); serveRender();
  setTimeout(() => { if (v.shake === (id || "")) { v.shake = ""; if (bake && bake.serve === v) serveRender(); } }, 400);
}
function servePress(s, id) { // 재료통 누르기
  const v = s.serve, now = performance.now();
  if (!v || v.phase !== "play" || now < v.walk) return;
  const t = toastIng(id), need = serveNeed(v), nx = serveNextId(v), layers = serveLayers(v);
  const it = serveItem(v);
  if (!it) return;
  if (!it.ings.includes(id)) { serveNote(v, t.sauce ? `이 토스트엔 ${josaOf(t.name, "을", "를")} 안 뿌려요.` : `${t.name}은 이 토스트에 안 들어가요.`, id); return; }
  const topBread = id === "bread" && nx === "bread" && v.plate.length + (v.fly ? 1 : 0) === layers.length - 1;
  if (t.cook === 0 || topBread) { // 바로 접시로 (치즈·양배추·위 식빵). 단, 그림 순서여야 한다
    if (nx !== id) { serveNote(v, `지금은 ${v.plate.length + (v.fly ? 1 : 0) + 1}번 ${toastIng(nx).name} 차례예요.`, id); return; }
    if (v.fly) return;
    v.plate.push(id);
    v.hand = { id, x: TOAST_PLATE[0], y: TOAST_PLATE[1], t0: now, dur: 320 };
    playTone("drop"); serveRender(); return;
  }
  if ((need[id] || 0) <= 0) { serveNote(v, `${t.name}은 이미 올렸어요.`, id); return; }
  const k = v.grill.findIndex((x) => !x);
  if (k < 0) { serveNote(v, v.grill.some((g) => g && g.burnt) ? "철판이 꽉 찼어요. 탄 걸 눌러서 버려요." : "철판이 꽉 찼어요. 익은 걸 먼저 접시로 옮겨요.", id); return; }
  if (id === "bread") { // 식빵: 버터가 먼저 철판에 떨어져 녹고, 그 위에 식빵이 올라간다 (버터는 따로 누르지 않는다)
    v.butter[k] = true;
    v.grill[k] = { id, t0: now + TOAST_MELT_MS, melt0: now, side: 0, flip: false, done: false }; // t0 전까지는 버터 녹는 중
    v.hand = { id: "butter", x: TOAST_SLOTS[k][0], y: TOAST_SLOTS[k][1], t0: now, dur: 320 };
    playTone("drop");
    setTimeout(() => { if (bake && bake.serve === v && v.grill[k] && v.grill[k].melt0 === now) { v.hand = { id, x: TOAST_SLOTS[k][0], y: TOAST_SLOTS[k][1], t0: performance.now(), dur: 320 }; playTone("drop"); serveRender(); } }, TOAST_MELT_MS - 320);
    serveRender(); return;
  }
  v.butter[k] = false;
  v.grill[k] = { id, t0: now, side: 0, flip: false, done: false }; // side 0 = 앞면 굽는 중, flip = 뒤집을 때, side 1 = 뒷면 굽는 중
  v.hand = { id, x: TOAST_SLOTS[k][0], y: TOAST_SLOTS[k][1], t0: now, dur: 320 };
  playTone("drop"); serveRender();
}
function serveTapGrill(s, px, py) { // 철판 칸 누르기
  const v = s && s.serve, now = performance.now();
  if (!v || v.phase !== "play" || now < v.walk) return;
  const k = TOAST_SLOTS.findIndex(([x, y]) => Math.abs(px - x) < 54 && Math.abs(py - y) < 42);
  if (k < 0) return;
  const g = v.grill[k];
  if (!g) return;
  if (g.burnt) { v.grill[k] = null; v.butter[k] = false; v.note = `괜찮아요, ${toastIng(g.id).name} 다시 구워요!`; v.noteUntil = now + 1500; v.hand = { id: null, x: TOAST_SLOTS[k][0], y: TOAST_SLOTS[k][1], t0: now, dur: 300, spatula: true }; playTone("drop"); serveRender(); return; }
  if (g.flip) { // 뒤집기
    g.flip = false; g.side = 1; g.t0 = now;
    v.hand = { id: null, x: TOAST_SLOTS[k][0], y: TOAST_SLOTS[k][1], t0: now, dur: 300, spatula: true };
    playTone("drop"); serveRender(); return;
  }
  if (!g.done) { serveNote(v, g.side === 0 ? `${toastIng(g.id).name}은 아직 앞면을 굽는 중이에요. 반짝이면 뒤집어요.` : `${toastIng(g.id).name}은 뒷면을 굽는 중이에요. 반짝이면 옮겨요.`); return; }
  const nx = serveNextId(v);
  if (v.fly) return;
  if (nx !== g.id) { serveNote(v, `지금은 ${v.plate.length + 1}번 ${nx ? toastIng(nx).name : ""} 차례예요. ${toastIng(g.id).name}은 기다려요.`); return; }
  v.grill[k] = null; v.butter[k] = false;
  v.fly = { id: g.id, from: TOAST_SLOTS[k], t0: now, dur: 300 };
  v.hand = { id: null, x: TOAST_SLOTS[k][0], y: TOAST_SLOTS[k][1], t0: now, dur: 300, spatula: true };
  playTone("gather"); serveRender();
}
function serveHandOver(s) { // 건네기: 주문서가 다 되면 떼어지고 손님이 받아 간다
  const v = s.serve;
  if (!serveAllDone(v)) return;
  const g = SERVE_GUESTS[v.q];
  v.served++; v.visits[g.name] = (v.visits[g.name] | 0) + 1; serveSave(v);
  const first = $("serveSlips").firstElementChild; if (first) first.classList.add("peel");
  v.given = { until: performance.now() + 900 };
  serveHearts(3);
  playTone(v.n === SERVE_GOAL ? "dex" : "ding");
  const c = $("serveCust"); c.classList.remove("in"); c.classList.add("out");
  v.plate = [];
  setTimeout(() => { if (bake === s && v.phase === "play") serveNewGuest(s, false); }, 380);
  serveRender();
}
function serveFinishRound(s) {
  const v = s.serve;
  v.phase = "done";
  const record = v.made > v.best;
  if (record) v.best = v.made;
  serveSave(v);
  v.result = `90초 동안 토스트 ${v.made}개, 손님 ${v.served}명!` + (record && v.made ? " 내 최고 기록!" : v.best ? ` (최고 ${v.best}개)` : "");
  playTone(record && v.made ? "dex" : "ding");
  serveRender();
}
function serveHearts(n) {
  const box = $("serveHearts");
  for (let i = 0; i < n; i++) {
    const h = document.createElement("div"); h.className = "serve-heart";
    h.style.left = (110 + Math.random() * 130) + "px"; h.style.top = (30 + Math.random() * 100) + "px";
    h.style.animationDelay = (i * 0.1) + "s";
    box.appendChild(h);
    setTimeout(() => h.remove(), 2000);
  }
}
function serveTick(now) {
  const s = bake, v = s && s.serve;
  if (!v) return;
  if (v.phase === "play" && now >= v.endAt) { serveFinishRound(s); return; }
  if (v.phase === "play" && !v.hidden && now >= v.showUntil) { v.hidden = true; serveRender(); }
  if (v.phase === "play" && serveReady(v)) { // 다 쌓인 토스트는 잠깐 뒤 봉지로 (주문서 한 줄 ✓)
    if (!v.packAt) v.packAt = now + 500;
    else if (now >= v.packAt) { const i = v.order.done.indexOf(false); v.order.done[i] = true; v.made++; v.n++; serveSave(v); v.plate = []; v.packAt = 0; v.note = "봉지에 담았어요!"; v.noteUntil = now + 1200; playTone(serveAllDone(v) ? "ding" : "gather"); serveRender(); return; }
  }
  let dirty = false;
  v.grill.forEach((g) => { // 반씩 굽는다: 앞면 다 되면 뒤집을 때, 뒷면 다 되면 완성
    if (!g || g.burnt) return;
    if (g.done && g.id !== serveNextId(v)) { g.readyAt = now; return; } // 다 익었지만 아직 차례가 아니면 기다리는 동안은 안 탄다
    if (g.done || g.flip) { if (now - g.readyAt >= TOAST_BURN_MS) { g.burnt = true; g.done = false; g.flip = false; dirty = true; playTone("drop"); } return; }
    if (now - g.t0 >= toastIng(g.id).cook / 2) { if (g.side === 0) g.flip = true; else g.done = true; g.readyAt = now; dirty = true; playTone("ding"); }
  });
  if (v.fly && now - v.fly.t0 >= v.fly.dur) { v.plate.push(v.fly.id); v.fly = null; dirty = true; }
  if (v.note && now >= v.noteUntil && now < v.noteUntil + 60) dirty = true;
  if (v.given && now > v.given.until) { v.given = null; $("serveGiven").classList.add("hidden"); }
  if (dirty) serveRender();
  const tm = $("serveTimer");
  if (v.phase === "play") { const left = Math.max(0, Math.ceil((v.endAt - now) / 1000)); tm.textContent = `남은 시간 ${left}초 · ${v.made}개`; tm.classList.toggle("warn", left <= 10); }
  else tm.textContent = "";
  serveWorkDraw(v, now);
  const g = SERVE_GUESTS[v.q];
  const walking = now < v.walk;
  const frame = walking ? 1 + (Math.floor(now / 160) % 2) : 0;
  const blink = !walking && (now % 3700) < 140;
  const key = frame * 2 + (blink ? 1 : 0);
  if (key !== v.lastFrame) {
    v.lastFrame = key;
    const cust = $("serveCust");
    cust.innerHTML = "";
    cust.appendChild(serveGuestSprite(g, walking ? "side" : "down", frame, blink));
  }
}
function drawToastHand(x2, hx, hy, item, spatula, now) { // 내 손 (1인칭: 화면 아래에서 올라온다). 둥글고 작게, 무섭지 않게
  x2.save(); x2.translate(hx, hy);
  const rr = (x, y, w, h, r, col) => { x2.fillStyle = col; x2.beginPath(); x2.roundRect(x, y, w, h, r); x2.fill(); };
  // 소매 + 팔
  rr(-10, 16, 20, 80, 4, "#F5D4B0");
  rr(-13, 26, 26, 14, 5, "#8ECBE8"); // 앞치마 소매
  // 손바닥 + 손가락 (둥글게)
  rr(-14, -4, 28, 26, 9, "#F5D4B0");
  for (let i = 0; i < 4; i++) rr(-13 + i * 7, -14, 6, 14, 3, "#F5D4B0");
  rr(-16, 2, 7, 12, 3, "#F5D4B0"); // 엄지
  x2.fillStyle = "#E9BE97"; x2.fillRect(-10, 18, 20, 3);
  if (spatula) { // 작은 뒤집개: 짧은 나무 손잡이 + 구멍 난 연한 날
    rr(-3, -28, 6, 22, 3, "#B97A45");
    rr(-14, -52, 28, 26, 5, "#D8DEE6");
    x2.fillStyle = "#AEB7C2"; for (let i = 0; i < 3; i++) x2.fillRect(-9, -46 + i * 7, 18, 2);
    x2.fillStyle = "#FFFFFF"; x2.fillRect(-11, -50, 8, 2);
  } else if (item === "egg" || (toastIng(item) || {}).sauce) { // 소스통(계란물·소스): 기울여서 뿌린다
    const sk = item === "egg" ? { dark: "#F0B429", col: "#FFD23F", cap: "#E25C5C", cap2: "#B83C3C", drop: "#FFE066" } : { dark: toastIng(item).dark, col: toastIng(item).col, cap: toastIng(item).dark, cap2: "#3B2A1A", drop: toastIng(item).col };
    x2.save(); x2.rotate(-0.6);
    x2.fillStyle = sk.dark; x2.fillRect(-11, -70, 22, 46); x2.fillStyle = sk.col; x2.fillRect(-8, -66, 16, 38); x2.fillStyle = "rgba(255,255,255,0.6)"; x2.fillRect(-6, -62, 4, 20);
    x2.fillStyle = sk.cap; x2.fillRect(-7, -82, 14, 12); x2.fillStyle = sk.cap2; x2.fillRect(-2, -90, 4, 8);
    x2.restore();
    x2.fillStyle = sk.drop; x2.fillRect(-26, -44, 4, 4); x2.fillRect(-30, -38, 3, 3); x2.fillRect(-22, -36, 3, 3); // 뿌려지는 방울
  } else if (item) drawToastIng(x2, 0, -30, item, 0, 40);
  x2.restore();
}
function serveWorkDraw(v, now) { // 철판 + 접시 + 내 손 (1인칭으로 내려다본 모습)
  const cv = $("serveWork"), x2 = cv.getContext("2d"), w = cv.width, h = cv.height;
  x2.imageSmoothingEnabled = false;
  x2.clearRect(0, 0, w, h);
  // 작업대 (나무)
  x2.fillStyle = "#C8955A"; x2.fillRect(0, 0, w, h);
  x2.fillStyle = "#B97A45"; for (let i = 0; i < w; i += 28) x2.fillRect(i, 0, 2, h);
  // 철판
  x2.fillStyle = "#2E2E33"; x2.fillRect(8, 10, 230, 190);
  x2.fillStyle = "#4A4B52"; x2.fillRect(12, 14, 222, 182);
  x2.fillStyle = "#3A3B41"; x2.fillRect(16, 18, 214, 174);
  x2.fillStyle = "#5A5B63"; x2.fillRect(16, 18, 214, 3);
  TOAST_SLOTS.forEach(([cx, cy], k) => {
    const g = v.grill[k];
    x2.fillStyle = "#44454C"; x2.fillRect(cx - 50, cy - 38, 100, 76);
    x2.fillStyle = "#34353B"; x2.fillRect(cx - 48, cy - 36, 96, 72);
    if (v.butter[k]) { // 버터 바른 자국 (녹아서 반짝)
      x2.fillStyle = "rgba(255,225,110,0.5)"; x2.fillRect(cx - 36, cy - 30, 72, 56);
      x2.fillStyle = "rgba(255,245,190,0.7)"; x2.fillRect(cx - 30, cy - 26, 20, 4); x2.fillRect(cx + 8, cy + 10, 14, 4);
    }
    if (g && now < g.t0) { // 버터가 지글지글 녹는 중 (조각이 줄어들며 퍼진다)
      const m = Math.min(1, (now - g.melt0) / TOAST_MELT_MS), bw = 26 * (1 - m * 0.7), bh = 16 * (1 - m * 0.7);
      x2.fillStyle = `rgba(255,225,110,${0.25 + m * 0.4})`; x2.fillRect(cx - 14 - m * 22, cy - 10 - m * 18, 28 + m * 44, 20 + m * 36);
      x2.fillStyle = "#D9A400"; x2.fillRect(cx - bw / 2, cy - bh / 2 - 4, bw, bh);
      x2.fillStyle = "#FFE680"; x2.fillRect(cx - bw / 2 + 2, cy - bh / 2 - 2, bw - 4, bh - 4);
      x2.fillStyle = "#FFF6C0"; for (let i = 0; i < 3; i++) { const ph = ((now / 300) + i * 0.33) % 1; x2.fillRect(cx - 20 + i * 18, cy - 14 - ph * 14, 3, 3); }
      x2.fillStyle = "#FFE680"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("버터 녹이는 중", cx, cy + 32); return;
    }
    if (!g) { x2.fillStyle = "#4F5058"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText(String(k + 1), cx, cy + 4); return; }
    const t = toastIng(g.id), half = Math.min(1, (now - g.t0) / (t.cook / 2));
    const prog = g.done ? 1 : g.flip ? 0.5 : g.side === 0 ? half * 0.5 : 0.5 + half * 0.5;
    drawToastIng(x2, cx, cy - 4, g.id, prog, 52);
    if (g.burnt) { // 탔다: 까맣게 + 연기
      x2.fillStyle = "rgba(20,12,8,0.78)"; x2.fillRect(cx - 28, cy - 30, 56, 50);
      x2.fillStyle = "rgba(90,90,90,0.7)"; for (let i = 0; i < 3; i++) { const ph = ((now / 600) + i * 0.33) % 1; x2.fillRect(cx - 16 + i * 14 + Math.sin(ph * 6.3) * 4, cy - 26 - ph * 30, 5, 5); }
      x2.fillStyle = "#FF6B6B"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("앗, 탔네요 · 눌러서 버리기", cx, cy + 32);
    }
    const wait = g.done && g.id !== serveNextId(v); // 다 익었는데 아직 차례가 아님
    if (!g.burnt && !wait && (g.flip || g.done)) { // 타기 전 남은 시간 막대 (초록→노랑→빨강)
      const left = Math.max(0, 1 - (now - g.readyAt) / TOAST_BURN_MS);
      x2.fillStyle = "#1E1E22"; x2.fillRect(cx - 40, cy - 36, 80, 8);
      x2.fillStyle = left > 0.5 ? "#3DAA6E" : left > 0.25 ? "#F6C244" : "#E5484D"; x2.fillRect(cx - 39, cy - 35, 78 * left, 6);
    }
    if (g.burnt) { /* 위에서 그렸다 */ } else if (g.flip) { // 뒤집을 때: 파란 반짝
      const on = Math.floor(now / 250) % 2 === 0;
      x2.strokeStyle = on ? "#5AB0FF" : "#CFE8FF"; x2.lineWidth = 3; x2.strokeRect(cx - 48, cy - 36, 96, 72);
      x2.fillStyle = "#CFE8FF"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("눌러서 뒤집기", cx, cy + 32);
    } else if (prog < 1) { // 익는 막대 + 김
      x2.fillStyle = "#1E1E22"; x2.fillRect(cx - 34, cy + 26, 68, 7);
      x2.fillStyle = g.side === 0 ? "#F6C244" : "#F08A24"; x2.fillRect(cx - 33, cy + 27, 66 * half, 5);
      x2.fillStyle = "#9A9AA3"; x2.font = "800 9px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "left"; x2.fillText(g.side === 0 ? "앞면" : "뒷면", cx - 48, cy + 32);
      x2.fillStyle = "rgba(255,255,255,0.55)";
      for (let i = 0; i < 3; i++) { const ph = ((now / 700) + i * 0.33) % 1; x2.fillRect(cx - 14 + i * 14 + Math.sin(ph * 6.3) * 3, cy - 24 - ph * 26, 3, 3); }
    } else if (wait) { // 다 익음 · 차례 기다리는 중: 반짝이지 않는다
      x2.strokeStyle = "#8A8A93"; x2.lineWidth = 2; x2.strokeRect(cx - 48, cy - 36, 96, 72);
      x2.fillStyle = "#C9C9D1"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("다 익었어요 · 차례 기다려요", cx, cy + 32);
    } else { // 다 익음 · 지금 차례: 반짝이는 테두리
      const on = Math.floor(now / 250) % 2 === 0;
      x2.strokeStyle = on ? "#FFD23F" : "#FFF3B0"; x2.lineWidth = 3; x2.strokeRect(cx - 48, cy - 36, 96, 72);
      x2.fillStyle = "#FFD23F"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("눌러서 접시로", cx, cy + 32);
    }
  });
  // 접시
  const [px, py] = TOAST_PLATE;
  x2.fillStyle = "#D9CDB8"; x2.beginPath(); x2.ellipse(px, py + 4, 48, 40, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#FFFFFF"; x2.beginPath(); x2.ellipse(px, py, 48, 40, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#EEE6D6"; x2.beginPath(); x2.ellipse(px, py, 36, 29, 0, 0, Math.PI * 2); x2.fill();
  drawToastSide(x2, px, py + 18, v.plate, 64);
  x2.fillStyle = "#5B3A1E"; x2.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif"; x2.textAlign = "center"; x2.fillText("접시", px, py - 46);
  // 날아가는 재료 (철판 → 접시)
  if (v.fly) {
    const k = Math.min(1, (now - v.fly.t0) / v.fly.dur), e = k * k * (3 - 2 * k);
    const fx = v.fly.from[0] + (px - v.fly.from[0]) * e, fy = v.fly.from[1] + (py - v.fly.from[1]) * e - Math.sin(k * Math.PI) * 30;
    drawToastIng(x2, fx, fy, v.fly.id, 1, 48);
  }
  // 내 손: 평소엔 오른쪽 아래에서 살짝 숨 쉬듯, 재료를 올리거나 옮길 땐 그 자리로
  let hx = 334, hy = 206 + Math.sin(now / 900) * 2, item = null, spatula = true;
  if (v.hand) {
    const k = Math.min(1, (now - v.hand.t0) / v.hand.dur);
    if (k >= 1) v.hand = null;
    else { const e = Math.sin(k * Math.PI); hx = 334 + (v.hand.x - 334) * e; hy = 236 + (v.hand.y + 30 - 236) * e; item = k < 0.5 ? v.hand.id : null; spatula = !!v.hand.spatula; }
  }
  if (v.phase !== "ready" && v.phase !== "done") drawToastHand(x2, hx, hy, item, spatula, now);
}

/* ---------- 소보로 공방 (케이크 꾸미기 · 소금빵 · 쿠키) ----------
   반죽은 미리 되어 있다. 모아 온 재료(가방 아이템)를 골라 올리고, 구울 건 오븐에 넣으면 끝.
   쓴 재료는 바로 가방에서 줄어든다. 없으면 구하는 곳을 알려 준다.
   쿠키: 넓게 밀어 둔 반죽을 틀(동그라미·사람·별·하트)로 찍는다 → 동그라미·별·하트는 재료를 올리고 오븐에
         → 사람 모양은 실제처럼 구운 다음에 눈·코·입·단추를 꾸민다 (진저브레드) */
const WORK_KINDS = [
  { id: "cake",   name: "케이크",  base: ["wheat", "egg", "sugar", "milk"], tops: ["strawberry", "blueberry", "cherry", "banana", "apple", "chocolate", "almond", "walnut", "coconut"], max: 10 },
  { id: "salt",   name: "소금빵",  base: ["wheat"], tops: ["butter", "salt"] },
  { id: "cookie", name: "쿠키",    base: ["wheat", "butter", "sugar"], tops: ["chocolate", "walnut", "almond", "blueberry", "cherry", "coconut", "strawberry"] },
];
const WORK_OVEN_MS = 4200;
const WORK_ROLLS = [[112, 112], [248, 112], [112, 176], [248, 176]]; // 소금빵 반죽 자리
const WORK_COOKIES = [[92, 112], [180, 112], [268, 112], [92, 180], [180, 180], [268, 180]]; // 쿠키 자리
const WORK_CAKE = { cx: 180, cy: 108, rx: 112, ry: 40, h: 66 }; // 케이크 윗면 (타원) + 옆면 높이
const CUTTERS = [ // 쿠키 틀 (저장 글자: 대문자 한 글자)
  { id: "O", name: "동그라미" }, { id: "M", name: "사람" }, { id: "S", name: "별" }, { id: "H", name: "하트" },
];
// 진저브레드 꾸미기: 부위마다 여러 가지. item이 있으면 그 재료를 1개 쓴다 (바꾸면 돌려받는다). 0번은 "없음"
const GINGER_PARTS = [
  { id: "e", name: "눈", opts: [
    { name: "없음" }, { name: "아이싱 점" }, { name: "초콜릿", item: "chocolate" }, { name: "블루베리", item: "blueberry" },
    { name: "웃는 눈" }, { name: "윙크" }, { name: "하트 눈" } ] },
  { id: "n", name: "코", opts: [
    { name: "없음" }, { name: "아이싱 점" }, { name: "체리", item: "cherry" }, { name: "아몬드", item: "almond" }, { name: "초콜릿", item: "chocolate" } ] },
  { id: "m", name: "입", opts: [
    { name: "없음" }, { name: "웃는 입" }, { name: "활짝 웃음" }, { name: "동그란 입" }, { name: "메롱" }, { name: "수염" } ] },
  { id: "b", name: "옷", opts: [
    { name: "없음" }, { name: "아이싱 단추" }, { name: "초콜릿 단추", item: "chocolate" }, { name: "체리 단추", item: "cherry" },
    { name: "블루베리 단추", item: "blueberry" }, { name: "나비넥타이" }, { name: "목도리" } ] },
];
let work = null;

const workKind = () => WORK_KINDS.find((k) => k.id === work.kind);
const itemCol = (id) => (ITEMS.find((v) => v.id === id) || {}).c || "#999";
const eul = (w) => w + josaOf(w, "을", "를").slice(-1);
function inWorkshop() { return !$("work").classList.contains("hidden"); }
const newFace = () => ({ e: 0, n: 0, m: 0, b: 0 });

function openWorkshop(f) {
  $("workTitle").textContent = f.name;
  work = { kind: "cake", phase: "pick", step: "", sel: null, tops: [], butter: [false, false, false, false], salted: false, cookies: [null, null, null, null, null, null],
    deco: 0, part: "e", ovenT0: 0, pop: null, press: null, dirty: false, note: "", noteUntil: 0 };
  $("work").classList.remove("hidden");
  sendLeave();
  [2500, 6000].forEach((ms) => setTimeout(() => { if (inWorkshop()) sendLeave(); }, ms));
  workRender();
  const loop = () => {
    if (!inWorkshop()) { if (work && work.dirty) saveItems(); work = null; sendMyPos(true); return; }
    workTick(performance.now());
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function workNote(text) { work.note = text; work.noteUntil = performance.now() + 1600; playTone("nope"); workRender(); }
function workUse(id) { bagAdd(id, -1); work.dirty = true; saveLocalBag(); }
function workGive(id) { bagAdd(id, 1); work.dirty = true; saveLocalBag(); }
const firstHave = (ids) => ids.find((id) => bagCount(id) > 0) || null; // 시작할 때 첫 재료를 미리 골라 둔다
const manIdx = () => work.cookies.map((c, i) => (c && c.shape === "M" ? i : -1)).filter((i) => i >= 0);

function workStart() { // 기본 재료를 쓰고 만들기 시작
  const k = workKind();
  const miss = k.base.filter((id) => bagCount(id) < 1).concat(k.id === "salt" ? k.tops.filter((id) => bagCount(id) < 1) : []);
  if (miss.length) { workNote(`${itemName(miss[0])}${josaOf(itemName(miss[0]), "이", "가").slice(-1)} 없어요. ${itemHint(miss[0])}.`); return; }
  k.base.forEach(workUse);
  Object.assign(work, { phase: "make", step: k.id === "cookie" ? "cut" : "", tops: [], butter: [false, false, false, false], salted: false,
    cookies: [null, null, null, null, null, null], pop: null, press: null, deco: 0, part: "e",
    sel: k.id === "salt" ? "butter" : k.id === "cookie" ? "O" : firstHave(k.tops) });
  playTone("drop");
  workRender();
}

function workTap(px, py) { // 작업대 누르기
  const w = work;
  if (!w || w.phase !== "make") return;
  const now = performance.now();
  if (w.kind === "cake") {
    const { cx, cy, rx, ry } = WORK_CAKE;
    const dx = (px - cx) / (rx - 12), dy = (py - cy) / (ry - 6);
    if (dx * dx + dy * dy > 1) return;
    const hit = w.tops.map((t, i) => ({ i, d: Math.hypot(cx + t.x / 100 * (rx - 12) - px, cy + t.y / 100 * (ry - 6) - py) })).filter((o) => o.d < 18).sort((a, b) => a.d - b.d)[0];
    if (hit) { const t = w.tops.splice(hit.i, 1)[0]; workGive(t.id); w.pop = { x: px, y: py, t0: now }; playTone("drop"); workRender(); return; } // 올린 재료를 다시 누르면 빠진다
    if (!w.sel) { workNote("아래에서 올릴 재료를 먼저 골라요."); return; }
    if (bagCount(w.sel) < 1) { workNote(`${eul(itemName(w.sel))} 다 썼어요. ${itemHint(w.sel)}.`); return; }
    if (w.tops.length >= workKind().max) { workNote("케이크가 가득 찼어요. 완성을 눌러요."); return; }
    workUse(w.sel);
    w.tops.push({ id: w.sel, x: Math.round(dx * 100), y: Math.round(dy * 100) });
    w.pop = { x: px, y: py, t0: now };
    playTone("drop"); workRender(); return;
  }
  if (w.kind === "salt") {
    if (w.sel === "salt") { // 소금은 팬 전체에 솔솔
      if (w.butter.some((b) => !b)) { workNote("버터를 반죽 4개에 다 넣고 소금을 뿌려요."); return; }
      if (w.salted) return;
      workUse("salt"); w.salted = true; w.pop = { x: 180, y: 140, t0: now, salt: true };
      playTone("gather"); workRender(); return;
    }
    const i = WORK_ROLLS.findIndex(([x, y]) => Math.abs(px - x) < 60 && Math.abs(py - y) < 30);
    if (i < 0 || w.butter[i]) return;
    if (!w.butter.some(Boolean)) workUse("butter"); // 버터 한 덩이를 4조각으로 잘라 넣는다
    w.butter[i] = true; w.pop = { x: WORK_ROLLS[i][0], y: WORK_ROLLS[i][1], t0: now };
    if (w.butter.every(Boolean)) w.sel = "salt";
    playTone("drop"); workRender(); return;
  }
  // 쿠키
  if (w.step === "cut") { // 틀로 찍기: 누른 곳에서 가장 가까운 빈 자리에 찍힌다
    if (px < 38 || px > 322 || py < 78 || py > 206) return;
    const free = WORK_COOKIES.map(([x, y], i) => ({ i, d: Math.hypot(px - x, py - y) })).filter((o) => !w.cookies[o.i]).sort((a, b) => a.d - b.d)[0];
    if (!free) return;
    const [cx, cy] = WORK_COOKIES[free.i];
    w.cookies[free.i] = { shape: w.sel || "O", top: null, face: newFace() };
    w.press = { x: cx, y: cy, shape: w.sel || "O", t0: now };
    playTone("drop");
    if (w.cookies.every(Boolean)) { // 다 찍었다: 남은 반죽을 걷어 낸다
      setTimeout(() => { if (work !== w) return; w.step = "top"; w.sel = firstHave(workKind().tops); w.pop = { x: 180, y: 140, t0: performance.now() }; workRender(); }, 420);
    }
    workRender(); return;
  }
  const i = WORK_COOKIES.findIndex(([x, y]) => Math.hypot(px - x, py - y) < 34);
  if (i < 0) return;
  const c = w.cookies[i];
  if (c.shape === "M") { workNote("사람 모양은 구운 다음에 얼굴을 꾸며요."); return; }
  if (c.top) { workGive(c.top); c.top = null; w.pop = { x: WORK_COOKIES[i][0], y: WORK_COOKIES[i][1], t0: now }; playTone("drop"); workRender(); return; } // 다시 누르면 빠진다
  if (!w.sel) { workNote("아래에서 올릴 재료를 먼저 골라요."); return; }
  if (bagCount(w.sel) < 1) { workNote(`${eul(itemName(w.sel))} 다 썼어요. ${itemHint(w.sel)}.`); return; }
  workUse(w.sel);
  c.top = w.sel; w.pop = { x: WORK_COOKIES[i][0], y: WORK_COOKIES[i][1], t0: now };
  playTone("drop"); workRender();
}

function workSetPart(part, idx) { // 진저브레드 꾸미기: 지금 쿠키의 한 부위를 바꾼다
  const w = work, list = manIdx(), c = w.cookies[list[w.deco]];
  if (!c) return;
  const P = GINGER_PARTS.find((p) => p.id === part), now = performance.now();
  const before = P.opts[c.face[part]], after = P.opts[idx];
  if (c.face[part] === idx) return;
  if (after.item && bagCount(after.item) < 1) { workNote(`${eul(itemName(after.item))} 다 썼어요. ${itemHint(after.item)}.`); return; }
  if (before.item) workGive(before.item);
  if (after.item) workUse(after.item);
  c.face[part] = idx;
  if (idx && !after.item) w.pipe = { part, idx, t0: now }; // 아이싱은 짤주머니가 직접 짜 준다
  else { w.pipe = null; w.pop = { x: 180, y: 100, t0: now }; }
  playTone("drop"); workRender();
}

function workFinish() { // 케이크는 바로 진열장, 소금빵·쿠키는 오븐에 넣는다
  const w = work;
  if (w.kind === "cake") {
    if (!w.tops.length) { workNote("재료를 하나 이상 올려요."); return; }
    workDone(); return;
  }
  if (w.kind === "salt" && !(w.salted && w.butter.every(Boolean))) { workNote(w.butter.every(Boolean) ? "소금을 골라 팬을 눌러 솔솔 뿌려요." : "버터를 반죽 4개에 다 넣어요."); return; }
  if (w.kind === "cookie" && w.step === "cut") { workNote("틀로 쿠키 6개를 다 찍어요."); return; }
  w.phase = "oven"; w.ovenT0 = performance.now();
  playTone("gather"); workRender();
}

function workDone() {
  const w = work;
  w.phase = "done";
  const entry = w.kind === "cake" ? { kind: "cake", tops: w.tops.slice(), t: Date.now() }
    : w.kind === "salt" ? { kind: "salt", t: Date.now() }
    : { kind: "cookie", tops: w.cookies.map((c) => ({ shape: c.shape, top: c.top, face: { ...c.face } })), t: Date.now() };
  w.first = !me.breads.has(w.kind);
  me.breads.add(w.kind);
  saveBakeEntry(entry);
  checkStamp(false);
  saveItems(); w.dirty = false;
  playTone("dex");
  workRender();
}

function workTick(now) {
  const w = work;
  if (!w) return;
  if (w.phase === "oven" && now - w.ovenT0 >= WORK_OVEN_MS) {
    playTone("ding");
    if (w.kind === "cookie" && manIdx().length) { w.phase = "deco"; w.deco = 0; w.part = "e"; workRender(); } // 사람 모양은 구운 다음에 꾸민다
    else workDone();
  }
  if (w.note && now > w.noteUntil) { w.note = ""; workRender(); }
  workDraw(now);
}

/* ---------- 화면 (버튼·재료 칸) ---------- */
function workRender() {
  const w = work;
  if (!w) return;
  const k = workKind();
  const tabs = $("workTabs"); tabs.innerHTML = "";
  WORK_KINDS.forEach((kk) => {
    const b = document.createElement("button"); b.type = "button";
    b.className = "work-tab" + (kk.id === w.kind ? " on" : "");
    b.textContent = kk.name;
    b.disabled = w.phase === "make" || w.phase === "oven" || w.phase === "deco";
    b.addEventListener("click", () => { work.kind = kk.id; work.phase = "pick"; work.sel = null; workRender(); });
    tabs.appendChild(b);
  });
  // 안내 한 줄
  const msg = $("workMsg");
  msg.classList.toggle("warn", !!w.note);
  if (w.note) msg.textContent = w.note;
  else if (w.phase === "pick") msg.textContent = k.id === "cake" ? "생크림 케이크 위에 모아 온 과일과 견과를 올려 꾸며요." : k.id === "salt" ? "반죽에 버터를 넣고 소금을 뿌려 오븐에 구워요." : "밀어 둔 반죽을 틀로 찍고, 재료를 올려 오븐에 구워요.";
  else if (w.phase === "oven") msg.textContent = "오븐에서 굽고 있어요. 창으로 지켜봐요.";
  else if (w.phase === "deco") msg.textContent = `진저브레드 ${w.deco + 1}번 꾸미기 · 고르면 바로 바뀌어요`;
  else if (w.phase === "done") msg.textContent = k.id === "cake" ? "케이크 완성! 내 진열장에 놓았어요." : `${k.name}${josaOf(k.name, "이", "가").slice(-1)} 맛있게 구워졌어요! 내 진열장에 놓았어요.`;
  else if (k.id === "cake") msg.textContent = w.sel ? `${eul(itemName(w.sel))} 놓을 자리를 눌러요. 올린 걸 다시 누르면 빠져요.` : "올릴 재료를 고르고, 케이크 위 놓을 자리를 눌러요.";
  else if (k.id === "salt") msg.textContent = !w.butter.every(Boolean) ? "반죽을 하나씩 눌러 버터를 쏙 넣어요." : !w.salted ? "소금을 골랐어요. 팬을 눌러 솔솔 뿌려요." : "준비 끝! 오븐에 넣어요.";
  else if (w.step === "cut") msg.textContent = `${(CUTTERS.find((c) => c.id === w.sel) || CUTTERS[0]).name} 틀로 반죽을 눌러 찍어요 (${w.cookies.filter(Boolean).length}/6)`;
  else msg.textContent = w.sel ? `${eul(itemName(w.sel))} 올릴 쿠키를 눌러요. 사람 모양은 구운 다음에 꾸며요.` : "올릴 재료를 고르고 쿠키를 눌러요. 그냥 구워도 돼요.";
  // 아래 칸
  const need = $("workNeed"), tray = $("workTray"), btns = $("workBtns");
  need.innerHTML = ""; tray.innerHTML = ""; btns.innerHTML = "";
  tray.classList.toggle("deco", w.phase === "deco");
  const chip = (id, n, sub) => {
    const c = document.createElement("div"); c.className = "work-chip" + (n < 1 ? " miss" : "");
    const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16; const x = cv.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(itemSprite(id), 0, 0);
    const t = document.createElement("span"); t.textContent = itemName(id);
    const b = document.createElement("b"); b.textContent = n < 1 ? "없음" : `${n}개`;
    c.append(cv, t, b);
    if (n < 1 && sub) { const h = document.createElement("i"); h.textContent = sub; c.appendChild(h); }
    return c;
  };
  const btn = (text, cls, fn, off) => { const b = document.createElement("button"); b.type = "button"; b.className = "bake-btn " + (cls || ""); b.textContent = text; b.disabled = !!off; b.addEventListener("click", fn); btns.appendChild(b); return b; };
  const pickBtn = (cv, name, on, count, lock, fn) => {
    const b = document.createElement("button"); b.type = "button";
    b.className = "work-item" + (on ? " on" : "") + (lock ? " lock" : "");
    const t = document.createElement("span"); t.textContent = name;
    b.append(cv, t);
    if (count !== "") { const c = document.createElement("b"); c.textContent = count; b.appendChild(c); }
    b.addEventListener("click", () => { if (!lock) fn(); });
    tray.appendChild(b);
  };
  const itemCv = (id) => { const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16; const x = cv.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(itemSprite(id), 0, 0); return cv; };
  if (w.phase === "pick") {
    const ids = k.base.concat(k.id === "salt" ? k.tops : []);
    const h = document.createElement("div"); h.className = "work-need-t"; h.textContent = "필요한 재료"; need.appendChild(h);
    ids.forEach((id) => need.appendChild(chip(id, bagCount(id), itemHint(id))));
    const ok = ids.every((id) => bagCount(id) >= 1);
    btn(ok ? `만들기 시작 (${k.base.map(itemName).join("·")} 1개씩 써요)` : "재료를 모아 와요", "primary wide", workStart, !ok);
  } else if (w.phase === "make" && k.id === "cookie" && w.step === "cut") {
    CUTTERS.forEach((c) => {
      const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64; const x = cv.getContext("2d");
      x.translate(32, 34); x.scale(0.82, 0.82); drawCutter(x, c.id);
      pickBtn(cv, c.name, w.sel === c.id, "", false, () => { work.sel = c.id; playTone("drop"); workRender(); });
    });
    btn("오븐에 넣기", "primary wide", workFinish, true);
  } else if (w.phase === "make") {
    const have = k.tops.filter((id) => bagCount(id) > 0 || k.id === "salt");
    if (k.id !== "salt" && !have.length) {
      const e = document.createElement("p"); e.className = "work-empty"; e.textContent = "올릴 재료가 없어요. 나무를 흔들어 과일을, 반짝이에서 초콜릿을 모아 와요."; tray.appendChild(e);
    }
    have.forEach((id) => {
      const lock = k.id === "salt" && ((id === "salt" && !w.butter.every(Boolean)) || (id === "butter" && w.butter.every(Boolean)));
      pickBtn(itemCv(id), itemName(id), w.sel === id, k.id === "salt" ? "" : `${bagCount(id)}`, lock, () => { work.sel = id; playTone("drop"); workRender(); });
    });
    if (k.id === "cake") btn("완성!", "primary wide", workFinish, !w.tops.length);
    else if (k.id === "cookie") btn("오븐에 넣기", "primary wide", workFinish);
    else btn("오븐에 넣기", "primary wide", workFinish, !(w.salted && w.butter.every(Boolean)));
  } else if (w.phase === "deco") {
    const list = manIdx(), c = w.cookies[list[w.deco]];
    // 부위 고르기 (눈·코·입·옷)
    const parts = document.createElement("div"); parts.className = "work-parts";
    GINGER_PARTS.forEach((p) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "work-part" + (w.part === p.id ? " on" : ""); b.textContent = p.name;
      b.addEventListener("click", () => { work.part = p.id; workRender(); });
      parts.appendChild(b);
    });
    tray.appendChild(parts);
    const P = GINGER_PARTS.find((p) => p.id === w.part);
    P.opts.forEach((o, idx) => {
      const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64; const x = cv.getContext("2d");
      const face = newFace(); face[P.id] = idx;
      const zoom = P.id === "b" ? [32, 18, 1.5] : [32, 48, 2]; // 옷은 몸통, 나머지는 얼굴을 크게
      x.translate(zoom[0], zoom[1]); x.scale(zoom[2], zoom[2]);
      drawCookieShape(x, 0, 0, "M", true, null, face, 1);
      pickBtn(cv, o.name, c.face[P.id] === idx, o.item ? `${bagCount(o.item)}` : "", o.item && c.face[P.id] !== idx && bagCount(o.item) < 1, () => workSetPart(P.id, idx));
    });
    if (list.length > 1) {
      btn("◀ 앞", "", () => { work.deco = (w.deco + list.length - 1) % list.length; workRender(); });
      btn("다음 ▶", "", () => { work.deco = (w.deco + 1) % list.length; workRender(); });
    }
    btn("다 꾸몄어요", "primary wide", workDone);
  } else if (w.phase === "done") {
    btn("하나 더 만들기", "primary", () => { work.phase = "pick"; work.sel = null; workRender(); });
    btn("내 진열장 보기", "", () => { $("work").classList.add("hidden"); openShelfFromWork(); });
  }
}
function openShelfFromWork() { // 빵집 선반 화면을 그대로 빌려 쓴다
  if (typeof openBake !== "function") return;
  openBake(); bake.step = "shelf"; bakeRender();
}

/* ---------- 그림 ---------- */
function workDraw(now) {
  const cv = $("workCanvas"), x2 = cv.getContext("2d"), W = cv.width, H = cv.height, w = work;
  x2.imageSmoothingEnabled = false;
  workDrawWall(now);
  // 작업대: 밀가루가 살짝 묻은 원목 도마
  x2.fillStyle = "#D9B48A"; x2.fillRect(0, 0, W, H);
  x2.fillStyle = "#CFA77A"; for (let i = 0; i < W; i += 40) x2.fillRect(i, 0, 2, H);
  x2.fillStyle = "#E3C29C"; for (let i = 0; i < 9; i++) x2.fillRect((i * 83 + 17) % W, (i * 47) % H, 22, 2);
  x2.fillStyle = "rgba(255,255,255,0.35)"; for (let i = 0; i < 26; i++) x2.fillRect((i * 97 + 11) % W, (i * 61 + 7) % H, 2, 2); // 밀가루
  x2.fillStyle = "#A87C52"; x2.fillRect(0, H - 14, W, 14); x2.fillStyle = "#8C6440"; x2.fillRect(0, H - 14, W, 2);
  if (w.phase === "oven") { workDrawOven(x2, W, H, now); return; }
  const baked = w.phase === "done" || w.phase === "deco";
  if (w.phase === "deco") { workDrawDeco(x2, W, H, now); }
  else if (w.kind === "cake") workDrawCake(x2, w.phase === "pick" ? [] : w.tops, now);
  else if (w.kind === "salt") workDrawSaltPan(x2, w, baked);
  else workDrawCookiePan(x2, w, baked, now);
  if (w.phase === "pick") { x2.fillStyle = "rgba(217,180,138,0.5)"; x2.fillRect(0, 0, W, H); } // 시작 전: 살짝 흐리게
  if (w.pop && now - w.pop.t0 < 500) { // 올릴 때 반짝
    const t = (now - w.pop.t0) / 500;
    x2.fillStyle = `rgba(255,255,255,${0.8 * (1 - t)})`;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, r = 10 + t * 22; x2.fillRect(w.pop.x + Math.cos(a) * r - 2, w.pop.y + Math.sin(a) * r * 0.6 - 2, 4, 4); }
    if (w.pop.salt) { x2.fillStyle = `rgba(255,255,255,${1 - t})`; for (let i = 0; i < 40; i++) x2.fillRect(60 + (i * 53) % 240, 70 + ((i * 37) % 130) + t * 10, 2, 2); }
  }
  if (w.phase === "done") { // 다 됐어요: 은은한 김
    x2.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 4; i++) { const ph = ((now / 900) + i * 0.25) % 1; x2.fillRect(120 + i * 40 + Math.sin(ph * 6.3) * 4, 70 - ph * 40, 4, 4); }
  }
}

// 공방 벽: 창문·따뜻한 등·도구 걸이·재료 선반 (유리병은 내 가방 개수만큼 차 있다)
const WALL_JARS = [["wheat", "#F3E9D2"], ["sugar", "#FFFFFF"], ["salt", "#EEF1F4"], ["chocolate", "#6B4226"], ["strawberry", "#E8453C"], ["blueberry", "#5B6FD0"], ["almond", "#D9A868"], ["honey", "#F2A33C"]];
function workDrawWall(now) {
  const cv = $("workWall");
  if (!cv) return;
  const x = cv.getContext("2d"), W = cv.width, H = cv.height, O = "#3B2A1A";
  x.imageSmoothingEnabled = false;
  const b = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  b(0, 0, W, H, "#F1E2CB");                                         // 회벽
  b(0, H - 26, W, 26, "#C9A27A"); for (let i = 0; i < W; i += 18) b(i, H - 26, 1, 26, "#B38B63"); b(0, H - 27, W, 2, "#A57D56"); // 아래 나무 벽
  // 창문 (왼쪽): 낮빛 + 화분
  b(12, 12, 62, 52, O); b(14, 14, 58, 48, "#BFE3F2"); b(14, 14, 58, 10, "#D8F0F8");
  b(42, 14, 2, 48, "#FFFDF8"); b(14, 37, 58, 2, "#FFFDF8");
  x.fillStyle = "rgba(255,255,255,0.5)"; x.fillRect(18, 18, 6, 14); x.fillRect(48, 42, 5, 10);
  b(8, 62, 70, 5, "#A57D56"); b(30, 52, 16, 11, "#C0643C"); b(31, 53, 14, 3, "#D97A4E");
  b(28, 42, 6, 10, "#4E9A5A"); b(36, 38, 6, 14, "#3E8A4A"); b(42, 44, 6, 8, "#5BAF67");
  // 재료 선반 (가운데): 유리병 8개
  b(88, 40, 176, 4, "#8C6440"); b(88, 72, 176, 4, "#8C6440");
  WALL_JARS.forEach(([id, col], i) => {
    const jx = 94 + (i % 4) * 43, jy = i < 4 ? 14 : 46, n = bagCount(id), fill = Math.min(1, n / 5);
    b(jx, jy + 3, 26, 23, O); b(jx + 2, jy + 5, 22, 19, "rgba(255,255,255,0.75)");
    if (fill > 0) { const fh = Math.max(3, Math.round(19 * fill)); b(jx + 2, jy + 24 - fh, 22, fh, col); if (col === "#FFFFFF" || col === "#EEF1F4") b(jx + 2, jy + 24 - fh, 22, 1, "#D9D2C4"); }
    b(jx + 4, jy + 7, 3, 12, "rgba(255,255,255,0.7)");             // 유리 반사
    b(jx + 5, jy, 16, 5, O); b(jx + 6, jy + 1, 14, 3, "#B98A5C");   // 나무 뚜껑
  });
  // 도구 걸이 (오른쪽): 밀대·거품기·쿠키 틀
  b(280, 14, 68, 3, "#8C6440");
  b(286, 17, 2, 6, O); b(282, 23, 10, 46, O); b(283, 24, 8, 44, "#D9A868"); b(283, 21, 8, 3, "#B98A5C"); b(283, 68, 8, 3, "#B98A5C"); // 밀대
  b(304, 17, 2, 8, O); b(303, 25, 4, 16, "#8C6440");                 // 거품기 손잡이
  x.strokeStyle = "#AEB7C2"; x.lineWidth = 2; for (let i = -2; i <= 2; i++) { x.beginPath(); x.ellipse(305, 52, 3 + Math.abs(i) * 2.2, 12, 0, 0, Math.PI * 2); x.stroke(); }
  x.save(); x.translate(331, 34); x.scale(0.32, 0.32); x.strokeStyle = "#AEB7C2"; x.lineWidth = 6; cutterPath(x, "S"); x.stroke(); x.restore(); // 별 틀
  x.save(); x.translate(331, 60); x.scale(0.32, 0.32); x.strokeStyle = "#AEB7C2"; x.lineWidth = 6; cutterPath(x, "H"); x.stroke(); x.restore(); // 하트 틀
  // 따뜻한 등 두 개
  [130, 222].forEach((lx) => {
    b(lx, 0, 2, 8, O); b(lx - 9, 8, 20, 6, "#4A4E57"); b(lx - 5, 14, 12, 3, "#FFE3A3");
    const gl = 0.16 + 0.03 * Math.sin(now / 700 + lx);
    x.fillStyle = `rgba(255,214,140,${gl})`; x.beginPath(); x.ellipse(lx + 1, 34, 34, 22, 0, 0, Math.PI * 2); x.fill();
  });
}

function workTopDraw(x2, id, px, py, S) { // 재료 하나를 작업대 위에 (아이템 그림을 또렷하게 키워서)
  const sp = itemSprite(id);
  x2.fillStyle = "rgba(59,42,26,0.25)"; x2.beginPath(); x2.ellipse(px, py + S * 0.4, S * 0.42, S * 0.14, 0, 0, Math.PI * 2); x2.fill();
  x2.drawImage(sp, Math.round(px - S / 2), Math.round(py - S / 2 - S * 0.12), S, S);
}
function workDrawCake(x2, tops, now) {
  const { cx, cy, rx, ry, h } = WORK_CAKE, O = "#3B2A1A";
  x2.fillStyle = "#C9BBA8"; x2.fillRect(cx - 18, cy + h + 26, 36, 20);
  x2.fillStyle = O; x2.beginPath(); x2.ellipse(cx, cy + h + 22, rx + 26, ry * 0.55 + 4, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#FFFFFF"; x2.beginPath(); x2.ellipse(cx, cy + h + 20, rx + 24, ry * 0.55, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = O; x2.fillRect(cx - rx - 2, cy, rx * 2 + 4, h);
  x2.beginPath(); x2.ellipse(cx, cy + h, rx + 2, ry + 2, 0, 0, Math.PI); x2.fill();
  x2.fillStyle = "#FFF7EC"; x2.fillRect(cx - rx, cy, rx * 2, h);
  x2.beginPath(); x2.ellipse(cx, cy + h, rx, ry, 0, 0, Math.PI); x2.fill();
  x2.fillStyle = "#F1E3CF"; x2.fillRect(cx + rx * 0.55, cy, rx * 0.45, h); x2.beginPath(); x2.ellipse(cx, cy + h, rx, ry, 0, 0, Math.PI * 0.32); x2.lineTo(cx + rx * 0.55, cy + h); x2.fill();
  x2.fillStyle = "#FFFFFF";
  for (let a = 0.05; a < Math.PI; a += 0.19) { const px = cx + Math.cos(a) * rx, py = cy + h + Math.sin(a) * ry; x2.beginPath(); x2.arc(px, py - 2, 6, 0, Math.PI * 2); x2.fill(); }
  x2.fillStyle = O; x2.beginPath(); x2.ellipse(cx, cy, rx + 2, ry + 2, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#FFFDF8"; x2.beginPath(); x2.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#F6EBDD"; x2.beginPath(); x2.ellipse(cx + 6, cy + 4, rx - 14, ry - 8, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#FFFDF8"; x2.beginPath(); x2.ellipse(cx - 4, cy - 2, rx - 22, ry - 13, 0, 0, Math.PI * 2); x2.fill();
  x2.fillStyle = "#FFFFFF";
  for (let a = 0; a < Math.PI * 2; a += 0.33) { const px = cx + Math.cos(a) * (rx - 6), py = cy + Math.sin(a) * (ry - 3); x2.beginPath(); x2.arc(px, py, 5, 0, Math.PI * 2); x2.fill(); x2.fillStyle = "#EDE0CF"; x2.fillRect(px - 1, py + 2, 3, 2); x2.fillStyle = "#FFFFFF"; }
  tops.slice().sort((a, b) => a.y - b.y).forEach((t) => workTopDraw(x2, t.id, cx + t.x / 100 * (rx - 12), cy + t.y / 100 * (ry - 6), 36));
}
function workDrawPan(x2) { // 오븐 팬 + 종이 호일
  const O = "#3B2A1A";
  x2.fillStyle = O; x2.fillRect(26, 66, 308, 150);
  x2.fillStyle = "#8C9097"; x2.fillRect(28, 68, 304, 146);
  x2.fillStyle = "#A9ADB4"; x2.fillRect(28, 68, 304, 4);
  x2.fillStyle = "#F4ECDD"; x2.fillRect(38, 78, 284, 128);
  x2.fillStyle = "#E7DCC8"; for (let i = 0; i < 6; i++) x2.fillRect(44 + i * 48, 80 + (i % 2) * 70, 30, 2);
}
function workDrawSaltPan(x2, w, baked) {
  workDrawPan(x2);
  WORK_ROLLS.forEach(([x, y], i) => {
    x2.drawImage(saltBreadSprite(w.salted || baked ? 3 : 0, baked), x - 52, y - 44, 104, 104);
    if (w.butter[i] && !baked) {
      x2.fillStyle = "#3B2A1A"; x2.fillRect(x - 46, y - 2, 14, 12);
      x2.fillStyle = "#FFE680"; x2.fillRect(x - 44, y, 10, 8); x2.fillStyle = "#FFF6C0"; x2.fillRect(x - 44, y, 10, 2);
    }
    if (w.phase === "make" && !w.butter[i]) {
      x2.strokeStyle = "rgba(217,164,0,0.75)"; x2.setLineDash([4, 4]); x2.lineWidth = 2; x2.strokeRect(x - 54, y - 24, 108, 48); x2.setLineDash([]);
    }
  });
}

// 쿠키 모양 길 (가운데 0,0 · 크기 약 60)
function cutterPath(x, shape) {
  x.beginPath();
  if (shape === "M") { // 사람 (진저브레드)
    x.arc(0, -19, 11, 0, Math.PI * 2);
    x.roundRect(-10, -10, 20, 24, 6);
    x.roundRect(-25, -8, 50, 10, 5);
    x.roundRect(-11, 8, 9, 20, 4.5); x.roundRect(2, 8, 9, 20, 4.5);
  } else if (shape === "S") { // 별
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 13 : 30; i ? x.lineTo(Math.cos(a) * r, Math.sin(a) * r + 2) : x.moveTo(Math.cos(a) * r, Math.sin(a) * r + 2); }
    x.closePath();
  } else if (shape === "H") { // 하트
    x.moveTo(0, 26); x.bezierCurveTo(-30, 6, -30, -22, -14, -24); x.bezierCurveTo(-5, -25, 0, -16, 0, -12);
    x.bezierCurveTo(0, -16, 5, -25, 14, -24); x.bezierCurveTo(30, -22, 30, 6, 0, 26); x.closePath();
  } else x.arc(0, 0, 28, 0, Math.PI * 2);
}
function drawCutter(x, shape) { // 쇠 쿠키 틀 (버튼·찍을 때)
  x.lineJoin = "round";
  x.strokeStyle = "#3B2A1A"; x.lineWidth = 9; cutterPath(x, shape); x.stroke();
  x.strokeStyle = "#C3CAD3"; x.lineWidth = 5; cutterPath(x, shape); x.stroke();
  x.strokeStyle = "#E9EDF2"; x.lineWidth = 1.5; cutterPath(x, shape); x.stroke();
}
// 쿠키 하나: 모양 · 구움 · 올린 재료 · (사람이면) 얼굴. s = 크기 배율
function drawCookieShape(x2, cx, cy, shape, baked, top, face, s) {
  const O = "#3B2A1A", body = baked ? "#C98A45" : "#EBCB94", edge = baked ? "#9C6230" : "#D2AE70", light = baked ? "#E0A866" : "#F5DDB0";
  x2.save(); x2.translate(cx, cy); x2.scale(s || 1, s || 1);
  x2.lineJoin = "round";
  x2.strokeStyle = O; x2.lineWidth = 5; cutterPath(x2, shape); x2.stroke();
  x2.fillStyle = edge; cutterPath(x2, shape); x2.fill();
  x2.save(); x2.scale(0.86, 0.86); x2.translate(-1, -2); x2.fillStyle = body; cutterPath(x2, shape); x2.fill(); x2.restore();
  x2.save(); cutterPath(x2, shape); x2.clip(); x2.fillStyle = light; x2.beginPath(); x2.arc(-8, shape === "M" ? -22 : -10, 9, 0, Math.PI * 2); x2.fill(); x2.restore();
  if (baked && shape !== "M") { x2.fillStyle = "#B57837"; [[8, 6], [-10, 10], [10, -8]].forEach(([a, b]) => x2.fillRect(a, b, 6, 2)); }
  if (shape === "M" && face) drawGingerFace(x2, face, baked);
  x2.restore();
  if (top && shape !== "M") { // 재료 조각 몇 개 + 가운데 큰 것 하나
    const k = s || 1;
    [[-14, 6], [12, 8], [6, -14]].forEach(([a, b]) => { x2.fillStyle = O; x2.fillRect(cx + a * k - 1, cy + b * k - 1, 7, 7); x2.fillStyle = itemCol(top); x2.fillRect(cx + a * k, cy + b * k, 5, 5); });
    workTopDraw(x2, top, cx, cy + 2, 28 * k);
  }
}
function drawGingerFace(x, f, baked) { // 진저브레드 얼굴·옷 (사람 모양 좌표 그대로)
  const W = "#FFFFFF", dot = (px, py, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill(); };
  const icing = (fn) => { x.strokeStyle = W; x.lineWidth = 1.8; x.lineCap = "round"; x.beginPath(); fn(); x.stroke(); };
  const any = f.e || f.n || f.m || f.b;
  if (any && baked) { // 손목·발목 아이싱 물결 (꾸미기 시작하면 생긴다)
    icing(() => { for (const sx of [-21, 21]) { x.moveTo(sx, -7); for (let i = 1; i <= 3; i++) x.lineTo(sx + (i % 2 ? 1.6 : -1.6), -7 + i * 2.4); } });
    icing(() => { for (const lx of [-6.5, 6.5]) { x.moveTo(lx - 3, 24); for (let i = 1; i <= 3; i++) x.lineTo(lx - 3 + i * 2, 24 + (i % 2 ? 1.6 : -0)); } });
  }
  // 눈
  const E = [-4.2, 4.2], ey = -21;
  if (f.e === 1) E.forEach((ex) => dot(ex, ey, 1.6, W));
  else if (f.e === 2) E.forEach((ex) => { dot(ex, ey, 2.4, "#3E2414"); dot(ex - 0.7, ey - 0.8, 0.7, "#8A5A33"); });
  else if (f.e === 3) E.forEach((ex) => { dot(ex, ey, 2.4, "#4B5FC0"); dot(ex - 0.7, ey - 0.8, 0.7, "#AFC0FF"); });
  else if (f.e === 4) icing(() => E.forEach((ex) => { x.moveTo(ex - 2.2, ey + 0.8); x.quadraticCurveTo(ex, ey - 2.4, ex + 2.2, ey + 0.8); }));
  else if (f.e === 5) { dot(E[0], ey, 1.6, W); icing(() => { x.moveTo(E[1] - 2.2, ey); x.lineTo(E[1] + 2.2, ey); }); }
  else if (f.e === 6) E.forEach((ex) => { x.fillStyle = "#F77C9A"; x.beginPath(); x.moveTo(ex, ey + 2.2); x.bezierCurveTo(ex - 3.2, ey, ex - 2, ey - 2.6, ex, ey - 1); x.bezierCurveTo(ex + 2, ey - 2.6, ex + 3.2, ey, ex, ey + 2.2); x.fill(); });
  // 코
  const ny = -17.5;
  if (f.n === 1) dot(0, ny, 1.3, W);
  else if (f.n === 2) { dot(0, ny, 2.3, "#C0392B"); dot(-0.7, ny - 0.8, 0.7, "#FF9B8F"); }
  else if (f.n === 3) { x.fillStyle = "#3B2A1A"; x.beginPath(); x.ellipse(0, ny, 2.2, 3, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = "#D9A868"; x.beginPath(); x.ellipse(0, ny, 1.6, 2.4, 0, 0, Math.PI * 2); x.fill(); }
  else if (f.n === 4) dot(0, ny, 2, "#3E2414");
  // 입
  const my = -13.5;
  if (f.m === 1) icing(() => { x.moveTo(-4, my - 1); x.quadraticCurveTo(0, my + 2.6, 4, my - 1); });
  else if (f.m === 2) { x.fillStyle = W; x.beginPath(); x.moveTo(-4.5, my - 1.5); x.quadraticCurveTo(0, my + 4.5, 4.5, my - 1.5); x.closePath(); x.fill(); }
  else if (f.m === 3) { x.strokeStyle = W; x.lineWidth = 1.5; x.beginPath(); x.arc(0, my, 1.8, 0, Math.PI * 2); x.stroke(); }
  else if (f.m === 4) { icing(() => { x.moveTo(-4, my - 1); x.quadraticCurveTo(0, my + 2.4, 4, my - 1); }); x.fillStyle = "#F77C9A"; x.beginPath(); x.ellipse(1.5, my + 1.8, 1.6, 1.9, 0, 0, Math.PI * 2); x.fill(); }
  else if (f.m === 5) { icing(() => { x.moveTo(-5.5, my - 0.5); x.quadraticCurveTo(-2.5, my - 3, 0, my - 1.2); x.quadraticCurveTo(2.5, my - 3, 5.5, my - 0.5); }); icing(() => { x.moveTo(-2, my + 1.8); x.lineTo(2, my + 1.8); }); }
  // 옷
  const B = [-3, 2.5, 8];
  if (f.b === 1) B.forEach((by) => dot(0, by, 1.4, W));
  else if (f.b === 2) B.forEach((by) => { dot(0, by, 2.2, "#3E2414"); dot(-0.6, by - 0.7, 0.6, "#8A5A33"); });
  else if (f.b === 3) B.forEach((by) => { dot(0, by, 2.2, "#C0392B"); dot(-0.6, by - 0.7, 0.6, "#FF9B8F"); });
  else if (f.b === 4) B.forEach((by) => { dot(0, by, 2.2, "#4B5FC0"); dot(-0.6, by - 0.7, 0.6, "#AFC0FF"); });
  else if (f.b === 5) { x.fillStyle = "#D94A5C"; x.beginPath(); x.moveTo(0, -8); x.lineTo(-5, -10.5); x.lineTo(-5, -5.5); x.closePath(); x.fill(); x.beginPath(); x.moveTo(0, -8); x.lineTo(5, -10.5); x.lineTo(5, -5.5); x.closePath(); x.fill(); dot(0, -8, 1.4, "#B8323F"); B.slice(1).forEach((by) => dot(0, by, 1.3, W)); }
  else if (f.b === 6) { x.fillStyle = "#3DAA6E"; x.fillRect(-9, -10, 18, 4); x.fillRect(4, -7, 4, 9); x.fillStyle = W; for (let i = -8; i < 9; i += 4) x.fillRect(i, -9, 1.5, 2); }
}
function workDrawCookiePan(x2, w, baked, now) {
  workDrawPan(x2);
  if (w.phase === "make" && w.step === "cut") { // 넓게 밀어 둔 반죽
    const O = "#3B2A1A";
    x2.fillStyle = O; x2.beginPath(); x2.roundRect(42, 80, 276, 124, 18); x2.fill();
    x2.fillStyle = "#EBCB94"; x2.beginPath(); x2.roundRect(44, 82, 272, 120, 16); x2.fill();
    x2.fillStyle = "#F5DDB0"; x2.fillRect(60, 88, 120, 4); x2.fillRect(200, 190, 90, 3);
    x2.fillStyle = "rgba(255,255,255,0.4)"; for (let i = 0; i < 18; i++) x2.fillRect(52 + (i * 71) % 256, 90 + (i * 37) % 104, 2, 2);
    WORK_COOKIES.forEach(([x, y], i) => { const c = w.cookies[i]; if (c) { x2.fillStyle = "rgba(59,42,26,0.18)"; x2.save(); x2.translate(x, y); cutterPath(x2, c.shape); x2.fill(); x2.restore(); x2.save(); x2.translate(x, y); x2.lineJoin = "round"; x2.strokeStyle = "#C9A46A"; x2.lineWidth = 3; cutterPath(x2, c.shape); x2.stroke(); x2.restore(); } });
    if (w.press && now - w.press.t0 < 380) { // 틀이 꾹 눌렸다 올라간다
      const t = (now - w.press.t0) / 380, lift = Math.abs(Math.sin(t * Math.PI)) < 0.5 ? (1 - Math.sin(t * Math.PI)) * 14 : (1 - Math.sin(t * Math.PI)) * 14;
      x2.save(); x2.translate(w.press.x, w.press.y - lift); drawCutter(x2, w.press.shape); x2.restore();
    }
    return;
  }
  WORK_COOKIES.forEach(([x, y], i) => {
    const c = w.phase === "pick" ? { shape: "O" } : w.cookies[i];
    if (!c) return;
    drawCookieShape(x2, x, y, c.shape, baked, c.top, c.face, 1);
  });
}
function workDrawDeco(x2, W, H, now) { // 진저브레드 꾸미기: 지금 쿠키를 크게 + 옆에 다른 쿠키 작게
  const w = work, list = manIdx(), cur = w.cookies[list[w.deco]];
  x2.fillStyle = "#F4ECDD"; x2.beginPath(); x2.roundRect(70, 14, 220, 206, 18); x2.fill(); // 종이 호일
  x2.fillStyle = "rgba(59,42,26,0.12)"; x2.beginPath(); x2.ellipse(180, 206, 70, 8, 0, 0, Math.PI * 2); x2.fill();
  const PIPE_MS = 750, PIPE_BOX = { e: [-8, 8, -21], n: [-3, 3, -17.5], m: [-7, 7, -13.5], b: [-10, 10, 0] }; // 부위별 짜는 자리 (쿠키 좌표)
  const pp = w.pipe && now - w.pipe.t0 < PIPE_MS && cur.face[w.pipe.part] === w.pipe.idx ? w.pipe : null;
  if (!pp) drawCookieShape(x2, 180, 120, "M", true, null, cur.face, 3.1);
  else { // 짜는 중: 이 부위만 왼쪽부터 조금씩 나타나고, 그 끝에 짤주머니
    const t = (now - pp.t0) / PIPE_MS, [u0, u1, uy] = PIPE_BOX[pp.part], S = 3.1;
    const rest = { ...cur.face, [pp.part]: 0 }, only = { e: 0, n: 0, m: 0, b: 0, [pp.part]: pp.idx };
    drawCookieShape(x2, 180, 120, "M", true, null, rest, S);
    const xa = 180 + u0 * S, xb = 180 + u1 * S, px = xa + (xb - xa) * t;
    x2.save(); x2.beginPath(); x2.rect(xa - 12, 120 + (uy - 14) * S, px - xa + 12, 28 * S); x2.clip();
    x2.translate(180, 120); x2.scale(S, S); drawGingerFace(x2, only, true); x2.restore();
    const py = 120 + uy * S + Math.sin(t * Math.PI * 4) * 3;
    x2.save(); x2.translate(px, py); x2.rotate(0.65); x2.scale(0.8, 0.8); // 짤주머니: 쇠 깍지 + 하얀 아이싱이 든 비닐
    x2.fillStyle = "#3B2A1A"; x2.beginPath(); x2.moveTo(0, 0); x2.lineTo(-7, -14); x2.lineTo(7, -14); x2.closePath(); x2.fill();
    x2.fillStyle = "#C3CAD3"; x2.beginPath(); x2.moveTo(0, -2); x2.lineTo(-5, -13); x2.lineTo(5, -13); x2.closePath(); x2.fill();
    x2.fillStyle = "#3B2A1A"; x2.beginPath(); x2.moveTo(-9, -13); x2.lineTo(9, -13); x2.lineTo(15, -48); x2.quadraticCurveTo(0, -56, -15, -48); x2.closePath(); x2.fill();
    x2.fillStyle = "#F4F7FB"; x2.beginPath(); x2.moveTo(-7, -15); x2.lineTo(7, -15); x2.lineTo(12, -46); x2.quadraticCurveTo(0, -53, -12, -46); x2.closePath(); x2.fill();
    x2.fillStyle = "rgba(255,255,255,0.9)"; x2.fillRect(-6, -42, 3, 22); x2.fillStyle = "#D9DEE6"; x2.fillRect(4, -40, 3, 20);
    x2.fillStyle = "#E58FA6"; x2.fillRect(-13, -52, 26, 4); // 묶은 끈
    x2.restore();
  }
  list.forEach((ci, k) => { // 다른 진저브레드 (작게, 지금 것은 노란 테두리)
    const sx = 30, sy = 40 + k * 56;
    if (sy > H - 30) return;
    if (k === w.deco) { x2.strokeStyle = "#E0A000"; x2.lineWidth = 3; x2.strokeRect(sx - 24, sy - 26, 48, 52); }
    drawCookieShape(x2, sx, sy, "M", true, null, w.cookies[ci].face, 0.7);
  });
}
function workDrawOven(x2, W, H, now) {
  const w = work, t = Math.min(1, (now - w.ovenT0) / WORK_OVEN_MS), O = "#3B2A1A";
  x2.fillStyle = O; x2.fillRect(46, 10, 268, 212);
  x2.fillStyle = "#B8BCC3"; x2.fillRect(48, 12, 264, 208);
  x2.fillStyle = "#D3D6DB"; x2.fillRect(48, 12, 264, 6);
  x2.fillStyle = "#8F949C"; x2.fillRect(58, 22, 244, 26);
  [[96, 35], [140, 35]].forEach(([dx, dy], i) => { x2.fillStyle = O; x2.beginPath(); x2.arc(dx, dy, 10, 0, Math.PI * 2); x2.fill(); x2.fillStyle = "#E6E8EB"; x2.beginPath(); x2.arc(dx, dy, 8, 0, Math.PI * 2); x2.fill(); const a = -Math.PI / 2 + (i ? t * 5 : 1.2); x2.fillStyle = O; x2.fillRect(dx + Math.cos(a) * 5 - 1, dy + Math.sin(a) * 5 - 1, 3, 3); });
  x2.fillStyle = Math.floor(now / 400) % 2 ? "#FF8A3D" : "#FFB36B"; x2.fillRect(272, 31, 14, 8);
  x2.fillStyle = O; x2.fillRect(66, 58, 228, 140); x2.fillStyle = "#9DA2AA"; x2.fillRect(68, 60, 224, 136);
  x2.fillStyle = O; x2.fillRect(86, 74, 188, 94);
  const glow = 0.55 + 0.15 * Math.sin(now / 180);
  x2.fillStyle = `rgba(255,${Math.round(150 + 40 * glow)},70,1)`; x2.fillRect(88, 76, 184, 90);
  x2.fillStyle = `rgba(255,236,170,${0.25 + 0.2 * glow})`; x2.fillRect(88, 76, 184, 10);
  x2.fillStyle = "#C0392B"; for (let i = 0; i < 6; i++) x2.fillRect(94 + i * 30, 78, 18, 3);
  const baked = t > 0.55;
  x2.save(); x2.beginPath(); x2.rect(88, 76, 184, 90); x2.clip();
  x2.fillStyle = "#6E7279"; x2.fillRect(92, 146, 176, 8);
  if (w.kind === "salt") [[126, 128], [176, 128], [226, 128]].forEach(([x, y]) => x2.drawImage(saltBreadSprite(3, baked), x - 26, y - 22, 52, 52));
  else w.cookies.slice(0, 4).forEach((c, i) => { if (c) drawCookieShape(x2, 120 + i * 40, 128, c.shape, baked, c.top, null, 0.5); });
  x2.fillStyle = `rgba(255,170,60,${0.18 + 0.1 * glow})`; x2.fillRect(88, 76, 184, 90);
  x2.restore();
  x2.fillStyle = "rgba(255,255,255,0.25)"; x2.fillRect(96, 80, 40, 4); x2.fillRect(96, 88, 20, 3);
  x2.fillStyle = O; x2.fillRect(96, 176, 168, 10); x2.fillStyle = "#E6E8EB"; x2.fillRect(98, 178, 164, 6);
  x2.fillStyle = O; x2.fillRect(96, 204, 168, 10); x2.fillStyle = "#F1E7DA"; x2.fillRect(98, 206, 164, 6);
  x2.fillStyle = "#F08A24"; x2.fillRect(98, 206, 164 * t, 6);
}

/* ---------- 진열장·도감 그림 (26×26) ---------- */
const workSpriteCache = {};
function cakeSprite(tops) {
  const key = "k" + (tops || []).map((t) => t.id + t.x + "_" + t.y).join(",");
  if (workSpriteCache[key]) return workSpriteCache[key];
  const cv = document.createElement("canvas"); cv.width = 26; cv.height = 26; const x = cv.getContext("2d");
  const O = "#3B2A1A", b = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  b(2, 22, 22, 2, O); b(3, 21, 20, 1, "#FFFFFF");
  b(3, 11, 20, 10, O); b(4, 12, 18, 9, "#FFF7EC"); b(17, 12, 5, 9, "#F1E3CF");
  b(4, 20, 18, 1, "#FFFFFF");
  b(4, 8, 18, 1, O); b(3, 9, 20, 3, O); b(4, 9, 18, 3, "#FFFDF8");
  (tops || []).slice(0, 10).forEach((t) => { const c = Math.round(13 + t.x / 100 * 7), r = Math.round(10 + t.y / 100 * 1.4); b(c - 1, r - 2, 3, 3, itemCol(t.id)); b(c - 1, r - 2, 1, 1, "rgba(255,255,255,0.6)"); });
  workSpriteCache[key] = cv;
  return cv;
}
function cookieTraySprite(tops) { // 진열장 쿠키: 앞의 세 개를 모양대로 (예전 글자: 재료 id만, 새 글자: {shape, top, face})
  const list = (tops || []).map((t) => (typeof t === "string" ? { shape: "O", top: t } : t)).filter(Boolean);
  const key = "c" + list.map((c) => c.shape + (c.top || "-") + (c.face ? c.face.e + "" + c.face.n + c.face.m + c.face.b : "")).join(",");
  if (workSpriteCache[key]) return workSpriteCache[key];
  const cv = document.createElement("canvas"); cv.width = 52; cv.height = 52; const x = cv.getContext("2d");
  const show = (list.length ? list : [{ shape: "O" }, { shape: "O" }, { shape: "O" }]).slice(0, 3);
  while (show.length < 3) show.push({ shape: "O" });
  [[14, 35], [38, 35], [26, 17]].forEach(([cx, cy], i) => drawCookieShape(x, cx, cy, show[i].shape, true, null, show[i].face || null, 0.36));
  show.forEach((c, i) => { if (c.top && c.shape !== "M") { const [cx, cy] = [[14, 35], [38, 35], [26, 17]][i]; x.fillStyle = itemCol(c.top); x.fillRect(cx - 2, cy - 2, 4, 4); x.fillRect(cx + 3, cy + 2, 3, 3); } });
  const out = document.createElement("canvas"); out.width = 26; out.height = 26; const o = out.getContext("2d"); o.drawImage(cv, 0, 0, 26, 26);
  workSpriteCache[key] = out;
  return out;
}

$("closeWork").addEventListener("click", () => $("work").classList.add("hidden"));
$("workCanvas").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const cv = $("workCanvas"), r = cv.getBoundingClientRect();
  workTap((e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height);
});

$("closeBake").addEventListener("click", () => $("bake").classList.add("hidden"));
$("serveShelfBtn").addEventListener("click", () => { if (bake) { bake.step = "shelf"; bakeRender(); } }); // 내가 구운 빵 선반

/* ---------- 재료 도감 창 ---------- */
let dexTab = "items";
function openDex() {
  renderDex();
  $("dex").classList.remove("hidden");
}
function renderDex() {
  $("dexGrid").scrollTop = 0; // 탭을 바꾸면 늘 맨 위부터 (다른 탭에서 내려 둔 자리가 남아 잘려 보이지 않게)
  $("dexTabBag").classList.toggle("on", dexTab === "bag");
  $("dexTabItems").classList.toggle("on", dexTab === "items");
  $("dexTabFish").classList.toggle("on", dexTab === "fish");
  $("dexTabBread").classList.toggle("on", dexTab === "bread");
  $("dexTitleText").textContent = { bag: "가방", fish: "물고기 도감", bread: "빵 도감" }[dexTab] || "재료 도감";
  $("dexStamp").classList.toggle("hidden", !me.stamp); // 세 도감을 다 채우면 도장
  $("dexCount").classList.toggle("dex-count-big", dexTab !== "items"); // 가방·물고기·빵은 22px
  if (dexTab === "fish") { renderFishDex(); return; }
  if (dexTab === "bag") { renderBag(); return; }
  if (dexTab === "bread") { renderBreadDex(); return; }
  $("dexGrid").className = "dex-grid";
  $("dexCount").textContent = `모은 재료 ${me.items.size} / ${ITEMS.length}`;
  const grid = $("dexGrid");
  grid.innerHTML = "";
  for (const it of ITEMS) {
    const got = me.items.has(it.id);
    const cell = document.createElement("div");
    cell.className = "dex-cell" + (got ? "" : " unknown");
    const cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    const x = cv.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(itemSprite(it.id), 0, 0);
    if (!got) { // 회색 실루엣
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = "#B9AE9C";
      x.fillRect(0, 0, 16, 16);
    }
    const nm = document.createElement("span");
    nm.textContent = got ? it.name : "?";
    cell.appendChild(cv);
    cell.appendChild(nm);
    grid.appendChild(cell);
  }
}
// 물고기 도감: 6칸. 못 낚은 물고기는 그림자와 "?" (크기·희귀도·순위 없음)
function renderFishDex() {
  $("dexCount").textContent = `낚은 물고기 ${FISH.filter((f) => me.fish.has(f.id)).length} / ${FISH.length}`;
  const grid = $("dexGrid");
  grid.className = "dex-grid fish-grid";
  grid.innerHTML = "";
  for (const f of FISH) {
    const got = me.fish.has(f.id);
    const cell = document.createElement("div");
    cell.className = "dex-cell fish-cell" + (got ? "" : " unknown");
    const cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    const x = cv.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(fishSprite(f.id), 0, 0);
    if (!got) {
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = "#B9AE9C";
      x.fillRect(0, 0, 16, 16);
    }
    const nm = document.createElement("span");
    nm.textContent = got ? f.name : "?";
    cell.append(cv, nm);
    grid.appendChild(cell);
  }
}
// 가방: 도감에 있는 재료와 지금 가진 개수 (0개는 흐리게)
function renderBag() {
  const list = ITEMS.filter((it) => me.items.has(it.id));
  const total = list.reduce((n, it) => n + bagCount(it.id), 0);
  $("dexCount").textContent = list.length ? `가방에 든 재료 ${total}개` : "아직 가방이 비어 있어요. 나무를 흔들어 봐요.";
  const grid = $("dexGrid");
  grid.className = "dex-grid bag-grid";
  grid.innerHTML = "";
  for (const it of list) {
    const n = bagCount(it.id);
    const cell = document.createElement("div");
    cell.className = "dex-cell bag-cell" + (n ? "" : " empty");
    const cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    const x = cv.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(itemSprite(it.id), 0, 0);
    const nm = document.createElement("span");
    nm.textContent = it.name;
    const cnt = document.createElement("b");
    cnt.className = "bag-count";
    cnt.textContent = "x" + n;
    cell.append(cv, nm, cnt);
    cell.setAttribute("aria-label", `${it.name} ${n}개`);
    grid.appendChild(cell);
  }
}
// 빵 도감: 3칸. 아직 안 구운 빵은 그림자와 "?"
function renderBreadDex() {
  $("dexCount").textContent = `구운 빵 ${BAKED.filter((b) => me.breads.has(b.id)).length} / ${BAKED.length}`;
  const grid = $("dexGrid");
  grid.className = "dex-grid fish-grid";
  grid.innerHTML = "";
  const sprites = {
    cake: cakeSprite([{ id: "strawberry", x: -50, y: -20 }, { id: "blueberry", x: 0, y: 10 }, { id: "cherry", x: 50, y: -20 }]),
    salt: saltBreadSprite(3, true),
    cookie: cookieTraySprite(["chocolate", "walnut", "blueberry"]),
  };
  for (const b of BAKED) {
    const got = me.breads.has(b.id);
    const sp = sprites[b.id];
    const cell = document.createElement("div");
    cell.className = "dex-cell fish-cell" + (got ? "" : " unknown");
    const cv = document.createElement("canvas");
    cv.width = sp.width; cv.height = sp.height;
    const x = cv.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(sp, 0, 0);
    if (!got) {
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = "#B9AE9C";
      x.fillRect(0, 0, cv.width, cv.height);
    }
    const nm = document.createElement("span");
    nm.textContent = got ? b.name : "?";
    cell.append(cv, nm);
    grid.appendChild(cell);
  }
}
$("dexTabBag").addEventListener("click", () => { dexTab = "bag"; renderDex(); });
$("dexTabBread").addEventListener("click", () => { dexTab = "bread"; renderDex(); });
$("dexTabItems").addEventListener("click", () => { dexTab = "items"; renderDex(); });
$("dexTabFish").addEventListener("click", () => { dexTab = "fish"; renderDex(); });
$("fishCard").addEventListener("click", closeFishCard);
$("dexBtn").addEventListener("click", openDex);
$("closeDex").addEventListener("click", () => $("dex").classList.add("hidden"));

/* ============================================================
   우리 반 바구니 — 반 친구들이 얻은 재료가 저절로 모여요
   - 선생님이 시트(마을 탭) "반목표"에 적으면 보이고, 비우면 숨어요.
   - 숫자는 서버(시트)가 세요. 여기서는 받은 숫자를 보여 주기만 해요.
   - 다 채우면 긴 식탁에 큰 식빵이 놓이고(목표가 바뀔 때까지), 학생마다 목표당 한 번만 축하해요.
   ============================================================ */
let basketState = null; // { key, items:[{id, need, have}], done }
const BASKET_SEEN_KEY = () => "happybread_basket_" + CLASS + "_" + (me.id || "solo");

function basketTotals(b) {
  let have = 0, need = 0;
  for (const it of b.items) { need += it.need; have += Math.min(it.need, it.have); }
  return { have, need };
}

function applyBasket(b) {
  const hud = $("basketHud");
  const items = b && Array.isArray(b.items)
    ? b.items
      .filter((it) => it && ITEMS.some((v) => v.id === it.id))
      .map((it) => ({ id: it.id, need: Math.max(1, Number(it.need) || 1), have: Math.max(0, Number(it.have) || 0) }))
    : [];
  if (!items.length) {
    basketState = null;
    hud.classList.add("hidden");
    $("basket").classList.add("hidden");
    return;
  }
  const done = items.every((it) => it.have >= it.need);
  basketState = { key: String(b.key || ""), items, done, doneAt: Number(b.doneAt) || 0 };
  const t = basketTotals(basketState);
  $("basketHudText").textContent = `${t.have}/${t.need}`;
  $("basketBarFill").style.width = Math.round((t.have / t.need) * 100) + "%";
  hud.classList.toggle("done", done);
  hud.setAttribute("aria-label", `우리 반 바구니 ${t.have}/${t.need}`);
  hud.classList.remove("hidden");
  if (!$("basket").classList.contains("hidden")) renderBasket();
  // 다 채웠어요: 이 학생이 이 목표로 아직 축하를 못 봤으면 한 번만 (새로고침해도 다시 안 나와요)
  if (done) {
    let seen = "";
    try { seen = localStorage.getItem(BASKET_SEEN_KEY()) || ""; } catch (e) { /* 무시 */ }
    if (seen !== basketState.key) {
      try { localStorage.setItem(BASKET_SEEN_KEY(), basketState.key); } catch (e) { /* 무시 */ }
      celebrateBasket();
    }
  }
}

function renderBasket() {
  const b = basketState;
  if (!b) return;
  $("basketSub").textContent = b.done ? "우리 반이 다 채웠어요!" : "다 같이 모으고 있어요.";
  const grid = $("basketGrid");
  grid.innerHTML = "";
  for (const it of b.items) {
    const info = ITEMS.find((v) => v.id === it.id);
    const have = Math.min(it.need, it.have);
    const cell = document.createElement("div");
    cell.className = "basket-cell" + (have >= it.need ? " full" : "");
    const cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    const x = cv.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(itemSprite(it.id), 0, 0);
    const nm = document.createElement("span");
    nm.className = "bc-name"; nm.textContent = info.name;
    const num = document.createElement("span");
    num.className = "bc-num"; num.textContent = `${have}/${it.need}`;
    cell.append(cv, nm, num);
    grid.appendChild(cell);
  }
}
$("basketHud").addEventListener("click", () => { renderBasket(); $("basket").classList.remove("hidden"); });
$("closeBasket").addEventListener("click", () => $("basket").classList.add("hidden"));
$("basket").addEventListener("click", (e) => { if (e.target === $("basket")) $("basket").classList.add("hidden"); }); // 바깥을 눌러도 닫힌다

/* ============================================================
   식탁 파티 음악 — 우리 반 바구니를 다 채우면 10분 동안 긴 식탁에서 흐른다
   (study 폴더 partybgm.js의 곡을 그대로: 다장조 8비트 멜로디, 1분에 120박, 16초 곡)
   - 식탁 가까이(3칸 안) 가장 크게, 멀어질수록 작아지고 12칸부터는 들리지 않는다.
   - 효과음을 끄면 함께 꺼진다. 탭이 숨겨지거나 마을 밖이면 1초 안에 작아진다.
   - 시계에 맞춰 연주한다: 모든 컴퓨터에서 같은 순간에 같은 부분이 나온다.
   - 아주 작게: 한 음은 0.05 이하로, 효과음(0.11)보다 작다.
   ============================================================ */
const PARTY_MS = 10 * 60 * 1000;   // 다 채운 뒤 10분: 파티 음악·식탁 근처 춤·색종이·촌장 진행
const DECOR_MS = 30 * 60 * 1000;   // 깃발·풍선·접시 빵은 30분 동안 남겨 둔다 (파티가 끝나도 잔치 분위기)
const PBGM_NOTE_VOL = 0.05;
const PBGM_NEAR_PX = 120, PBGM_FAR_PX = 480;
const PBGM_MELODY = [
  ["C5", 2], ["E5", 2], ["G5", 2], ["E5", 2],
  ["F5", 2], ["A5", 2], ["G5", 4],
  ["E5", 2], ["G5", 2], ["C6", 2], ["G5", 2],
  ["A5", 2], ["G5", 2], ["E5", 4],
  ["F5", 2], ["F5", 1], ["G5", 1], ["A5", 2], ["F5", 2],
  ["E5", 2], ["E5", 1], ["F5", 1], ["G5", 2], ["E5", 2],
  ["D5", 2], ["E5", 2], ["F5", 2], ["D5", 2],
  ["C5", 4], [null, 2], ["G4", 2],
];
const PBGM_BASS = [
  ["C3", 2], ["G3", 2], ["C3", 2], ["G3", 2],
  ["F2", 2], ["C3", 2], ["F2", 2], ["C3", 2],
  ["C3", 2], ["G3", 2], ["C3", 2], ["G3", 2],
  ["A2", 2], ["E3", 2], ["A2", 2], ["E3", 2],
  ["F2", 2], ["C3", 2], ["F2", 2], ["C3", 2],
  ["C3", 2], ["G3", 2], ["C3", 2], ["G3", 2],
  ["G2", 2], ["D3", 2], ["G2", 2], ["D3", 2],
  ["C3", 2], ["G3", 2], ["C3", 2], ["G3", 2],
];
const PBGM_EIGHTH_MS = 60000 / 120 / 2;
const PBGM_LOOP_MS = 64 * PBGM_EIGHTH_MS;   // 16초
const PBGM_EVENTS = (() => {
  const semi = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const freq = (n) => { const m = /^([A-G])(\d)$/.exec(n); return 440 * Math.pow(2, (12 * (+m[2] + 1) + semi[m[1]] - 69) / 12); };
  const out = [];
  const add = (seq, type, vol) => {
    let at = 0;
    for (const [n, k] of seq) { if (n) out.push({ at: at * PBGM_EIGHTH_MS, dur: k * PBGM_EIGHTH_MS, f: freq(n), type, vol }); at += k; }
  };
  add(PBGM_MELODY, "triangle", 1);
  add(PBGM_BASS, "sine", 0.5);
  return out.sort((a, b) => a.at - b.at);
})();

// 식탁 네모 가장자리까지의 거리(px). 식탁 위면 0
function tableDistPx(x, y) {
  const x0 = LONG_TABLE.c0 * TILE, y0 = LONG_TABLE.r0 * TILE;
  const x1 = (LONG_TABLE.c0 + LONG_TABLE.w) * TILE, y1 = (LONG_TABLE.r0 + 1) * TILE;
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
}
function partyOn(nowMs) {
  return !!(basketState && basketState.done && basketState.doneAt && nowMs < basketState.doneAt + PARTY_MS);
}
function decorOn(nowMs) {
  return !!(basketState && basketState.done && basketState.doneAt && nowMs < basketState.doneAt + DECOR_MS);
}

/* ============================================================
   반죽 촌장: 파티 진행자 + 말 걸면 도움말 한 줄
   - 파티가 시작되면(바구니 다 채운 시각) 광장에서 식탁 오른쪽 끝까지 걸어가서 진행하고,
     10분이 지나면 광장으로 돌아간다. 자리는 시계(Date.now())와 정해진 길만으로 정해져서
     모든 학생 화면에서 같은 자리에 보인다 (통신 없음).
   - 파티 동안 식탁 앞에서 같이 춤추고, 가끔 머리 위 말풍선으로 말한다.
   - 매일 미션 대화를 들은 뒤 촌장을 누르면, 그때 나에게 맞는 도움말을 한 줄 말한다 (누를 때마다 바뀜)
   ============================================================ */
const HOST_SPEED = 0.07;   // 걷는 빠르기 (px/ms = 초당 70px)
const HOST_HOME = { x: 21.5 * TILE, y: 13.6 * TILE };
const HOST_SPOT = { x: (LONG_TABLE.c0 + LONG_TABLE.w + 1.3) * TILE, y: (LONG_TABLE.r0 + 0.65) * TILE }; // 식탁 오른쪽 끝 (깃발 기둥 바깥)
let hostRoute = null; // { pts: [{x,y}], seg: [길이], len }
function hostRouteGet() {
  if (hostRoute) return hostRoute;
  const tiles = findPath(Math.floor(HOST_HOME.x / TILE), Math.floor(HOST_HOME.y / TILE), Math.floor(HOST_SPOT.x / TILE), Math.floor(HOST_SPOT.y / TILE));
  const pts = [HOST_HOME, ...tiles.slice(0, -1).map(([c, r]) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE })), HOST_SPOT];
  const seg = [];
  let len = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); len += d; }
  hostRoute = { pts, seg, len };
  return hostRoute;
}
// 길을 따라 dist만큼 간 자리와 바라보는 쪽
function hostAlong(dist) {
  const R = hostRouteGet();
  let d = Math.max(0, Math.min(R.len, dist));
  for (let i = 0; i < R.seg.length; i++) {
    if (d <= R.seg[i] || i === R.seg.length - 1) {
      const a = R.pts[i], b = R.pts[i + 1], k = R.seg[i] ? Math.min(1, d / R.seg[i]) : 1;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
      return { x: a.x + dx * k, y: a.y + dy * k, dir };
    }
    d -= R.seg[i];
  }
  return { x: HOST_SPOT.x, y: HOST_SPOT.y, dir: "left" };
}
// 지금 촌장이 할 일: home(광장) / go(식탁으로 가는 중) / host(식탁에서 진행) / back(돌아가는 중)
function hostPhase(nowMs) {
  const at = basketState && basketState.done ? basketState.doneAt : 0;
  if (!at) return { phase: "home" };
  const walkMs = hostRouteGet().len / HOST_SPEED;
  const t = nowMs - at;
  if (t < 0) return { phase: "home" };
  if (t < walkMs) return { phase: "go", dist: t * HOST_SPEED };
  if (t < PARTY_MS) return { phase: "host", since: t - walkMs };
  if (t < PARTY_MS + walkMs) return { phase: "back", dist: hostRouteGet().len - (t - PARTY_MS) * HOST_SPEED };
  return { phase: "home" };
}
function updateHost(nowMs) {
  const npc = NPCS[0];
  const st = hostPhase(nowMs);
  npc.hosting = st.phase === "host";
  if (st.phase === "home") { npc.x = HOST_HOME.x; npc.y = HOST_HOME.y; npc.moving = false; npc.dir = "down"; return; }
  if (st.phase === "host") { npc.x = HOST_SPOT.x; npc.y = HOST_SPOT.y; npc.moving = false; npc.dir = "left"; return; }
  const p = hostAlong(st.dist);
  npc.x = p.x; npc.y = p.y; npc.moving = true;
  npc.dir = st.phase === "back" ? ({ left: "right", right: "left", up: "down", down: "up" })[p.dir] : p.dir;
}

// 촌장 춤: 식탁에 도착해서 1분 + 그 뒤에도 내 화면에 파티 음악이 나오는 동안
// (소리를 껐거나 식탁에서 멀어 음악이 안 들리면 서서 말풍선으로 진행)
const HOST_DANCE_MS = 60000;
function hostDancingNow(nowMs) {
  const st = hostPhase(nowMs);
  if (st.phase !== "host") return false;
  return st.since < HOST_DANCE_MS || partyMusicPlaying();
}
const partyMusicPlaying = () => !!(pbgm.master && pbgm.applied > 0);
// 파티 진행 말 (식탁에 도착하면 6초, 그 뒤 40초마다 4초씩 차례로)
const HOST_LINES = ["맛있게 먹어요!", "음악에 맞춰 춤춰요!", "우리 반 최고예요!", "다 같이 모여서 정말 좋아요!"];
function hostPartyLine(nowMs) {
  const st = hostPhase(nowMs);
  if (st.phase !== "host") return "";
  if (st.since < 6000) return "우리 반이 해냈어요! 다 같이 파티해요!";
  if (PARTY_MS - (st.since + hostRouteGet().len / HOST_SPEED) < 6000) return "오늘 파티 즐거웠어요! 고마워요!";
  const k = Math.floor((st.since - 6000) / 40000);
  return (st.since - 6000) % 40000 < 4000 ? HOST_LINES[k % HOST_LINES.length] : "";
}

// 촌장 도움말: 지금 나에게 맞는 말 여러 개 중 하나 (누를 때마다 다음 것)
let hostTip = null; // { text, until }
let hostTipIdx = 0;
function hostTips() {
  const tips = [];
  if (basketState && basketState.items && basketState.items.length) {
    if (basketState.done) {
      if (partyOn(Date.now())) tips.push("파티 중이에요! 식탁으로 가서 다 같이 놀아요.");
    } else {
      const t = basketTotals(basketState);
      const need = basketState.items.find((it) => it.have < it.need);
      if (need) tips.push(`우리 반 바구니가 ${t.have}/${t.need}이에요. ${josaOf(itemName(need.id), "이", "가")} 더 필요해요!`);
    }
  }
  const saltMiss = SALT_NEEDS.filter((n) => bagCount(n.id) < 1);
  if (!saltMiss.length) tips.push("가방에 재료가 다 있어요. 소금빵을 구워 볼래요?");
  else if (saltMiss.length === 1) tips.push(`${josaOf(saltMiss[0].name, "이", "가")} 1개 더 있으면 소금빵을 구울 수 있어요. ${saltMiss[0].hint}.`);
  const merMiss = MERINGUE_NEEDS.filter((n) => bagCount(n.id) < 1);
  if (!merMiss.length) tips.push("달걀과 설탕이 있네요. 머랭 케이크를 만들어 볼래요?");
  const notItems = ITEMS.filter((it) => !me.items.has(it.id));
  if (notItems.length) tips.push(`아직 못 모은 재료가 ${notItems.length}개 있어요. ${itemHint(notItems[0].id)}.`);
  else {
    const notFish = FISH.filter((f) => !me.fish.has(f.id)).length;
    if (notFish) tips.push(`아직 못 낚은 물고기가 ${notFish}마리 있어요. 바다에서 낚시해 봐요.`);
  }
  const notBaked = BAKED.find((b) => !me.breads.has(b.id));
  if (notBaked) tips.push(`아직 ${josaOf(notBaked.name, "을", "를")} 안 구워 봤어요. ${(FACILITIES.find((x) => x.id === "studio") || {}).name || "소보로 공방"}에 가 봐요.`);
  if (me.stamp) tips.push("도감을 다 채웠군요! 정말 대단해요.");
  if (!tips.length) tips.push("오늘도 반가워요! 마을을 둘러봐요.");
  return tips;
}
function showHostTip() {
  const tips = hostTips();
  hostTip = { text: tips[hostTipIdx % tips.length], until: performance.now() + 5000 };
  hostTipIdx++;
  playTone("gather");
}

// 촌장 머리 위 말풍선 (22px, 넓으면 두 줄로). 도움말이 진행 말보다 먼저
function wrapLines(text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawHostBubble(now) {
  const npc = NPCS[0];
  if (!chiefShown()) return;
  let text = "";
  if (hostTip && now < hostTip.until) text = hostTip.text;
  else { hostTip = null; text = hostPartyLine(Date.now()); }
  if (!text) return;
  const x = npc.x - cam.x;
  if (x < -200 || x > canvas.width + 200) return;
  const top = (npc._lbl ? npc._lbl.ly - 13 : npc.y - cam.y - CHAR_SIZE - 17) - 34; // "!" 표시 위
  ctx.font = "bold 22px 'Malgun Gothic', sans-serif";
  const maxW = Math.min(300, canvas.width - 40);
  const lines = wrapLines(text, maxW);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28, h = lines.length * 30 + 14;
  const bx = Math.max(10, Math.min(canvas.width - w - 10, x - w / 2)), by = top - h;
  ctx.fillStyle = "rgba(255,255,255,0.97)"; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(bx, by, w, h, 14); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 7, by + h - 1); ctx.lineTo(x, by + h + 10); ctx.lineTo(x + 7, by + h - 1); ctx.closePath();
  ctx.fillStyle = "#FFFFFF"; ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x - 6, by + h - 4, 12, 4); // 꼬리와 몸 사이 선 지우기
  ctx.fillStyle = "#5B3A1E"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, bx + w / 2, by + 22 + i * 30));
}

/* ---------- 파티 꾸미기: 깃발 줄·풍선·접시마다 빵, 색종이 ---------- */
const PARTY_FLAG_COLS = ["#F7A8C4", "#FFD66B", "#9FDCC2", "#BFD7FF", "#C3A6F0"];
function drawPartyDecor(x, y, w) {
  // 식탁 양 끝 기둥 + 깃발 줄 (앉은 친구 머리보다 높게)
  const lx = x - 22, rx = x + w + 14, topY = y - 104;
  for (const px of [lx, rx]) {
    ctx.fillStyle = "#C98A6B"; ctx.fillRect(px, topY, 8, y + 18 - topY);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(px, topY, 8, y + 18 - topY);
  }
  const ax = lx + 4, bx = rx + 4, sag = 16;
  const at = (k) => ({ x: ax + (bx - ax) * k, y: topY + 4 + Math.sin(Math.PI * k) * sag });
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) { const p = at(i / 20); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
  ctx.stroke();
  const n = 11;
  for (let i = 1; i < n; i++) { // 삼각 깃발
    const p = at(i / n);
    ctx.fillStyle = PARTY_FLAG_COLS[i % PARTY_FLAG_COLS.length];
    ctx.beginPath(); ctx.moveTo(p.x - 9, p.y); ctx.lineTo(p.x + 9, p.y); ctx.lineTo(p.x, p.y + 16); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  // 기둥 꼭대기 풍선 묶음
  for (const px of [lx + 4, rx + 4]) {
    const balloons = [[-12, -26, "#F7A8C4"], [10, -30, "#9FDCC2"], [-1, -42, "#FFD66B"]];
    for (const [dx, dy, col] of balloons) {
      ctx.strokeStyle = "rgba(90,58,30,0.6)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, topY); ctx.lineTo(px + dx, topY + dy + 9); ctx.stroke();
      ctx.fillStyle = col; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(px + dx, topY + dy, 8, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(px + dx - 4, topY + dy - 6, 3, 3);
    }
  }
}
// 접시마다 빵 (가운데는 큰 식빵이라 비워 둔다)
function drawPartyPlates(x, y) {
  const kinds = ["ginger", "salt", "meringue", null, "meringue", "salt", "ginger"];
  for (let i = 0; i < LONG_TABLE.w; i++) {
    const k = kinds[i % kinds.length];
    if (!k) continue;
    const sp = k === "ginger" ? cookieSprite("man", { eyes: true, buttons: true, mouth: true }, true)
      : k === "salt" ? saltBreadSprite(3, true) : meringueSprite("berry", ["strawberry", "blueberry"]);
    const px = x + i * TILE + TILE / 2;
    ctx.drawImage(sp, px - 13, y - 22, 26, 26);
  }
}
// 색종이: 식탁 위로 천천히 내려온다 (시계로만 정해져 모두에게 같다). 동작 줄이기면 없음
function drawPartyConfetti() {
  if (REDUCED || !partyOn(Date.now())) return;
  const x0 = (LONG_TABLE.c0 - 1) * TILE - cam.x, w = (LONG_TABLE.w + 2) * TILE;
  const y0 = LONG_TABLE.r0 * TILE - cam.y - 150;
  if (x0 + w < -20 || x0 > canvas.width + 20 || y0 > canvas.height || y0 + 220 < 0) return;
  const t = Date.now();
  for (let i = 0; i < 22; i++) {
    const period = 5200 + (i * 373) % 2400;
    const k = ((t + i * 911) % period) / period;            // 0 → 1 내려옴
    const cx = x0 + ((i * 137) % w) + Math.sin(k * Math.PI * 4 + i) * 10;
    const cy = y0 + k * 210;
    ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 0.95;     // 바닥 가까이에서 옅어진다
    ctx.fillStyle = PARTY_FLAG_COLS[i % PARTY_FLAG_COLS.length];
    const flip = Math.abs(Math.sin(k * Math.PI * 6 + i));   // 뒤집히는 느낌
    ctx.fillRect(cx, cy, 6, 2 + flip * 5);
  }
  ctx.globalAlpha = 1;
}

const pbgm = { master: null, timer: 0, cursorWall: null, applied: 0, offTimer: 0 };
function pbgmTick() {
  const ctx = audioCtx;
  if (!ctx || !pbgm.master) return;
  if (ctx.state !== "running") { pbgm.cursorWall = null; return; } // 멈춘 동안은 음을 쌓지 않는다
  const wallOff = Date.now() - ctx.currentTime * 1000;
  const nowWall = ctx.currentTime * 1000 + wallOff;
  if (pbgm.cursorWall === null) pbgm.cursorWall = nowWall + 50;
  const until = nowWall + 400;
  for (let base = Math.floor(pbgm.cursorWall / PBGM_LOOP_MS) * PBGM_LOOP_MS; base < until; base += PBGM_LOOP_MS) {
    for (const ev of PBGM_EVENTS) {
      const w = base + ev.at;
      if (w < pbgm.cursorWall || w >= until) continue;
      const t = (w - wallOff) / 1000;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = ev.type; o.frequency.value = ev.f;
      const vol = PBGM_NOTE_VOL * ev.vol, end = t + (ev.dur / 1000) * 0.9;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g).connect(pbgm.master);
      o.start(t); o.stop(end + 0.05);
    }
  }
  pbgm.cursorWall = until;
}
function pbgmTeardown() {
  clearInterval(pbgm.timer); clearTimeout(pbgm.offTimer);
  pbgm.timer = 0; pbgm.offTimer = 0;
  if (pbgm.master) { try { pbgm.master.disconnect(); } catch (e) { /* 무시 */ } }
  pbgm.master = null; pbgm.cursorWall = null; pbgm.applied = 0;
}
// 매 프레임: 파티 중이고 효과음이 켜져 있고 마을이 보이면, 식탁까지 거리로 크기를 정한다
function updatePartyBgm() {
  if (!soundEnabled()) { if (pbgm.master) pbgmTeardown(); return; } // 소리를 끄면 파티 음악도 그 자리에서 바로 꺼진다
  let v = 0;
  if (partyOn(Date.now()) && soundEnabled() && !document.hidden && !villageEl.classList.contains("hidden") && !GAL.on) {
    const d = tableDistPx(me.x, me.y);
    v = d <= PBGM_NEAR_PX ? 1 : d >= PBGM_FAR_PX ? 0 : (PBGM_FAR_PX - d) / (PBGM_FAR_PX - PBGM_NEAR_PX);
  }
  if (v > 0) {
    if (!pbgm.master) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === "suspended") audioCtx.resume();
        pbgm.master = audioCtx.createGain();
        pbgm.master.gain.value = 0;
        pbgm.master.connect(audioCtx.destination);
        pbgm.applied = 0; pbgm.cursorWall = null;
        pbgm.timer = setInterval(pbgmTick, 100);
        pbgmTick();
      } catch (e) { return; } // 소리를 쓸 수 없어도 다른 기능은 그대로
    }
    if (pbgm.offTimer) { clearTimeout(pbgm.offTimer); pbgm.offTimer = 0; }
  } else if (!pbgm.master) return;
  if (Math.abs(v - pbgm.applied) >= 0.02 || (v > 0) !== (pbgm.applied > 0)) {
    pbgm.master.gain.setTargetAtTime(v, audioCtx.currentTime, 0.4);
    pbgm.applied = v;
  }
  if (v === 0 && !pbgm.offTimer) pbgm.offTimer = setTimeout(pbgmTeardown, 1500);
}

// 이름표 자리 잡기에 쓰는 바구니 표시 영역 (캔버스 좌표)
function basketHudRect() {
  const hud = $("basketHud");
  if (!basketState || hud.classList.contains("hidden")) return null;
  const a = hud.getBoundingClientRect(), c = canvas.getBoundingClientRect();
  return { x: a.left - c.left - 4, y: a.top - c.top - 4, w: a.width + 8, h: a.height + 8 };
}

// 다 채웠을 때: 배너 + (동작 줄이기가 아니면) 식탁 위 폭죽 3번
function celebrateBasket() {
  showPraise("우리 반이 해냈어요!", "우리 반 바구니를 다 채웠어요"); // 소리는 배너가 소리 설정대로 한 번 낸다
  danceAllUntil = Date.now() + DANCE_ALL_MS; // 8초 동안 다 같이 춤 (동작 줄이기면 ♪만)
  if (REDUCED) return; // 동작 줄이기: 식빵과 글자만
  const cx = (LONG_TABLE.c0 + LONG_TABLE.w / 2) * TILE, cy = LONG_TABLE.r0 * TILE - 100;
  const t0 = performance.now();
  // 하나당 1.3초, 0.8초 간격으로 3번 → 2.9초 안에 끝난다
  [[0, 0], [-90, 24], [90, 12]].forEach(([dx, dy], i) => {
    fireworks.push({ x: cx + dx, y: cy + dy, at: t0 + i * 800, ms: FW_MS, seed: i });
  });
}

/* 폭죽: 부드러운 색, 깜빡임 없이 천천히 퍼졌다가 서서히 옅어진다 (월드 좌표) */
const FW_MS = 1300;
const FW_COLORS = ["#FFD66B", "#F7B2C4", "#9FDCC2", "#BFD7FF", "#FFE7B0"];
const fireworks = [];
function drawFireworks() {
  if (!fireworks.length) return;
  const now = performance.now();
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i];
    const u = (now - f.at) / f.ms;
    if (u < 0) continue;
    if (u >= 1) { fireworks.splice(i, 1); continue; }
    const ease = 1 - Math.pow(1 - u, 3);         // 처음엔 빨리, 나중엔 천천히 퍼진다
    const rad = 12 + ease * 60;
    const alpha = u < 0.55 ? 0.9 : 0.9 * (1 - (u - 0.55) / 0.45); // 끝에서 서서히 옅어진다
    const x0 = f.x - cam.x, y0 = f.y - cam.y + u * 14; // 아주 조금 아래로 내려앉는다
    if (x0 < -120 || y0 < -120 || x0 > canvas.width + 120 || y0 > canvas.height + 120) continue;
    ctx.globalAlpha = Math.max(0, alpha);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + f.seed * 0.4;
      ctx.fillStyle = FW_COLORS[(k + f.seed) % FW_COLORS.length];
      const px = Math.round(x0 + Math.cos(a) * rad), py = Math.round(y0 + Math.sin(a) * rad);
      ctx.fillRect(px - 3, py - 3, 6, 6);
      const ix = Math.round(x0 + Math.cos(a) * rad * 0.6), iy = Math.round(y0 + Math.sin(a) * rad * 0.6);
      ctx.fillRect(ix - 2, iy - 2, 4, 4); // 안쪽 작은 점 (도트 꼬리)
    }
    ctx.globalAlpha = 1;
  }
}

// 얼굴 없는 큰 식빵 (도트 26x22, 봉우리 두 개)
let loafCache = null;
function loafSprite() {
  if (loafCache) return loafCache;
  const W = 26, H = 22;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  const g = Array.from({ length: H }, () => new Array(W).fill(0));
  const top = (c, r) => ((c - 7.5) / 6) ** 2 + ((r - 7) / 6) ** 2 <= 1 || ((c - 17.5) / 6) ** 2 + ((r - 7) / 6) ** 2 <= 1;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const body = r >= 8 && r <= H - 2 && c >= 3 && c <= W - 4;
    if (top(c, r) || body) g[r][c] = 1;
  }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (!g[r][c]) continue;
    let col = "#F2CF8C";                                   // 노릇한 빵
    const inTop = top(c, r) && r < 10;
    if (inTop) col = "#C97F3A";                            // 위 껍질
    if (inTop && !(g[r - 1] || [])[c]) col = "#A9622A";    // 맨 위 진한 껍질
    if (!inTop && (c <= 4 || c >= W - 5)) col = "#DDA45C"; // 옆 껍질
    if (r >= H - 3) col = "#C38544";                       // 아래 껍질
    x.fillStyle = col; x.fillRect(c, r, 1, 1);
  }
  x.fillStyle = "#E2A158"; x.fillRect(5, 3, 3, 1); x.fillRect(15, 3, 3, 1); // 윗면 반짝임
  x.fillStyle = "#FBE7BC"; x.fillRect(7, 12, 3, 1); x.fillRect(7, 13, 1, 2);
  // 테두리
  x.fillStyle = OUTLINE;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (g[r][c]) continue;
    const near = (g[r - 1] || [])[c] || (g[r + 1] || [])[c] || g[r][c - 1] || g[r][c + 1];
    if (near) x.fillRect(c, r, 1, 1);
  }
  loafCache = cv;
  return cv;
}

/* ============================================================
   사진 찍기 — 지금 서 있는 실제 화면을 그대로 찰칵
   화면에 보이는 친구·이름표·장식이 전부 함께 담긴다.
   ============================================================ */
function drawPhoto() {
  const cv = $("photoCanvas"), x = cv.getContext("2d");
  x.imageSmoothingEnabled = false;
  const W = cv.width, H = cv.height;
  // 액자 안쪽 영역 (아래에는 이름 띠 공간을 남긴다)
  const ix = 24, iy = 24, iw = W - 48, ih = H - 104;
  // 내 캐릭터가 가운데(살짝 아래)에 오게 실제 게임 화면을 잘라 온다
  // 줄이지 않고 1:1로 담는다 (줄이면 이름표 글자가 깨진다). 창이 사진보다 작을 때만 맞춰 키운다
  const k = Math.min(1, canvas.width / iw, canvas.height / ih);
  const sw = iw * k, sh = ih * k;
  let sx = dispX(me) - cam.x - sw / 2;
  let sy = dispY(me) - cam.y - sh / 2 - 16;
  sx = Math.max(0, Math.min(canvas.width - sw, sx));
  sy = Math.max(0, Math.min(canvas.height - sh, sy));
  x.fillStyle = "#F3E2C0"; x.fillRect(0, 0, W, H);
  x.drawImage(canvas, sx, sy, sw, sh, ix, iy, iw, ih);
  // 액자 틀
  x.strokeStyle = "#5B3A1E"; x.lineWidth = 14; x.strokeRect(7, 7, W - 14, H - 14);
  x.strokeStyle = "#F6C244"; x.lineWidth = 6; x.strokeRect(17, 17, W - 34, H - 34);
  // 아래 띠: 닉네임 + 마을 이름
  x.fillStyle = "#FFF4E0"; x.fillRect(24, H - 76, W - 48, 50);
  x.strokeStyle = "#5B3A1E"; x.lineWidth = 3; x.strokeRect(24, H - 76, W - 48, 50);
  x.fillStyle = "#5B3A1E";
  x.font = "bold 20px 'Malgun Gothic', sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(me.name, W / 2, H - 58);
  x.font = "12px 'Malgun Gothic', sans-serif";
  x.fillStyle = "#8A5A33";
  x.fillText("소보로섬", W / 2, H - 38);
}

$("photoBtn").addEventListener("click", () => { drawPhoto(); $("photo").classList.remove("hidden"); });
$("closePhoto").addEventListener("click", () => $("photo").classList.add("hidden"));
$("retakePhoto").addEventListener("click", () => { drawPhoto(); showToast("다시 찍었어요!"); });
$("savePhoto").addEventListener("click", () => {
  $("photoCanvas").toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `소보로섬_${me.name || "나"}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    showToast("사진을 저장했어요!");
  });
});

function closeModals() {
  ["facilityCard", "bag", "dex", "board", "photo", "bake", "dialog", "giftCard", "basket", "leaveAsk", "artView", "songPick", "scarfPick"].forEach((id) => $(id).classList.add("hidden"));
  dialog = null;
}
// 바깥(어두운 부분) 누르면 닫기
["facilityCard", "bag", "dex", "board", "photo", "bake", "artView", "songPick", "scarfPick"].forEach((id) => {
  $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).classList.add("hidden"); });
});

$("closeArtView").addEventListener("click", () => $("artView").classList.add("hidden"));
$("artViewClose").addEventListener("click", () => $("artView").classList.add("hidden"));

let toastTimer = null;
function showToast(msg, ms) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), ms || 2600);
}
// 음악당 안내·노래 출처: 바뀔 때마다 6초 동안 보여 주고 사라진다 (계속 떠 있으면 화면을 가린다)
let stickyWant = "";
function updateStickyToast(msg) {
  if (stickyWant === msg) return;
  setStickyToast(msg);
}
function setStickyToast(msg) {
  stickyWant = msg || "";
  if (stickyWant) showToast(stickyWant, 6000);
  else { clearTimeout(toastTimer); $("toast").classList.add("hidden"); }
}

/* ============================================================
   움직임 계산
   ============================================================ */
function canStand(x, y) {
  // 발 밑 네 귀퉁이가 모두 지나갈 수 있는 칸인지 확인
  for (const [dx, dy] of [[-11, -4], [11, -4], [-11, 8], [11, 8]]) {
    if (isBlocked(Math.floor((x + dx) / TILE), Math.floor((y + dy) / TILE))) return false;
  }
  return true;
}

function faceDir(a, dx, dy) { // 움직이는 방향으로 바라본다 (멈추면 마지막 방향 유지)
  if (Math.abs(dx) >= Math.abs(dy)) a.dir = dx >= 0 ? "right" : "left";
  else a.dir = dy >= 0 ? "down" : "up";
}

/* ---------- 배 타기: 선착장 두 곳(오른쪽 / 왼쪽 아래)을 오간다 ----------
   - 한쪽 선착장에서 타면 건너편 선착장으로 가서 내린다 (돌아오지 않는다. 약 30초)
   - 여러 명이 동시에 탈 수 있다 (탄 사람마다 자기 배). 친구 화면에서도 보인다: 위치를 보낼 때 boat:1
   - 타는 동안 [내리기]를 누르면 뱃길로 가까운 선착장까지 저어 가서 내린다. 낚시·줍기·건물은 쉰다 */
const BOAT_SPEED = 90;                                   // 초당 px (천천히)
const LANDINGS = [
  // stand: 선착장 끝 (배 바로 위). 여기서 배로 폴짝 뛰어 타고, 내릴 때도 여기로 폴짝 올라온다 (바다 위를 걷지 않게)
  { name: "오른쪽 선착장", boat: { x: 46.0 * TILE, y: 17.4 * TILE }, stand: { x: 45.9 * TILE, y: 16.6 * TILE }, dir: "up", pierY: 17 },
  { name: "왼쪽 아래 선착장", boat: { x: 4.0 * TILE, y: 39.6 * TILE }, stand: { x: 4.0 * TILE, y: 38.6 * TILE }, dir: "up", pierY: 39 },
];
const BOAT_DOCK = LANDINGS[0].boat, BOAT_STAND = LANDINGS[0].stand;
// 뱃길: 아래쪽 바다는 낚시 데크(36줄)와 낚싯줄·찌에서 떨어진 줄로 지나간다. 가는 길 39.9줄, 오는 길 40.9줄 (엇갈려 지나간다)
// (돌고래·상어·갈매기는 배가 가까이 오면 살며시 비켜서 부딪히지 않는다 — seaBoatFade)
function makeBoatRoute(pts) {
  const P = pts.map(([c, r]) => ({ x: c * TILE, y: r * TILE }));
  let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
  return { pts: P, len: L };
}
const BOAT_ROUTES = [
  // 모퉁이는 둥글게 (몇 점으로 나눠서 배가 천천히 휘어 돈다)
  makeBoatRoute([[46.0, 17.4], [46.6, 24], [46.4, 33], [46.1, 36.6], [45.5, 38.5], [44.3, 39.5], [42.6, 39.85], [38, 39.9], [20, 39.9], [7, 39.9], [4.0, 39.6]]),   // 오른쪽 → 왼쪽 아래
  makeBoatRoute([[4.0, 39.6], [7, 40.9], [20, 40.9], [38, 40.9], [42.6, 40.85], [44.6, 40.6], [46.0, 39.8], [46.7, 38.2], [46.9, 36], [46.9, 33], [46.9, 24], [46.0, 17.4]]),  // 왼쪽 아래 → 오른쪽
];
function boatPointAt(route, d) {
  const R = route.pts;
  for (let i = 1; i < R.length; i++) {
    const a = R[i - 1], b = R[i], seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= seg) return { x: a.x + (b.x - a.x) * d / seg, y: a.y + (b.y - a.y) * d / seg, dx: b.x - a.x };
    d -= seg;
  }
  const e = R[R.length - 1]; return { x: e.x, y: e.y, dx: 0 };
}
function nearestLanding(x, y) {
  let best = 0, bd = Infinity;
  LANDINGS.forEach((L, i) => { const d = Math.hypot(x - L.stand.x, y - L.stand.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
// 타고 내리기: 선착장 끝까지 걸어간 뒤 배로 폴짝 / 배에서 선착장 끝으로 폴짝 (바다 위를 걷지 않는다)
// segs: [{ tx, ty, dur, hop }] 차례로. after: "boat" 배에 앉는다 / "land" 선착장에 선다
function beginBoarding(segs, after) {
  me.boarding = { segs, i: 0, fx: me.x, fy: me.y, t: 0, after };
}
function startBoat(k) {
  if (me.boat || me.boarding) return;
  k = k || 0;
  if (me.sitting) standUp();
  me.fishing = null; me.path = [];
  pendingFacility = null; pendingNpc = null; pendingBench = null; pendingGal = null;
  keys.left = keys.right = keys.up = keys.down = false;
  $("leaveBtn").classList.add("hidden");
  const L = LANDINGS[k];
  const walk = Math.hypot(me.x - L.stand.x, me.y - L.stand.y);
  beginBoarding([
    { tx: L.stand.x, ty: L.stand.y, dur: Math.min(0.8, walk / PLAYER_SPEED), hop: false }, // 선착장 끝까지 걷기
    { tx: L.boat.x, ty: L.boat.y, dur: 0.4, hop: true },                                     // 배로 폴짝
  ], "boat");
  me.boarding.from = k;
  showToast(LANDINGS[1 - k].name + "으로 가요.");
}
// [내리기]: 그 자리에서 사라지지 않고, 뱃길로 가까운 선착장까지 빨리 저어 간 뒤 내린다
function endBoat() {
  if (!me.boat || me.boat.back) return;
  const toEnd = me.boat.route.len - me.boat.d;
  me.boat.back = toEnd <= me.boat.d ? 1 : -1;       // 1: 건너편으로 계속, -1: 탄 곳으로 되돌아감
  $("boatOffBtn").classList.add("hidden");
  showToast("가까운 선착장으로 가요.");
}
function arriveDock(k) {
  const L = LANDINGS[k];
  me.boat = null;
  me.x = L.boat.x; me.y = L.boat.y;
  $("boatOffBtn").classList.add("hidden");
  beginBoarding([{ tx: L.stand.x, ty: L.stand.y, dur: 0.4, hop: true }], "land"); // 배에서 선착장 끝으로 폴짝
  me.boarding.landDir = L.dir;
  sendMyPos(true);
}
function updateBoat(dt) {
  if (me.boarding) {
    const g = me.boarding, sg = g.segs[g.i];
    g.t = Math.min(sg.dur, g.t + dt);
    const k = sg.dur > 0 ? g.t / sg.dur : 1;
    me.x = g.fx + (sg.tx - g.fx) * k; me.y = g.fy + (sg.ty - g.fy) * k;
    me.hopZ = sg.hop ? Math.sin(Math.PI * k) * 22 : 0;  // 폴짝 (위로 살짝 떴다가 내려온다)
    me.moving = !sg.hop && k < 1;
    const dx = sg.tx - g.fx, dy = sg.ty - g.fy;
    if (Math.abs(dx) + Math.abs(dy) > 1) me.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
    if (k >= 1 && g.i < g.segs.length - 1) { g.i++; g.fx = me.x; g.fy = me.y; g.t = 0; return; } // 다음 동작
    if (k >= 1) {
      me.hopZ = 0;
      me.boarding = null; me.moving = false;
      if (g.after === "boat") {
        me.boat = { d: 0, back: 0, from: g.from, route: BOAT_ROUTES[g.from] };
        me.dir = "left";
        $("boatOffBtn").classList.remove("hidden"); // 오른쪽 위 [나가기] 자리에 [내리기]
      } else {
        me.dir = g.landDir || "left";
        if (!GAL.on) $("leaveBtn").classList.remove("hidden");
      }
      sendMyPos(true);
    }
    return;
  }
  if (!me.boat) return;
  const B = me.boat;
  const sp = B.back ? BOAT_SPEED * 2 : BOAT_SPEED;
  const step = (B.back === -1 ? -1 : 1) * sp * dt;
  B.d += step;
  if (B.d >= B.route.len) { arriveDock(1 - B.from); return; } // 건너편 선착장 도착
  if (B.d <= 0) { arriveDock(B.from); return; }               // 탄 곳으로 되돌아옴
  const p = boatPointAt(B.route, B.d);
  me.x = p.x; me.y = p.y; me.moving = false;
  const vx = p.dx * Math.sign(step);
  if (Math.abs(vx) > 1) me.dir = vx > 0 ? "right" : "left";
}
// 배 그림: 옆에서 본 나무 노 젓는 배 (뱃머리가 가는 쪽). part: "back" 배 안쪽(사람 뒤) / "front" 뱃전·노·물살(사람 앞)
// face: 1 오른쪽으로 감, -1 왼쪽으로 감. 사람보다 크게 그려서 앉은 사람의 아래쪽이 배 안에 가려진다
function drawBoatPart(x, y, part, face, rowing, sx) {
  const bob = REDUCED ? 0 : Math.round(Math.sin(performance.now() / (rowing ? 420 : 650)) * (rowing ? 2 : 1)); // 살짝 출렁 (가는 배는 조금 더)
  y += bob;
  ctx.save();
  ctx.translate(x, y);
  if (sx !== undefined && sx !== 1) ctx.scale(sx, 1); // 방향을 바꿀 때 천천히 도는 모습
  if (face < 0) ctx.scale(-1, 1);
  if (part === "back") {
    ctx.fillStyle = "#6E4A2C";                                   // 배 안쪽 (사람 뒤로 보이는 반대편 뱃전)
    ctx.beginPath(); ctx.moveTo(-50, -20); ctx.lineTo(50, -24); ctx.lineTo(56, -28); ctx.lineTo(52, -16); ctx.lineTo(-50, -12); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }
  if (rowing) { // 뱃머리가 물을 가르는 하얀 물결 (천천히 커졌다 작아진다. 깜빡이지 않는다)
    const sw = REDUCED ? 0 : Math.sin(performance.now() / 380);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(50, 10, 14 + sw * 2, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath(); ctx.ellipse(-46, 12, 12, 3, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 몸통: 뒤(왼쪽)는 반듯, 뱃머리(오른쪽)는 위로 솟고 뾰족
  ctx.beginPath();
  ctx.moveTo(-52, -18);           // 고물 위
  ctx.lineTo(48, -20);            // 뱃전
  ctx.lineTo(62, -30);            // 뱃머리 끝 (위로 솟음)
  ctx.quadraticCurveTo(56, 4, 34, 10); // 뱃머리 아래 곡선
  ctx.lineTo(-38, 10);            // 배 밑
  ctx.quadraticCurveTo(-52, 6, -52, -18);
  ctx.closePath();
  ctx.fillStyle = "#A8723F"; ctx.fill();
  ctx.fillStyle = "#8A5A33"; ctx.fillRect(-46, -6, 88, 2); ctx.fillRect(-42, 2, 76, 2);   // 판자 줄
  ctx.fillStyle = "#D9A26A"; ctx.beginPath(); ctx.moveTo(-52, -18); ctx.lineTo(48, -20); ctx.lineTo(62, -30); ctx.lineTo(60, -25); ctx.lineTo(48, -15); ctx.lineTo(-52, -13); ctx.closePath(); ctx.fill(); // 뱃전 윗면
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-52, -18); ctx.lineTo(48, -20); ctx.lineTo(62, -30); ctx.quadraticCurveTo(56, 4, 34, 10); ctx.lineTo(-38, 10); ctx.quadraticCurveTo(-52, 6, -52, -18);
  ctx.stroke();
  ctx.fillStyle = "#F6C244"; ctx.fillRect(30, -12, 6, 6); ctx.strokeRect(30, -12, 6, 6);   // 뱃머리 노란 동그라미 장식
  // 노: 뱃전에서 물속으로 비스듬히. 가는 배는 천천히 앞뒤로 젓는다 (고물 쪽에서 — 얼굴을 가리지 않게)
  const row = rowing && !REDUCED ? Math.sin(performance.now() / 450) : 0;
  ctx.save();
  ctx.translate(-26, -20); ctx.rotate(row * 0.35);
  ctx.strokeStyle = "#7A4E2A"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, 34); ctx.stroke();
  ctx.fillStyle = "#C08A52"; ctx.beginPath(); ctx.ellipse(-20, 37, 4, 8, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
  if (rowing && row < -0.6) { // 노가 물을 밀 때 작은 물방울
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(-58, 22, 3, 3); ctx.fillRect(-52, 26, 2, 2); ctx.fillRect(-62, 27, 2, 2);
  }
  ctx.restore();
}
// 위아래로 가는 배: 앞(아래로 갈 때)이나 뒤(위로 갈 때)에서 본 모습. 뱃머리가 가는 쪽으로 뾰족하다
function boatHullPathV(up) {
  ctx.beginPath();
  if (!up) { // 아래로: 고물(평평)이 위, 뱃머리(뾰족)가 아래
    ctx.moveTo(-20, -74); ctx.lineTo(20, -74);
    ctx.quadraticCurveTo(30, -50, 27, -24); ctx.quadraticCurveTo(24, 10, 0, 34);
    ctx.quadraticCurveTo(-24, 10, -27, -24); ctx.quadraticCurveTo(-30, -50, -20, -74);
  } else {   // 위로: 뱃머리(뾰족)가 위, 고물(평평)이 아래
    ctx.moveTo(0, -80);
    ctx.quadraticCurveTo(24, -56, 27, -30); ctx.quadraticCurveTo(30, 0, 20, 26);
    ctx.lineTo(-20, 26);
    ctx.quadraticCurveTo(-30, 0, -27, -30); ctx.quadraticCurveTo(-24, -56, 0, -80);
  }
  ctx.closePath();
}
function drawBoatPartV(x, y, part, up, rowing, sx, rot) {
  const bob = REDUCED ? 0 : Math.round(Math.sin(performance.now() / 420) * 2);
  ctx.save();
  ctx.translate(x, y + bob);
  if (sx !== undefined && sx !== 1) ctx.scale(sx, 1); // 방향을 바꿀 때 천천히 도는 모습
  if (rot) { ctx.translate(0, -23); ctx.rotate(rot); ctx.translate(0, 23); } // 도는 중간 그림: 위에서 본 배를 배 가운데를 중심으로 조금씩 돌린다
  if (part === "back") { // 배 전체 바닥과 안쪽 (사람 뒤)
    if (rowing) { // 물결: 뱃머리 앞, 고물 뒤
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath(); ctx.ellipse(0, up ? -80 : 36, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    boatHullPathV(up);
    ctx.fillStyle = "#A8723F"; ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.translate(0, -4); ctx.scale(0.8, 0.86); boatHullPathV(up); ctx.restore();
    ctx.fillStyle = "#6E4A2C"; ctx.fill();                       // 배 안쪽
    ctx.fillStyle = "#8A5A33"; ctx.fillRect(-18, -40, 36, 4);    // 가로 앉는 판
    ctx.restore();
    return;
  }
  // 앞 뱃전: 사람 허리 아래를 가린다 (배 모양 안쪽만 칠한다)
  ctx.save();
  boatHullPathV(up); ctx.clip();
  ctx.fillStyle = "#A8723F"; ctx.fillRect(-40, -18, 80, 60);
  ctx.fillStyle = "#D9A26A"; ctx.fillRect(-40, -18, 80, 5);      // 뱃전 윗면
  ctx.fillStyle = "#8A5A33"; ctx.fillRect(-40, -2, 80, 2); ctx.fillRect(-40, 10, 80, 2); // 판자 줄
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-40, -18); ctx.lineTo(40, -18); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(-40, -18, 80, 70); ctx.clip();       // 바깥 테두리는 아래쪽만 다시
  boatHullPathV(up); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  if (!up) { ctx.fillStyle = "#F6C244"; ctx.fillRect(-3, 14, 6, 6); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(-3, 14, 6, 6); } // 뱃머리 장식
  // 노 두 개: 양쪽 뱃전에서 물속으로. 가는 배는 천천히 앞뒤로 젓는다
  const row = rowing && !REDUCED ? Math.sin(performance.now() / 450) : 0;
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.translate(sd * 24, -16); ctx.rotate(sd * row * 0.3);
    ctx.strokeStyle = "#7A4E2A"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sd * 22, 18); ctx.stroke();
    ctx.fillStyle = "#C08A52"; ctx.beginPath(); ctx.ellipse(sd * 25, 21, 4, 8, -sd * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
// 배가 도는 중의 앞 뱃전: 돌아간 배 모양 안에서, 사람 허리선 아래를 뱃전 판자로 가린다 (노는 잠깐 쉰다)
function drawBoatTurnFront(x, y, rot) {
  const bob = REDUCED ? 0 : Math.round(Math.sin(performance.now() / 420) * 2);
  y += bob;
  const hull = () => { ctx.translate(x, y); ctx.translate(0, -23); ctx.rotate(rot); ctx.translate(0, 23); boatHullPathV(false); };
  const M = ctx.getTransform();
  ctx.save();
  hull(); ctx.clip();
  ctx.setTransform(M);
  ctx.fillStyle = "#A8723F"; ctx.fillRect(x - 90, y - 18, 180, 140);
  ctx.fillStyle = "#D9A26A"; ctx.fillRect(x - 90, y - 18, 180, 5);      // 뱃전 윗면
  ctx.fillStyle = "#8A5A33"; ctx.fillRect(x - 90, y - 2, 180, 2); ctx.fillRect(x - 90, y + 10, 180, 2); // 판자 줄
  ctx.fillStyle = OUTLINE; ctx.fillRect(x - 90, y - 18, 180, 2);
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 90, y - 18, 180, 140); ctx.clip();
  hull(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();      // 바깥 테두리 (아래쪽만 다시)
  ctx.restore();
}
// 배를 탄 사람이 위아래로 가는지 옆으로 가는지 (나·친구 모두, 실제로 움직인 방향으로)
function boatHeading(ch) {
  const px = dispX(ch), py = dispY(ch);
  if (ch._bpx !== undefined) {
    ch._bvx = (ch._bvx || 0) * 0.85 + (px - ch._bpx) * 0.15;
    ch._bvy = (ch._bvy || 0) * 0.85 + (py - ch._bpy) * 0.15;
  }
  ch._bpx = px; ch._bpy = py;
  const ax = Math.abs(ch._bvx || 0), ay = Math.abs(ch._bvy || 0);
  // 선착장으로 들어올 때만, 가까이(2칸 반 안)에서 매어 둔 배처럼 옆모습으로 (세로 배의 뱃머리가 선착장 나무판에 박혀 보이지 않게)
  // 선착장에서 떠날 때는 처음부터 가는 쪽을 본다 (옆으로 가다가 앞으로 도는 것처럼 보이지 않게)
  const vx = ch._bvx || 0, vy = ch._bvy || 0;
  ch._atDock = false;
  ch._nearDock = LANDINGS.some((L) => {
    const dx = L.boat.x - px, dy = L.boat.y - py;
    if (Math.hypot(dx, dy) >= TILE * 2.5) return false;
    ch._atDock = true;
    return dx * vx + dy * vy > 0.05; // 선착장 쪽으로 다가오는 중
  });
  if (ch._nearDock) { ch._boatV = null; return null; }
  if (ay > ax * 1.3 && ay > 0.15) ch._boatV = ch._bvy > 0 ? "down" : "up";
  else if (ax > ay * 1.3 && ax > 0.15) ch._boatV = null;
  return ch._boatV || null;
}
// "소보로섬 선착장" 나무 팻말: 다리 2개 + 나무 판자
function drawDockSign() {
  const x = DOCK_SIGN.c * TILE - 12 - cam.x, y = (DOCK_SIGN.r + 1) * TILE - 4 - cam.y; // 판자 오른쪽 끝이 바다 앞에서 멈춘다
  if (x < -90 || x > canvas.width + 90 || y < -20 || y > canvas.height + 80) return;
  ctx.save();
  ctx.fillStyle = "rgba(60,40,20,0.14)";                                    // 다리 밑에만 작은 그림자
  const L1 = x - 50, L2 = x + 9;                                             // 다리 두 개: 빵(가운데 x-18) 양쪽에 똑같이
  ctx.fillRect(L1 - 2, y - 1, 9, 3); ctx.fillRect(L2 - 2, y - 1, 9, 3);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.fillStyle = "#8A5A33";
  ctx.fillRect(L1, y - 24, 5, 24); ctx.strokeRect(L1, y - 24, 5, 24);
  ctx.fillRect(L2, y - 24, 5, 24); ctx.strokeRect(L2, y - 24, 5, 24);
  // 판자: 노릇한 소보로빵 (오른쪽 끝은 바다 앞 그대로, 왼쪽으로 조금 넓게). 가운데 크림색 이름판
  const w = 140, h = 44, R = x + 52, bx = R - w, by = y - 62, cx0 = bx + w / 2;
  ctx.fillStyle = "#D99A52";                                                       // 빵 몸통
  ctx.beginPath(); ctx.roundRect(bx, by, w, h, 20); ctx.fill(); ctx.stroke();
  // 소보로 윗면: 울퉁불퉁한 알갱이 (위 가장자리를 따라 작은 동그라미)
  ctx.fillStyle = "#E8B467";
  for (let i = 0; i < 10; i++) {
    const px = bx + 16 + i * 12, py = by + 3 + (i % 2) * 2;
    ctx.beginPath(); ctx.arc(px, py, 6, Math.PI, 0); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = "#E8B467"; ctx.fillRect(bx + 10, by + 3, w - 20, 5);           // 알갱이 사이를 메운다
  // 겉면 소보로 점 (밝은 노란 점·진한 갈색 점, 고정된 자리)
  const dots = [[8, 14, 1], [10, 30, 0], [6, 24, 1], [128, 14, 0], [130, 26, 1], [124, 34, 0], [28, 11, 0], [112, 11, 1]];
  for (const [dx, dy, k] of dots) { ctx.fillStyle = k ? "#F6D58E" : "#B4743A"; ctx.fillRect(bx + dx, by + dy, 3, 3); }
  // 이름판 (크림)
  const pw = 124, ph = 22, pxl = cx0 - pw / 2, pyl = by + 14;
  ctx.fillStyle = "#FFF3DA";
  ctx.beginPath(); ctx.roundRect(pxl, pyl, pw, ph, 8); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
  if (XMAS) { ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.roundRect(bx + 14, by - 6, w - 28, 7, 4); ctx.fill(); } // 눈
  ctx.font = "bold 15px 'Malgun Gothic', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#5B3A1E"; ctx.fillText(galFitText("소보로섬 선착장", pw - 8), cx0, pyl + ph / 2 + 1);
  ctx.restore();
}

// 선착장에 매어 둔 빈 배 + 밧줄
function drawDockedBoat(L) {
  if (me.boat) return;                                                       // 내가 배를 타는 중: 내 배 한 척만 보인다
  if (friends.some((fr) => fr.boat && Math.hypot(fr.x - L.boat.x, fr.y - L.boat.y) < TILE * 3)) return; // 친구가 막 타거나 내리는 중
  const x = L.boat.x - cam.x, y = L.boat.y - cam.y + 16;                     // 탄 배와 같은 높이 (탈 때 배가 들썩이지 않게)
  if (x < -80 || x > canvas.width + 80 || y < -60 || y > canvas.height + 60) return;
  drawBoatPart(x, y, "back", -1);  // 매어 둔 배는 뱃머리가 왼쪽(마을 쪽)
  drawBoatPart(x, y, "front", -1);
  ctx.strokeStyle = "#C9A77E"; ctx.lineWidth = 2;                                                   // 밧줄
  ctx.beginPath(); ctx.moveTo(x + 44, y - 16); ctx.quadraticCurveTo(x + 30, y - 34, x + 20, (L.pierY * TILE) - cam.y - 4); ctx.stroke();
}

function moveActor(a, speed, dt) {
  if (a === me && (me.boat || me.boarding || me.onStage || me.stageMove || me.backstage)) return; // 배·음악당 무대: 따로 움직인다
  // 1) 키/버튼 이동 (내 캐릭터만)
  if (a === me) {
    let vx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let vy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if ((vx || vy) && !me.sitting) {
      me.fishing = null; // 움직이면 낚시 멈춤
      faceDir(a, vx, vy);
      const len = Math.hypot(vx, vy);
      const nx = a.x + (vx / len) * speed * dt;
      const ny = a.y + (vy / len) * speed * dt;
      if (canStand(nx, a.y)) a.x = nx;
      if (canStand(a.x, ny)) a.y = ny;
      a.moving = true;
      return;
    }
  }
  // 2) 길 따라 걷기
  if (a.path && a.path.length) {
    const [tc, tr] = a.path[0];
    const tx = tc * TILE + TILE / 2, ty = tr * TILE + TILE / 2;
    const dx = tx - a.x, dy = ty - a.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    faceDir(a, dx, dy);
    if (dist <= step) {
      a.x = tx; a.y = ty;
      a.path.shift();
      if (!a.path.length && a === me && pendingFacility) {
        const f = pendingFacility;
        pendingFacility = null;
        facGo(f);
      } else if (!a.path.length && a === me && pendingNpc) {
        const n = pendingNpc;
        pendingNpc = null;
        if (Math.hypot(me.x - n.x, me.y - n.y) < TILE * 2.8) openNpc(n);
      } else if (!a.path.length && a === me && pendingGal) {
        const go = pendingGal;
        pendingGal = null;
        go();
      } else if (!a.path.length && a === me && pendingBench) {
        const b = pendingBench;
        pendingBench = null;
        if (benchDist(b) < TILE * 2.4) sitDown(b);
      }
    } else {
      a.x += (dx / dist) * step;
      a.y += (dy / dist) * step;
    }
    a.moving = true;
  } else {
    a.moving = false;
  }
}

/* ---------- 캐릭터끼리 살짝 밀려나기 ----------
   - 서로 막지는 않는다. 겹치면 "보이는 위치"만 조금씩 옆으로 밀린다.
   - 실제 위치와 길찾기는 그대로라서, 지나가는 캐릭터가 멈추지 않는다.
   - 밀려난 자리가 나무, 건물 같은 막힌 곳이면 밀리지 않는다.
   - 계산은 쌍마다 한 번씩(20명이면 190번)이라 아주 가볍다. */
const SEP_DIST = 44;   // 이보다 가까우면 민다 (캐릭터 몸 너비만큼)
const SEP_FORCE = 150; // 미는 힘 (지나갈 때 또렷하게 비켜 보이게)
const SEP_MAX = 30;    // 최대 밀려나는 거리(px)

function dispX(c) { return c.x + (c.sepX || 0); }
function dispY(c) { return c.y + (c.sepY || 0); }

// 배끼리: 같은 뱃길을 다녀서 겹치기 쉽다. 그림만 서로 옆으로 살짝 비켜 그린다 (배 한 척 너비만큼, 최대 2칸)
const BOAT_SEP_DIST = 150, BOAT_SEP_MAX = 85;
function separateBoats(dt, boats) {
  for (const c of boats) { c._bx = 0; c._by = 0; if (c.sepX === undefined) { c.sepX = 0; c.sepY = 0; } }
  for (let i = 0; i < boats.length; i++) {
    for (let j = i + 1; j < boats.length; j++) {
      const a = boats[i], b = boats[j];
      let dx = (b.x + b.sepX) - (a.x + a.sepX), dy = (b.y + b.sepY) - (a.y + a.sepY);
      let d = Math.hypot(dx, dy * 1.6);
      if (d >= BOAT_SEP_DIST) continue;
      if (d < 0.01) { dx = (i % 2 ? 1 : -1); dy = 0; d = 1; }
      const f = (1 - d / BOAT_SEP_DIST) * 260;
      a._bx -= (dx / d) * f; a._by -= (dy / d) * f;
      b._bx += (dx / d) * f; b._by += (dy / d) * f;
    }
  }
  const clamp = (v) => Math.max(-BOAT_SEP_MAX, Math.min(BOAT_SEP_MAX, v));
  for (const c of boats) {
    if (c._bx || c._by) { c.sepX = clamp(c.sepX + c._bx * dt); c.sepY = clamp(c.sepY + c._by * dt); }
    else { const k = Math.min(1, dt * 1.5); c.sepX -= c.sepX * k; c.sepY -= c.sepY * k; } // 떨어지면 천천히 제자리로
  }
}
function applySeparation(dt) {
  const onBoat = (c) => (c === me ? !!(me.boat || me.boarding || me.onStage || me.stageMove) : !!c.boat); // 배·무대 위는 밀지 않는다
  if (me.onStage || me.stageMove) { me.sepX = 0; me.sepY = 0; }
  separateBoats(dt, [me, ...friends].filter((c) => (c === me ? !!me.boat : !!c.boat)));
  if (me.boarding) { me.sepX = 0; me.sepY = 0; }
  const chars = [me, ...friends].filter((c) => !onBoat(c));
  const n = chars.length;
  for (const c of chars) {
    c._fx = 0; c._fy = 0;
    if (c.sepX === undefined) { c.sepX = 0; c.sepY = 0; }
  }
  // 가까운 쌍끼리 서로 반대쪽으로 약한 힘
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = chars[i], b = chars[j];
      let dx = dispX(b) - dispX(a), dy = dispY(b) - dispY(a);
      let d = Math.hypot(dx, dy);
      if (d >= SEP_DIST) continue;
      if (d < 0.01) { // 완전히 겹치면 서로 다른 방향으로
        const ang = i * 2.4 + j * 1.7;
        dx = Math.cos(ang); dy = Math.sin(ang); d = 1;
      }
      const s = (1 - d / SEP_DIST) * SEP_FORCE; // 가까울수록 조금 더
      a._fx -= (dx / d) * s; a._fy -= (dy / d) * s;
      b._fx += (dx / d) * s; b._fy += (dy / d) * s;
    }
  }
  for (const c of chars) {
    if (c._fx || c._fy) {
      // 막힌 곳 안으로는 밀리지 않게, 가로와 세로를 따로 확인
      const nx = c.sepX + c._fx * dt;
      if (canStand(c.x + nx, dispY(c))) c.sepX = nx;
      const ny = c.sepY + c._fy * dt;
      if (canStand(dispX(c), c.y + ny)) c.sepY = ny;
    } else {
      // 겹침이 풀리면 제자리로 스르륵 돌아온다
      const k = Math.min(1, dt * 3);
      c.sepX -= c.sepX * k;
      c.sepY -= c.sepY * k;
    }
    // 너무 멀리 밀리지 않게
    const m = Math.hypot(c.sepX, c.sepY);
    if (m > SEP_MAX) { c.sepX *= SEP_MAX / m; c.sepY *= SEP_MAX / m; }
    // 걷다가 밀린 자리가 막힌 곳이 되면 줄여서 빠져나온다
    for (let t = 0; t < 3 && !canStand(dispX(c), dispY(c)); t++) { c.sepX *= 0.4; c.sepY *= 0.4; }
    if (!canStand(dispX(c), dispY(c))) { c.sepX = 0; c.sepY = 0; }
  }
  // 낚시 방석을 같이 쓰는 사람들은 살짝 비켜 앉은 것처럼 보인다 (보이는 위치만)
  for (const b of (GAL.on ? [] : BENCHES)) {
    if (!b.fishing && !b.macaron) continue;
    const seat = b.seats[0];
    const group = chars.filter((c) => Math.abs(c.x - seat.x) < 7 && Math.abs(c.y - seat.y) < 7);
    if (group.length < 2) continue;
    group.sort((a, b2) => String(a.id || a.name).localeCompare(String(b2.id || b2.name)));
    group.forEach((c, i) => { c.sepX = (i - (group.length - 1) / 2) * 15; c.sepY = 0; });
  }
}

function updateFriends(now, dt) {
  for (const fr of friends) {
    // 서버에서 받은 친구: 받은 위치까지 부드럽게 걸어간다 (순간이동 금지)
    if (fr.remote) {
      if (fr.boat) { // 배를 탄 친구: 바다 위를 곧장 따라간다 (길 찾기 없이)
        const bx = (fr.tx ?? fr.x) - fr.x, by = (fr.ty ?? fr.y) - fr.y, bd = Math.hypot(bx, by);
        if (bd > TILE * 20) { fr.x = fr.tx; fr.y = fr.ty; }
        else if (bd > 1) { const st = Math.min(bd, Math.max(BOAT_SPEED, bd / 1.6) * dt); fr.x += bx / bd * st; fr.y += by / bd * st; if (Math.abs(bx) > 1) fr.dir = bx > 0 ? "right" : "left"; }
        fr.moving = false; fr._gKey = null;
        continue;
      }
      if (friendPathStep(fr, dt)) continue; // 벽·액자·바다·건물을 가로지르지 않고 길을 따라 돌아간다 (마을·미술관 모두)
      const dx = (fr.tx ?? fr.x) - fr.x, dy = (fr.ty ?? fr.y) - fr.y;
      const dist = Math.hypot(dx, dy);
      if (dist > TILE * 8) { fr.x = fr.tx; fr.y = fr.ty; fr.moving = false; continue; } // 너무 멀면 새 자리로
      if (dist > 2) {
        faceDir(fr, dx, dy);
        const step = Math.max(PLAYER_SPEED, dist / 1.2) * dt; // 늦으면 조금 빠르게 따라간다
        const s = Math.min(dist, step);
        fr.x += (dx / dist) * s;
        fr.y += (dy / dist) * s;
        fr.moving = true;
      } else {
        fr.moving = false;
        if (fr.faceTo) fr.dir = fr.faceTo; // 멈춰 있으면 친구 화면과 같은 쪽을 본다
        // (옛 서버라 방향을 모를 때) 미술관 액자 앞에 멈춘 친구는 액자 쪽(위)을 바라본다
        else if (GAL.on) { const sl = galNearSlot(fr.x, fr.y, 84); if (sl && sl.work) fr.dir = "up"; }
      }
      continue;
    }
    if (!fr.path.length && now > fr.wanderAt) {
      // 집 근처 아무 곳이나 골라 천천히 걸어간다 (움직임 보간 느낌 보여주기)
      for (let tryN = 0; tryN < 8; tryN++) {
        const c = fr.homeC + Math.floor(Math.random() * 11) - 5;
        const r = fr.homeR + Math.floor(Math.random() * 7) - 3;
        if (!isBlocked(c, r)) {
          fr.path = findPath(Math.floor(fr.x / TILE), Math.floor(fr.y / TILE), c, r);
          break;
        }
      }
      fr.wanderAt = now + 2500 + Math.random() * 4000;
    }
    moveActor(fr, NPC_SPEED, dt);
  }
}

/* ============================================================
   그리기
   ============================================================ */
const cam = { x: 0, y: 0 };

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  ctx.imageSmoothingEnabled = false;
  const gc = document.getElementById("galCanvas"); // 미술관 그림판도 같은 크기로
  if (gc) { gc.width = canvas.width; gc.height = canvas.height; }
}
window.addEventListener("resize", resize);

function hash2(c, r) { return ((c * 73856093) ^ (r * 19349663)) >>> 0; }

function drawGround(now) {
  const c0 = Math.max(0, Math.floor(cam.x / TILE));
  const r0 = Math.max(0, Math.floor(cam.y / TILE));
  const c1 = Math.min(COLS - 1, Math.ceil((cam.x + canvas.width) / TILE));
  const r1 = Math.min(ROWS - 1, Math.ceil((cam.y + canvas.height) / TILE));

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const x = c * TILE - cam.x, y = r * TILE - cam.y;
      const g = ground[r][c];
      const h = hash2(c, r);

      if (g === 3) { // 바다 (살랑살랑 물결)
        ctx.fillStyle = c >= 46 ? "#58AFCE" : "#6FC3DE";
        ctx.fillRect(x, y, TILE, TILE);
        const wavePhase = (h + Math.floor(now / 520)) % 4;
        if (wavePhase === 0) {
          ctx.fillStyle = "#A8DEEE";
          ctx.fillRect(x + 6, y + 12 + (Math.floor(now / 520) % 2) * 6, 16, 3);
        } else if (wavePhase === 2) {
          ctx.fillStyle = "#8FD2E6";
          ctx.fillRect(x + 18, y + 26, 12, 3);
        }
        if (ground[r][c - 1] === 5) { // 물가 거품 (모래사장 옆)
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          const f = Math.floor(now / 700) % 2;
          ctx.fillRect(x, y + 4 + f * 4, 4, 6);
          ctx.fillRect(x, y + 22 - f * 4, 4, 6);
        } else if (ground[r][c - 1] === 6) { // 나무 선착장 옆: 하얀 거품 대신 옅은 하늘색 잔물결 (판자 아래로 물이 찰랑)
          ctx.fillStyle = "#A8DEEE";
          const f = Math.floor(now / 700) % 2;
          ctx.fillRect(x + 2 + f * 2, y + 9, 8, 2);
          ctx.fillRect(x + 4 - f * 2, y + 27, 6, 2);
        }
      } else if (g === 5) { // 설탕 가루 모래사장
        ctx.fillStyle = "#F8EED6";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = (h + Math.floor(now / 900)) % 5 === 0 ? "#FFFFFF" : "#EEDFBE";
        ctx.fillRect(x + (h % 30), y + ((h >> 5) % 30), 3, 3);
        ctx.fillRect(x + ((h >> 3) % 30), y + ((h >> 8) % 30), 2, 2);
        if (ground[r][c - 1] === 0 || ground[r][c - 1] === 1) {
          ctx.fillStyle = "#E8D5A8";
          ctx.fillRect(x, y, 3, TILE);
        }
      } else if (g === 6) { // 나무 선착장
        ctx.fillStyle = "#B98A5A";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = "#9C6E42";
        ctx.fillRect(x, y + 12, TILE, 2);
        ctx.fillRect(x, y + 27, TILE, 2);
        ctx.fillStyle = "#8A5A33";
        ctx.fillRect(x, y, 2, TILE);
        ctx.fillStyle = "#6E4525";
        ctx.fillRect(x + 6, y + 5, 2, 2);
        ctx.fillRect(x + 30, y + 20, 2, 2);
      } else if (g === 1) { // 쿠키 조각 길
        ctx.fillStyle = (c + r) % 2 === 0 ? "#D9A866" : "#D2A05E";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = "#8A5A33"; // 초코칩
        ctx.fillRect(x + 8 + (h % 14), y + 7 + ((h >> 4) % 14), 4, 4);
        ctx.fillRect(x + 22 - (h % 9), y + 24 + ((h >> 6) % 6), 3, 3);
        ctx.fillStyle = "#B8864C";
        if (ground[r - 1]?.[c] === 0) ctx.fillRect(x, y, TILE, 3);
        if (ground[r + 1]?.[c] === 0) ctx.fillRect(x, y + TILE - 3, TILE, 3);
        if (ground[r][c - 1] === 0) ctx.fillRect(x, y, 3, TILE);
        if (ground[r][c + 1] === 0) ctx.fillRect(x + TILE - 3, y, 3, TILE);
      } else if (g === 2) { // 와플 광장
        ctx.fillStyle = "#EFCB92";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = "#D2A15C";
        ctx.fillRect(x, y, TILE, 3);
        ctx.fillRect(x, y, 3, TILE);
        ctx.fillRect(x + 19, y + 3, 2, TILE - 3);
        ctx.fillRect(x + 3, y + 19, TILE - 3, 2);
        ctx.fillStyle = "#F7DEB0";
        ctx.fillRect(x + 5, y + 5, 5, 5);
      } else { // 연한 식빵 들판 (캐릭터가 또렷하게 보이게 연하게)
        ctx.fillStyle = (c + r) % 2 === 0 ? "#F3E2C0" : "#EDDBB2";
        ctx.fillRect(x, y, TILE, TILE);
        if (h % 19 === 0) { // 빵가루 (드문드문)
          ctx.fillStyle = "#E0C898";
          const gx = x + 6 + (h % 20), gy = y + 6 + ((h >> 4) % 20);
          ctx.fillRect(gx, gy, 3, 3);
          ctx.fillRect(gx + 6, gy + 3, 2, 2);
        }
        const snowTile = XMAS ? xmasSnowTile(c, r) : null;
        if (snowTile) { // 눈이 소복이 쌓인 들판 (구불구불한 눈밭, 아래쪽에 눈 두께와 그림자)
          ctx.drawImage(snowTile, x, y);
        } else if (XMAS && h % 9 === 0) { // 슈가파우더 눈 더미 (들판에만, 길은 안 덮는다)
          ctx.fillStyle = "rgba(255,255,255,0.95)";
          const sx2 = x + 2 + (h % 14), sy2 = y + 6 + ((h >> 5) % 16);
          ctx.fillRect(sx2, sy2, 18, 7);
          ctx.fillRect(sx2 + 4, sy2 - 3, 10, 3);
          ctx.fillRect(sx2 + 13, sy2 + 7, 8, 3);
          ctx.fillStyle = "rgba(214,228,240,0.85)"; // 아래쪽 옅은 그늘
          ctx.fillRect(sx2 + 2, sy2 + 7, 11, 2);
        }
        if (h % 53 === 0 && !blocked[r][c]) { // 사탕 꽃 (아주 가끔)
          const fc = ["#F77C9A", "#FFD66B", "#FFFFFF", "#C9A7E6"][h % 4];
          const fx = x + 8 + (h % 16), fy = y + 8 + ((h >> 3) % 16);
          ctx.fillStyle = fc;
          ctx.fillRect(fx - 3, fy, 3, 3); ctx.fillRect(fx + 3, fy, 3, 3);
          ctx.fillRect(fx, fy - 3, 3, 3); ctx.fillRect(fx, fy + 3, 3, 3);
          ctx.fillStyle = "#F6C244";
          ctx.fillRect(fx, fy, 3, 3);
        }
      }
    }
  }
}

/* ---------- 마을 게시판 그림 (코르크판 + 종이) ---------- */
let boardSpriteCv = null;
function boardSprite() {
  if (boardSpriteCv) return boardSpriteCv;
  const cv = document.createElement("canvas");
  cv.width = 24; cv.height = 32;
  const x = cv.getContext("2d");
  const box = (c, r, w, h, col) => { x.fillStyle = col; x.fillRect(c, r, w, h); };
  // 기둥 2개
  box(3, 15, 3, 16, "#8A5A33"); box(18, 15, 3, 16, "#8A5A33");
  box(3, 15, 1, 16, "#6E4525"); box(18, 15, 1, 16, "#6E4525");
  box(2, 15, 1, 16, OUTLINE); box(6, 15, 1, 16, OUTLINE);
  box(17, 15, 1, 16, OUTLINE); box(21, 15, 1, 16, OUTLINE);
  box(3, 30, 3, 1, OUTLINE); box(18, 30, 3, 1, OUTLINE);
  // 나무 틀 + 코르크판
  box(1, 2, 22, 16, "#A96A4D");
  box(1, 2, 22, 1, "#C27E5C");
  box(3, 4, 18, 12, "#D9B380");
  box(0, 1, 24, 1, OUTLINE); box(0, 18, 24, 1, OUTLINE);
  box(0, 2, 1, 16, OUTLINE); box(23, 2, 1, 16, OUTLINE);
  // 붙어 있는 종이들 + 압정
  box(5, 6, 5, 6, "#FFFFFF"); box(11, 5, 5, 5, "#FFD9E3"); box(15, 9, 4, 5, "#FFF3C2");
  box(7, 6, 1, 1, "#E8453C"); box(13, 5, 1, 1, "#4B7FD6"); box(16, 9, 1, 1, "#58B368");
  box(6, 8, 3, 1, "#C9B07E"); box(6, 10, 3, 1, "#C9B07E"); box(12, 7, 3, 1, "#C9B07E");
  boardSpriteCv = cv;
  return cv;
}

function drawBoard(f, x, y) {
  // 그림자
  ctx.fillStyle = "rgba(60,40,20,0.18)";
  ctx.beginPath();
  ctx.ellipse(x + 48, y + 124, 44, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!f.open) ctx.globalAlpha = 0.8;
  ctx.drawImage(boardSprite(), x, y, 96, 128);
  ctx.globalAlpha = 1;
  // 이름 팻말
  ctx.fillStyle = "#FFF9EC";
  ctx.fillRect(x + 14, y + 10, 68, 18);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 14, y + 10, 68, 18);
  ctx.font = "bold 12px 'Malgun Gothic', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = facShownOpen(f) ? "#5B3A1E" : "#8C8475";
  ctx.fillText(f.name, x + 48, y + 20);
  if (!f.open) {
    ctx.fillStyle = "#5B3A1E";
    ctx.beginPath();
    ctx.roundRect(x + 10, y + 56, 76, 26, 8);
    ctx.fill();
    ctx.drawImage(uiIcon("cone"), x + 15, y + 60, 18, 18);
    ctx.fillStyle = "#FFF4E0";
    ctx.font = "bold 13px 'Malgun Gothic', sans-serif";
    ctx.fillText("준비 중", x + 56, y + 70);
  }
}

function drawBuilding(f) {
  const R = f.rect;
  const x = R.x - cam.x, y = R.y - cam.y;
  if (f.board) { drawBoard(f, x, y); return; }
  // 그림자
  ctx.fillStyle = "rgba(60,40,20,0.18)";
  ctx.beginPath();
  ctx.ellipse(x + R.w / 2, y + R.h - 4, R.w / 2 - 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.drawImage(buildingSprite(f), x, y, R.w, R.h);

  // 간판 글씨 (또렷하게 화면 해상도로, 길면 글씨를 줄인다)
  const signText = f.name;
  ctx.font = "bold 17px 'Malgun Gothic', sans-serif";
  if (ctx.measureText(signText).width > 150) ctx.font = "bold 13px 'Malgun Gothic', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = facShownOpen(f) ? "#5B3A1E" : "#8C8475";
  ctx.fillText(signText, x + R.w / 2, y + 24 * 4 + 2);

  if (XMAS) drawXmasOnBuilding(f, x, y, FACILITIES.indexOf(f), performance.now()); // 크리스마스 겉 꾸미기
}

// 가게 앞에 세워 둔 나무 팻말 (공사 중 · 준비 중)
function drawStandSign(f, text) {
  const x = (f.c0 + 0.9) * TILE - cam.x;       // 문 왼쪽 앞
  const y = (f.r0 + 4) * TILE - 2 - cam.y;     // 건물 앞 바닥
  if (x < -60 || x > canvas.width + 60) return;
  ctx.fillStyle = "rgba(60,40,20,0.16)";
  ctx.beginPath(); ctx.ellipse(x, y + 2, 26, 5, 0, 0, Math.PI * 2); ctx.fill();
  // 다리 2개
  ctx.fillStyle = "#8A5A33";
  ctx.fillRect(x - 14, y - 22, 4, 22); ctx.fillRect(x + 10, y - 22, 4, 22);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.strokeRect(x - 14, y - 22, 4, 22); ctx.strokeRect(x + 10, y - 22, 4, 22);
  // 판자 + 위쪽 공사 줄무늬
  ctx.fillStyle = "#F4DCAE";
  ctx.fillRect(x - 27, y - 48, 54, 30);
  ctx.fillStyle = "#F6C244";
  ctx.fillRect(x - 27, y - 48, 54, 5);
  ctx.fillStyle = "#5B3A1E";
  for (let i = 0; i < 5; i++) ctx.fillRect(x - 27 + 6 + i * 11, y - 48, 5, 5);
  ctx.strokeStyle = OUTLINE;
  ctx.strokeRect(x - 27, y - 48, 54, 30);
  // 글자
  ctx.fillStyle = "#5B3A1E";
  ctx.font = "bold 15px 'Malgun Gothic', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y - 29);
  // 옆의 고깔
  ctx.drawImage(uiIcon("cone"), x + 20, y - 15, 16, 16);
}

// 나무·덤불·밀 이삭 그리기 (열매 나무만, 쉬는 시간에만 열매가 보인다)
function drawPlantAt(c, r, kind, fruit) {
  const x = c * TILE + TILE / 2 - cam.x;
  const y = (r + 1) * TILE - cam.y;
  const nowMs = performance.now();
  const sh = shakeUntil[c + "," + r];
  const off = sh && nowMs < sh ? Math.sin(nowMs / 30) * 3 : 0;
  const showFruit = fruit && VILLAGE_CFG.gatherOpen;
  const h = hash2(c, r);

  if (kind === "B") { // 딸기 덤불
    ctx.fillStyle = "rgba(60,40,20,0.16)";
    ctx.beginPath(); ctx.ellipse(x, y - 3, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(plantSprite("B"), x - 30 + off, y - 38, 60, 42);
    if (XMAS) { // 슈가파우더 눈 모자
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillRect(x - 16 + off, y - 36, 14, 4); ctx.fillRect(x + 2 + off, y - 39, 13, 4);
    }
    if (showFruit) { // 흔들 수 있는 덤불: 빨간 딸기 알갱이 하나 (너무 많아 보이지 않게)
      for (const [dx, dy] of [[-3, -30]]) {
        const fx = x + dx + ((h >> (dx & 7)) % 4) + off, fy = y + dy;
        ctx.fillStyle = OUTLINE; ctx.fillRect(fx - 1, fy - 1, 8, 8);
        ctx.fillStyle = "#E8453C"; ctx.fillRect(fx, fy, 6, 6);
        ctx.fillStyle = "#FFB3A7"; ctx.fillRect(fx + 1, fy + 1, 2, 2); // 반짝
      }
    }
  } else if (kind === "W") { // 밀 이삭 (살랑살랑 흔들림)
    const sway = Math.sin(nowMs / 600 + c * 1.3) * 1.5 + off;
    ctx.fillStyle = "rgba(60,40,20,0.12)";
    ctx.beginPath(); ctx.ellipse(x, y - 3, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(plantSprite("W", showFruit), x - 24 + sway, y - 52, 48, 54);
    if (showFruit) { // 잘 익은 반짝임
      ctx.fillStyle = "#FFF4C2";
      ctx.fillRect(x - 10 + sway + ((h >> 2) % 16), y - 48 + (h % 10), 3, 3);
    }
  } else { // P: 프레첼 나무
    ctx.fillStyle = "rgba(60,40,20,0.18)";
    ctx.beginPath(); ctx.ellipse(x, y - 4, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(plantSprite("P"), x - 33 + off, y - 88, 66, 88);
    if (XMAS) { // 슈가파우더 눈 모자
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillRect(x - 17 + off, y - 80, 12, 4); ctx.fillRect(x - 3 + off, y - 86, 14, 4); ctx.fillRect(x + 9 + off, y - 75, 10, 4);
    }
    if (showFruit) {
      const fruitCols = ["#E8453C", "#F6D44C", "#FFB3A7"];
      for (let i = 0; i < 3; i++) {
        const fx = x - 24 + ((h >> (i * 4)) % 38) + off;
        const fy = y - 82 + ((h >> (i * 3 + 2)) % 24);
        ctx.fillStyle = OUTLINE; ctx.fillRect(fx - 1, fy - 1, 8, 8);
        ctx.fillStyle = fruitCols[(h + i) % 3]; ctx.fillRect(fx, fy, 6, 6);
      }
    }
  }
}

// 바게트 벤치 (앉은 캐릭터 뒤에 그려져서 다리를 가려 준다)
function drawBenchAt(b) {
  const x = (b.c + b.w / 2) * TILE - cam.x;
  const y = (b.r + 1) * TILE - cam.y;
  if (b.macaron) return; // 마카롱은 돌 그림을 그대로 쓴다
  if (b.fishing) { // 낚시 자리: 딸기 방석 + 노란 깃발
    ctx.drawImage(fishSpotSprite(), x - 32, y - 40, 56, 40);
    return;
  }
  ctx.fillStyle = "rgba(60,40,20,0.16)";
  if (b.long) {
    ctx.beginPath(); ctx.ellipse(x, y - 3, (b.w * TILE) / 2 + 4, 7, 0, 0, Math.PI * 2); ctx.fill();
    const sp = longBenchSprite(b.w);
    ctx.drawImage(sp, x - sp.width * 1.5, y - 36, sp.width * 3, 36);
  } else {
    ctx.beginPath(); ctx.ellipse(x, y - 3, 34, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(benchSprite(), x - 39, y - 36, 78, 36);
  }
}

// 모두 모이는 긴 식탁 (위·아래 긴 의자 사이의 큰 테이블)
function drawLongTable() {
  const x = LONG_TABLE.c0 * TILE - cam.x, y = LONG_TABLE.r0 * TILE - cam.y;
  const w = LONG_TABLE.w * TILE;
  if (x + w < -60 || x > canvas.width + 60) return;
  // 그림자
  ctx.fillStyle = "rgba(60,40,20,0.16)";
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + 34, w / 2 + 8, 9, 0, 0, Math.PI * 2); ctx.fill();
  // 나무 다리
  ctx.fillStyle = "#8A5A33";
  ctx.fillRect(x + 12, y + 16, 10, 18); ctx.fillRect(x + w - 22, y + 16, 10, 18);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.strokeRect(x + 12, y + 16, 10, 18); ctx.strokeRect(x + w - 22, y + 16, 10, 18);
  // 나무 상판 + 크림색 식탁보
  ctx.fillStyle = "#C98A6B";
  ctx.fillRect(x - 8, y - 10, w + 16, 30);
  ctx.fillStyle = "#FFF6E6";
  ctx.fillRect(x - 4, y - 10, w + 8, 22);
  ctx.fillStyle = "#F3E2C2";
  ctx.fillRect(x - 4, y + 7, w + 8, 5);
  ctx.strokeStyle = OUTLINE;
  ctx.strokeRect(x - 8, y - 10, w + 16, 30);
  // 접시들
  for (let i = 0; i < LONG_TABLE.w; i++) {
    const px = x + i * TILE + TILE / 2;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath(); ctx.ellipse(px, y + 1, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#D9C9A8"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(px, y + 1, 10, 5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // 다 채운 뒤 30분 동안: 깃발 줄·풍선, 접시마다 빵 (음악·춤·색종이는 10분)
  if (decorOn(Date.now())) { drawPartyDecor(x, y, w); drawPartyPlates(x, y); } // 깃발·풍선·빵은 30분
  // 가운데 컵 (우리 반 바구니를 다 채우면 컵 대신 큰 식빵)
  if (basketState && basketState.done) {
    ctx.drawImage(loafSprite(), x + w / 2 - 39, y - 50, 78, 66); // 3배 크기 도트
  } else {
    ctx.drawImage(uiIcon("cup"), x + w / 2 - 8, y - 9, 16, 16);
  }
}

// 낚싯대: 손에서 앞(아래쪽 바다)으로 뻗고, 줄 끝의 찌가 물 위에서 흔들린다.
// 물고기가 물면(bite) 찌가 크게 흔들리고 물결이 퍼진다.
// jerk(0~1): 당기기를 눌렀을 때 뒤로 휙 젖힌 정도. -1이면 보통 낚시 중
// friend: 친구 낚싯대 (가짜 입질·입질 없이 찌만 천천히. 동작 줄이기면 찌가 가만히 있다)
function drawRod(x, y, now, bite, jerk, friend) {
  const hx = x + 10, hy = y - 10;         // 손
  const j = Math.max(0, jerk === undefined ? -1 : jerk);
  // 낚싯대 끝: 앞쪽 바다 위 → 뒤로 젖히면 머리 위 뒤쪽
  const tx = x + 36 + (-4 - 36) * j, ty = y + 12 + (-58 - 12) * j;
  // 가짜 입질: 0.35초 동안 찌가 작게 한 번 "톡" 잠겼다 올라온다 (진짜 입질처럼 계속 흔들리지 않는다)
  const fk = !friend && !bite && me.fishing && me.fishing.fakeAt ? (now - me.fishing.fakeAt) / 350 : -1;
  const nibble = fk >= 0 && fk < 1 ? Math.sin(Math.PI * fk) * 3 : 0;
  const bob = friend ? (REDUCED ? 0 : Math.sin((now + friend) / 260) * 1.5)
    : bite ? 6 + Math.sin(now / 70) * 1.5 : Math.sin(now / 260) * 1.5 + nibble; // 물면 찌가 물속으로 쏙 잠긴다
  const bx = tx + 2 + (bite ? Math.sin(now / 90) * 2 : 0), by = y + 38 + bob; // 찌 (바다 칸 위)
  if (!friend) myFloatPos = { x: bx, y: by }; // 물결 맞추기가 이 자리에 그려진다
  // 젖힐 때는 줄에 끌려 낚싯대가 앞쪽으로 살짝 휜다
  const mx = (hx + tx) / 2 + 9 * j, my = (hy + ty) / 2 + 7 * j;
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
  ctx.strokeStyle = "#B8864C"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
  if (jerk !== undefined && jerk >= 0) { // 낚아채는 중: 줄은 날아오는 것 쪽으로, 찌는 없다
    const p = catchObjScreen(now);
    if (p) {
      ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    return;
  }
  ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 1.5; // 낚싯줄
  ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(bx, by - 4); ctx.stroke();
  if (bite) { // 물결
    const k = (now % 700) / 700;
    ctx.strokeStyle = `rgba(255,255,255,${0.9 - k * 0.8})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(bx, by + 4, 8 + k * 12, 3 + k * 4, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (fk >= 0 && fk < 1.6) { // 가짜 입질: 작은 물결 한 번만
    const k = fk / 1.6;
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(bx, by + 4, 5 + k * 6, 2 + k * 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (bite) { // 쏙 잠긴 찌: 분홍 끝만 물 위로 살짝 + 튀는 물방울
    ctx.fillStyle = OUTLINE; ctx.fillRect(bx - 4, by - 7, 9, 5);
    ctx.fillStyle = "#F77C9A"; ctx.fillRect(bx - 3, by - 6, 7, 3);
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(bx - 7, by - 2, 15, 2); // 물 표면
    const d = (now % 700) / 700;
    if (d < 0.5) { const up = Math.sin(d * 2 * Math.PI / 2) * 8; ctx.fillStyle = "#FFFFFF"; ctx.fillRect(bx - 8, by - 4 - up, 2, 2); ctx.fillRect(bx + 7, by - 5 - up * 0.8, 2, 2); }
  } else {
    ctx.fillStyle = OUTLINE; ctx.fillRect(bx - 4, by - 5, 9, 11);      // 찌 (위 분홍, 아래 흰색)
    ctx.fillStyle = "#F77C9A"; ctx.fillRect(bx - 3, by - 4, 7, 4);
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(bx - 3, by, 7, 5);
  }
}

// 친구가 낚은 것: "i:재료id:..." / "f:물고기id:..." → 그림 (모르는 것이면 null)
function caughtSprite(s) {
  const [k, id] = String(s).split(":");
  if (k === "i" && ITEMS.some((v) => v.id === id)) return itemSprite(id);
  if (k === "f" && FISH.some((v) => v.id === id)) return fishSprite(id);
  return null;
}
// 친구 머리 위(이름표 위)에 낚은 것 그림을 2초 동안. 알림·글자·소리 없이 조용히.
// 동작 줄이기면 떠오르거나 흐려지지 않고 그대로 있다가 사라진다
const FRIEND_CATCH_MS = 2000;
function drawFriendCatches(now) {
  for (const fr of friends) {
    if (!fr.catchShow) continue;
    const t = now - fr.catchShow.t0;
    if (t > FRIEND_CATCH_MS) { fr.catchShow = null; continue; }
    const k = t / FRIEND_CATCH_MS;
    const x = dispX(fr) - cam.x;
    const top = fr._lbl ? fr._lbl.ly - 13 : dispY(fr) - cam.y - CHAR_SIZE - 17; // 이름표 윗변
    const y = top - 24 - (REDUCED ? 0 : Math.min(1, k * 4) * 6);               // 처음에 살짝 떠오른다
    ctx.save();
    if (!REDUCED && k > 0.8) ctx.globalAlpha = (1 - k) / 0.2;                  // 마지막에 흐려진다
    ctx.fillStyle = "#FFFFFF"; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x - 20, y - 20, 40, 40, 10); ctx.fill(); ctx.stroke();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fr.catchShow.sprite, x - 16, y - 16, 32, 32);
    ctx.restore();
  }
}

// 물고기가 물었을 때 머리 위 "!" (이름표 위)
function drawBiteMark(now) {
  if (!me.fishing || me.fishing.phase !== "bite" || !me.sitting || !me.sitting.bench.fishing) return;
  const x = dispX(me) - cam.x;
  // 미션 화살표(이름표 바로 위)와 겹치지 않게 그보다 위에
  const y = (me._lbl ? me._lbl.ly : dispY(me) - cam.y - CHAR_SIZE - 4) - (missionTarget ? 58 : 38) + Math.sin(now / 150) * 3;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.font = "bold 24px 'Malgun Gothic', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#E8453C";
  ctx.fillText("!", x, y + 1);
}

// 마카롱·도넛 돌
function drawRockAt(k, idx) {
  const x = k.c * TILE + TILE / 2 - cam.x;
  const y = (k.r + 1) * TILE - cam.y;
  ctx.fillStyle = "rgba(60,40,20,0.16)";
  ctx.beginPath(); ctx.ellipse(x, y - 3, 30, 7, 0, 0, Math.PI * 2); ctx.fill();
  if (k.kind === "macaron") ctx.drawImage(rockSprite("macaron", idx), x - 33, y - 46, 66, 45);
  else ctx.drawImage(rockSprite("donut", idx), x - 30, y - 48, 60, 48);
}

// 모래사장의 조개·불가사리 (바닥 꾸밈)
function drawShells() {
  for (const s of SHELLS) {
    const x = s.c * TILE + TILE / 2 - cam.x;
    const y = s.r * TILE + TILE / 2 - cam.y;
    if (x < -20 || x > canvas.width + 20 || y < -20 || y > canvas.height + 20) continue;
    if (s.k === "shell") {
      ctx.fillStyle = "#F3D9A4";
      ctx.beginPath(); ctx.ellipse(x, y, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#C9A05F"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 4, y - 3); ctx.lineTo(x - 2, y + 4); ctx.moveTo(x + 1, y - 4); ctx.lineTo(x + 2, y + 4); ctx.stroke();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, y, 8, 6, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = "#F7A05C";
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 3.4, 3.4, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = "#FBC27E";
      ctx.beginPath(); ctx.ellipse(x, y, 4, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// 하늘의 생크림 구름 (아주 천천히 흘러간다)
function drawSkyClouds(now) {
  ctx.save();
  ctx.globalAlpha = 0.92;
  for (let i = 0; i < 2; i++) {
    const w = i === 0 ? 150 : 110;
    const span = WORLD_W + 400;
    const wx = ((now * (0.010 + i * 0.004) + i * 900) % span) - 200;
    const x = wx - cam.x, y = (i === 0 ? 64 : 120) - cam.y;
    if (x < -200 || x > canvas.width + 200 || y < -80 || y > canvas.height + 80) continue;
    ctx.fillStyle = "#FFF3DC";
    ctx.beginPath(); ctx.ellipse(x, y + 6, w / 2, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w / 5, y - 10, w / 4, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w / 6, y - 8, w / 5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 땅의 반짝이는 재료 자리
function drawGroundSpots(now) {
  for (const s of groundSpots) {
    const x = s.c * TILE + TILE / 2 - cam.x;
    const y = s.r * TILE + TILE / 2 - cam.y;
    if (x < -30 || x > canvas.width + 30 || y < -30 || y > canvas.height + 30) continue;
    const tw = 0.6 + Math.sin(now / 300 + s.seed) * 0.4;
    ctx.save();
    ctx.globalAlpha = 0.55 + tw * 0.45;
    const sz = 18 + tw * 6;
    ctx.drawImage(uiIcon("spark"), x - sz / 2, y - sz / 2, sz, sz);
    ctx.restore();
  }
}

// 떨어지는 열매 (통통 튀고 나서 가방으로)
function updateDrawDrops(now, dt) {
  for (let i = dropAnims.length - 1; i >= 0; i--) {
    const d = dropAnims[i];
    if (now < d.startAt) continue;
    if (!d.settleAt) {
      d.vy += 900 * dt;
      d.y += d.vy * dt;
      if (d.y >= d.groundY) {
        d.y = d.groundY;
        if (!d.bounced) { d.bounced = true; d.vy = -Math.abs(d.vy) * 0.45; }
        else { d.settleAt = now; }
      }
    } else if (now - d.settleAt > 260) {
      dropAnims.splice(i, 1);
      collectCore(d.pick, d.isNew);
      continue;
    }
    ctx.drawImage(itemSprite(d.pick.id), d.x - cam.x - 13, d.y - cam.y - 26, 26, 26);
  }
}

/* ---------- 반짝이 효과와 떠오르는 재료 ---------- */
const particles = [];
function spawnSparkle(sx, sy, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 90;
    particles.push({
      x: sx, y: sy,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      life: 0.7 + Math.random() * 0.4,
      color: ["#FFD66B", "#F77C9A", "#9FDCC2", "#FFFFFF"][i % 4],
    });
  }
}
// 눈사람 눈송이: 하얀·하늘색 작은 눈 결정이 둥글게 퍼졌다가 사라진다 (동작 줄이기면 제자리에서 잠깐 보였다 사라진다)
function snowmanSparkle(sm, sx, sy) {
  const now = performance.now();
  if (sm.sparkAt && now - sm.sparkAt < 700) return; // 연달아 눌러도 한꺼번에 너무 많이 나오지 않게
  sm.sparkAt = now;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, sp = 75 + Math.random() * 60;
    particles.push({
      x: sx + (REDUCED ? Math.cos(a) * 34 : 0), y: sy + (REDUCED ? Math.sin(a) * 26 : 0),
      vx: REDUCED ? 0 : Math.cos(a) * sp, vy: REDUCED ? 0 : Math.sin(a) * sp - 25,
      life: 0.9 + Math.random() * 0.4, flake: true, still: REDUCED,
      color: ["#FFFFFF", "#DFF3FF", "#BFE3F2"][i % 3],
    });
  }
}

function updateDrawParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    if (p.flake) { // 눈송이: 작은 열십자 결정 + 진한 테두리 (밝은 땅에서도 보이게). 천천히 내려앉는다
      if (!p.still) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy = p.vy * 0.96 + 30 * dt; }
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = "#7FA9C4";
      ctx.fillRect(p.x - 4, p.y - 2, 8, 4); ctx.fillRect(p.x - 2, p.y - 4, 4, 8);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 3, p.y - 1, 6, 2); ctx.fillRect(p.x - 1, p.y - 3, 2, 6);
      ctx.globalAlpha = 1;
      continue;
    }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
}
function drawFloatItem() {
  if (!floatItem) return;
  const t = (performance.now() - floatItem.t0) / 1000;
  if (t > 1.1) { floatItem = null; return; }
  ctx.globalAlpha = Math.max(0, Math.min(1, 1.4 - t));
  ctx.drawImage(itemSprite(floatItem.id), dispX(me) - cam.x - 20, dispY(me) - cam.y - CHAR_SIZE - 46 - t * 30, 40, 40);
  ctx.globalAlpha = 1;
}

/* ---------- 미션 담당 "!" 표시와 길잡이 화살표 ---------- */
function drawNpcMark(now) {
  const npc = NPCS[0];
  if (!chiefShown()) return;
  if (Math.hypot(me.x - npc.x, me.y - npc.y) > TILE * 4) return;
  const x = npc.x - cam.x;
  const y = (npc._lbl ? npc._lbl.ly : npc.y - cam.y - CHAR_SIZE - 4) - 26 + Math.sin(now / 180) * 3;
  ctx.fillStyle = "#F6C244";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#5B3A1E";
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", x, y + 1);
}

function drawMissionArrow(now) {
  if (!missionTarget) return;
  const x = dispX(me) - cam.x;
  const topY = (me._lbl ? me._lbl.ly : dispY(me) - cam.y - CHAR_SIZE - 4) - 26 + Math.sin(now / 200) * 3;
  const ang = Math.atan2(missionTarget.doorY - me.y, missionTarget.doorX - me.x);
  ctx.save();
  ctx.translate(x, topY);
  ctx.rotate(ang);
  ctx.fillStyle = "#F6C244";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13, 0); ctx.lineTo(-8, -9); ctx.lineTo(-3, 0); ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// 벤치에 앉아 있나 (나는 상태값으로, 친구는 앉는 자리와 겹치면 앉은 것으로 본다)
// 앉아 있으면 그 벤치를 돌려준다 (뒷모습으로 앉는 의자인지 알 수 있게)
const BOAT_SEAT = { boat: true };
const BOAT_SEAT_UP = { boat: true, sitUp: true }; // 배가 위로 갈 때는 뒷모습
function seatedInfo(ch) {
  if (ch.musSeat) return ch.musSeat; // 음악당 NPC 관객
  if (ch === me ? me.boat : ch.boat) return ch._boatV === "up" ? BOAT_SEAT_UP : BOAT_SEAT; // 배에 앉아 있다
  if (ch === me) return me.sitting ? me.sitting.bench : null;
  if (!ch.remote) return null; // 사무소 캐릭터·가짜 친구는 앉지 않는다
  const benches = !GAL.on ? BENCHES : GAL.kind === "music" ? MUS_BENCHES : null; // 전시관에서는 친구가 앉지 않는다. 음악당은 객석 의자
  if (!benches) return null;
  for (const b of benches) {
    for (const s of b.seats) {
      if (Math.hypot(ch.x - s.x, ch.y - s.y) < 7) return b;
    }
  }
  return null;
}

/* ---------- 파티 춤 ----------
   - 바구니를 다 채운 순간: 8초 동안 나와 친구들 모두
   - 파티 10분 동안: 식탁 가까이(음악이 크게 들리는 곳)에 있는 캐릭터만
   - 박자는 파티 음악과 같은 벽시계(120BPM)라 모든 학생 화면에서 같이 춘다
   - 서 있으면 박자마다 통통 + 왼쪽 2박 → 오른쪽 1박 → 앞을 보고 크게 1박, 앉아 있으면 들썩들썩
   - 걷는 중·낚시 중에는 추지 않는다. 동작 줄이기면 움직이지 않고 머리 위에 ♪만 */
const DANCE_BEAT_MS = 2 * PBGM_EIGHTH_MS; // 500ms = 한 박자
const DANCE_NEAR_PX = 160;
const DANCE_ALL_MS = 8000;
let danceAllUntil = 0;
function danceInfo(ch, sitting) {
  if (GAL.on) return null; // 미술관 안에서는 춤추지 않는다
  if (ch !== me && !friends.includes(ch) && !(ch === NPCS[0] && NPCS[0].hosting && hostDancingNow(Date.now()))) return null; // 촌장은 파티 진행 중 잠깐씩만
  if (ch.moving && !sitting) return null;
  if (sitting && sitting.fishing) return null;
  const nowMs = Date.now();
  if (nowMs >= danceAllUntil && !(partyOn(nowMs) && tableDistPx(ch.x, ch.y) <= DANCE_NEAR_PX)) return null;
  if (REDUCED) return { lift: 0, dir: null, note: true };
  const beat = Math.floor(nowMs / DANCE_BEAT_MS), ph = (nowMs % DANCE_BEAT_MS) / DANCE_BEAT_MS;
  if (sitting) return { lift: Math.sin(ph * Math.PI) * 3, dir: null };
  const k = beat % 4;
  return { lift: Math.sin(ph * Math.PI) * (k === 3 ? 10 : 5), dir: k < 2 ? "left" : k === 2 ? "right" : "down" };
}
// 동작 줄이기일 때 춤 대신 머리 위 ♪ (이름표 위, 움직이지 않음)
function drawDanceNotes() {
  for (const ch of [me, ...friends]) {
    if (!ch._dance || !ch._dance.note) continue;
    const x = dispX(ch) - cam.x;
    const top = ch._lbl ? ch._lbl.ly - 13 : dispY(ch) - cam.y - CHAR_SIZE - 17;
    ctx.font = "bold 22px 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 4; ctx.strokeStyle = "#FFFFFF"; ctx.strokeText("♪", x, top - 16);
    ctx.fillStyle = "#D9608A"; ctx.fillText("♪", x, top - 16);
  }
}

function drawCharacter(ch, isMe, now) {
  if (ch.blinkSeed === undefined) ch.blinkSeed = Math.floor(Math.random() * 4000);
  const sitting = seatedInfo(ch);
  const moving = ch.moving && !sitting;
  const dance = danceInfo(ch, sitting);
  ch._dance = dance;

  // 걷기 들썩임 / 가만히 있을 때 숨쉬기 / 재료 얻었을 때 폴짝
  const walkBob = moving ? Math.sin(now / 110) * 1.6 : 0;
  const breath = !moving ? Math.sin((now + ch.blinkSeed) / 850) * 0.9 : 0;
  let hop = 0;
  if (ch.hopUntil && now < ch.hopUntil) {
    const t = 1 - (ch.hopUntil - now) / 300;
    hop = Math.sin(t * Math.PI) * 10;
  }
  if (ch.hopZ) hop += ch.hopZ; // 배에 타고 내릴 때 폴짝
  if (ch === me) hop += jumpZ(now); // [점프] (그림자는 바닥에 남는다)

  const x = dispX(ch) - cam.x;
  // 앉으면 엉덩이가 의자 면에 닿게 가라앉힌다 (다리가 의자 앞면에 늘어진다)
  // 앉으면 몸을 웅크려 낮게. 마카롱 위에 앉으면 마카롱 높이만큼 올려 그린다
  const y = dispY(ch) - cam.y + walkBob + breath - hop - (dance ? dance.lift : 0) + (sitting ? (sitting.macaron ? 13 - MACARON_LIFT : 13) : 0);
  const S = CHAR_SIZE;
  const clothes = ch.clothes || COLORS[ch.colorIdx].hex;

  // 그림자 (발 밑에만, 앉아 있을 때는 의자 위라 그리지 않는다)
  if (!sitting) {
    ctx.fillStyle = "rgba(60,40,20,0.22)";
    ctx.beginPath();
    ctx.ellipse(dispX(ch) - cam.x, dispY(ch) - cam.y + 8, S * 0.26, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const boatY = dispY(ch) - cam.y + 16; // 배를 조금 낮게: 사람의 어깨·몸이 보이고 발은 배 안에 가려진다
  const boatV = sitting && sitting.boat ? boatHeading(ch) : (ch._bpx = undefined, ch._boatV = null, ch._nearDock = false); // 위아래로 가면 앞·뒤 모습
  // 뱃머리는 가는 쪽. 선착장에 세로로 들어오고 나갈 때는 매어 둔 배와 같은 쪽(왼쪽)을 본다 (내리는 순간 배가 홱 돌지 않게)
  const dockSide = sitting && sitting.boat && ch._nearDock && Math.abs(ch._bvx || 0) < 0.3;
  const boatFace = dockSide ? -1 : ch.dir === "left" ? -1 : 1;
  // 배 모습(왼쪽·오른쪽·앞·뒤)이 바뀔 때는 홱 바뀌지 않고 1초 동안 천천히 돈다 (동작 줄이기면 바로 바뀐다)
  let bView = null, bSx = 1, bRot = 0;
  if (sitting && sitting.boat) {
    const want = boatV || (boatFace < 0 ? "L" : "R");
    if (REDUCED) { ch._bview = want; ch._bturn = null; }
    else if (!ch._bview) { ch._bview = ch._atDock ? "L" : want; ch._bturn = null; } // 선착장에서 막 탔으면 매어 둔 배(왼쪽)에서 가는 쪽으로 천천히 돈다
    else if (want !== ch._bview && (!ch._bturn || ch._bturn.to !== want)) ch._bturn = { from: ch._bview, to: want, t0: now };
    else if (want === ch._bview) ch._bturn = null;
    bView = ch._bview;
    if (ch._bturn) { // 도는 중간 그림: 위에서 본 배가 뱃머리 방향을 따라 조금씩 돈다 (1초, 처음과 끝은 천천히) + 배 둘레로 물살이 퍼진다
      const k = (now - ch._bturn.t0) / 1000;
      if (k >= 1) { ch._bview = bView = ch._bturn.to; ch._bturn = null; }
      else {
        const e = (u) => u * u * (3 - 2 * u);
        const ANG = { down: 0, L: Math.PI / 2, up: Math.PI, R: -Math.PI / 2 }; // 뱃머리 방향 (아래쪽이 0)
        const a0 = ANG[ch._bturn.from], a1 = ANG[ch._bturn.to];
        let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2; // 가까운 쪽으로 돈다
        bRot = a0 + da * e(k) || 0.0001;                            // 0이면 돌리지 않는 것으로 보이니 아주 조금
        bView = k < 0.5 ? ch._bturn.from : ch._bturn.to;           // 사람은 가운데쯤에서 새 쪽을 본다
        const a = Math.sin(k * Math.PI);                                  // 물살: 가운데서 가장 크게
        ctx.save();
        ctx.strokeStyle = `rgba(255,255,255,${(0.7 * a).toFixed(2)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x, boatY + 8, 40 + 14 * k, 11 + 4 * k, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${(0.22 * a).toFixed(2)})`;
        ctx.beginPath(); ctx.ellipse(x, boatY + 8, 34 + 10 * k, 9 + 3 * k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  } else { ch._bview = null; ch._bturn = null; }
  const drawBoatAt = part => bRot ? (part === "back" ? drawBoatPartV(x, boatY, "back", false, false, 1, bRot) : drawBoatTurnFront(x, boatY, bRot))
    : bView === "L" || bView === "R" ? drawBoatPart(x, boatY, part, bView === "L" ? -1 : 1, true, bSx) : drawBoatPartV(x, boatY, part, bView === "up", true, bSx);
  if (bView) drawBoatAt("back"); // 배 안쪽 (사람 뒤)

  // 방향·걸음·깜빡임
  const dir = bView ? ({ L: "left", R: "right", up: "up", down: "down" })[bView] // 배: 지금 보이는 배 모습 쪽을 본다
    : sitting ? (sitting.faceLeft ? "left" : sitting.sitUp ? "up" : "down") : (dance && dance.dir) || ch.dir || "down";
  const sDir = (dir === "left" || dir === "right") ? "side" : dir;
  const frame = moving ? 1 + (Math.floor(now / 160) % 2) : 0;
  const blink = sDir !== "up" && ((now + ch.blinkSeed) % 3700) < 140;

  const sx = x - S / 2, sy = y - S + 10;
  ctx.save();
  if (bView && bSx !== 1) { ctx.translate(x, 0); ctx.scale(bSx, 1); ctx.translate(-x, 0); } // 배가 돌 때 사람도 배와 함께 돈다
  if (dir === "left") { ctx.translate(x * 2, 0); ctx.scale(-1, 1); } // 왼쪽은 오른쪽을 뒤집는다
  drawBread(ctx, ch.bread, clothes, { head: ch.prop, bag: ch.bagProp, shoe: ch.shoeProp, pose: ch.pose }, sx, sy, S, sDir, frame, blink, sitting);
  ctx.restore();
  if (bView) drawBoatAt("front"); // 앞 뱃전·노 젓기 (허리 아래를 가린다)

  // 낚시 자리에서 던졌으면 아래(바다 쪽)로 드리운 낚싯대와 찌
  if (isMe && (me.fishing || catchAnim) && sitting && sitting.fishing) {
    drawRod(x, y, now, !!(me.fishing && me.fishing.phase === "bite"), catchAnim ? catchJerk(now) : -1);
  } else if (!isMe && ch.remote && ch.rod && sitting && sitting.fishing) { // 친구가 던졌으면 친구에게도
    drawRod(x, y, now, false, -1, 1 + ch.blinkSeed);
  }
  // 이름표는 모든 캐릭터를 그린 뒤 따로 그린다 (layoutAndDrawLabels)
}

/* ---------- 이름표: 겹치면 위로 비켜 그리기 ----------
   - 내 이름표가 먼저 자리를 잡고, 친구 이름표는 겹치면 한 칸씩 위로 비킨다.
   - 크기와 글자는 그대로, 위치만 바꾼다.
   - 비켜 난 이름표는 캐릭터와 이어 주는 작은 꼬리를 단다.
   - 내 이름표는 맨 마지막에 그려서 항상 맨 위에 보인다.
   - 위치는 보간으로 부드럽게 바뀐다(순간이동 금지). */
function rectsOverlap(a, b, m) {
  return a.x < b.x + b.w + m && a.x + a.w + m > b.x &&
         a.y < b.y + b.h + m && a.y + a.h + m > b.y;
}

// 이름표 자리 후보: 3개까지는 위로, 4개부터는 좌우로 번갈아 (높이는 최대 3줄)
// 맨 끝의 아래쪽 자리는 화면 위에서 잘릴 때만 쓰인다.
const LABEL_CANDS = (() => {
  const out = [[0, 0], [0, -27], [0, -54]];
  for (let col = 1; col <= 6; col++) {
    for (let row = 0; row < 3; row++) {
      out.push([-col * 74, -row * 27], [col * 74, -row * 27]);
    }
  }
  for (let col = 0; col <= 3; col++) {
    out.push([col * 74, 30], [-col * 74, 30]);
  }
  return out;
})();

function layoutAndDrawLabels(dt) {
  ctx.font = "bold 15px 'Malgun Gothic', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const chars = [me, ...friends, ...activeNpcs()]; // 내 이름표가 맨 먼저 자리를 잡는다 (항상 캐릭터 바로 위)
  const placed = [];
  // 우리 반 바구니 표시(왼쪽 위) 자리는 이름표가 피해 간다
  const hudR = basketHudRect();
  if (hudR) placed.push(hudR);
  // 음악당: 무대에서 공연하는 캐릭터 몸은 객석 이름표가 가리지 않게 피해 간다
  if (GAL.on && GAL.kind === "music" && MUS.actor && MUS.show && !MUS.show.mine && musCurtain() > 0.02) {
    const a = MUS.actor;
    placed.push({ x: a.x - cam.x - CHAR_SIZE * 0.4, y: a.y - cam.y - CHAR_SIZE + 4, w: CHAR_SIZE * 0.8, h: CHAR_SIZE + 8 });
  }
  // 상어 "부캉이" 이름표: 등지느러미 위. 학생 이름표가 이 자리를 피해 간다
  let sharkLbl = null;
  if (seaShark && !GAL.on && (seaShark.fade == null || seaShark.fade > 0.5)) { // 물속에 들어가 있으면 이름표도 숨긴다
    const sw = ctx.measureText(SHARK_NAME).width + 18;
    const sx = seaShark.x - cam.x, sy = seaShark.y - cam.y - Math.round(seaShark.lift || 0) - 40;
    if (sx > -sw && sx < canvas.width + sw && sy > -20 && sy < canvas.height + 20) {
      sharkLbl = { x: sx, ly: sy, w: sw };
      placed.push({ x: sx - sw / 2, y: sy - 12, w: sw, h: 24 });
    }
  }
  for (const ch of chars) {
    ch._lbl = null; // 숨기는 이름표는 지난 자리에 남아 그려지지 않게 먼저 비운다
    if (ch === me && (musMeBehindCurtain() || musMeIsActor() || (GAL.on && GAL.kind === "music" && me.backstage))) continue; // 커튼 뒤에서 기다리는 동안은 내 이름표도 숨긴다
    if (ch === me && GAL.on && GAL.kind === "music" && me.onStage && (me.musSeat || (MUS.show && MUS.show.mine && musShowSpot(MUS.show) === "dance"))) continue; // 춤출 때도 숨긴다 (점프·회전에 이름표가 흔들리지 않게) // 피아노 의자에서는 이름표가 안내판을 가린다 → 숨김 (안내판에 "공연: 이름"이 나온다)
    if (ch === me && GAL.on && GAL.kind === "music" && musCurtain() <= 0.02 && me.y < MUS_STAGE.y - 2) continue; // 닫힌 커튼 뒤를 걸어가는 동안: 몸은 커튼에 가려지니 이름표도 숨긴다 (이름표만 떠다니지 않게)
    if (ch !== me && ch.remote && GAL.on && GAL.kind === "music" && dispY(ch) < MUS_STAGE.y - 2) continue;
    if (GAL.on && GAL.kind === "music" && dispX(ch) > (MUS_W - 1) * TILE) continue; // 옆문을 지나 벽 너머로 나가는 중: 이름표도 숨긴다 // 친구가 커튼 뒤·피아노 의자에 있을 때도 같다
    const prop = PROPS.find((p) => p.id === ch.prop);
    const seated = seatedInfo(ch); // 앉아 있으면 이름표 옆에 작은 컵 표시
    // 음악당: 지금 내 무대에서 나오는 노래의 주인공이 객석에 있으면 이름표에 ♪ (내 화면에만)
    if (musFriendIsActor(ch)) continue; // 노래 주인공 친구는 무대 위에만 보인다 (객석의 몸·이름표는 잠깐 숨김)
    const sing = false;
    const iconW = (prop ? 21 : 0) + (seated ? 21 : 0) + (sing ? 21 : 0);
    const textW = ctx.measureText(ch.name).width;
    const w = textW + 18 + iconW;
    const bx = dispX(ch) - cam.x;
    const by = dispY(ch) - cam.y - CHAR_SIZE - 4 - (seated && seated.macaron ? MACARON_LIFT - 13 : 0) - (ch._dance ? ch._dance.lift : 0) - (SNOWHAT[ch.prop] ? 25 : 0); // 기본 위치: 머리 위 (춤추면 함께 들썩). 눈꽃털모자는 털방울이 가려지지 않게 더 위로

    // 빈 자리 찾기 (화면 위·왼쪽·오른쪽으로 잘리는 자리는 건너뛴다)
    let tx = 0, ty = 0, found = false;
    const fits = (cx, cy) => {
      const r = { x: bx + cx - w / 2, y: by + cy - 12, w, h: 24 };
      if (r.y < 6 || r.x < 4 || r.x + r.w > canvas.width - 4) return false; // 화면 밖으로 잘리면 안 됨
      return !placed.some((p) => rectsOverlap(r, p, 4));
    };
    for (const [cx, cy] of LABEL_CANDS) {
      if (!fits(cx, cy)) continue;
      tx = cx; ty = cy; found = true;
      break;
    }
    // 후보가 다 차면 더 위·더 옆으로 찾아서, 어떤 경우에도 서로 겹치지 않게 한다
    for (let row = 3; !found && row < 12; row++) {
      for (const cx of [0, -74, 74, -148, 148, -222, 222]) {
        if (fits(cx, -row * 27)) { tx = cx; ty = -row * 27; found = true; break; }
      }
    }
    placed.push({ x: bx + tx - w / 2, y: by + ty - 12, w, h: 24 });

    // 부드럽게 이동 (깜빡임, 순간이동 금지)
    if (ch.lblX === undefined) { ch.lblX = tx; ch.lblY = ty; }
    const k = Math.min(1, dt * 10);
    ch.lblX += (tx - ch.lblX) * k;
    ch.lblY += (ty - ch.lblY) * k;
    ch._lbl = { x: bx + ch.lblX, ly: by + ch.lblY, w, textW, iconW, prop, seated, sing };
  }

  // 1) 꼬리 먼저: 얇게, 이름표 상자 뒤에 깔리게
  for (const ch of chars) {
    const L = ch._lbl;
    if (!L) continue;
    const hx = dispX(ch) - cam.x;
    const hy = dispY(ch) - cam.y - CHAR_SIZE + 8;
    if (Math.hypot(L.x - hx, L.ly + 11 - hy) > 14) {
      ctx.strokeStyle = "rgba(74,46,20,0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(L.x, L.ly + 11);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    }
  }
  // 상어 이름표 (학생 이름표와 같은 모양, 흰 상자)
  if (sharkLbl) {
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sharkLbl.x - sharkLbl.w / 2, sharkLbl.ly - 12, sharkLbl.w, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5B3A1E";
    ctx.fillText(SHARK_NAME, sharkLbl.x, sharkLbl.ly + 1);
  }
  // 2) 상자: 친구 먼저, 내 것은 맨 마지막(항상 맨 앞, 절대 가려지지 않음)
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i], L = ch._lbl;
    if (!L) continue;
    ctx.fillStyle = (ch === me) ? "rgba(246,194,68,0.95)" : "rgba(255,255,255,0.92)";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(L.x - L.w / 2, L.ly - 12, L.w, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5B3A1E";
    ctx.fillText(ch.name, L.x - L.iconW / 2, L.ly + 1);
    let iconX = L.x - L.iconW / 2 + L.textW / 2 + 3;
    if (L.prop) { ctx.drawImage(propIcon(L.prop.id), iconX, L.ly - 9, 18, 18); iconX += 20; }
    if (L.seated) { ctx.drawImage(uiIcon("cup"), iconX, L.ly - 9, 18, 18); iconX += 20; } // 앉아 있어요
    if (L.sing) { const f = ctx.font, c = ctx.fillStyle; ctx.font = "bold 17px 'Malgun Gothic', sans-serif"; ctx.fillStyle = "#D9668C"; ctx.fillText("♪", iconX + 9, L.ly + 1); ctx.font = f; ctx.fillStyle = c; } // 지금 듣는 노래의 주인공
  }
}

function drawWalkMarker(now) {
  if (!walkMarker || !me.path.length) return;
  const t = (now - walkMarker.t) / 400;
  const x = walkMarker.x - cam.x, y = walkMarker.y - cam.y;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, 12 + Math.sin(t * 4) * 3, 7 + Math.sin(t * 4) * 1.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#F6C244";
  ctx.beginPath();
  ctx.ellipse(x, y, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

/* ============================================================
   마을 미술관 (시설 id "photo")
   - 문 앞 [들어가기] → 걸어 다니는 미술관 안으로 화면이 바뀐다 (창이 아님)
   - 긴 복도형: 위쪽 벽과 가운데 벽에 액자가 걸린다. 작품이 늘면 오른쪽으로 길어진다
     (가운데 벽 앞 = 아래 복도, 위쪽 벽 앞 = 위 복도. 양 끝 빈 곳으로 오간다)
   - 순서: 아래 복도 왼쪽→오른쪽(1번부터), 이어서 위 복도 오른쪽→왼쪽
   - 액자 하나에 작품 하나, 액자 바로 아래 명패(작품 이름 · 닉네임)는 항상 보인다
   - 그림은 비율 그대로 액자 안에 넣고, 남는 자리는 액자 바탕색
   - 그림은 내 캐릭터와 가까운 액자부터 불러온다 (한 번에 2장, 화면 근처만)
   - 작품 목록은 들어갈 때 한 번만 받는다. 선생님이 시트를 고치면(artVer가 바뀌면) 안에서도 다시 받는다
   - 미술관 그림은 따로 둔 그림판(galCanvas)에 그린다.
     드라이브 그림을 마을 그림판에 그리면 마을 사진 찍기(저장)가 막히기 때문
   ============================================================ */
const GAL_SLOT = 4;          // 액자 한 칸 너비(타일)
let GAL_ROWS = 21;           // (음악당은 16줄) 0~4 위쪽 벽, 5~6 줄 울타리, 7~9 위 복도, 10~14 가운데 벽, 15~16 줄 울타리, 17~19 아래 복도, 20 아래쪽 벽(문)
const GAL_PART = 10;         // 가운데 벽 시작 줄
const GAL_FLOOR_UP = 7, GAL_FLOOR_DN = 17;
const GAL_DOOR = { c: 5, w: 2 };   // 아래쪽 벽의 문 (5~6칸, 휴대폰에서 왼쪽 아래 방향 버튼에 가리지 않게)
let GAL_MAT = "#FFF8EC";     // 액자 바탕색 (그림이 비율대로 들어가고 남는 자리). 전시관마다 다르다

// 전시관 두 곳: 같은 걷는 실내에 벽 색·액자·장식·음악·글만 다르다
const HALLS = {
  art: {
    sc: "gal", word: "작품", pic: "그림", view: "작품 보기", noName: "이름 없는 작품", noDesc: "작품 소개가 아직 없어요.",
    empty: "곧 멋진 작품이 걸릴 거예요", music: "minuet", decor: "plant", statue: "loaf",
    // 실제 피아노 녹음: 베토벤 「미뉴에트 G장조」 WoO 10-2 (Musopen, 퍼블릭 도메인 — 위키미디어 공용)
    audio: "music/museum_minuet.mp3", vol: 0.35, // 지금 크기가 알맞다 (선생님 확인)
    wall: { crown: "#6E4A2C", crownL: "#8E6544", gold: "#D9B45A", paint: "#BCD3C6", paintL: "#C7DBCF", wains: "#8FAF9F", wainsD: "#7A9A8A", base: "#5E3F25" },
    runner: "#4E7A6C", runnerDot: "#5C8A7B", banner: "#7E5BA6", mat: "#FFF8EC",
    frame: "#B8864E", frameNear: "#E9B65E", frameLight: "#D3A266", frameLightNear: "#F6D57A",
  },
  dessert: {
    sc: "des", word: "디저트", pic: "사진", view: "디저트 보기", noName: "이름 없는 디저트", noDesc: "디저트 소개가 아직 없어요.",
    empty: "곧 맛있는 디저트가 놓일 거예요", decor: "stand", statue: "cake",
    // 실제 연주 녹음: 차이콥스키 「꽃의 왈츠」(호두까기 인형) — 미 육군 군악대 2019년 연주, 퍼블릭 도메인 (위키미디어 공용). 앞 2분 30초
    audio: "music/dessert_waltz.mp3", vol: 0.7, // 작게 들려서 두 배로
    wall: { crown: "#7A4B33", crownL: "#9A6447", gold: "#F2C66D", paint: "#FBE1E9", paintL: "#FDECF1", wains: "#F2B6C9", wainsD: "#E39AB2", base: "#6B4330" },
    runner: "#D9789C", runnerDot: "#E895B3", banner: "#D9608A", mat: "#FFFDF8",
    frame: "#E98FAE", frameNear: "#F6B3C9", frameLight: "#F7C3D4", frameLightNear: "#FFE0EA",
  },
  music: { // 마을 음악당: 걷는 실내는 같고, 방 모양(무대·객석)과 그리기는 따로 (musicHallFrame)
    sc: "mus", word: "노래", pic: "노래", view: "노래 듣기", noName: "이름 없는 노래", noDesc: "",
    empty: "곧 멋진 공연이 열려요", decor: "plant", statue: "loaf",
    wall: { crown: "#4A2E1E", crownL: "#6A4430", gold: "#E0B24A", paint: "#3B2340", paintL: "#45294B", wains: "#6B3A5A", wainsD: "#5A2F4C", base: "#3A2416" },
    runner: "#B8475E", runnerDot: "#C85A70", banner: "#8C2F45", mat: "#FFF8EC",
    frame: "#B8864E", frameNear: "#E9B65E", frameLight: "#D3A266", frameLightNear: "#F6D57A",
  },
};
function HALL() { return HALLS[GAL.kind] || HALLS.art; }
const galCanvas = document.getElementById("galCanvas");
const galCtx = galCanvas ? galCanvas.getContext("2d") : null;
let pendingGal = null;       // 걸어간 뒤 할 일 (작품 보기 / 마을로 가기)
let galSavedFriends = [];    // 마을의 가짜 친구 (온라인이 아닐 때) — 나오면 돌려놓는다

// 작품 수에 맞춘 방 크기: 한 벽에 K개, 가로 4K+6칸 (작품이 없어도 빈 액자가 보이게 최소 3개)
function galLayout() {
  if (GAL.kind === "music") { GAL.K = 0; GAL.cols = MUS_W; GAL.slots = []; return; } // 음악당: 무대 + 객석 (액자 없음)
  const n = GAL.works ? GAL.works.length : 0;
  const K = Math.max(6, Math.ceil(n / 2)); // 기본 12개 (한 벽에 6개), 더 많으면 오른쪽으로 길어진다
  GAL.K = K;
  GAL.cols = GAL_SLOT * K + 6;
  GAL.slots = [];
  for (let i = 0; i < 2 * K; i++) {
    const lower = i < K;                      // 아래 복도(가운데 벽) 먼저
    const j = lower ? i : 2 * K - 1 - i;      // 위 복도는 오른쪽에서 왼쪽으로
    const x0 = (3 + GAL_SLOT * j) * TILE;
    const wallTop = lower ? GAL_PART * TILE : 0;
    GAL.slots.push({
      i, lower, j, x0, cx: x0 + GAL_SLOT * TILE / 2,
      frame: { x: x0 + 6, y: wallTop + 30, w: 148, h: 116 },
      art: { x: x0 + 12, y: wallTop + 36, w: 136, h: 104 },
      plate: { x: x0 + 5, y: wallTop + 152, w: 150, h: 46 },
      standC: 3 + GAL_SLOT * j + 1, standR: lower ? GAL_FLOOR_DN : GAL_FLOOR_UP,
      work: GAL.works ? GAL.works[i] || null : null,
    });
  }
}

function galBlocked(c, r) {
  if (GAL.kind === "music") return musBlocked(c, r);
  const W = GAL.cols, last = GAL_SLOT * GAL.K + 2; // 가운데 벽·줄 울타리 오른쪽 끝 칸 (마지막 액자 칸까지)
  if (c <= 0 || c >= W - 1 || r <= 4 || r >= GAL_ROWS - 1) return true;
  if ((r === 5 || r === 6 || r === 15 || r === 16) && c >= 3 && c <= last) return true; // 줄 울타리
  if (r >= GAL_PART && r <= GAL_PART + 4 && c >= 3 && c <= last) return true;          // 가운데 벽
  for (const d of galDecor()) if (d[0] === c && d[1] === r) return true;               // 화분·조각상
  return false;
}

// 드라이브 공유 링크 → 그림만 보여 주는 주소 (안 되면 다음 주소로)
function artUrls(link) {
  const s = String(link || "").trim();
  if (!s) return [];
  let id = null;
  if (/google\.com|googleusercontent\.com/i.test(s)) {
    const m = s.match(/\/file\/d\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/\/d\/([\w-]{10,})/);
    if (m) id = m[1];
  }
  if (id) return [
    "https://drive.google.com/thumbnail?id=" + id + "&sz=w1200",
    "https://lh3.googleusercontent.com/d/" + id + "=w1200",
  ];
  if (/^https?:\/\//i.test(s)) return [s];
  return [];
}

// 작품 목록 받기 (들어갈 때 한 번, 또는 선생님이 시트를 고쳤을 때)
async function galFetchWorks() {
  if (GAL.kind === "music") return musFetch(); // 음악당: 노래 목록
  if (GAL.loading) return;
  if (!ONLINE()) { GAL.works = []; GAL.failed = false; galLayout(); return; }
  GAL.loading = true;
  const kind = GAL.kind;
  const res = await apiGet({ action: "art", class: CLASS, kind });
  GAL.loading = false;
  if (!GAL.on || GAL.kind !== kind) return; // 받는 사이에 나왔거나 다른 전시관이면 버린다
  if (!res || !res.ok || !Array.isArray(res.works)) {
    if (!GAL.works) { GAL.failed = true; galLayout(); }
    return;
  }
  GAL.failed = false;
  GAL.ver = String(res.ver || "");
  const old = GAL.works || [];
  GAL.works = res.works.slice(0, 80).map((w) => {
    const link = String(w.link || "");
    const keep = old.find((o) => o.link === link && o.state !== "fail"); // 같은 그림은 다시 받지 않는다
    return {
      title: String(w.title || "").trim(), nick: String(w.nick || "").trim(), desc: String(w.desc || "").trim(),
      link, urls: artUrls(link),
      img: keep ? keep.img : null, state: keep ? keep.state : "idle", url: keep ? keep.url : "", tries: keep ? keep.tries : 0,
    };
  });
  GAL.cache[kind] = { works: GAL.works, ver: GAL.ver }; // 다음에 들어오면 이미 받은 그림부터 보여 준다
  galLayout();
  // 방이 줄어들어 벽 안에 갇혔으면 문 앞으로
  if (GAL.on && !canStand(me.x, me.y)) { me.x = galDoorX(); me.y = (GAL_FLOOR_DN + 2.5) * TILE; me.path = []; }
}

// 가까운 액자부터 그림 불러오기 (동시에 2장, 화면 가로 1.5배 안쪽만)
const GAL_LOAD_MAX = 2, GAL_LOAD_TIMEOUT = 15000;
function galLoadTick() {
  if (!GAL.slots) return;
  let busy = 0;
  for (const s of GAL.slots) if (s.work && s.work.state === "loading") busy++;
  if (busy >= GAL_LOAD_MAX) return;
  const range = Math.max(900, canvas.width * 1.5);
  const want = GAL.slots
    .filter((s) => s.work && s.work.state === "idle" && Math.abs(s.cx - me.x) < range)
    .sort((a, b) => Math.hypot(a.cx - me.x, a.art.y - me.y) - Math.hypot(b.cx - me.x, b.art.y - me.y));
  for (const s of want) {
    if (busy >= GAL_LOAD_MAX) break;
    galLoadWork(s.work);
    busy++;
  }
}
function galLoadWork(w) {
  if (w.tries >= w.urls.length) { w.state = "fail"; return; }
  const url = w.urls[w.tries];
  const img = new Image();
  w.state = "loading";
  let done = false;
  const fail = () => {
    if (done) return; done = true;
    w.tries++;
    w.state = w.tries < w.urls.length ? "idle" : "fail"; // 다음 주소로 다시 (가까운 순서 그대로)
  };
  const timer = setTimeout(fail, GAL_LOAD_TIMEOUT);
  img.onload = () => {
    if (done) return; done = true; clearTimeout(timer);
    if (!img.naturalWidth || !img.naturalHeight) { done = false; fail(); return; }
    w.img = img; w.url = url; w.state = "ok";
  };
  img.onerror = () => { clearTimeout(timer); fail(); };
  img.referrerPolicy = "no-referrer";
  img.src = url;
}

function galDoorX() { return (GAL_DOOR.c + GAL_DOOR.w / 2) * TILE; }

/* ---------- 들어가기 / 마을로 가기 ---------- */
function enterGallery(f) {
  if (GAL.on) return;
  closeModals();
  if (me.sitting) standUp();
  me.fishing = null; rippleGame = null; catchAnim = null;
  me.path = []; pendingFacility = null; pendingNpc = null; pendingBench = null; pendingGal = null;
  GAL.back = { x: f.doorX, y: f.doorY + 10 };
  GAL.kind = f.id === "dessert" ? "dessert" : f.id === "music" ? "music" : "art";
  GAL_ROWS = GAL.kind === "music" ? MUS_ROWS : 21; // 음악당은 무대와 객석이 한 화면에 보이게 짧다
  GAL.hallName = f.name || (GAL.kind === "dessert" ? "디저트 전시관" : GAL.kind === "music" ? "마을 음악당" : "마을 미술관");
  Object.assign(GW, HALL().wall);
  GAL_MAT = HALL().mat;
  const kept = GAL.cache[GAL.kind];
  GAL.works = kept ? kept.works : null; GAL.ver = kept ? kept.ver : ""; GAL.failed = false; GAL.loading = false;
  GAL.on = true;
  galLayout();
  me.x = galDoorX(); me.y = (GAL.kind === "music" ? GAL_ROWS - 2.5 : GAL_FLOOR_DN + 0.5) * TILE; me.dir = "up"; // 문 바로 위, 1번 작품 옆
  // 마을 친구는 안 보이게 (미술관 안 친구만 다음 소식부터 보인다)
  galSavedFriends = friends.filter((fr) => !fr.remote);
  friends.length = 0;
  bubbles.length = 0;
  gatherSpot = null;
  // 미술관 안에서는 사진 찍기와 오른쪽 위 [나가기](첫 화면으로)를 숨긴다. 나갈 때는 문 앞 [마을로 가기]
  ["gatherBtn", "facilityEnterBtn", "photoBtn", "leaveBtn", "carolBtn"].forEach((id) => $(id).classList.add("hidden"));
  $("galExitBtn").classList.remove("hidden"); // 어디에 있든 오른쪽 위 [마을로 가기]로 바로 나갈 수 있다
  nearTarget = null; nearFacility = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height); // 마을 그림판은 비워 두고 아래 미술관 그림판이 보이게
  galCanvas.classList.remove("hidden");
  resize();
  galFetchWorks();
  sendMyPos(true);
  if (GAL.kind === "music") setStickyToast(MUS_NOTE); // 음악당에 있는 동안 계속 보인다 // 미술관·전시관은 간판이 있어 따로 알리지 않는다
}

function exitGallery() {
  if (!GAL.on) return;
  closeModals();
  GAL.on = false;
  setStickyToast(""); // 음악당 안내 끄기
  gbgmStop(false); // 미술관 음악은 천천히 꺼진다
  musStopAudio();  // 음악당 노래
  MUS.show = null;
  if (me.sitting) standUp();
  me.onStage = false; me.stageMove = null; me.hopZ = 0; me.musSeat = null; me.pose = null; me.backstage = false;
  MUS.hearts.length = 0; MUS.notes.length = 0; MUS.meHidden = false;
  ["stageBtn", "listenBtn", "clapBtn", "songPick"].forEach((id) => $(id).classList.add("hidden"));
  me.path = []; pendingGal = null;
  me.x = GAL.back ? GAL.back.x : me.x; me.y = GAL.back ? GAL.back.y : me.y; me.dir = "down";
  friends.length = 0;
  for (const fr of galSavedFriends) friends.push(fr);
  galSavedFriends = [];
  bubbles.length = 0;
  nearTarget = null; nearFacility = null;
  $("facilityEnterBtn").classList.add("hidden");
  $("photoBtn").classList.remove("hidden");
  $("leaveBtn").classList.remove("hidden");
  $("galExitBtn").classList.add("hidden");
  galCanvas.classList.add("hidden");
  sendMyPos(true);
}

// 다른 탭·다른 앱으로 가면 미술관 음악을 바로 끈다 (돌아오면 다시)
document.addEventListener("visibilitychange", () => { if (document.hidden) gbgmStop(true); });

setBtnIcon($("galExitBtn"), "door", "마을로 가기");
setBtnIcon($("boatOffBtn"), "door", "내리기");
$("boatOffBtn").addEventListener("click", endBoat);
$("galExitBtn").addEventListener("click", exitGallery);
setBtnIcon($("clapBtn"), "heart", "박수");
setBtnIcon($("jumpBtn"), "jump", "점프");
// 점프는 손가락이 닿는 순간 뛴다 (화살표 버튼을 누른 채 다른 손가락으로 눌러도 된다. 두 손가락일 때는 click이 오지 않는 휴대폰이 있다)
$("jumpBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); doJump(); });
$("jumpBtn").addEventListener("click", (e) => { if (e.detail === 0) doJump(); }); // 키보드로 버튼을 눌렀을 때만 (손가락·마우스는 위에서 이미 뛰었다)
setBtnIcon($("listenBtn"), "note", "친구 노래 듣기");
$("clapBtn").addEventListener("click", musClap);
$("stageBtn").addEventListener("click", musStageBtnClick);
$("listenBtn").addEventListener("click", musOpenPicker);
$("songPickClose").addEventListener("click", () => $("songPick").classList.add("hidden"));
setBtnIcon($("snowBtn"), "snow", "눈 뭉치기");
$("snowBtn").addEventListener("click", snowPress);
$("scarfPickClose").addEventListener("click", () => $("scarfPick").classList.add("hidden"));

/* ---------- 친구 걷기 (마을·미술관): 받은 자리까지 곧장 가면 벽·액자·바다·건물을 지나가게 될 때는 길을 찾아 돌아간다 ---------- */
function galLineClear(x0, y0, x1, y1) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
  for (let i = 1; i <= n; i++) if (!canStand(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
  return true;
}
function friendPathStep(fr, dt) {
  const tx = fr.tx ?? fr.x, ty = fr.ty ?? fr.y;
  const key = Math.round(tx) + "," + Math.round(ty);
  if (fr._gKey !== key) { // 새 자리를 받았을 때만 길을 다시 정한다
    fr._gKey = key;
    fr._gPath = null;
    if (!galLineClear(fr.x, fr.y, tx, ty)) {
      const p = findPath(Math.floor(fr.x / TILE), Math.floor(fr.y / TILE), Math.floor(tx / TILE), Math.floor(ty / TILE));
      if (p.length && p.length <= 60) fr._gPath = p.map(([c, r]) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE })).concat([{ x: tx, y: ty }]);
      else { fr.x = tx; fr.y = ty; fr.moving = false; return true; } // 길이 없거나 너무 멀면 새 자리로 (드문 경우)
    }
  }
  if (!fr._gPath) return false; // 곧장 가도 되면 원래 걷기 그대로
  // 지나온 길은 건너뛰기: 다음 다음 점까지 곧장 갈 수 있으면 모퉁이를 부드럽게 돈다
  while (fr._gPath.length > 1 && galLineClear(fr.x, fr.y, fr._gPath[1].x, fr._gPath[1].y)) fr._gPath.shift();
  const left = fr._gPath.reduce((a, pt, i, arr) => a + Math.hypot(pt.x - (i ? arr[i - 1].x : fr.x), pt.y - (i ? arr[i - 1].y : fr.y)), 0);
  let step = Math.max(PLAYER_SPEED, left / 1.6) * dt; // 늦으면 조금 빠르게 따라간다
  while (step > 0 && fr._gPath.length) {
    const pt = fr._gPath[0], dx = pt.x - fr.x, dy = pt.y - fr.y, d = Math.hypot(dx, dy);
    if (d > 0.5) faceDir(fr, dx, dy);
    if (d <= step) { fr.x = pt.x; fr.y = pt.y; step -= d; fr._gPath.shift(); }
    else { fr.x += (dx / d) * step; fr.y += (dy / d) * step; step = 0; }
  }
  if (fr._gPath.length) { fr.moving = true; return true; }
  fr._gPath = null;
  return false; // 다 왔으면 원래 걷기가 마무리 (멈추기, 액자 앞이면 액자 바라보기)
}

/* ---------- 문·액자 앞 버튼 ---------- */
// (x, y)에 선 사람 바로 앞에 걸린 액자 (없으면 null). 기본은 내 캐릭터
function galNearSlot(x = me.x, y = me.y, lim) {
  if (!GAL.slots) return null;
  let best = null, bd = Infinity;
  for (const s of GAL.slots) {
    const zoneOk = s.lower ? (y >= GAL_FLOOR_DN * TILE && y <= (GAL_FLOOR_DN + 1.7) * TILE)
                           : (y >= GAL_FLOOR_UP * TILE && y <= (GAL_FLOOR_UP + 1.7) * TILE);
    if (!zoneOk) continue;
    const d = Math.abs(x - s.cx);
    if (d < bd) { bd = d; best = s; }
  }
  if (lim === undefined) lim = (nearTarget && nearTarget.s === best) ? 84 : 70;
  return best && bd <= lim ? best : null;
}
function updateGalleryButton() {
  const btn = $("facilityEnterBtn");
  let next = null;
  const dDoor = Math.hypot(me.x - galDoorX(), me.y - (GAL_ROWS - 1) * TILE);
  if (GAL.kind !== "music" && dDoor <= TILE * ((nearTarget && nearTarget.type === "galExit") ? 2.1 : 1.8)) { // 음악당은 오른쪽 위 [마을로 가기]만 (문 앞에 하나 더 띄우지 않는다)
    next = { type: "galExit", x: me.x + 115, topY: me.y + 26 };
  } else if (GAL.kind === "music") {
    next = musNearButton(); // 의자 앞: [앉기], 앉아 있으면 [일어나기]
  } else {
    const s = galNearSlot();
    if (s && s.work) next = { type: "art", s, x: me.x + 115, topY: me.y + 26 }; // 캐릭터 오른쪽 옆 (액자·명패·방향 버튼을 가리지 않게)
  }
  if (!next) {
    if (nearTarget) { nearTarget = null; btn.classList.add("hidden"); }
    return;
  }
  if (next.type === "bench" || next.type === "musStand") { // 음악당 의자: 버튼 없이 의자를 누르면 앉고, 다른 곳을 누르면 일어나 걸어간다 (스페이스·엔터로도 그대로)
    nearTarget = next; btn.classList.add("hidden");
    return;
  }
  const changed = !nearTarget || nearTarget.type !== next.type || nearTarget.s !== next.s || nearTarget.b !== next.b || btn.classList.contains("hidden");
  nearTarget = next;
  if (changed) {
    if (next.type === "galExit") setBtnIcon(btn, "door", "마을로 가기");
    else if (next.type === "bench") setBtnIcon(btn, "cup", "앉기");
    else if (next.type === "musStand") setBtnIcon(btn, "move", "일어나기");
    else setBtnIcon(btn, "frame", HALL().view);
    btn.classList.toggle("gal-exit", next.type === "galExit"); // 마을로 가기는 민트색 (작품 보기와 헷갈리지 않게)
    btn.classList.remove("closed");
    btn.classList.remove("hidden");
  }
  btn.style.left = Math.max(250, Math.min(canvas.width - 100, next.x - cam.x)) + "px"; // 왼쪽 아래 방향 버튼과 겹치지 않게
  btn.style.top = Math.min(canvas.height - 6, next.topY - cam.y) + "px";
}

/* ---------- 작품 크게 보기 (작품 이름 · 만든 사람 · 작품 소개) ---------- */
function openArtView(w) {
  if (!w) return;
  closeModals();
  // 작품을 보면 캐릭터도 액자 쪽(위)을 바라본다 (위쪽 벽·가운데 벽 모두 캐릭터 위쪽에 있다)
  me.path = []; me.moving = false; me.dir = "up";
  keys.left = keys.right = keys.up = keys.down = false;
  const img = $("artViewImg"), msg = $("artViewFail");
  img.onload = null; img.onerror = null;
  img.classList.add("hidden"); msg.classList.add("hidden");
  const urls = w.url ? [w.url] : w.urls.slice();
  let k = 0;
  const tryNext = () => {
    if (k >= urls.length) { img.classList.add("hidden"); msg.classList.remove("hidden"); return; }
    img.src = urls[k++];
  };
  msg.textContent = josaOf(HALL().pic, "을", "를") + " 불러오지 못했어요"; // 미술관 "그림을", 디저트 전시관 "사진을"
  img.onload = () => { img.classList.remove("hidden"); msg.classList.add("hidden"); };
  img.onerror = tryNext;
  img.referrerPolicy = "no-referrer";
  img.alt = w.title || HALL().word;
  tryNext();
  $("artViewTitle").textContent = w.title || "";               // 제목이 없으면 비워 둔다
  $("artViewTitle").classList.toggle("hidden", !w.title);
  $("artViewNick").textContent = w.nick ? "만든 사람: " + w.nick : "";
  $("artViewDesc").textContent = w.desc || HALL().noDesc;
  $("artViewDesc").scrollTop = 0;
  $("artView").classList.remove("hidden");
}

/* ---------- 미술관 안에서 누르기 ---------- */
function galPointer(wx, wy) {
  if (GAL.kind === "music") { musPointer(wx, wy); return; }
  // 친구를 눌렀나? → 짧은 인사
  for (const fr of friends) {
    if (Math.abs(wx - dispX(fr)) < 30 && wy > fr.y - 76 && wy < fr.y + 12) { friendBubble(fr); return; }
  }
  // 액자나 명패를 눌렀나?
  for (const s of GAL.slots) {
    const F = s.frame, P = s.plate;
    const hit = (wx >= F.x && wx <= F.x + F.w && wy >= F.y && wy <= P.y + P.h);
    if (!hit) continue;
    if (!s.work) return;
    const standX = s.cx, standY = (s.standR + 0.5) * TILE;
    if (Math.abs(me.x - standX) < 84 && Math.abs(me.y - standY) < TILE * 1.3) { openArtView(s.work); return; }
    walkTo(Math.floor(standX / TILE), s.standR, null);
    pendingGal = () => openArtView(s.work);
    return;
  }
  // 문을 눌렀나?
  const dx0 = GAL_DOOR.c * TILE, dx1 = (GAL_DOOR.c + GAL_DOOR.w) * TILE;
  if (wx >= dx0 - 10 && wx <= dx1 + 10 && wy >= (GAL_ROWS - 1.6) * TILE) {
    if (Math.hypot(me.x - galDoorX(), me.y - (GAL_ROWS - 1) * TILE) <= TILE * 2.1) { exitGallery(); return; }
    walkTo(GAL_DOOR.c, GAL_ROWS - 2, null);
    pendingGal = exitGallery;
    return;
  }
  walkTo(Math.floor(wx / TILE), Math.floor(wy / TILE), null);
}

/* ---------- 그리기 ---------- */
function galFitText(text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

// 미술관 벽 색 (차분한 세이지 초록 벽 + 아래쪽 판넬 + 금색 띠 + 나무 몰딩)
const GW = Object.assign({}, HALLS.art.wall); // 들어갈 때 그 전시관 색으로 바꾼다
function drawGalleryWall(wallTop, x0, x1) { // 벽 한 줄 (몰딩 + 벽면 + 판넬 + 걸레받이)
  const y = wallTop - cam.y, X = x0 - cam.x, w = x1 - x0;
  ctx.fillStyle = GW.crown; ctx.fillRect(X, y, w, 18);                 // 위 몰딩 (나무)
  ctx.fillStyle = GW.crownL; ctx.fillRect(X, y + 3, w, 3);
  ctx.fillStyle = GW.gold; ctx.fillRect(X, y + 18, w, 4);              // 금색 띠
  ctx.fillStyle = GW.paint; ctx.fillRect(X, y + 22, w, 128);           // 벽면
  ctx.fillStyle = GW.paintL;
  for (let xx = x0 + 10; xx < x1; xx += 20) ctx.fillRect(xx - cam.x, y + 22, 3, 128); // 아주 옅은 줄무늬 벽지
  ctx.fillStyle = GW.gold; ctx.fillRect(X, y + 150, w, 3);             // 의자 높이 금색 띠
  ctx.fillStyle = GW.wains; ctx.fillRect(X, y + 153, w, 37);           // 아래 판넬 (네모 무늬 없이 단정하게)
  ctx.fillStyle = GW.wainsD; ctx.fillRect(X, y + 186, w, 4);           // 걸레받이 위 그늘 한 줄
  ctx.fillStyle = GW.base; ctx.fillRect(X, y + 190, w, 10);            // 걸레받이
  ctx.fillStyle = OUTLINE; ctx.fillRect(X, y + 199, w, 2);
}

// 나무 바닥 (엇갈린 마루 + 은은한 광택)
const GAL_PLANKS = ["#D8B07A", "#D1A770", "#DDB884", "#D4AB74"];
function drawGalleryFloor() {
  const top = 5 * TILE, bot = (GAL_ROWS - 1) * TILE, left = TILE, right = (GAL.cols - 1) * TILE;
  const ph = 20, pw = 80;
  const r0 = Math.max(0, Math.floor((cam.y - top) / ph)), r1 = Math.ceil((cam.y + canvas.height - top) / ph);
  for (let r = r0; r <= r1; r++) {
    const y = top + r * ph;
    if (y >= bot) break;
    const off = (r % 4) * 20;
    for (let x = left - off; x < right; x += pw) {
      const sx = Math.max(left, x), ex = Math.min(right, x + pw);
      if (ex - cam.x < 0 || sx - cam.x > canvas.width) continue;
      ctx.fillStyle = GAL_PLANKS[((x / pw | 0) * 7 + r * 3) & 3];
      ctx.fillRect(sx - cam.x, y - cam.y, ex - sx, ph);
      ctx.fillStyle = "rgba(94,63,37,0.22)";
      ctx.fillRect(sx - cam.x, y + ph - 1 - cam.y, ex - sx, 1);   // 줄 사이
      if (x >= left) ctx.fillRect(x - cam.x, y - cam.y, 1, ph);   // 이음새
    }
  }
}

// 복도 가운데 긴 양탄자 (짙은 초록 + 금색 테두리)
function drawGalleryRunner(row) {
  const x = 3 * TILE - cam.x, w = (GAL.cols - 6) * TILE, y = (row + 0.2) * TILE - cam.y, h = TILE * 1.6;
  ctx.fillStyle = HALL().runner; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = GW.gold; ctx.lineWidth = 2; ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  ctx.fillStyle = HALL().runnerDot;
  for (let xx = x + 40; xx < x + w - 20; xx += 80) { // 작은 마름모 무늬
    ctx.beginPath(); ctx.moveTo(xx, y + h / 2 - 8); ctx.lineTo(xx + 8, y + h / 2); ctx.lineTo(xx, y + h / 2 + 8); ctx.lineTo(xx - 8, y + h / 2); ctx.closePath(); ctx.fill();
  }
}

// 조명이 바닥에 비친 자리 (움직이지 않는다)
function drawGalleryFloorLight(cx, row) {
  const x = cx - cam.x, y = (row + 0.5) * TILE - cam.y;
  if (x < -120 || x > canvas.width + 120) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, 0.42);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 90);
  g.addColorStop(0, "rgba(255,240,200,0.34)"); g.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 90, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 위쪽 벽 왼쪽 끝의 세로 현수막 "마을 미술관"
function drawGalleryBanner() {
  const x = TILE + 8 - cam.x, y = 34 - cam.y, w = 2 * TILE - 16, h = 150;
  if (x > canvas.width || x + w < 0) return;
  ctx.fillStyle = "#946847"; ctx.fillRect(x - 4, y - 6, w + 8, 6);       // 걸이 막대
  ctx.fillStyle = HALL().banner; ctx.fillRect(x, y, w, h);                // 현수막 (미술관 보라, 디저트 전시관 딸기색)
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w / 2, y + h - 12); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h + 10); ctx.lineTo(x, y + h + 10); ctx.closePath();
  ctx.fillStyle = GW.paint; ctx.fill();                                    // 아래 제비꼬리
  ctx.strokeStyle = "#D9B45A"; ctx.lineWidth = 2; ctx.strokeRect(x + 4, y + 4, w - 8, h - 20);
  const chars = [...String(GAL.hallName || "마을 미술관").replace(/\s/g, "")].slice(0, 6); // 시트의 건물 이름을 세로로
  const boxTop = y + 4, boxH = h - 20;                       // 금색 테두리 안쪽
  const step = Math.min(25, (boxH - 12) / chars.length);     // 글자 한 칸 높이 (여섯 글자면 약 19)
  const size = Math.min(22, Math.floor(step - 2));           // 글자 크기 (여섯 글자면 약 17px)
  const startY = boxTop + (boxH - step * chars.length) / 2 + step / 2; // 테두리 안 가운데에 모은다
  ctx.fillStyle = "#FFF3D6"; ctx.font = "bold " + size + "px 'Malgun Gothic', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  chars.forEach((ch, i) => ctx.fillText(ch, x + w / 2, startY + i * step));
}

// 화분 (모퉁이) / 받침대 위의 금빛 빵 조각상 (오른쪽 끝 통로)
function drawGalleryPlant(c, r) {
  const x = (c + 0.5) * TILE - cam.x, y = (r + 1) * TILE - cam.y;
  if (x < -60 || x > canvas.width + 60) return;
  ctx.fillStyle = "rgba(60,40,20,0.22)"; ctx.beginPath(); ctx.ellipse(x, y - 2, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3F7A4E";
  for (const [dx, dy, rr] of [[-10, -40, 11], [9, -42, 12], [0, -54, 12], [-4, -30, 10], [8, -30, 9]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, rr, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#5C9A63";
  for (const [dx, dy, rr] of [[-8, -44, 6], [7, -47, 6], [1, -57, 5]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, rr, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#F2EDE4"; ctx.fillRect(x - 12, y - 24, 24, 20);           // 하얀 화분
  ctx.fillStyle = "#D9B45A"; ctx.fillRect(x - 12, y - 24, 24, 3);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x - 12, y - 24, 24, 20);
}
function drawGallerySculpture(c, r) {
  const x = (c + 0.5) * TILE - cam.x, y = (r + 1) * TILE - cam.y;
  if (x < -60 || x > canvas.width + 60) return;
  ctx.fillStyle = "rgba(60,40,20,0.22)"; ctx.beginPath(); ctx.ellipse(x, y - 2, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#F4EEE4"; ctx.fillRect(x - 15, y - 40, 30, 38);           // 하얀 받침대
  ctx.fillStyle = "#DCD2C2"; ctx.fillRect(x + 7, y - 40, 8, 38);
  ctx.fillStyle = "#FFFBF4"; ctx.fillRect(x - 18, y - 44, 36, 5);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x - 15, y - 40, 30, 38); ctx.strokeRect(x - 18, y - 44, 36, 5);
  ctx.drawImage(loafSprite(), x - 20, y - 78, 40, 36);                        // 금빛 식빵 조각상
}
// 유리 돔: 옅은 하늘빛으로 비치는 둥근 뚜껑 + 왼쪽 하얀 빛줄기 + 금색 손잡이 (움직이지 않는다)
function drawGlassDome(cx, baseY, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, baseY);
  ctx.lineTo(cx - w / 2, baseY - h * 0.55);
  ctx.quadraticCurveTo(cx - w / 2, baseY - h, cx, baseY - h);
  ctx.quadraticCurveTo(cx + w / 2, baseY - h, cx + w / 2, baseY - h * 0.55);
  ctx.lineTo(cx + w / 2, baseY);
  ctx.closePath();
  ctx.fillStyle = "rgba(205,232,245,0.38)"; ctx.fill();
  ctx.strokeStyle = "rgba(90,130,160,0.85)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.75)";                       // 빛줄기
  ctx.fillRect(cx - w / 2 + 3, baseY - h * 0.7, 2, h * 0.5);
  ctx.fillRect(cx - w / 2 + 6, baseY - h * 0.82, 2, 4);
  ctx.restore();
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(cx - 2, baseY - h - 4, 4, 4); // 손잡이
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(cx - 2, baseY - h - 4, 4, 4);
}
// 작은 딸기 케이크 (유리 돔 안)
function drawMiniCake(cx, baseY, w) {
  const h = Math.round(w * 0.55);
  ctx.fillStyle = "#FFF6EC"; ctx.fillRect(cx - w / 2, baseY - h, w, h);
  ctx.fillStyle = "#F7A8C4"; ctx.fillRect(cx - w / 2, baseY - h, w, 3); ctx.fillRect(cx - w / 2, baseY - Math.round(h / 2), w, 2);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(cx - w / 2, baseY - h, w, h);
  ctx.fillStyle = "#E8534C"; ctx.fillRect(cx - 2, baseY - h - 4, 4, 4);
}
// 디저트 전시관 모퉁이: 금색 받침발 → 가운데 금색 기둥 → 금테 접시 + 작은 케이크 + 유리 돔
function drawDessertStand(c, r) {
  const x = (c + 0.5) * TILE - cam.x, y = (r + 1) * TILE - cam.y;
  if (x < -60 || x > canvas.width + 60) return;
  ctx.fillStyle = "rgba(60,40,20,0.22)"; ctx.beginPath(); ctx.ellipse(x, y - 2, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#C9962F"; ctx.fillRect(x - 9, y - 6, 18, 4);                       // 받침발
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(x - 7, y - 8, 14, 2);
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(x - 2, y - 26, 4, 18);                     // 가운데 기둥 (바닥까지)
  ctx.fillStyle = "#F6D57A"; ctx.fillRect(x - 2, y - 26, 1, 18);
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x - 15, y - 30, 30, 4);                     // 접시
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(x - 15, y - 27, 30, 1);                     // 금테
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 9, y - 6, 18, 4); ctx.strokeRect(x - 2, y - 26, 4, 18); ctx.strokeRect(x - 15, y - 30, 30, 4);
  drawMiniCake(x, y - 30, 14);
  drawGlassDome(x, y - 30, 26, 26);
}
// 디저트 전시관 오른쪽 끝: 금색 띠를 두른 하얀 대리석 진열대 + 3단 머랭 케이크 + 큰 유리 돔
function drawDessertCake(c, r) {
  const x = (c + 0.5) * TILE - cam.x, y = (r + 1) * TILE - cam.y;
  if (x < -60 || x > canvas.width + 60) return;
  ctx.fillStyle = "rgba(60,40,20,0.22)"; ctx.beginPath(); ctx.ellipse(x, y - 2, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#F4EEE4"; ctx.fillRect(x - 16, y - 40, 32, 38);                    // 대리석 기둥
  ctx.fillStyle = "#E2D9CB"; ctx.fillRect(x + 8, y - 40, 8, 38);
  ctx.fillStyle = "rgba(170,160,150,0.35)"; ctx.fillRect(x - 10, y - 30, 1, 10); ctx.fillRect(x - 6, y - 22, 1, 8); ctx.fillRect(x + 2, y - 34, 1, 7); // 대리석 결
  ctx.fillStyle = "#FFFBF4"; ctx.fillRect(x - 19, y - 44, 38, 5); ctx.fillRect(x - 19, y - 5, 38, 4);
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(x - 19, y - 40, 38, 2); ctx.fillRect(x - 19, y - 7, 38, 2); // 금색 띠
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x - 16, y - 40, 32, 38); ctx.strokeRect(x - 19, y - 44, 38, 5);
  const tier = (w, h, yy) => { ctx.fillStyle = "#FFF6EC"; ctx.fillRect(x - w / 2, yy - h, w, h); ctx.fillStyle = "#F7A8C4"; ctx.fillRect(x - w / 2, yy - h, w, 3); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.strokeRect(x - w / 2, yy - h, w, h); };
  tier(26, 9, y - 44); tier(18, 8, y - 53); tier(11, 7, y - 61);
  ctx.fillStyle = "#E8534C"; ctx.fillRect(x - 2, y - 72, 4, 4);
  drawGlassDome(x, y - 44, 36, 36);
}
function galDecor() { // 막힌 칸이 되는 장식 [c, r, 종류]
  const W = GAL.cols;
  return [[1, 5, "plant"], [W - 2, 5, "plant"], [1, GAL_ROWS - 2, "plant"], [W - 2, GAL_ROWS - 2, "plant"], [W - 2, GAL_PART + 2, "statue"]];
}

function drawGalleryRoom(now) {
  const W = GAL.cols * TILE, H = GAL_ROWS * TILE;
  ctx.fillStyle = "#3E2A1A"; ctx.fillRect(0, 0, canvas.width, canvas.height); // 방 바깥
  drawGalleryFloor();
  // 양탄자는 액자 앞 줄 울타리 바로 아래 (작품을 보며 걷는 길·처음 서는 자리가 양탄자 위)
  drawGalleryRunner(GAL_FLOOR_UP - 0.25);
  drawGalleryRunner(GAL_FLOOR_DN - 0.25);
  // 위쪽 벽
  drawGalleryWall(0, TILE, W - TILE);
  drawGalleryBanner();
  // 양옆 벽과 아래쪽 벽 (짙은 나무 + 금색 선)
  ctx.fillStyle = GW.crown;
  ctx.fillRect(0 - cam.x, 0 - cam.y, TILE, H);
  ctx.fillRect(W - TILE - cam.x, 0 - cam.y, TILE, H);
  ctx.fillRect(0 - cam.x, H - TILE - cam.y, W, TILE);
  ctx.fillStyle = GW.gold;
  ctx.fillRect(TILE - 4 - cam.x, 0 - cam.y, 4, H - TILE);
  ctx.fillRect(W - TILE - cam.x, 0 - cam.y, 4, H - TILE);
  ctx.fillRect(TILE - cam.x, H - TILE - cam.y, W - 2 * TILE, 4);
  // 문 (아래쪽 벽): 열린 문 + 초록 발판 + 아래 화살표
  const dx = GAL_DOOR.c * TILE - cam.x, dy = H - TILE - cam.y, dw = GAL_DOOR.w * TILE;
  ctx.fillStyle = "#BFE3F2"; ctx.fillRect(dx + 4, dy, dw - 8, TILE);        // 바깥 하늘빛
  ctx.fillStyle = "#87B864"; ctx.fillRect(dx + 4, dy + TILE * 0.55, dw - 8, TILE * 0.45); // 바깥 풀밭
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.strokeRect(dx + 4, dy, dw - 8, TILE);
  ctx.fillStyle = "#9FDCC2"; ctx.fillRect(dx + 8, dy - 22, dw - 16, 18);      // 발판
  ctx.fillStyle = "#5B3A1E";
  const ax = dx + dw / 2, ay = dy - 13;
  ctx.beginPath(); ctx.moveTo(ax - 8, ay - 4); ctx.lineTo(ax + 8, ay - 4); ctx.lineTo(ax, ay + 5); ctx.closePath(); ctx.fill();

  // 위쪽 벽의 액자 + 바닥에 비친 조명 (가운데 벽 액자는 사람과 겹치는 순서에 맞춰 따로)
  for (const s of GAL.slots) if (!s.lower) { drawGalleryFloorLight(s.cx, 5.6); drawGalleryFrame(s, now); }
  // 위쪽 모퉁이 화분 (사람보다 뒤)
  for (const [c, r, k] of galDecor()) if (r === 5 && k === "plant") (HALL().decor === "stand" ? drawDessertStand : drawGalleryPlant)(c, r);
  // 줄 울타리 (위 복도)
  drawGalleryRope(6);
}

function drawGalleryRope(row) { // 액자 앞 줄 울타리: 금색 기둥 + 남색 줄
  const y = (row + 0.55) * TILE - cam.y;
  const x0 = 3 * TILE, x1 = (GAL_SLOT * GAL.K + 3) * TILE;
  ctx.strokeStyle = "#3F5E8F"; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = x0; x < x1; x += 2 * TILE) {
    const a = x - cam.x, b = Math.min(x1, x + 2 * TILE) - cam.x;
    ctx.moveTo(a, y - 14); ctx.quadraticCurveTo((a + b) / 2, y - 2, b, y - 14);
  }
  ctx.stroke();
  for (let x = x0; x <= x1; x += 2 * TILE) {
    const a = x - cam.x;
    ctx.fillStyle = "rgba(60,40,20,0.2)"; ctx.beginPath(); ctx.ellipse(a, y + 8, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#E0B24A"; ctx.fillRect(a - 3, y - 18, 6, 26);
    ctx.fillStyle = "#F6D57A"; ctx.fillRect(a - 3, y - 18, 2, 26);
    ctx.fillStyle = "#E0B24A"; ctx.beginPath(); ctx.arc(a, y - 19, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(a, y - 19, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#946847"; ctx.fillRect(a - 7, y + 6, 14, 4);
  }
}

function drawGalleryPartition(now) { // 가운데 벽 + 액자 + 아래 복도 줄 울타리
  const x0 = 3 * TILE - 8, x1 = (GAL_SLOT * GAL.K + 3) * TILE + 8;
  drawGalleryWall(GAL_PART * TILE, x0, x1);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.strokeRect(x0 - cam.x, GAL_PART * TILE - cam.y, x1 - x0, 200);
  for (const s of GAL.slots) if (s.lower) drawGalleryFloorLight(s.cx, 15.6);
  const empty = !GAL.works || !GAL.works.length;
  if (empty) drawGalleryNotice();
  else for (const s of GAL.slots) if (s.lower) drawGalleryFrame(s, now);
  drawGalleryRope(16);
}

/* ---------- 미술관 음악: 「미뉴에트 G장조」 (바흐 시대 곡, 저작권 없음. 앱이 직접 소리를 만든다) ----------
   - 미술관 안에서만, 소리가 켜져 있을 때만. 소리 끄기 → 바로 꺼진다
   - 작고 부드럽게 (세모파 멜로디 + 사인파 낮은음), 24초쯤 한 바퀴 돌고 다시 */
const GBGM_EIGHTH = 0.27; // 8분음표 길이(초)
const GBGM_VOL = 0.05;
// [음, 8분음표 개수]  (3/4박자 16마디)
const GBGM_MELODY = [
  ["D5", 2], ["G4", 1], ["A4", 1], ["B4", 1], ["C5", 1], ["D5", 2], ["G4", 2], ["G4", 2],
  ["E5", 2], ["C5", 1], ["D5", 1], ["E5", 1], ["F#5", 1], ["G5", 2], ["G4", 2], ["G4", 2],
  ["C5", 2], ["D5", 1], ["C5", 1], ["B4", 1], ["A4", 1], ["B4", 2], ["C5", 1], ["B4", 1], ["A4", 1], ["G4", 1],
  ["F#4", 2], ["G4", 1], ["A4", 1], ["B4", 1], ["G4", 1], ["A4", 6],
  ["D5", 2], ["G4", 1], ["A4", 1], ["B4", 1], ["C5", 1], ["D5", 2], ["G4", 2], ["G4", 2],
  ["E5", 2], ["C5", 1], ["D5", 1], ["E5", 1], ["F#5", 1], ["G5", 2], ["G4", 2], ["G4", 2],
  ["C5", 2], ["D5", 1], ["C5", 1], ["B4", 1], ["A4", 1], ["B4", 2], ["C5", 1], ["B4", 1], ["A4", 1], ["G4", 1],
  ["A4", 2], ["B4", 1], ["A4", 1], ["G4", 1], ["F#4", 1], ["G4", 6],
];
const GBGM_BASS = ["G3", "B3", "C4", "B3", "A3", "G3", "D3", "F#3", "G3", "B3", "C4", "B3", "A3", "G3", "D3", "G2"]; // 마디마다 하나
const gbgm = { master: null, timer: 0, notes: [] }; // notes: 미리 예약해 둔 음 (끌 때 모두 멈춘다)
function gbgmFreq(n) {
  const m = n.match(/^([A-G])(#?)(\d)$/);
  const semi = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
  return 440 * Math.pow(2, ((Number(m[3]) + 1) * 12 + semi - 69) / 12);
}
/* ---------- 음악 소리 다듬기: 오르골 같은 선율 + 하프 같은 부드러운 화음 + 방 안 같은 울림(잔향) ----------
   - 녹음 파일이 아니라 앱이 악보의 음으로 직접 만드는 소리 (저작권 걱정 없음)
   - 모든 배경 음악(미술관·캐롤)이 같은 길(musicBus)을 지나간다: 높은 소리를 살짝 깎고 은은하게 울린다 */
let musicBusNode = null;
function musicBus() {
  if (musicBusNode && musicBusNode.context === audioCtx) return musicBusNode;
  const inp = audioCtx.createGain();
  const lp = audioCtx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3400; lp.Q.value = 0.5;
  const conv = audioCtx.createConvolver();
  const len = Math.floor(audioCtx.sampleRate * 1.8), ir = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  conv.buffer = ir;
  const wet = audioCtx.createGain(); wet.gain.value = 0.28;
  inp.connect(lp); lp.connect(audioCtx.destination); lp.connect(conv); conv.connect(wet); wet.connect(audioCtx.destination);
  musicBusNode = inp;
  return inp;
}
// 악기 한 음. kind: "bell" 오르골 선율 / "harp" 화음 / "bass" 낮은음. st: gbgm 또는 carol (끌 때 모두 멈추려고 기록)
function musVoice(st, t, n, dur, kind, vol) {
  const f = gbgmFreq(n);
  const parts = kind === "bell" ? [[1, 1, "sine"], [2, 0.28, "sine"], [3, 0.08, "sine"], [4.01, 0.05, "sine"]]
    : kind === "harp" ? [[1, 1, "triangle"], [2, 0.18, "sine"]]
    : [[1, 1, "sine"], [2, 0.12, "sine"]];
  const ring = kind === "bell" ? Math.max(dur, 1.1) : kind === "harp" ? Math.max(dur, 0.9) : dur * 1.1; // 오르골·하프는 음이 끝나도 잠깐 울린다
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + (kind === "bass" ? 0.03 : 0.006));
  g.gain.exponentialRampToValueAtTime(0.0004, t + ring);
  g.connect(st.master);
  parts.forEach(([mul, amp, type], idx) => {
    const o = audioCtx.createOscillator(), a = audioCtx.createGain();
    o.type = type; o.frequency.value = f * mul; a.gain.value = amp;
    o.connect(a); a.connect(g);
    o.start(t); o.stop(t + ring + 0.05);
    st.notes.push(o);
    o.onended = () => {
      const i = st.notes.indexOf(o); if (i >= 0) st.notes.splice(i, 1);
      try { a.disconnect(); if (idx === 0) g.disconnect(); } catch (e) { /* 무시 */ }
    };
  });
}
// 낮은음 → 그 마디의 화음 (세 음)
const CHORD_OF = { G: ["G3", "B3", "D4"], B: ["G3", "B3", "D4"], C: ["C4", "E4", "G4"], A: ["A3", "C4", "E4"], D: ["D4", "F#4", "A4"], "F#": ["D4", "F#4", "A4"], F: ["F3", "A3", "C4"] };
function chordOf(n) { return CHORD_OF[n.replace(/\d/g, "")] || null; }

function gbgmNote(t, n, dur, type, vol) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = gbgmFreq(n);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.95);
  o.connect(g); g.connect(gbgm.master);
  o.start(t); o.stop(t + dur);
  gbgm.notes.push(o);
  o.onended = () => { const i = gbgm.notes.indexOf(o); if (i >= 0) gbgm.notes.splice(i, 1); try { g.disconnect(); } catch (e) { /* 무시 */ } };
}
// 녹음 파일 음악: 한 번 받아 두고(전시관마다) 끝없이 되풀이한다. 끄면 gbgm.notes에 넣어 둔 재생기가 함께 멈춘다
const musicBufs = {};
async function gbgmAudio(url) {
  try {
    if (!musicBufs[url]) {
      const res = await fetch(url);
      musicBufs[url] = await audioCtx.decodeAudioData(await res.arrayBuffer());
    }
    if (!gbgm.master || HALL().audio !== url) return; // 받는 사이에 껐거나 다른 전시관이면 틀지 않는다
    const buf = musicBufs[url], VOL = HALL().vol || 0.5; // 전시관마다 녹음 크기에 맞춘 소리 크기
    const src = audioCtx.createBufferSource(), g = audioCtx.createGain();
    const t0 = audioCtx.currentTime + 0.05, end = t0 + buf.duration;
    src.buffer = buf;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(VOL, t0 + 1);                   // 천천히 커지고
    g.gain.setValueAtTime(VOL, Math.max(t0 + 1, end - 3));
    g.gain.linearRampToValueAtTime(0, end);                         // 끝은 천천히 작아진다 (자른 곳이 뚝 끊기지 않게)
    src.connect(g); g.connect(gbgm.master);
    src.start(t0);
    src.onended = () => {
      const i = gbgm.notes.indexOf(src); if (i >= 0) gbgm.notes.splice(i, 1);
      try { g.disconnect(); } catch (e) { /* 무시 */ }
      if (gbgm.master && HALL().audio === url) gbgm.timer = setTimeout(gbgmLoop, 1500); // 1.5초 쉬고 처음부터
    };
    gbgm.notes.push(src);
  } catch (e) { /* 음악을 못 받아도 다른 기능은 그대로 */ }
}
function gbgmLoop() {
  if (!gbgm.master) return;
  if (HALL().audio) { gbgmAudio(HALL().audio); return; } // 녹음 파일이 있는 전시관
  const t0 = audioCtx.currentTime + 0.1;
  let t = t0;
  const E = GBGM_EIGHTH;
  for (const [n, len] of GBGM_MELODY) { musVoice(gbgm, t, n, len * E, "bell", GBGM_VOL); t += len * E; } // 오르골 선율
  GBGM_BASS.forEach((n, i) => { // 3박자: 1박 낮은음, 2·3박 하프 화음 (아래에서 위로 살짝 굴려서)
    const b = t0 + i * 6 * E;
    musVoice(gbgm, b, n, 2 * E, "bass", GBGM_VOL * 0.9);
    const ch = chordOf(n);
    if (ch) for (const beat of [2, 4]) ch.forEach((cn, k) => musVoice(gbgm, b + beat * E + k * 0.03, cn, 2 * E, "harp", GBGM_VOL * 0.3));
  });
  const loopSec = t - t0 + 2 * GBGM_EIGHTH * 3; // 한 바퀴 뒤 잠깐 쉬고 다시
  gbgm.timer = setTimeout(gbgmLoop, (loopSec - 0.3) * 1000);
}
function gbgmStart() {
  if (gbgm.master) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    gbgm.master = audioCtx.createGain();
    gbgm.master.gain.setValueAtTime(0, audioCtx.currentTime);
    gbgm.master.gain.linearRampToValueAtTime(1, audioCtx.currentTime + 1.5); // 천천히 커진다
    gbgm.master.connect(HALL().audio ? audioCtx.destination : musicBus()); // 녹음은 그대로, 앱이 만든 소리는 부드럽게 깎고 울리는 길로
    gbgmLoop();
  } catch (e) { gbgm.master = null; } // 소리를 쓸 수 없어도 다른 기능은 그대로
}
function gbgmStop(fast) {
  clearTimeout(gbgm.timer); gbgm.timer = 0;
  const m = gbgm.master;
  gbgm.master = null;
  if (!m) return;
  if (fast) { // 소리 끄기·다른 탭: 그 자리에서 바로. 예약해 둔 음도 모두 멈추고 연결을 끊는다
    const notes = gbgm.notes.splice(0);
    for (const o of notes) { try { o.onended = null; o.stop(); } catch (e) { /* 무시 */ } try { o.disconnect(); } catch (e) { /* 무시 */ } }
    try { m.gain.cancelScheduledValues(0); m.gain.value = 0; } catch (e) { /* 무시 */ }
    try { m.disconnect(); } catch (e) { /* 무시 */ }
    return;
  }
  try {
    const now = audioCtx.currentTime;
    m.gain.cancelScheduledValues(now);
    m.gain.setValueAtTime(m.gain.value, now);
    m.gain.linearRampToValueAtTime(0, now + (fast ? 0.05 : 0.6));
    const notes = gbgm.notes.splice(0); // 천천히 작아진 뒤 재생기도 모두 멈춘다 (녹음 파일은 계속 돌지 않게)
    setTimeout(() => {
      for (const o of notes) { try { o.onended = null; o.stop(); } catch (e) { /* 무시 */ } try { o.disconnect(); } catch (e) { /* 무시 */ } }
      try { m.disconnect(); } catch (e) { /* 무시 */ }
    }, 700);
  } catch (e) { /* 무시 */ }
}
/* ---------- 크리스마스 캐롤: 「징글벨」 (1857년 곡, 저작권 없음. 앱이 직접 소리를 만든다) ----------
   - 트리 근처의 [캐롤 듣기]를 눌렀을 때만 나온다 (전등과는 따로. 조용해야 하는 곳이 있어서 저절로 나오지 않는다)
   - 내 화면에서만. 트리에서 멀어지면 꺼지고, 다시 들으려면 다시 누른다
   - 트리에서 멀어질수록 작아지다가 꺼진다 (파티 음악과 같은 방식)
   - 소리 끄기·미술관·다른 탭이면 바로 꺼진다 */
const CAROL_Q = 0.3;          // 4분음표 길이(초)
const CAROL_VOL = 0.05;
const CAROL_NEAR_PX = 140, CAROL_FAR_PX = 420;
const CAROL_MELODY = [ // [음, 4분음표 개수]  후렴 16마디
  ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
  ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
];
const CAROL_BASS = ["C3", "C3", "C3", "C3", "F3", "C3", "G2", "G2", "C3", "C3", "C3", "C3", "F3", "C3", "G2", "C3"]; // 마디마다 (쿵-짝)
const carol = { master: null, timer: 0, notes: [], applied: 0, wanted: false }; // wanted: [캐롤 듣기]를 눌렀음
function carolNote(t, n, dur, type, vol, decay) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = gbgmFreq(n);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur, decay || dur) * 0.95);
  o.connect(g); g.connect(carol.master);
  o.start(t); o.stop(t + dur);
  carol.notes.push(o);
  o.onended = () => { const i = carol.notes.indexOf(o); if (i >= 0) carol.notes.splice(i, 1); try { g.disconnect(); } catch (e) { /* 무시 */ } };
}
function carolUp(n) { const m = n.match(/^([A-G]#?)(\d)$/); return m[1] + (Number(m[2]) + 1); } // 한 옥타브 위 (방울 소리)
// 실제 연주 녹음: 「Jingle Bells (90bpm)」 — Kevin MacLeod (incompetech.com), CC BY 3.0 (위키미디어 공용). 느리고 방울 소리가 들리는 연주
// CC BY라서 캐롤이 나오는 동안 버튼 아래에 "음악: Kevin MacLeod (CC BY 3.0)"을 보여 준다 (#carolCredit)
const CAROL_FILE = "music/carol_jinglebells_slow.mp3", CAROL_FILE_VOL = 0.5;
// 캐롤 파일(3MB)은 트리 가까이 오면 미리 받아 둔다 → [캐롤 듣기]를 누르면 바로 나온다
let carolBytes = null;
function carolPrefetch() {
  if (!carolBytes) carolBytes = fetch(CAROL_FILE).then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.arrayBuffer(); })
    .catch((e) => { carolBytes = null; throw e; });
  return carolBytes;
}
async function carolAudio() {
  const gen = carol.gen; // 받는 사이에 껐다 켜면 예전 것은 틀지 않는다 (캐롤이 두 겹으로 나오지 않게)
  try {
    if (!musicBufs[CAROL_FILE]) {
      if (!carol.toldWait) { carol.toldWait = true; showToast("징글벨을 준비하고 있어요. 잠깐만 기다려요."); }
      const bytes = await carolPrefetch();
      // 예전 사파리도 되게: 콜백 방식으로 풀기 (원본은 남겨 둔다)
      musicBufs[CAROL_FILE] = await new Promise((ok, no) => audioCtx.decodeAudioData(bytes.slice(0), ok, no));
      if (carol.master) showToast("징글벨이 나와요. 트리에서 멀어지면 꺼져요.");
    }
    if (!carol.master || gen !== carol.gen || carol.notes.length) return; // 받는 사이에 껐거나, 이미 나오고 있으면 틀지 않는다
    const buf = musicBufs[CAROL_FILE], src = audioCtx.createBufferSource(), g = audioCtx.createGain();
    const t0 = audioCtx.currentTime + 0.05, end = t0 + buf.duration;
    src.buffer = buf;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(CAROL_FILE_VOL, t0 + 1);
    g.gain.setValueAtTime(CAROL_FILE_VOL, Math.max(t0 + 1, end - 2)); g.gain.linearRampToValueAtTime(0, end);
    src.connect(g); g.connect(carol.master);
    src.start(t0);
    src.onended = () => {
      const i = carol.notes.indexOf(src); if (i >= 0) carol.notes.splice(i, 1);
      try { g.disconnect(); } catch (e) { /* 무시 */ }
      if (carol.master) carol.timer = setTimeout(carolLoop, 1500); // 끝나면 잠깐 쉬고 다시
    };
    carol.notes.push(src);
  } catch (e) { // 음악을 못 받으면 알려 주고 버튼을 [캐롤 듣기]로 되돌린다 (다른 기능은 그대로)
    if (carol.master) { carol.wanted = false; carolStop(); showToast("징글벨을 불러오지 못했어요. 다시 눌러 봐요."); }
  }
}
function carolLoop() {
  if (!carol.master) return;
  if (CAROL_FILE) { carolAudio(); return; } // 녹음 파일로 튼다 (아래 앱이 만든 소리는 쓰지 않는다)
  const t0 = audioCtx.currentTime + 0.1;
  let t = t0;
  for (const [n, len] of CAROL_MELODY) { musVoice(carol, t, n, len * CAROL_Q, "bell", CAROL_VOL); t += len * CAROL_Q; } // 오르골·방울 같은 선율
  CAROL_BASS.forEach((n, i) => { // 4박자: 1·3박 낮은음(쿵), 2·4박 하프 화음(짝)
    const b = t0 + i * 4 * CAROL_Q;
    musVoice(carol, b, n, CAROL_Q, "bass", CAROL_VOL * 0.85);
    musVoice(carol, b + 2 * CAROL_Q, n, CAROL_Q, "bass", CAROL_VOL * 0.7);
    const ch = chordOf(n);
    if (ch) for (const beat of [1, 3]) ch.forEach((cn, k) => musVoice(carol, b + beat * CAROL_Q + k * 0.02, cn, CAROL_Q, "harp", CAROL_VOL * 0.28));
  });
  carol.timer = setTimeout(carolLoop, (t - t0 + 2 * CAROL_Q - 0.3) * 1000);
}
function carolStart() {
  if (carol.master) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    carol.gen = (carol.gen || 0) + 1;
    carol.master = audioCtx.createGain();
    carol.master.gain.setValueAtTime(0, audioCtx.currentTime);
    carol.master.connect(audioCtx.destination); // 녹음은 그대로
    carol.applied = 0;
    carolLoop();
  } catch (e) { carol.master = null; }
}
function carolStop() { // 그 자리에서 바로: 예약해 둔 음도 모두 멈추고 연결을 끊는다
  clearTimeout(carol.timer); carol.timer = 0;
  const m = carol.master;
  carol.master = null;
  if (!m) return;
  for (const o of carol.notes.splice(0)) { try { o.onended = null; o.stop(); } catch (e) { /* 무시 */ } try { o.disconnect(); } catch (e) { /* 무시 */ } }
  try { m.gain.cancelScheduledValues(0); m.gain.value = 0; } catch (e) { /* 무시 */ }
  try { m.disconnect(); } catch (e) { /* 무시 */ }
}
function updateCarol() { // 매 프레임
  let v = 0;
  // 파티 중에도 된다: 트리는 식탁에서 멀어서 트리 앞에서는 파티 음악이 들리지 않는다
  if (carol.wanted && XMAS && soundEnabled() && !GAL.on && !document.hidden && !villageEl.classList.contains("hidden")) {
    const d = Math.hypot(me.x - (XMAS_TREE.c + 0.5) * TILE, me.y - (XMAS_TREE.r + 0.5) * TILE);
    v = d <= CAROL_NEAR_PX ? 1 : d >= CAROL_FAR_PX ? 0 : (CAROL_FAR_PX - d) / (CAROL_FAR_PX - CAROL_NEAR_PX);
  }
  if (v <= 0) { carol.wanted = false; if (carol.master) carolStop(); return; } // 멀어지거나 소리를 끄면 끝 (다시 들으려면 다시 누른다)
  if (!carol.master) carolStart();
  if (carol.master && Math.abs(v - carol.applied) >= 0.02) {
    try { carol.master.gain.setTargetAtTime(v, audioCtx.currentTime, 0.3); } catch (e) { /* 무시 */ }
    carol.applied = v;
  }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) { carol.wanted = false; carolStop(); } });
// [캐롤 듣기] / [캐롤 끄기] 버튼: 트리 가까이 있을 때만 보인다
function updateCarolBtn() {
  const btn = $("carolBtn");
  const d = XMAS ? Math.hypot(me.x - (XMAS_TREE.c + 0.5) * TILE, me.y - (XMAS_TREE.r + 1) * TILE) : Infinity;
  if (d <= TILE * 7 && !carolBytes && !musicBufs[CAROL_FILE]) carolPrefetch().catch(() => {}); // 트리 가까이 오면 미리 받아 둔다
  const show = !GAL.on && !me.sitting && d <= TILE * (btn.classList.contains("hidden") ? 2.4 : 2.8);
  const cr = $("carolCredit");
  if (!show) { if (!btn.classList.contains("hidden")) btn.classList.add("hidden"); if (!cr.classList.contains("hidden")) cr.classList.add("hidden"); return; }
  cr.classList.toggle("hidden", !carol.wanted); // 캐롤이 나오는 동안 음악 만든 사람 이름
  const label = carol.wanted ? "캐롤 끄기" : "캐롤 듣기";
  if (btn.dataset.label !== label || btn.classList.contains("hidden")) {
    btn.dataset.label = label;
    setBtnIcon(btn, carol.wanted ? "sound-off" : "sound-on", label);
    btn.classList.remove("hidden");
  }
  btn.style.left = ((XMAS_TREE.c + 0.5) * TILE - cam.x) + "px";
  btn.style.top = Math.min(canvas.height - 76, me.y + 44 - cam.y) + "px"; // 캐릭터 발밑 (트리 위 [전등] 버튼과 겹치지 않게)
  cr.style.left = btn.style.left;
  let crTop = btn.offsetTop + btn.offsetHeight + 6;             // 버튼 바로 아래
  if (crTop + 36 > canvas.height) crTop = btn.offsetTop - 40;      // 화면 아래 끝이면 버튼 위에
  cr.style.top = crTop + "px";
}
$("carolBtn").addEventListener("click", () => {
  if (carol.wanted) { carol.wanted = false; carolStop(); showToast("캐롤을 껐어요."); return; }
  // [캐롤 듣기]는 학생이 직접 고른 것이라, 소리가 꺼져 있으면 소리도 함께 켠다 (스피커 그림도 켜짐으로)
  const wasOff = !soundEnabled();
  if (wasOff) { soundPref = true; updateSoundBtn(); }
  wakeAudio(); // 누르는 그 순간에 소리 장치를 깨운다 (휴대폰)
  carol.wanted = true;
  carol.toldWait = false;
  if (musicBufs[CAROL_FILE]) showToast(wasOff ? "소리를 켰어요. 징글벨이 나와요." : "징글벨이 나와요. 트리에서 멀어지면 꺼져요.");
  else if (wasOff) showToast("소리를 켰어요.");
});

function updateGalleryMusic() { // 매 프레임: 소리가 켜져 있고 화면이 보이면 음악, 아니면 바로 끈다
  const want = GAL.on && GAL.kind !== "music" && soundEnabled() && !document.hidden; // 음악당은 친구들 노래만
  if (want && !gbgm.master) gbgmStart();
  else if (!want && gbgm.master) gbgmStop(true);
}

// 작품이 없을 때 (또는 불러오는 중·못 불러왔을 때) 가운데 벽의 큰 안내판
function drawGalleryNotice() {
  const H = HALL();
  const lines = GAL.failed ? [josaOf(H.word, "을", "를") + " 불러오지 못했어요.", "잠시 뒤에 다시 들어와 봐요."]
    : !GAL.works ? [josaOf(H.word, "을", "를") + " 불러오고 있어요."]
    : [H.empty];
  // 안내판은 화면 안에 다 보이게: 화면보다 넓지 않게, 내 캐릭터 쪽으로 (가운데 벽 밖으로는 안 나가게)
  const left = 3 * TILE + 10, right = (GAL_SLOT * GAL.K + 3) * TILE - 10;
  const visL = Math.max(left - cam.x, 16), visR = Math.min(right - cam.x, canvas.width - 16); // 화면에 보이는 가운데 벽
  const w = Math.max(160, Math.min(420, visR - visL)), h = 110;
  const cx = (visL + visR) / 2;
  const top = GAL_PART * TILE + 46 - cam.y;
  ctx.fillStyle = "#FFF9EC"; ctx.fillRect(cx - w / 2, top, w, h);
  ctx.strokeStyle = "#B8864E"; ctx.lineWidth = 8; ctx.strokeRect(cx - w / 2, top, w, h);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(cx - w / 2 - 4, top - 4, w + 8, h + 8);
  ctx.fillStyle = "#5B3A1E"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "bold 24px 'Malgun Gothic', sans-serif";
  const rows = [];
  for (const t of lines) for (const part of wrapLines(t, w - 28)) rows.push(part); // 좁은 화면이면 두 줄로
  rows.slice(0, 3).forEach((t, i, arr) => ctx.fillText(t, cx, top + h / 2 + (i - (arr.length - 1) / 2) * 32));
}

function drawGalleryFrame(s, now) {
  const F = s.frame, A = s.art, P = s.plate;
  const fx = F.x - cam.x, fy = F.y - cam.y;
  if (fx > canvas.width + 20 || fx + F.w < -20 || fy > canvas.height + 20 || P.y + P.h - cam.y < -20) return;
  const w = s.work;
  const near = nearTarget && nearTarget.type === "art" && nearTarget.s === s;
  // 액자 위 작은 금색 조명 + 벽에 비친 따뜻한 빛 (움직이지 않는다)
  ctx.save();
  ctx.translate(fx + F.w / 2, fy + 10); ctx.scale(1.15, 1);
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 95);
  glow.addColorStop(0, "rgba(255,246,214,0.55)"); glow.addColorStop(1, "rgba(255,246,214,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 95, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(fx + F.w / 2 - 14, fy - 18, 28, 8);
  ctx.fillStyle = "#946847"; ctx.fillRect(fx + F.w / 2 - 2, fy - 24, 4, 8);
  // 그림자 + 나무 틀 (가까이 가면 테두리만 살짝 밝아진다. 깜빡이지 않는다)
  ctx.fillStyle = "rgba(60,40,20,0.2)"; ctx.fillRect(fx + 4, fy + 5, F.w, F.h);
  const HF = HALL();
  ctx.fillStyle = near ? HF.frameNear : HF.frame; ctx.fillRect(fx, fy, F.w, F.h);
  ctx.fillStyle = near ? HF.frameLightNear : HF.frameLight; ctx.fillRect(fx, fy, F.w, 3); ctx.fillRect(fx, fy, 3, F.h);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(fx, fy, F.w, F.h);
  if (near) { ctx.strokeStyle = "#FFE08A"; ctx.lineWidth = 3; ctx.strokeRect(fx - 4, fy - 4, F.w + 8, F.h + 8); }
  // 액자 바탕
  const ax = A.x - cam.x, ay = A.y - cam.y;
  ctx.fillStyle = GAL_MAT; ctx.fillRect(ax, ay, A.w, A.h);
  ctx.fillStyle = "#5B3A1E"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (!w) { // 빈 액자
    ctx.fillStyle = "rgba(122,82,54,0.12)"; ctx.fillRect(ax + 10, ay + 10, A.w - 20, A.h - 20);
  } else if (w.state === "ok" && w.img) {
    // 비율 그대로 액자 안에 (찌그러지지 않게). 남는 자리는 액자 바탕색
    const iw = w.img.naturalWidth, ih = w.img.naturalHeight, PAD = 4; // 액자 바탕 안쪽 여백
    const k = Math.min((A.w - PAD * 2) / iw, (A.h - PAD * 2) / ih);
    const dw = Math.round(iw * k), dh = Math.round(ih * k);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(w.img, Math.round(ax + (A.w - dw) / 2), Math.round(ay + (A.h - dh) / 2), dw, dh);
    ctx.imageSmoothingEnabled = false;
  } else if (w.state === "fail") {
    ctx.font = "bold 18px 'Malgun Gothic', sans-serif";
    [josaOf(HALL().pic, "을", "를"), "불러오지", "못했어요"].forEach((t, i) => ctx.fillText(t, ax + A.w / 2, ay + A.h / 2 + (i - 1) * 24));
  } else { // 불러오는 중: 점 세 개 (움직이지 않는다)
    ctx.fillStyle = "#C9A77E";
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(ax + A.w / 2 + i * 18, ay + A.h / 2, 5, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.strokeStyle = "rgba(74,46,20,0.5)"; ctx.lineWidth = 1; ctx.strokeRect(ax + 0.5, ay + 0.5, A.w - 1, A.h - 1);
  // 작품 설명 카드: 액자 아래 작은 크림색 카드 (작품 이름 두 줄까지 + 닉네임). 항상 보인다
  if (!w) return;
  const CW = F.w, padX = 8, LH = 14; // 액자와 같은 너비
  ctx.font = "bold 12px 'Malgun Gothic', sans-serif";
  const tLines = w.title ? galWrap(w.title, CW - padX * 2, 2) : []; // 제목이 없으면 제목 줄을 그리지 않는다
  const nick = w.nick || "";
  if (!tLines.length && !nick) return;                               // 제목도 닉네임도 없으면 카드를 달지 않는다
  const ch = 4 + tLines.length * LH + (nick ? 13 : 0) + 3;            // 가장 커도 44 → 벽(걸레받이 위) 안에 들어간다
  const cx = (F.x + F.w / 2) - cam.x, cy = F.y + F.h - cam.y;        // 액자 바로 아래에 딱 붙인다
  ctx.fillStyle = "rgba(60,40,20,0.15)"; ctx.fillRect(cx - CW / 2 + 3, cy + 2, CW, ch); // 살짝 그림자 (액자 그림자와 같은 쪽)
  ctx.fillStyle = "#FFF8E8"; ctx.fillRect(cx - CW / 2, cy, CW, ch);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(cx - CW / 2, cy, CW, ch); // 액자와 같은 테두리
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#4A2E14";
  tLines.forEach((t, i) => ctx.fillText(t, cx, cy + 4 + LH / 2 + i * LH));
  if (nick) {
    ctx.font = "11px 'Malgun Gothic', sans-serif"; ctx.fillStyle = "#8A6A48";
    ctx.fillText(galFitText(nick, CW - padX * 2), cx, cy + 4 + tLines.length * LH + 6.5);
  }
}
// 글을 maxW 너비로 나눈다 (띄어쓰기에서 먼저, 안 되면 글자 단위). maxLines를 넘으면 마지막 줄 끝에만 "…"
function galWrap(text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  const push = (t) => { lines.push(t); };
  for (const wd of words) {
    const tryT = cur ? cur + " " + wd : wd;
    if (ctx.measureText(tryT).width <= maxW) { cur = tryT; continue; }
    if (cur) { push(cur); cur = ""; }
    if (ctx.measureText(wd).width <= maxW) { cur = wd; continue; }
    let piece = ""; // 띄어쓰기 없이 긴 낱말은 글자 단위로
    for (const c of wd) {
      if (ctx.measureText(piece + c).width > maxW && piece) { push(piece); piece = c; } else piece += c;
    }
    cur = piece;
  }
  if (cur) push(cur);
  if (lines.length <= maxLines) return lines;
  const out = lines.slice(0, maxLines);
  out[maxLines - 1] = galFitText(lines.slice(maxLines - 1).join(" ") + "…", maxW).replace(/……$/, "…");
  if (!out[maxLines - 1].endsWith("…")) out[maxLines - 1] = galFitText(out[maxLines - 1] + "…", maxW);
  return out;
}

/* ============================================================
   마을 음악당 (콘서트홀) — 나만의 공연장
   - 객석에는 NPC 관객들이 늘 앉아 있다. 공연 중에는 들썩이고, 가끔 하트를 보낸다. 끝나면 다 같이 박수
   - [무대에 올라가기]: 내 노래가 있으면 내 캐릭터가 무대에 올라가 내 노래를 처음부터 부른다 (횟수 제한 없음)
   - [친구 노래 듣기]: 노래 카드를 골라 객석에서 듣는다. 그 친구 캐릭터가 무대에서 노래한다 (닉네임을 모르면 크림빵 마스코트)
     맨 위 [차례대로 듣기]는 1번부터 이어서 듣는다
   - 객석에 있는 친구 캐릭터는 보인다 (앉으면 뒷모습). 무대는 각자 자기 공연이라 무대 위 친구는 보이지 않는다. 박수·횟수는 저장하지 않는다
   ============================================================ */
const MUS_W = 22;                                    // 방 가로 칸
const MUS_ROWS = 16;                                 // 0~5 무대, 6 무대 앞, 7·9·11 의자, 8·10·12 통로, 13~14 뒤, 15 아래 벽(문)
const MUS_VOL = 0.55;
// 노래마다 녹음 크기가 달라서, 평균 소리를 재서 비슷한 크기로 맞춘다 (곡·연주는 그대로)
const MUS_TARGET_RMS = 0.078; // 미술관 미뉴에트를 0.55로 틀 때쯤의 크기
const musGainOf = new WeakMap();
function musSongGain(buf) {
  let g = musGainOf.get(buf);
  if (g !== undefined) return g;
  let pk = 0, ss = 0, n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i += 3) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > pk) pk = v; ss += v * v; n++; }
  }
  const rms = n ? Math.sqrt(ss / n) : 0;
  g = rms > 0.0005 ? MUS_TARGET_RMS / rms : MUS_VOL;
  if (pk > 0) g = Math.min(g, 0.95 / pk); // 너무 커서 소리가 깨지지 않게
  g = Math.max(0.2, Math.min(6, g));
  musGainOf.set(buf, g);
  return g;
}
// 노래 파일에서 실제로 소리가 나는 구간 [시작 초, 끝 초] (앞뒤 조용한 부분은 빼고). 춤은 이 구간에서만 춘다
const musSpanOf = new WeakMap();
function musSoundSpan(buf) {
  let sp = musSpanOf.get(buf);
  if (sp) return sp;
  const d = buf.getChannelData(0), W = 1024, n = Math.floor(d.length / W);
  const lv = new Float32Array(n);
  let pk = 0;
  for (let w = 0; w < n; w++) {
    let a = 0;
    for (let i = w * W; i < (w + 1) * W; i += 4) a += d[i] < 0 ? -d[i] : d[i];
    lv[w] = a / (W / 4); if (lv[w] > pk) pk = lv[w];
  }
  const thr = pk * 0.08; // 가장 큰 소리의 8%보다 커야 "소리가 난다"
  let a = 0, b = n - 1;
  while (a < n && lv[a] < thr) a++;
  while (b > a && lv[b] < thr) b--;
  sp = [a * W / buf.sampleRate, (b + 1) * W / buf.sampleRate];
  musSpanOf.set(buf, sp);
  return sp;
}
const MUS_CURTAIN_SEC = 2.5;                         // 커튼이 열리고 닫히는 시간
const MUS_STAGE = { x: 11 * TILE, y: 4.75 * TILE };  // 무대 가운데 (노래하는 자리)
const MUS_STAGE_FRONT = 5.3 * TILE;                  // 무대 앞 끝
const MUS_FLOOR = 6;                                 // 객석 바닥이 시작하는 줄
const MUS_SEAT_ROWS = [8, 10, 12];                   // 객석 의자 줄 (무대 앞 조명 줄과 떨어지게 한 줄 아래)
const MUS_WALK_TOP = 7;                              // 걸을 수 있는 맨 앞 줄 (6줄은 무대 앞 조명 바로 아래라 못 간다)
const MUS_SEAT_BLOCKS = [[3, 9], [12, 18]];          // 가운데 통로(10~11칸)를 사이에 둔 객석 두 덩이
const MUS_BENCHES = [];
for (const r of MUS_SEAT_ROWS) for (const [c0, c1] of MUS_SEAT_BLOCKS) {
  const seats = [];
  for (let c = c0; c <= c1; c++) seats.push({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE });
  MUS_BENCHES.push({ mus: true, c: c0, r, w: c1 - c0 + 1, seats, sitUp: true, exitUp: true }); // 무대를 보고 앉는다 (뒷모습). 등받이가 뒤에 있어서 앞 통로로 드나든다
}
const MUS_MY_SEAT = [0, 6];                          // [친구 노래 듣기]를 고르면 내가 앉는 자리 (첫 줄 가운데 통로 옆)
// NPC 관객: [의자 줄, 자리, 빵, 색, 소품]
const MUS_AUD = [
  // 소품을 골고루 (뒤에서도 보이는 머리 소품·목도리). 몇 명은 맨머리로 둔다
  [0, 4, "loaf", 4, "chefhat"], [0, 1, "bun", 3, "flowerpin"], [1, 2, "croissant", 1, "ribbon"], [1, 5, "donut", 5, "snowhatg"],
  [2, 2, "baguette", 0, "scarf"], [2, 5, "bagel", 2, "headphone"], [3, 1, "bun", 1, "snowhatr"], [3, 4, "loaf", 3, ""],
  [4, 3, "croissant", 4, "snowhatgy"], [5, 2, "donut", 0, "ribbon"], [5, 5, "bun", 5, "scarf"],
].map(([bi, si, bread, colorIdx, prop], i) => {
  const b = MUS_BENCHES[bi], s = b.seats[si];
  return { name: "", bread, colorIdx, prop: keepProp(prop), x: s.x, y: s.y, dir: "up", moving: false, musSeat: b, blinkSeed: 300 + i * 517, ph: i * 1.7 };
});
if (MUS_AUD[0]) MUS_AUD[0].clothes = "#8C8CA0"; // 맨 앞 셰프모자 관객은 촌장님 (회색 옷)
function musSeatTaken(s) { return MUS_AUD.some((a) => Math.abs(a.x - s.x) < 7 && Math.abs(a.y - s.y) < 7); }
// [친구 노래 듣기]로 앉을 자리: 첫 줄 가운데에서 가장 가까운 빈자리 (NPC 관객·객석 친구 자리는 뺀다)
function musFreeSeat() {
  const b0 = MUS_BENCHES[MUS_MY_SEAT[0]], s0 = b0.seats[MUS_MY_SEAT[1]];
  let best = null, bd = Infinity;
  for (const b of MUS_BENCHES) for (const s of b.seats) {
    if (musSeatTaken(s) || friends.some((f) => f.remote && Math.hypot(f.x - s.x, f.y - s.y) < 7)) continue;
    const d = Math.hypot(s.x - s0.x, (s.y - s0.y) * 1.5); // 앞줄을 조금 더 좋아한다
    if (d < bd) { bd = d; best = { b, s }; }
  }
  return best || { b: b0, s: s0 };
}

const MUS = {
  songs: null, ver: "", loading: false, failed: false, show: null, n: 0,
  bufs: {}, loadingId: "", badIds: {}, src: null, gain: null, playKey: "", t0: 0, off0: 0,
  hearts: [], notes: [], noteAt: 0, audAt: 0, actor: null,
};

function musBlocked(c, r) {
  if (c <= 0 || c >= MUS_W - 1 || r < MUS_WALK_TOP || r >= GAL_ROWS - 1) return true;     // 벽·무대·무대 앞 조명 줄
  if (MUS_SEAT_ROWS.includes(r)) for (const [c0, c1] of MUS_SEAT_BLOCKS) if (c >= c0 && c <= c1) return true; // 의자
  return false;
}

async function musFetch() {
  if (MUS.loading) return;
  if (!ONLINE()) { MUS.songs = MUS.songs || []; MUS.failed = false; return; }
  MUS.loading = true;
  const res = await apiGet({ action: "art", class: CLASS, kind: "music" });
  MUS.loading = false;
  if (!res || !res.ok || !Array.isArray(res.songs)) { if (!MUS.songs) MUS.failed = true; return; }
  MUS.failed = false;
  MUS.ver = String(res.ver || "");
  MUS.songs = res.songs.filter((s) => s && s.id).slice(0, 40).map((s) => ({
    id: String(s.id), title: String(s.title || "").trim(), nick: String(s.nick || "").trim(),
    desc: String(s.desc || "").trim(), // 노래 소개 (음악 출처 등). 노래가 나오는 동안 화면 아래에 보여 준다
    spot: s.spot === "piano" || s.spot === "dance" ? s.spot : "mic", // 공연자리 (노래마다: 피아노 / 마이크 / 춤)
    outfit: ["tutu", "balletm", "tux", "dress"].includes(s.outfit) ? s.outfit : "", // 공연의상 (노래마다: 원래 옷 / 여자 발레복 / 남자 발레복 / 턱시도 / 드레스)
    ch: s.ch && typeof s.ch === "object" ? s.ch : null,
  }));
}
function musMySongs() { return (MUS.songs || []).filter((s) => s.nick && s.nick === me.name); }

/* ---------- 노래 받기 (지금 곡·다음 곡만 둔다) ---------- */
function musB64ToBuf(b64) {
  const bin = atob(b64), n = bin.length, u = new Uint8Array(n);
  for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
async function musLoad(id) {
  if (!id || MUS.bufs[id] || MUS.loadingId) return;
  if (MUS.badIds[id] && Date.now() - MUS.badIds[id] < 30000) return;
  MUS.loadingId = id;
  try {
    // 노래 파일은 커서 받는 데 몇 초~십몇 초 걸린다. 40초가 지나도 답이 없으면 못 받은 것으로 본다 (안내판이 계속 "불러오고 있어요"에 머물지 않게)
    const res = await Promise.race([apiGet({ action: "song", class: CLASS, id }), new Promise((ok) => setTimeout(() => ok(null), 40000))]);
    if (!res || !res.ok || !res.b64) throw new Error("song");
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ab = musB64ToBuf(res.b64);
    MUS.bufs[id] = await new Promise((ok, no) => audioCtx.decodeAudioData(ab, ok, no));
    musSongGain(MUS.bufs[id]);
    musBeatAnalyze(id); // 빠르기 목록에 없는 곡이면 박자를 한 번 찾아 둔다 (따로 도는 일꾼이 해서 화면이 멈추지 않는다)
    delete MUS.badIds[id];
  } catch (e) {
    MUS.badIds[id] = Date.now();
  } finally { MUS.loadingId = ""; }
}

/* ---------- 소리 ---------- */
function musStopAudio() {
  const s = MUS.src, g = MUS.gain;
  MUS.src = null; MUS.gain = null; MUS.playKey = "";
  if (!s) return;
  try { const t = audioCtx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.25); } catch (e) { /* 무시 */ }
  setTimeout(() => {
    try { s.onended = null; s.stop(); } catch (e) { /* 무시 */ }
    try { s.disconnect(); g.disconnect(); } catch (e) { /* 무시 */ }
  }, 300);
}
// 공연 중이면 노래를 공연 시간(off)에 맞춰 튼다. 소리를 껐다 켜도 그 자리부터
function musUpdateAudio() {
  const S = MUS.show;
  const want = GAL.on && GAL.kind === "music" && soundEnabled() && !document.hidden && S && S.phase === "play";
  if (!want) { if (MUS.src) musStopAudio(); return; }
  const buf = MUS.bufs[S.song.id];
  if (!buf) return;
  if (!audioCtx || audioCtx.state !== "running") { try { audioCtx && audioCtx.resume(); } catch (e) { /* 무시 */ } return; }
  const key = S.song.id + "#" + S.n;
  if (MUS.src && MUS.playKey === key) {
    const at = audioCtx.currentTime - MUS.t0 + MUS.off0;
    if (Math.abs(at - S.off) < 1.5) return; // 잘 맞게 나오는 중
  }
  if (MUS.src) musStopAudio();
  if (S.off >= buf.duration - 0.3) return;
  try {
    const src = audioCtx.createBufferSource(), g = audioCtx.createGain();
    const t0 = audioCtx.currentTime + 0.05;
    src.buffer = buf;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(musSongGain(buf), t0 + (S.off < 0.5 ? 0.15 : 0.6));
    src.connect(g); g.connect(audioCtx.destination);
    src.start(t0, S.off);
    MUS.src = src; MUS.gain = g; MUS.playKey = key; MUS.t0 = t0; MUS.off0 = S.off;
  } catch (e) { MUS.src = null; }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) musStopAudio(); });

/* ---------- 공연 시작·진행·끝 ----------
   phase: load(노래 받는 중, 커튼 닫힘) → open(커튼 열림) → play(노래) → end(박수) → close(커튼 닫힘) */
function musStartShow(song, mine, queueIdx) {
  if (!song) return;
  closeModals();
  musStopAudio();
  MUS.n++;
  MUS.show = { song, mine: !!mine, phase: "load", t: 0, off: 0, n: MUS.n, queue: queueIdx === undefined ? -1 : queueIdx };
  for (const k of Object.keys(MUS.bufs)) if (k !== song.id) delete MUS.bufs[k]; // 휴대폰 메모리: 지금 곡만
  const n = MUS.n;
  const spot = mine ? musShowSpot(MUS.show) : "mic", P = musSpotXY(spot);
  if (mine) { // 객석 오른쪽 옆문으로 걸어 나가서 → 무대 옆 커튼 뒤로 간다 (커튼이 열리면 거기서 걸어 나온다)
    if (me.sitting) standUp();
    me.path = []; pendingGal = null; me.stageMove = null;
    const S = MUS.show;
    musWalkToSideDoor(() => {
      MUS.doorT = performance.now();
      setTimeout(() => {
        if (MUS.show !== S) return; // 걸어가는 사이 공연을 그만뒀다 → 문 앞에 그대로 있는다
        me.backstage = true; me.x = MUS_WING.x; me.y = MUS_WING.y; me.dir = "left";
        S.atFront = true; S.dressed = true; // 무대 뒤에서 공연 옷으로 갈아입는다
        if (ONLINE() && me.id) sendMyPos(true);
      }, REDUCED ? 0 : 350);
    });
  }
  else if (!me.sitting && !(song.nick && song.nick === me.name)) { // 첫 줄 가운데 쪽 빈자리에 앉는다 (내 노래면 걸어가지 않는다: 무대에 등장하는 내 모습만 보인다) (관객·친구가 앉은 자리는 비켜 앉는다)
    const { b, s } = musFreeSeat();
    musWalkTo(s.x, s.y - 40, () => { sitDown(b); }); // 의자 앞 통로에서 앉는다
  }
  if (!soundEnabled()) showToast("오른쪽 위 스피커를 켜면 노래가 들려요.");
}
function musStopShow(msg) {
  const S = MUS.show;
  if (!S) return;
  musStopAudio();
  if (S.phase === "play" || S.phase === "open" || S.phase === "end") { S.phase = "close"; S.t = 0; S.queue = -1; }
  else { MUS.show = null; if (me.onStage) musLeaveStage(); else if (me.backstage) musReappear(); }
  if (msg) showToast(msg);
}
function musUpdateShow(dt) {
  const S = MUS.show;
  if (!S) return;
  S.t += dt;
  if (S.phase === "load") {
    if (MUS.bufs[S.song.id]) { if (!S.mine || S.atFront) { S.phase = "open"; S.t = 0; } } // 내 공연은 무대 뒤에 들어간 다음에 커튼이 열린다 (노래를 이미 받아 둔 두 번째 공연도)
    else if (MUS.badIds[S.song.id] && !MUS.loadingId) { MUS.show = null; showToast("노래를 불러오지 못했어요. 잠시 뒤에 다시 해 봐요."); if (me.onStage) musLeaveStage(); else if (me.backstage) musReappear(); } // 못 받았다 (노래를 받다가 멈추면 musLoad가 40초 뒤에 그만 기다린다)
    else musLoad(S.song.id);
  } else if (S.phase === "open") {
    if (S.t >= (REDUCED ? 0.3 : MUS_CURTAIN_SEC)) {
      if (!S.mine) { S.phase = "play"; S.t = 0; S.off = 0; }
      else if (S.atFront && !S.entering) { // 내 공연: 커튼이 다 열린 다음 무대로 걸어 올라가서 → 자리에 서면 옷이 바뀌고 노래 시작
        S.entering = true;
        const spot = musShowSpot(S), P = musSpotXY(spot);
        me.backstage = false; me.x = MUS_WING.x; me.y = MUS_WING.y;
        musMoveMe(P.x, P.y, () => {
          me.onStage = true; me.dir = spot === "piano" ? "left" : "down";
          if (spot === "piano") me.musSeat = MUS_PIANO_SIT; // 피아노 의자에 앉는다
          if (MUS.show === S && S.phase === "open") { S.phase = "play"; S.t = 0; S.off = 0; }
          else musLeaveStage(); // 걸어가는 사이 공연을 그만뒀다 → 무대에 갇히지 않게 들어간다
        }, false);
      }
    }
  } else if (S.phase === "play") {
    S.off += dt;
    const buf = MUS.bufs[S.song.id];
    if (buf && S.queue >= 0 && buf.duration - S.off < 60) { // 차례대로 듣기: 다음 곡을 미리 받는다
      const L = MUS.songs || [], nx = L[(S.queue + 1) % L.length];
      if (nx && nx.id !== S.song.id) musLoad(nx.id);
    }
    if (!buf || S.off >= buf.duration) {
      S.phase = "end"; S.t = 0;
      musStopAudio();
      musSpawnHearts(10, null);                 // 다 같이 박수
      for (const a of MUS_AUD) musSpawnHearts(1, a);
    }
  } else if (S.phase === "end") {
    if (S.t >= 3.5) {
      if (S.mine && me.onStage && !S.exiting) { S.exiting = true; musLeaveStage(() => { if (MUS.show === S && S.phase === "end") { S.phase = "close"; S.t = 0; } }); }
      else if (!S.mine || !me.onStage && !me.stageMove) { S.phase = "close"; S.t = 0; }
    }
  } else if (S.phase === "close") {
    if (S.t >= (REDUCED ? 0.3 : MUS_CURTAIN_SEC)) {
      const L = MUS.songs || [], next = S.queue >= 0 && L.length ? L[(S.queue + 1) % L.length] : null;
      MUS.show = null;
      if (me.onStage) musLeaveStage(); else if (me.backstage) musReappear();
      if (next && S.queue + 1 < L.length) musStartShow(next, false, S.queue + 1); // 마지막 곡까지 듣고 멈춘다
    }
  }
}
// 내 공연: 무대에 올라섰지만 커튼이 아직 닫혀 있다 → 커튼 뒤에 숨어 기다린다 (이름표도 숨김)
// 친구 노래 듣기에서 내 노래가 나온다: 무대 위에 내 모습이 서 있는 동안 객석의 나는 잠깐 숨는다 (반짝 사라졌다가 끝나면 반짝 나타난다)
// 친구 노래가 내 화면 무대에서 나오는 동안: 객석에 앉은 그 친구(노래 주인공)도 잠깐 숨는다 (본인 화면과 똑같이)
function musFriendIsActor(ch) {
  const S = MUS.show;
  return !!(GAL.on && GAL.kind === "music" && ch && ch.remote && S && !S.mine && S.song && S.song.ch && S.song.nick && S.song.nick === ch.name && musCurtain() > 0.02);
}
function musMeIsActor() {
  const S = MUS.show;
  return !!(GAL.on && GAL.kind === "music" && S && !S.mine && !me.onStage && !me.backstage && S.song && S.song.nick && S.song.nick === me.name && musCurtain() > 0.02);
}
function musMeBehindCurtain() {
  return !!(GAL.on && GAL.kind === "music" && MUS.show && MUS.show.mine && me.onStage && !me.stageMove && musCurtain() <= 0.02);
}
function musCurtain() { // 0 닫힘 ~ 1 열림
  const S = MUS.show;
  if (!S || S.phase === "load") return 0;
  if (S.phase === "play" || S.phase === "end") return 1;
  const k = Math.min(1, S.t / (REDUCED ? 0.3 : MUS_CURTAIN_SEC));
  return S.phase === "open" ? (REDUCED ? 1 : k) : (REDUCED ? 0 : 1 - k);
}

/* ---------- 내 캐릭터: 무대·자리로 폴짝 이동 ---------- */
function musMoveMe(tx, ty, after, hop = true) {
  if (me.sitting) standUp();
  me.path = []; pendingGal = null;
  keys.left = keys.right = keys.up = keys.down = false;
  me.onStage = false; me.musSeat = null; me.pose = null;
  const d = Math.hypot(tx - me.x, ty - me.y);
  me.stageMove = { fx: me.x, fy: me.y, tx, ty, t: 0, after, hop, dur: hop ? Math.max(0.35, Math.min(0.5, d / PLAYER_SPEED)) : Math.max(0.15, d / PLAYER_SPEED) }; // 폴짝은 계단 한 칸만큼 짧게
}
// 객석에서 걸어갈 길: 의자 줄 → 아래 통로 → 가운데 통로 → 목표 줄 → 목표. 무대로 오를 때만 마지막에 폴짝
const MUS_AISLE_X = 11 * TILE;
function musWalkTo(tx, ty, after) {
  if (me.sitting) standUp();
  let x = me.x, y = me.y;
  const pts = [];
  const r = Math.floor(y / TILE);
  if (MUS_SEAT_ROWS.includes(r)) { y = (r - 0.5) * TILE; pts.push([x, y]); } // 의자 줄에서 앞(무대 쪽) 통로로 나온다 (등받이를 통과하지 않게)
  const toStage = ty < MUS_FLOOR * TILE;
  const ay = toStage ? (MUS_WALK_TOP + 0.5) * TILE : ty;
  if (Math.abs(ay - y) > 4) {
    if (Math.abs(x - MUS_AISLE_X) > 2) { x = MUS_AISLE_X; pts.push([x, y]); }
    y = ay; pts.push([x, y]);
  }
  if (toStage && Math.abs(x - MUS_AISLE_X) > 2) { x = MUS_AISLE_X; pts.push([x, y]); }
  // 무대로 갈 때: 무대 앞까지 걸어가서 → 무대 끝으로 올라서고 → 무대 위를 걸어서 자리로 (날아가지 않게)
  if (toStage) { y = MUS_STAGE_FRONT - 8; pts.push([x, y]); }
  const step = (i) => {
    if (i >= pts.length) { musMoveMe(tx, ty, after, false); return; }
    musMoveMe(pts[i][0], pts[i][1], () => step(i + 1), false); // 무대에도 걸어서 올라간다 (뛰지 않는다)
  };
  step(0);
}
// 무대 옆(오른쪽 커튼 뒤) 대기 자리: 공연자는 여기서 나오고 여기로 들어간다
const MUS_WING = { x: 19.6 * TILE, y: 4.4 * TILE };
const MUS_STEP_LINES = [9 * TILE, 11 * TILE, 13 * TILE]; // 계단 턱 (계단식 객석 그림과 같은 줄)
function musStepBob(y) {
  if (REDUCED) return 0;
  for (const L of MUS_STEP_LINES) { const d = Math.abs(y - L); if (d < 12) return Math.sin((1 - d / 12) * Math.PI / 2) * 5; }
  return 0;
}
function musPoof(x, y) { // 반짝 (사라지거나 나타날 때)
  if (REDUCED) return;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; MUS.notes.push({ x: x + Math.cos(a) * 24, y: y - 26 + Math.sin(a) * 20, t: 0, life: 0.9, ch: i % 2 ? "✦" : "✧" }); }
}
// 객석 오른쪽 벽의 옆문 (무대 가까이): 공연하러 갈 때 여기로 나가고, 끝나면 여기로 들어온다
const MUS_SIDE_DOOR = { x: (MUS_W + 0.6) * TILE, y: 7.55 * TILE }; // 문을 지나 벽 너머 (여기까지 걸어가면 안 보인다)
const MUS_SIDE_LANE = 19.6 * TILE; // 오른쪽 끝 통로 (의자 덩이 바깥)
function musWalkToSideDoor(after) { // 지금 자리 → 앞 통로 → 오른쪽 끝 통로 → 옆문
  if (me.sitting) standUp();
  let y = me.y;
  const pts = [];
  const r = Math.floor(y / TILE);
  if (MUS_SEAT_ROWS.includes(r) && me.x < MUS_SIDE_LANE - TILE) { y = (r - 0.5) * TILE; pts.push([me.x, y]); } // 의자 줄에서는 앞 통로로 먼저 나온다
  if (r < MUS_WALK_TOP) { y = (MUS_WALK_TOP + 0.5) * TILE; pts.push([me.x, y]); }
  pts.push([MUS_SIDE_LANE, y], [MUS_SIDE_LANE, MUS_SIDE_DOOR.y], [MUS_SIDE_DOOR.x, MUS_SIDE_DOOR.y]);
  const step = (i) => {
    if (i >= pts.length) { me.dir = "right"; if (after) after(); return; }
    musMoveMe(pts[i][0], pts[i][1], () => step(i + 1), false);
  };
  step(0);
}
function musReappear() { // 무대 뒤에서 → 객석 옆문을 열고 걸어 나온다
  me.backstage = false; me.onStage = false; me.musSeat = null; me.pose = null; me.stageMove = null; me.hopZ = 0;
  me.x = MUS_SIDE_DOOR.x; me.y = MUS_SIDE_DOOR.y; me.dir = "left";
  MUS.doorT = performance.now();
  if (ONLINE() && me.id) sendMyPos(true);
  musMoveMe(MUS_SIDE_LANE, MUS_SIDE_DOOR.y, () => musMoveMe(MUS_SIDE_LANE, 9.5 * TILE, () => { me.dir = "left"; }, false), false);
}
function musLeaveStage(after) { // 무대 옆으로 걸어 들어가서 → 무대 뒤에서 객석 통로 앞으로 나온다
  musMoveMe(MUS_WING.x, MUS_WING.y, () => {
    me.backstage = true;
    if (after) after();
    if (!MUS.show) musReappear(); // 공연이 이미 끝났으면 바로 객석으로 (아니면 커튼이 닫힌 뒤에)
  }, false);
}
function musUpdateStageMove(dt) {
  const g = me.stageMove;
  if (!g) return;
  // 객석 계단을 지날 때는 한 칸씩 디디듯 조금 천천히 (미끄러지듯 내려가지 않게)
  const onStep = !g.hop && musStepBob(me.y) > 0 && Math.abs(g.ty - g.fy) > 2;
  g.t = Math.min(g.dur, g.t + dt * (onStep ? 0.55 : 1));
  const k = g.t / g.dur;
  me.x = g.fx + (g.tx - g.fx) * k; me.y = g.fy + (g.ty - g.fy) * k;
  me.moving = k < 1;
  me.hopZ = g.hop ? (REDUCED ? 0 : Math.sin(Math.PI * k) * 7) // 무대에 오르내릴 때만 작게 폴짝
                  : musStepBob(me.y);                         // 걸어갈 때도 계단 턱에서 살짝 올라섰다 내려선다
  faceDir(me, g.tx - g.fx, g.ty - g.fy);
  if (k >= 1) {
    me.stageMove = null; me.hopZ = 0; me.moving = false;
    if (g.after) g.after();
  }
}

/* ---------- 하트 ---------- */
const MUS_HEART_COLORS = ["#F7A8C8", "#F47C9C", "#FFB3A7", "#E9A6E8"];
function musSpawnHearts(n, from) { // from: 관객(그 머리 위에서) / null: 무대 앞
  for (let i = 0; i < n && MUS.hearts.length < 50; i++) {
    MUS.hearts.push({
      x: from ? from.x + (Math.random() * 10 - 5) : (6.5 + Math.random() * 9) * TILE,
      y: from ? from.y - 46 : MUS_STAGE_FRONT + 10,
      t: 0, life: 2.2 + Math.random() * 0.8, ph: Math.random() * 6.28,
      col: MUS_HEART_COLORS[Math.floor(Math.random() * MUS_HEART_COLORS.length)],
    });
  }
}
function musClap() {
  musSpawnHearts(2, me.sitting && !musMeIsActor() ? me : null);
  const S = MUS.show, now = performance.now();
  if (S && (S.phase === "play" || S.phase === "end") && now - (MUS.jumpAt || 0) > 2000) MUS.jumpAt = now;
}
// 박수를 받은 가수의 폴짝 높이 (0.45초)
function musJumpZ() {
  if (REDUCED || !MUS.jumpAt) return 0;
  const t = (performance.now() - MUS.jumpAt) / 1000;
  return t < 0.4 ? Math.sin(Math.PI * t / 0.4) * 6 : 0; // 살짝만
}
const MUS_HEART_PIX = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
function musDrawHeart(x, y, s, col) {
  const w = 7 * s, h = 6 * s, x0 = Math.round(x - w / 2), y0 = Math.round(y - h / 2);
  ctx.fillStyle = OUTLINE;
  MUS_HEART_PIX.forEach((row, r) => { for (let c = 0; c < 7; c++) if (row[c] === "X") ctx.fillRect(x0 + c * s - 1, y0 + r * s - 1, s + 2, s + 2); });
  ctx.fillStyle = col;
  MUS_HEART_PIX.forEach((row, r) => { for (let c = 0; c < 7; c++) if (row[c] === "X") ctx.fillRect(x0 + c * s, y0 + r * s, s, s); });
  ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(x0 + s, y0 + s, s, s);
}

/* ---------- 노래 고르기 창 ---------- */
function musOpenPicker() {
  const L = MUS.songs || [];
  if (!L.length) { showToast("아직 노래가 없어요. 곧 올라올 거예요."); return; }
  closeModals();
  $("songPickTitle").textContent = "어떤 노래를 들을까요?";
  const list = $("songPickList"); list.classList.remove("choice");
  list.innerHTML = "";
  const all = document.createElement("button");
  all.className = "song-card song-card-all";
  all.innerHTML = '<span class="song-all-ico">▶</span><span class="song-text"><b>차례대로 듣기</b><small>1번 노래부터 이어서 들어요</small></span>';
  all.addEventListener("click", () => musStartShow(L[0], false, 0));
  list.appendChild(all);
  L.forEach((s) => {
    const b = document.createElement("button");
    b.className = "song-card";
    const cv = document.createElement("canvas");
    cv.width = 56; cv.height = 56; cv.className = "song-face";
    const c = s.ch;
    try { drawMini(cv, c ? c.bread : "bun", COLORS[c ? Math.max(0, Math.min(5, Number(c.color) || 0)) : 4].hex, c ? keepProp(c.prop) : null); } catch (e) { /* 그림이 없어도 카드는 보인다 */ }
    const tx = document.createElement("span");
    tx.className = "song-text";
    const t1 = document.createElement("b"); t1.textContent = s.title || "제목 없는 노래";
    const t2 = document.createElement("small"); t2.textContent = (s.nick || "") + (s.nick && s.nick === me.name ? " · 내 노래" : "");
    tx.appendChild(t1); tx.appendChild(t2);
    b.appendChild(cv); b.appendChild(tx);
    b.addEventListener("click", () => musStartShow(s, false));
    list.appendChild(b);
  });
  list.scrollTop = 0;
  $("songPick").classList.remove("hidden");
}

/* ---------- 버튼 ---------- */
function musUpdateButtons() {
  if (!GAL.on || GAL.kind !== "music") { // 문으로 걸어 나간 같은 순간에도 음악당 버튼이 마을에 남지 않게
    ["stageBtn", "listenBtn", "clapBtn"].forEach((id) => $(id).classList.add("hidden"));
    return;
  }
  const S = MUS.show, sb = $("stageBtn"), lb = $("listenBtn");
  const ready = MUS.songs && MUS.songs.length;
  let label = "", icon = "mic";
  if (S && S.phase !== "close") label = S.mine ? "" : "그만 듣기"; // 내 공연은 끝까지 부르고 저절로 내려온다
  else if (!S && ready && musMySongs().length && !me.stageMove) label = "무대에 올라가기";
  if (label) {
    if (sb.dataset.label !== label) { sb.dataset.label = label; setBtnIcon(sb, icon, label); }
    sb.classList.remove("hidden");
  } else sb.classList.add("hidden");
  lb.classList.toggle("hidden", !(ready && !S && !me.stageMove));
  $("clapBtn").classList.toggle("hidden", !(S && (S.phase === "play" || S.phase === "end")));
}
function musStageBtnClick() {
  if (MUS.show) { musStopShow(MUS.show.mine ? "공연을 마쳤어요." : ""); return; }
  const mine = musMySongs();
  if (mine.length) musOpenSpotPicker(mine[0]);
}
// 무대에 올라가기 전에 고른다: ① 공연자리 (마이크 / 피아노 / 춤) ② 공연 의상 (원래 옷 / 발레복)
// 고른 것은 시트 노래 탭에 저장해서, 친구가 내 노래를 들을 때도 같은 자리·같은 옷으로 공연한다
function musPickList(title, opts, onPick) {
  $("songPickTitle").textContent = title;
  const list = $("songPickList");
  list.innerHTML = ""; list.classList.add("choice"); // 고르기 몇 개뿐: 창이 낮으면 옆으로 나란히 (다 보이게)
  opts.forEach(([val, ico, t, sub, icoStyle]) => {
    const b = document.createElement("button");
    b.className = "song-card";
    b.innerHTML = '<span class="song-all-ico"' + (icoStyle ? ' style="' + icoStyle + '"' : "") + '>' + ico + '</span><span class="song-text"><b>' + t + '</b><small>' + sub + '</small></span>';
    b.addEventListener("click", () => onPick(val));
    list.appendChild(b);
  });
}
function musOpenSpotPicker(song) {
  closeModals();
  musPickList("어떻게 공연할까요?", [["mic", "🎤", "마이크 앞에 서기", "무대 가운데에서 노래해요"], ["piano", "🎹", "피아노 치기", "피아노 의자에 앉아서 공연해요"], ["dance", "🩰", "발레하기", "발레 동작으로 춤춰요"]], (spot) => {
    musPickList("어떤 옷을 입을까요?", [["", "👕", "원래 옷", "지금 입은 옷 그대로예요"], ["tutu", "🩰", "여자 발레복", "발레복을 입어요"], ["balletm", "🩰", "남자 발레복", "발레복을 입어요", "filter: hue-rotate(-115deg) saturate(1.1)"], ["tux", "🎩", "턱시도", "턱시도를 입어요"], ["dress", "👗", "드레스", "드레스를 입어요"]], (outfit) => {
      song.spot = spot; song.outfit = outfit; // 이 노래의 공연자리·의상 (시트 노래 탭에도 저장)
      if (ONLINE() && me.id) api({ action: "stage", class: CLASS, id: me.id, song: song.id, spot, outfit });
      musStartShow(song, true);
    });
  });
  $("songPick").classList.remove("hidden");
}
// 공연 의상: 무대 뒤에서 갈아입고 나온다 (무대 가운데서 반짝 변신하지 않는다)
//   내 공연: 옆문으로 나가 무대 뒤로 가면(S.dressed) 그때부터 입고, 무대로 걸어 나올 때 이미 입고 있다. 공연 뒤 무대 옆으로 들어가면 벗고 객석으로 나온다
//   친구·마스코트 공연: 커튼이 열릴 때부터 이미 입고 서 있다
const MUS_OUTFITS = ["tutu", "balletm", "tux", "dress"]; // 여자 발레복 / 남자 발레복 / 턱시도 / 드레스
function musOutfit(S) {
  const o = S && S.song && S.song.outfit;
  if (!MUS_OUTFITS.includes(o)) return "";
  if (S.mine) return S.dressed ? o : "";
  return S.phase === "open" || S.phase === "play" || S.phase === "end" || S.phase === "close" ? o : "";
}
function musPoseStr(arms, S) { return [arms === true ? "up" : arms || "", musOutfit(S), musKeyHand(S)].filter(Boolean).join(" ") || null; }
// 피아노 박자: 한 박자마다 앞손(keyA) · 뒷손(keyB)이 번갈아 건반을 누른다 (빠르기가 있는 곡, 소리가 나는 동안만)
function musKeyHand(S) {
  if (!S || REDUCED || musShowSpot(S) !== "piano") return "";
  const tp = musTempo(S);
  return tp && tp.beat !== null ? (Math.floor(tp.beat) % 2 ? "keyB" : "keyA") : "";
}
// 이 공연은 어디서 하나: 노래마다 정해진 공연자리 (시트 노래 탭. 비어 있으면 마이크)
const MUS_PIANO_SIT = { faceLeft: true };
function musShowSpot(S) {
  return S && (S.song.spot === "piano" || S.song.spot === "dance") ? S.song.spot : "mic";
}
// 음악당 노래 빠르기 목록 (발레·피아노가 같이 쓴다). 노래 제목으로 찾는다 (띄어쓰기는 무시)
//   bpm: 1분에 몇 박자 / start: 박자가 시작되는 초 (노래 파일 맨 처음부터 센다. 비우면 노래 소리가 시작될 때)
//   track: true면 이 빠르기 근처에서 노래 소리를 따라 박자 자리를 하나하나 찾아 쓴다 (찾기 전에는 숫자대로)
//   여기 없는 노래는 박자를 자동으로 찾고, 못 찾으면 예전처럼 움직인다 (발레: 8초 기준, 피아노: 예전 흔들림)
const MUS_BPM = {
  "러시아춤(차이콥스키)": { bpm: 75 },             // 아주 빠른 곡이라 두 박자를 한 박자로 센다
  "꽃의왈츠(차이콥스키)": { bpm: 68, start: 60, track: true }, // "쿵짝짝" 한 마디를 한 박자로 (이 녹음은 1분에 약 68마디, 구간마다 65~71로 바뀐다). 60초쯤 왈츠 박자가 시작된다
                                                   // track: 연주가 빨라지고 느려지는 곡이라 박자를 하나하나 따라간다 (아래 "박자 따라가기")
  "아라베스크1번(드뷔시)": { bpm: 66 },
  "작은서곡,행진곡(차이콥스키)": {},              // 행진곡은 박자를 찾지 않고 늘 8초 기준 발레로 (녹음을 바꿔도 같게)
  "행진곡(차이콥스키)": { dur: 166.02, bars: [ // 이 녹음(DuPage Symphony 2010, 166.02초)의 마디 첫 박 시각. 연주가 조금씩 빨라지고 느려져서 고정 bpm으로는 어긋나 마디마다 적어 둔다. 녹음이 바뀌면(길이가 다르면) 8초 기준 춤으로
    1.7, 3.66, 5.64, 7.59, 9.46, 11.37, 13.23, 15.15, 17.05, 18.92, 20.83, 22.7, 24.59, 26.5, 28.45, 30.39, 32.31, 34.17, 36.05, 37.98,
    39.91, 41.81, 43.7, 45.56, 47.44, 49.27, 51.18, 53.02, 54.88, 56.8, 58.69, 60.63, 62.53, 64.41, 66.28, 68.14, 70.02, 71.88, 73.82, 75.72,
    77.59, 79.52, 81.44, 83.37, 85.31, 87.23, 89.2, 91.13, 93.03, 94.89, 96.75, 98.66, 100.53, 102.44, 104.31, 106.23, 108.15, 110.03, 111.81, 113.67,
    115.58, 117.48, 119.36, 121.23, 123.13, 125.03, 126.93, 128.84, 130.75, 132.6, 134.46, 136.41, 138.28, 140.19, 142.12, 144.04, 145.93, 147.84, 149.75, 151.66,
    153.5, 155.37, 157.23, 159.16, 161.06, 162.95] },
};
function musBpmOf(song) { return song ? MUS_BPM[String(song.title || "").replace(/\s/g, "")] || null : null; }

/* ---------- 박자 찾기·따라가기 (빠르기 목록에 숫자가 없는 노래 + track 표시한 노래) ----------
   이미 받아 둔 노래 소리로 "쿵" 하는 순간이 몇 초마다 되풀이되는지 찾고, 곡 전체에서 박자 자리를 하나하나 골라 둔다.
   노래마다 처음 한 번만 하고 결과를 기억한다. 화면이 멈추지 않게 따로 도는 일꾼(Worker)이 한다.
   박자가 또렷하지 않으면 "못 찾음" → 원래 동작 */
// 1) 소리 크기를 0.01초마다 잰다 (기기마다 1초에 몇 개인지 달라도 같은 결과). 화면이 멈추지 않게 조금씩 나눠서 잰다
function musBeatLevels(buf, done) {
  const ch = buf.getChannelData(0), hop = buf.sampleRate / 100, n = Math.max(0, Math.floor(ch.length / hop) - 1);
  const lv = new Float32Array(n);
  let i = 0;
  const step = () => {
    const end = Math.min(n, i + 1200); // 한 번에 12초어치 (아주 잠깐)
    for (; i < end; i++) {
      const a = Math.round(i * hop), b = Math.round((i + 1) * hop);
      let s = 0;
      for (let j = a; j < b; j++) s += ch[j] * ch[j];
      lv[i] = Math.log(1e-6 + Math.sqrt(s / (b - a)));
    }
    if (i < n) setTimeout(step, 0); else done(lv);
  };
  step();
}
// lv: 0.01초마다 소리 크기, opt: { bpm, start } (목록의 빠르기. 없으면 스스로 찾는다)
// 결과 { bpm, start, beats: [박자 자리(초)…] } 또는 null (못 찾음)
function musBeatFind(lv, opt) {
  const FPS = 100, n = lv.length;
  if (n < FPS * 20) return null; // 20초보다 짧으면 못 찾는다
  const on = new Float32Array(n); // 2) 소리가 커지는 순간 ("쿵")
  for (let i = 1; i < n; i++) on[i] = Math.max(0, lv[i] - lv[i - 1]);
  const W = 30, sm = new Float32Array(n); // 주변 평균을 빼서 큰 "쿵"만 남긴다
  let acc = 0;
  for (let i = 0; i < n; i++) { acc += on[i]; if (i >= W) acc -= on[i - W]; sm[i] = Math.max(0, on[i] - acc / Math.min(i + 1, W)); }
  let pk = -Infinity; for (let i = 0; i < n; i++) if (lv[i] > pk) pk = lv[i];
  const thr = pk + Math.log(0.08); // 소리가 나는 곳 (가장 큰 소리의 8%보다 큰 곳)
  let s0 = 0, s1 = n - 1;
  while (s0 < n && lv[s0] < thr) s0++;
  while (s1 > s0 && lv[s1] < thr) s1--;
  if (s1 - s0 < FPS * 20) return null;
  let bP, bpm;
  if (opt && opt.bpm > 0) { // 목록에 빠르기가 있는 곡: 그 빠르기 근처에서 따라간다 (박자 시작 전은 빼고)
    bP = FPS * 60 / opt.bpm; bpm = opt.bpm;
    if (opt.start > 0) s0 = Math.max(s0, Math.round(opt.start * FPS));
    if (s1 - s0 < FPS * 20) return null;
  } else {
  // 3) "쿵"이 몇 칸마다 되풀이되나 (1분에 60~200박 사이)
  const L0 = Math.floor(FPS * 60 / 200), L1 = Math.ceil(FPS * 60 / 60), ac = new Float32Array(L1 + 2), vals = [];
  let best = -1, bestL = 0;
  for (let L = L0; L <= L1; L++) {
    let s = 0;
    for (let i = s0; i + L <= s1; i++) s += sm[i] * sm[i + L];
    ac[L] = s / (s1 - s0 - L); vals.push(ac[L]);
    const w = Math.exp(-0.5 * Math.pow(Math.log2(FPS * 60 / L / 110), 2)); // 1분에 110박 근처를 조금 더 믿는다
    if (ac[L] * w > best) { best = ac[L] * w; bestL = L; }
  }
  vals.sort((a, b) => a - b);
  const peak = ac[bestL] / (vals[Math.floor(vals.length / 2)] || 1e-9);
  // 4) 박자 간격을 더 곱게 맞추고 첫 박 자리를 찾는다
  const at = (t) => { const i = Math.floor(t), f = t - i; return i + 1 < n ? sm[i] * (1 - f) + sm[i + 1] * f : 0; };
  const comb = (P, ph) => { let s = 0, k = 0; for (let t = s0 + ph; t <= s1; t += P, k++) s += at(t); return k ? s / k : 0; };
  bP = bestL; let bPh = 0, bS = -1;
  for (let P = bestL * 0.97; P <= bestL * 1.03; P += 0.02) {
    for (let ph = 0; ph < P; ph += 0.5) { const s = comb(P, ph); if (s > bS) { bS = s; bP = P; bPh = ph; } }
  }
  let mean = 0; for (let i = s0; i <= s1; i++) mean += sm[i]; mean /= (s1 - s0 + 1);
  if (!(peak >= 1.4 && bS / (mean || 1e-9) >= 2)) return null; // 5) 또렷하지 않으면 못 찾음 (박자가 흔들리는 곡)
  bpm = FPS * 60 / bP;
  }
  // 6) 박자 따라가기: 곡 전체에서 "쿵"이 센 자리를 박자 간격에 맞게 이어 고른다 (연주가 빨라지거나 느려져도 따라간다)
  let sd = 0; for (let i = s0; i <= s1; i++) sd += sm[i] * sm[i];
  sd = Math.sqrt(sd / (s1 - s0 + 1)) || 1;
  const m = s1 - s0 + 1, sc = new Float32Array(m), bk = new Int32Array(m).fill(-1);
  const lo = Math.max(1, Math.round(bP * 0.75)), hi = Math.round(bP * 1.33);
  for (let i = 0; i < m; i++) {
    let bv = 0, bj = -1;
    for (let d = lo; d <= hi && d <= i; d++) {
      const r = Math.log(d / bP), v = sc[i - d] - 100 * r * r; // 간격이 박자와 많이 다르면 점수를 깎는다
      if (v > bv) { bv = v; bj = i - d; }
    }
    sc[i] = sm[s0 + i] / sd + bv; bk[i] = bj;
  }
  let e = Math.max(0, m - hi);
  for (let i = e; i < m; i++) if (sc[i] > sc[e]) e = i;
  let beats = [];
  for (let i = e; i >= 0; i = bk[i]) beats.push(i);
  beats.reverse();
  if (beats.length < 16) return null;
  if (!(opt && opt.bpm > 0) && bpm > 140) { // 7) 너무 빠르면 두 박자를 한 박자로. 두 자리 중 "쿵"이 더 센 쪽을 남긴다
    let a = 0, b = 0;
    beats.forEach((t, k) => { if (k % 2) b += sm[s0 + t]; else a += sm[s0 + t]; });
    beats = beats.filter((t, k) => k % 2 === (b > a ? 1 : 0));
    bpm /= 2;
  }
  beats = beats.map((t) => Math.round(s0 + t) / FPS);
  return { bpm: Math.round(bpm * 10) / 10, start: beats[0], beats };
}
let musBeatWorker = null, musBeatBusy = "";
const musBeatQueue = [];
function musBeatAnalyze(id) { // 노래를 받은 뒤 부른다. 목록에 숫자가 없는 곡과 track 표시한 곡만, 한 곡에 한 번만
  MUS.beatAuto = MUS.beatAuto || {};
  if (!id || MUS.beatAuto[id] || musBeatBusy === id || musBeatQueue.includes(id)) return;
  const song = (MUS.songs || []).find((s) => s.id === id), man = musBpmOf(song);
  if (!song || (man && !man.track)) return;
  musBeatQueue.push(id);
  musBeatNext();
}
function musBeatNext() {
  if (musBeatBusy || !musBeatQueue.length) return;
  const id = musBeatQueue.shift(), buf = MUS.bufs[id];
  if (!buf) { musBeatNext(); return; }
  try {
    if (!musBeatWorker) {
      const code = musBeatFind.toString() + "\nonmessage = (e) => { let r = null; try { r = musBeatFind(e.data.lv, e.data.opt); } catch (x) {} postMessage({ id: e.data.id, r }); };";
      musBeatWorker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      musBeatWorker.onmessage = (e) => {
        MUS.beatAuto[e.data.id] = e.data.r || "none";
        musBeatBusy = ""; musBeatNext();
      };
      musBeatWorker.onerror = () => { if (musBeatBusy) MUS.beatAuto[musBeatBusy] = "none"; musBeatBusy = ""; musBeatNext(); };
    }
    musBeatBusy = id;
    const man = musBpmOf((MUS.songs || []).find((s) => s.id === id));
    const opt = man && man.track ? { bpm: man.bpm, start: man.start || 0 } : null;
    musBeatLevels(buf, (lv) => { // 소리 크기만 일꾼에게 넘긴다 (원래 소리는 그대로)
      try { musBeatWorker.postMessage({ id, lv, opt }, [lv.buffer]); }
      catch (e) { MUS.beatAuto[id] = "none"; musBeatBusy = ""; musBeatNext(); }
    });
  } catch (e) { MUS.beatAuto[id] = "none"; musBeatBusy = ""; } // 일꾼을 못 쓰는 기기: 원래 동작
}

// 지금 노래의 박자: null = 빠르기를 모름 / { beat: null } = 빠르기는 알지만 아직 박자 전이거나 소리가 끝남 / { beat: 지난 박자 수 }
//   따라가 둔 박자 자리가 있으면 그것을, 없으면 빠르기 목록의 숫자를 쓴다
function musTempo(S) {
  if (!S || !S.song) return null;
  const man = musBpmOf(S.song), A = MUS.beatAuto && MUS.beatAuto[S.song.id];
  const beats = A && A.beats && A.beats.length > 1 ? A.beats : null;
  const buf = MUS.bufs[S.song.id];
  if (man && man.bars && buf && Math.abs(buf.duration - man.dur) < 1) { // 마디표가 있는 녹음: 마디 시각 사이를 나눠 지금 몇 박째인지 (한 마디 = 4박)
    if (S.phase !== "play") return { beat: null };
    const T = man.bars, L = T.length;
    if (S.off < T[0]) return { beat: null };
    let a = 0, b = L - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (T[c] <= S.off) a = c; else b = c; }
    const len = a < L - 1 ? T[a + 1] - T[a] : T[L - 1] - T[L - 2];
    return { beat: 4 * (a + (S.off - T[a]) / len) };
  }
  if (!beats && !(man && man.bpm > 0)) return null;
  if (!buf || S.phase !== "play") return { beat: null };
  const sp = musSoundSpan(buf);
  if (S.off > sp[1]) return { beat: null };
  if (beats) { // 박자 자리 사이에서 지금 몇 번째 박자인지
    if (S.off < beats[0] || S.off >= beats[beats.length - 1]) return { beat: null };
    let a = 0, b = beats.length - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (beats[c] <= S.off) a = c; else b = c; }
    return { beat: a + (S.off - beats[a]) / (beats[b] - beats[a]) };
  }
  const start = man.start > 0 ? man.start : sp[0];
  if (S.off < start) return { beat: null };
  return { beat: (S.off - start) * man.bpm / 60 };
}
// 발레 공연 (진짜 공연처럼):
//   노래 소리 나기 전 → 준비 자세(두 손 모으기)로 기다린다
//   처음 한 묶음 → 느린 동작 (점프 없이 두 손 모으기 → 두 팔 옆으로 → 두 팔 위로, 까치발로 살짝 들썩)
//   가운데 → 화려한 묶음 되풀이 (두 손 모으기 → 점프하며 한 바퀴 → 까치발 옆걸음 → 두 팔 위로)
//     빠르기가 있으면 16박자마다 (2박 · 4박 · 6박 · 4박), 없으면 8초마다 (1초 · 2초 · 3초 · 2초)
//   소리가 끝나기 2초 전 → 가운데로 돌아와 두 팔을 옆으로 벌리고 마무리 포즈
//   노래가 끝나고 다 같이 박수 칠 때(end) → 백조처럼 두 팔을 펼치고 고개 숙여 인사 한 번 (춤 도중에는 인사하지 않는다)
const MUS_SPIN = ["down", "right", "up", "left"];
const MUS_STILL = { x: 0, z: 0, dir: "down", arms: false, moving: false };
// 까치발 옆걸음 + 아라베스크 (q: 0~6 박). 한 박자에 한 번 살짝 폴짝, 양끝에서 한 박자 동안 아라베스크로 멈춰 그쪽을 본다
// 아라베스크 한 박자 (u: 0~1): 다리를 확 차올리지 않고 발끝 바닥 → 반쯤 → 다 들기 → 잠깐 머무름 → 반쯤 → 발끝 바닥으로 천천히
function musArabLeg(u) { return u < 0.2 ? "arab1" : u < 0.35 ? "arab2" : u < 0.8 ? "arab" : u < 0.9 ? "arab2" : "arab1"; }
function musArabStep(q) {
  const hop = Math.abs(Math.sin(q * Math.PI)) * 4;
  if (q < 1) return { x: 26 * q, z: hop, dir: "right", arms: "out", moving: true };                 // 가운데 → 오른쪽
  if (q < 2) return { x: 26, z: 0, dir: "right", arms: musArabLeg(q - 1), moving: false };         // 오른쪽을 보며 아라베스크
  if (q < 4) return { x: 26 - 26 * (q - 2), z: hop, dir: "left", arms: "out", moving: true };      // 오른쪽 → 왼쪽
  if (q < 5) return { x: -26, z: 0, dir: "left", arms: musArabLeg(q - 4), moving: false };         // 왼쪽을 보며 아라베스크
  return { x: -26 + 26 * (q - 5), z: hop, dir: "right", arms: "out", moving: true };               // 왼쪽 → 가운데
}
function musDanceLoop(S, sp) { // 가운데 부분: 화려한 묶음 (예전과 같은 점프)
  const tp = musTempo(S);
  if (tp && tp.beat !== null) {
    const b = tp.beat % 16;
    if (tp.beat < 16 && S.off - sp[0] < 20) { // 처음 한 묶음 (16박): 느린 동작
      return { x: 0, z: Math.abs(Math.sin(b / 2 * Math.PI)) * 2, dir: "down", arms: b < 4 ? "front" : b < 8 ? "second" : b < 8.5 ? "up1" : b < 9 ? "up2" : true, moving: false }; // 준비 → 2번 → 4번 (오른팔이 굽히며 올라간다)
    }
    if (b < 2) return { x: 0, z: 0, dir: "down", arms: b < 1 ? "second" : "front", moving: false }; // 5번에서 2번으로 옆으로 열고(1박) → 두 손 앞으로 모으기 (준비 자세, 1박). 발레 포르 드 브라처럼 위에서 바로 떨어뜨리지 않는다
    if (b < 6) { // 점프하면서 한 바퀴: 2박에 한 번 높이 뛰어, 공중에서 앞 → 옆 → 뒤 → 옆으로 빙글 (4박에 두 바퀴)
      const u = ((b - 2) / 2) % 1, k = Math.floor(u / 0.25);
      return { x: 0, z: Math.sin(u * Math.PI) * 16, dir: MUS_SPIN[k], arms: "out", moving: false };
    }
    if (b < 12) return musArabStep(b - 6); // 까치발로 오른쪽 → 아라베스크 → 왼쪽 → 아라베스크 → 가운데 (6박)
    return { x: 0, z: Math.abs(Math.sin((b - 12) / 2 * Math.PI)) * 2, dir: "down", arms: b < 12.5 ? "up1" : b < 13 ? "up2" : b < 14 ? true : b < 14.5 ? "haut1" : b < 15 ? "haut2" : "haut", moving: false }; // 4번 (오른팔이 굽히며 올라가, 2박) → 5번 (왼팔도 굽히며 올라가 두 팔 위로, 2박)
  }
  const e = S.off - sp[0], t = e % 8;
  if (e < 8) { // 처음 8초: 느린 동작
    return { x: 0, z: Math.abs(Math.sin(e / 1 * Math.PI)) * 2, dir: "down", arms: e < 2 ? "front" : e < 4 ? "second" : e < 4.25 ? "up1" : e < 4.5 ? "up2" : true, moving: false }; // 준비 → 2번 → 4번 (오른팔이 굽히며 올라간다)
  }
  if (t < 1) return { x: 0, z: 0, dir: "down", arms: t < 0.5 ? "second" : "front", moving: false }; // 5번에서 2번으로 옆으로 열고(0.5초) → 두 손 앞으로 모으기 (준비 자세, 0.5초)
  if (t < 3) { // 점프하면서 한 바퀴: 1초에 한 번 높이 뛰어, 공중에서 앞 → 옆 → 뒤 → 옆으로 빙글 (두 번)
    const u = (t - 1) % 1, k = Math.floor(u / 0.25);
    return { x: 0, z: Math.sin(u * Math.PI) * 16, dir: MUS_SPIN[k], arms: "out", moving: false };
  }
  if (t < 6) return musArabStep((t - 3) * 2); // 까치발로 오른쪽 → 아라베스크 → 왼쪽 → 아라베스크 → 가운데 (3초)
  return { x: 0, z: Math.abs(Math.sin((t - 6) / 1 * Math.PI)) * 2, dir: "down", arms: t < 6.25 ? "up1" : t < 6.5 ? "up2" : t < 7 ? true : t < 7.25 ? "haut1" : t < 7.5 ? "haut2" : "haut", moving: false }; // 4번 (오른팔이 굽히며 올라가, 1초) → 5번 (왼팔도 굽히며 올라가 두 팔 위로, 1초)
}
function musDanceMove(S) {
  if (!S || REDUCED) return MUS_STILL;
  const FINISH = { x: 0, z: 0, dir: "down", arms: "second", moving: false }; // 마무리 포즈: 2번 자세 (두 팔을 옆으로 둥글게)
  if (S.phase === "end") { // 다 같이 박수: 마무리 포즈 → 고개 숙여 인사 (한 번) → 준비 자세
    const t = S.t;
    if (t < 0.6) return FINISH;
    if (t < 2.2) return musOutfit(S) === "balletm"
      ? { x: 0, z: 0, dir: "down", arms: "chest bow", moving: false } // 발레리노: 한 손은 가슴, 한 팔은 옆으로 펼치고 꼿꼿이 서서 고개 숙여 인사
      : { x: 0, z: -Math.sin((t - 0.6) / 1.6 * Math.PI) * 2, dir: "down", arms: "chest bow", moving: false }; // 발레리나: 한 손은 가슴, 한 팔은 펼치고, 무릎을 굽혀 몸을 낮추며 고개 숙여 인사
    return { x: 0, z: 0, dir: "down", arms: "front", moving: false };
  }
  if (S.phase !== "play") return { x: 0, z: 0, dir: "down", arms: "front", moving: false }; // 커튼이 열리는 동안: 준비 자세
  const buf = MUS.bufs[S.song.id], sp = buf ? musSoundSpan(buf) : [0, Infinity];
  if (S.off < sp[0]) return { x: 0, z: 0, dir: "down", arms: "front", moving: false }; // 소리 나기 전: 준비 자세로 기다린다
  if (S.off > sp[1]) return FINISH;                                                    // 소리가 끝난 뒤: 마무리 포즈 그대로
  if (S.off > sp[1] - 2) { // 끝나기 2초 전: 가운데로 돌아오며 마무리 포즈
    const w = Math.min(1, (S.off - (sp[1] - 2)) / 0.5), m = musDanceLoop(S, sp);
    return w >= 1 ? FINISH : { x: m.x * (1 - w), z: 0, dir: "down", arms: "second", moving: false };
  }
  return musDanceLoop(S, sp);
}
function musSpotXY(spot) { return spot === "piano" ? MUS_PIANO_SEAT : MUS_STAGE; }

/* ---------- 문·의자 앞 버튼, 누르기 ---------- */
function musSeatAt(c, r) {
  for (const b of MUS_BENCHES) if (r === b.r && c >= b.c && c < b.c + b.w) return b;
  return null;
}
function musNearButton() {
  if (me.onStage || me.stageMove || me.backstage) return null;
  if (me.sitting) return { type: "musStand", x: me.x + 115, topY: me.y + 26 };
  const c = Math.floor(me.x / TILE), r = Math.floor(me.y / TILE);
  const b = musSeatAt(c, r + 1); // 의자 바로 앞(무대 쪽)에 서 있을 때만 [앉기] (등받이 뒤에서는 앉지 않는다)
  if (b && b.seats.some((s) => !musSeatTaken(s))) return { type: "bench", b, x: me.x + 115, topY: me.y + 26 };
  return null;
}
function musPointer(wx, wy) {
  if (me.onStage || me.stageMove || me.backstage) return; // 무대 위에서는 오른쪽 위 버튼으로 내려온다
  const c = Math.floor(wx / TILE), r = Math.floor(wy / TILE);
  const b = musSeatAt(c, r);
  if (b) { // 의자를 눌렀다: 의자 앞 통로까지 걸어가서 앉는다 (등받이를 통과하지 않게)
    if (me.sitting && me.sitting.bench === b) return;
    const sx = (c + 0.5) * TILE, sy = (r - 0.5) * TILE;
    if (Math.hypot(me.x - sx, me.y - sy) < TILE * 0.8 && !me.sitting) { sitDown(b); return; }
    if (me.sitting) standUp();
    walkTo(c, r - 1, null);
    pendingGal = () => sitDown(b);
    return;
  }
  const dx0 = GAL_DOOR.c * TILE, dx1 = (GAL_DOOR.c + GAL_DOOR.w) * TILE;
  if (wx >= dx0 - 10 && wx <= dx1 + 10 && wy >= (GAL_ROWS - 1.6) * TILE) {
    if (Math.hypot(me.x - galDoorX(), me.y - (GAL_ROWS - 1) * TILE) <= TILE * 2.1) { exitGallery(); return; }
    walkTo(GAL_DOOR.c, GAL_ROWS - 2, null);
    pendingGal = exitGallery;
    return;
  }
  if (me.sitting) standUp();
  walkTo(c, Math.max(MUS_WALK_TOP, r), null);
}

/* ---------- 그리기 ---------- */
function musText(t, x, y, size, col, maxW) {
  ctx.font = "bold " + size + "px 'Malgun Gothic', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const s = maxW ? galFitText(t, maxW) : t;
  ctx.fillStyle = "rgba(40,20,10,0.55)"; ctx.fillText(s, x + 1, y + 2);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
// 안내판 제목: 한 줄에 들어가면 그대로, 길면 글자를 조금 줄이고, 그래도 길면 두 줄로 나눈다
function musTitleLines(t, maxW) {
  ctx.font = "bold 20px 'Malgun Gothic', sans-serif";
  if (ctx.measureText(t).width <= maxW) return { size: 20, lines: [t] };
  ctx.font = "bold 18px 'Malgun Gothic', sans-serif";
  if (ctx.measureText(t).width <= maxW) return { size: 18, lines: [t] };
  let best = -1, bestD = 1e9; // 가운데에 가까운 빈칸에서 나눈다
  for (let i = 1; i < t.length - 1; i++) {
    if (t[i] !== " ") continue;
    const w1 = ctx.measureText(t.slice(0, i)).width, w2 = ctx.measureText(t.slice(i + 1)).width;
    const d = Math.max(w1, w2);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best > 0) return { size: 18, lines: [t.slice(0, best), t.slice(best + 1)] };
  let i = t.length; // 빈칸이 없으면 한 줄에 들어가는 만큼 자른다
  while (i > 1 && ctx.measureText(t.slice(0, i)).width > maxW) i--;
  return { size: 18, lines: [t.slice(0, i), t.slice(i)] };
}
function musDrawRoom() {
  const W = MUS_W * TILE, H = GAL_ROWS * TILE, cx = cam.x, cy = cam.y, F = MUS_FLOOR * TILE;
  ctx.fillStyle = "#2A1B2E"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#6B3A5A"; ctx.fillRect(TILE - cx, F - cy, W - 2 * TILE, H - TILE - F);   // 객석 카펫
  ctx.fillStyle = "#7A4769";
  for (let r = MUS_FLOOR; r < GAL_ROWS - 1; r++) for (let c = 1; c < MUS_W - 1; c++) if ((r + c) % 2 === 0) ctx.fillRect((c + 0.5) * TILE - 3 - cx, (r + 0.5) * TILE - 3 - cy, 6, 6);
  // (가운데 통로의 빨간 카펫은 뺐다: 공연자는 무대 옆 커튼에서 나온다)
  // 계단식 객석: 뒷줄일수록 한 칸씩 높다 (바닥이 조금씩 밝아지고, 줄 앞에 계단 턱). 그림만이라 걷는 길은 그대로
  const TIERS = [[MUS_FLOOR, 9], [9, 11], [11, 13], [13, GAL_ROWS - 1]];
  TIERS.forEach(([r0, r1], k) => {
    const y0 = r0 * TILE - cy, hh = (r1 - r0) * TILE;
    ctx.fillStyle = `rgba(255,220,240,${(k * 0.035).toFixed(3)})`; ctx.fillRect(TILE - cx, y0, W - 2 * TILE, hh);
    if (k === 0) return;
    ctx.fillStyle = "#4E2842"; ctx.fillRect(TILE - cx, y0, W - 2 * TILE, 7);          // 계단 앞면 (그늘)
    ctx.fillStyle = "#8E5A7E"; ctx.fillRect(TILE - cx, y0 + 7, W - 2 * TILE, 2);      // 계단 턱 (밝은 모서리)
    ctx.fillStyle = "#E0B24A"; ctx.fillRect(TILE - cx, y0 + 6, W - 2 * TILE, 1);      // 금빛 줄 (계단 표시)
    for (const lx of [2 * TILE + 6, 10 * TILE + 6, 12 * TILE - 6, 19 * TILE - 6]) { // 통로 계단 발밑 등 (어두워도 계단이 보이게)
      ctx.fillStyle = "rgba(255,214,120,0.35)"; ctx.beginPath(); ctx.arc(lx - cx, y0 + 3, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#FFE7A3"; ctx.fillRect(lx - 2 - cx, y0 + 1, 4, 3);
    }
  });
  ctx.fillStyle = "#3B2340"; ctx.fillRect(TILE - cx, 0 - cy, W - 2 * TILE, 1.6 * TILE);         // 무대 뒤 벽
  // 무대 바닥: 진짜 공연장처럼 짙은 무대 바닥 (뒤는 어둡고 앞으로 올수록 조금 밝게, 이음매는 아주 흐리게, 앞쪽에 은은한 윤기)
  const fy0 = 1.6 * TILE, fh = MUS_STAGE_FRONT - fy0;
  const fgr = ctx.createLinearGradient(0, fy0 - cy, 0, MUS_STAGE_FRONT - cy);
  fgr.addColorStop(0, "#2A2129"); fgr.addColorStop(1, "#4A3B42");
  ctx.fillStyle = fgr; ctx.fillRect(TILE - cx, fy0 - cy, W - 2 * TILE, fh);
  ctx.fillStyle = "rgba(255,255,255,0.035)";
  for (let y = fy0 + 22; y < MUS_STAGE_FRONT; y += 22) ctx.fillRect(TILE - cx, y - cy, W - 2 * TILE, 1);
  const shn = ctx.createLinearGradient(0, MUS_STAGE_FRONT - 34 - cy, 0, MUS_STAGE_FRONT - cy);
  shn.addColorStop(0, "rgba(255,230,200,0)"); shn.addColorStop(1, "rgba(255,230,200,0.08)");
  ctx.fillStyle = shn; ctx.fillRect(TILE - cx, MUS_STAGE_FRONT - 34 - cy, W - 2 * TILE, 34);
  ctx.fillStyle = "rgba(255,240,210,0.35)";                                                    // 무대 앞 끝 자리 표시 (작은 흰 테이프)
  for (const tx of [6, 11, 16]) ctx.fillRect(tx * TILE - 5 - cx, MUS_STAGE_FRONT - 7 - cy, 10, 2);
  ctx.fillStyle = "#5E3A22"; ctx.fillRect(TILE - cx, MUS_STAGE_FRONT - cy, W - 2 * TILE, F - MUS_STAGE_FRONT); // 무대 앞면
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(TILE - cx, MUS_STAGE_FRONT - cy, W - 2 * TILE, 4);
  ctx.fillStyle = OUTLINE; ctx.fillRect(TILE - cx, F - 2 - cy, W - 2 * TILE, 2);
  ctx.fillStyle = "#4A2E1E";                                                                     // 양옆·아래 벽
  ctx.fillRect(0 - cx, 0 - cy, TILE, H); ctx.fillRect(W - TILE - cx, 0 - cy, TILE, H); ctx.fillRect(0 - cx, H - TILE - cy, W, TILE);
  ctx.fillStyle = "#E0B24A";
  ctx.fillRect(TILE - 4 - cx, 0 - cy, 4, H - TILE); ctx.fillRect(W - TILE - cx, 0 - cy, 4, H - TILE); ctx.fillRect(TILE - cx, H - TILE - cy, W - 2 * TILE, 4);
  musDrawSideDoor();
  const dx = GAL_DOOR.c * TILE - cx, dy = H - TILE - cy, dw = GAL_DOOR.w * TILE;                // 문
  ctx.fillStyle = "#BFE3F2"; ctx.fillRect(dx + 4, dy, dw - 8, TILE);
  ctx.fillStyle = "#87B864"; ctx.fillRect(dx + 4, dy + TILE * 0.55, dw - 8, TILE * 0.45);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.strokeRect(dx + 4, dy, dw - 8, TILE);
  ctx.fillStyle = "#9FDCC2"; ctx.fillRect(dx + 8, dy - 22, dw - 16, 18);
  ctx.fillStyle = "#5B3A1E";
  const ax = dx + dw / 2, ay = dy - 13;
  ctx.beginPath(); ctx.moveTo(ax - 8, ay - 4); ctx.lineTo(ax + 8, ay - 4); ctx.lineTo(ax, ay + 5); ctx.closePath(); ctx.fill();
}
// 오른쪽 벽 옆문 (눈에 잘 띄지 않게 얇은 테두리만)
// 드나드는 사람은 오른쪽으로 걸어가 벽 너머로 사라진다 (벽 바깥은 그리지 않는다)
const MUS_DOOR = { y0: 6.85 * TILE, y1: 8.1 * TILE };
function musDrawSideDoor() { // 벽에 얇은 테두리만 (문간 바닥·문틀은 그리지 않는다. 문은 눈에 잘 띄지 않게)
  const x = (MUS_W - 1) * TILE - cam.x + 4, y = MUS_DOOR.y0 - cam.y, w = TILE - 10, h = MUS_DOOR.y1 - MUS_DOOR.y0;
  ctx.strokeStyle = "rgba(20,12,6,0.45)"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
// 무대 앞 오케스트라석: 무대 바로 아래 낮은 곳에 연주자 머리·보면대 불빛·바이올린 활 (보기만 하는 장식. 걷는 길은 그대로)
// 노래가 나오는 동안만 활이 움직인다 (동작 줄이기면 가만히)
const MUS_PIT_COLS = ["#E8B07A", "#D9A066", "#F2C98A", "#C98B55"];
function musDrawPit() {
  const cx = cam.x, cy = cam.y, W = MUS_W * TILE, F = MUS_FLOOR * TILE, y0 = MUS_STAGE_FRONT + 4, h = F - 2 - y0;
  ctx.fillStyle = "#24161C"; ctx.fillRect(TILE + 6 - cx, y0 - cy, W - 2 * TILE - 12, h);
  const t = performance.now() / 1000, S = MUS.show, playing = !REDUCED && S && S.phase === "play";
  let i = 0;
  for (let x = TILE + 30; x < W - TILE - 20; x += 34, i++) {
    if (Math.abs(x - MUS_AISLE_X) < 26) continue; // 가운데(빨간 카펫 끝)는 지휘자 자리
    const X = x - cx, Y = y0 - cy;
    ctx.fillStyle = MUS_PIT_COLS[i % 4]; ctx.beginPath(); ctx.arc(X, Y + h + 1, 8, Math.PI, 0); ctx.fill(); // 연주자 머리 (빵 윗부분)
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.stroke();
    const a = REDUCED ? 0.35 : 0.35 + 0.1 * Math.sin(t * 1.5 + i);
    ctx.fillStyle = `rgba(255,214,120,${a.toFixed(3)})`; ctx.beginPath(); ctx.arc(X + 12, Y + 8, 7, 0, Math.PI * 2); ctx.fill(); // 보면대 불빛
    ctx.fillStyle = "#FFE7A3"; ctx.fillRect(X + 9, Y + 5, 7, 4);
    ctx.fillStyle = "#1A1016"; ctx.fillRect(X + 12, Y + 9, 1, h - 9);
    const bx = playing ? Math.sin(t * 3 + i) * 3 : 0;         // 바이올린 활
    ctx.strokeStyle = "#C9A26A"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(X - 9 + bx, Y + h - 10); ctx.lineTo(X + 3 + bx, Y + h - 4); ctx.stroke();
  }
  // 지휘자: 빨간 카펫이 끝나는 곳, 금빛 지휘대 위에서 무대를 보고 선다 (노래가 나오면 지휘봉이 움직인다)
  const X = MUS_AISLE_X - cx, B = F - 2 - cy;
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(X - 16, B - 5, 32, 5); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.strokeRect(X - 16, B - 5, 32, 5);
  ctx.fillStyle = "#1E1A24"; ctx.beginPath(); ctx.ellipse(X, B - 6, 12, 7, 0, Math.PI, 0); ctx.fill(); ctx.stroke(); // 검은 연미복 어깨
  ctx.fillStyle = "#E8B07A"; ctx.beginPath(); ctx.arc(X, B - 15, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();  // 머리 (뒷모습)
  // 두 손을 어깨 높이로 살짝 들고, 오른손에 짧고 가는 지휘봉 (노래가 나오면 두 손이 박자에 맞춰 작게 오르내린다)
  const up = playing ? Math.sin(t * 4.2) * 2.5 : 0;
  const lx = X - 12, ly = B - 12 - up, rx = X + 12, ry = B - 12 + up;
  // 검은 소매: 어깨에서 손까지 이어져서 손이 떠 보이지 않게
  ctx.lineCap = "round";
  for (const [sx, hx, hy] of [[X - 8, lx, ly], [X + 8, rx, ry]]) {
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(sx, B - 7); ctx.lineTo(hx, hy + 1); ctx.stroke();
    ctx.strokeStyle = "#4A4258"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, B - 7); ctx.lineTo(hx, hy + 1); ctx.stroke(); // 어두운 객석에서도 팔이 보이게 조금 밝은 검정
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(hx - 1.5, hy + 1, 3, 2); // 흰 셔츠 소맷부리
  }
  // 지휘봉: 손 안에서 시작해 바깥 위로 (손을 나중에 그려서 손잡이를 쥔 것처럼)
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + 5, ry - 8); ctx.stroke();
  ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + 5, ry - 8); ctx.stroke();
  ctx.lineCap = "butt";
  for (const [hx, hy] of [[lx, ly], [rx, ry]]) { // 동그란 손
    ctx.fillStyle = "#E8B07A"; ctx.beginPath(); ctx.arc(hx, hy, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
  }
}
function musDrawSideCurtains() {
  const cx = cam.x, cy = cam.y, W = MUS_W * TILE;
  for (const [x0, x1] of [[TILE, 3 * TILE], [19 * TILE, W - TILE]]) {
    ctx.fillStyle = "#8C2F45"; ctx.fillRect(x0 - cx, 0 - cy, x1 - x0, MUS_STAGE_FRONT);
    ctx.fillStyle = "#74253A";
    for (let x = x0 + 8; x < x1; x += 16) ctx.fillRect(x - cx, 0 - cy, 5, MUS_STAGE_FRONT);
    ctx.fillStyle = "#E0B24A"; ctx.fillRect(x0 - cx, 3.2 * TILE - cy, x1 - x0, 6);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x0 - cx, 0 - cy, x1 - x0, MUS_STAGE_FRONT);
  }
  ctx.fillStyle = "#8C2F45"; ctx.fillRect(TILE - cx, 0 - cy, W - 2 * TILE, 18);
  ctx.fillStyle = "#74253A";
  for (let x = TILE + 20; x < W - TILE; x += 40) { ctx.beginPath(); ctx.arc(x - cx, 18 - cy, 20, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(TILE - cx, 14 - cy, W - 2 * TILE, 3);
}
function musDrawSpeaker(c) {
  const x = (c + 0.5) * TILE - cam.x, y = (MUS_FLOOR + 1) * TILE - 2 - cam.y;
  ctx.fillStyle = "rgba(20,10,20,0.3)"; ctx.beginPath(); ctx.ellipse(x, y, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2E2430"; ctx.fillRect(x - 17, y - 62, 34, 60);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x - 17, y - 62, 34, 60);
  for (const [yy, rr] of [[-46, 8], [-20, 11]]) {
    ctx.fillStyle = "#5C5060"; ctx.beginPath(); ctx.arc(x, y + yy, rr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1E171F"; ctx.beginPath(); ctx.arc(x, y + yy, rr * 0.45, 0, Math.PI * 2); ctx.fill();
  }
}
function musDrawSeat(s, part) { // "seat": 앉는 면 / "back": 등받이 (앉은 사람 허리 아래를 가린다)
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -40 || x > canvas.width + 40 || y < -60 || y > canvas.height + 60) return;
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  // 의자 폭을 조금 줄여서 옆 의자와 사이가 살짝 뜨게 (의자 자리·간격은 그대로)
  if (part === "seat") { ctx.fillStyle = "#7E2E44"; ctx.fillRect(x - 13, y - 4, 26, 12); ctx.strokeRect(x - 13, y - 4, 26, 12); return; }
  ctx.fillStyle = "#A33A55"; ctx.fillRect(x - 15, y + 6, 30, 22);
  ctx.fillStyle = "#B8475E"; ctx.fillRect(x - 12, y + 9, 24, 4);
  ctx.strokeRect(x - 15, y + 6, 30, 22);
  ctx.fillStyle = "#4A2E1E"; ctx.fillRect(x - 15, y + 28, 4, 6); ctx.fillRect(x + 11, y + 28, 4, 6);
  ctx.fillStyle = "#3A2430"; ctx.fillRect(x + 18, y + 10, 4, 18); ctx.fillStyle = "#6B4A3A"; ctx.fillRect(x + 18, y + 8, 4, 4); // 팔걸이 (옆 의자 사이)
}
function musDrawCurtain(k) { // 가운데 커튼 (닫히면 안내 카드) + 맨 위 공연 안내판
  const S = MUS.show, cx = cam.x, cy = cam.y, L = 3 * TILE, R = 19 * TILE, top = 18, bot = MUS_STAGE_FRONT;
  const hw = (R - L) / 2 * (1 - k);
  if (hw > 1) {
    for (const [x0, x1] of [[L, L + hw], [R - hw, R]]) {
      ctx.fillStyle = "#A33A55"; ctx.fillRect(x0 - cx, top - cy, x1 - x0, bot - top);
      ctx.fillStyle = "#8C2F45";
      for (let x = x0 + 10; x < x1 - 2; x += 18) ctx.fillRect(x - cx, top - cy, 6, bot - top);
      ctx.fillStyle = "#E0B24A"; ctx.fillRect(x0 - cx, bot - 8 - cy, x1 - x0, 6);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(x0 - cx, top - cy, x1 - x0, bot - top);
    }
  }
  const myStage = (S && S.mine) || me.onStage || me.stageMove;
  if (k < 0.35 && !myStage) {
    let a, b;
    if (MUS.failed) { a = "노래 목록을 불러오지 못했어요"; b = "잠시 뒤에 다시 와 봐요."; }
    else if (!MUS.songs) { a = "공연을 준비하고 있어요"; b = "잠깐만 기다려요."; }
    else if (!MUS.songs.length) { a = "곧 멋진 공연이 열려요"; b = "노래가 올라오면 공연해요."; }
    else if (S && S.phase === "load") { a = "음악을 준비하고 있어요"; b = "잠깐만 기다려요."; }
    else if (S && S.phase === "close") { a = "들어 줘서 고마워요!"; b = "다른 노래도 들어 봐요."; }
    else if (musMySongs().length) { a = "무대에 올라가 볼까요?"; b = "친구 노래도 들을 수 있어요."; }
    if (a) { // 노래를 고르기만 하면 되는 때는 말풍선 없이 둔다
      const bx = 11 * TILE - 180 - cx, by = 2.65 * TILE + 2 - cy;
      ctx.fillStyle = "#FFF6E6"; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(bx, by, 360, 82, 16); ctx.fill(); ctx.stroke();
      ctx.font = "bold 22px 'Malgun Gothic', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#5B3A1E"; ctx.fillText(galFitText(a, 330), bx + 180, by + 27);
      ctx.font = "bold 20px 'Malgun Gothic', sans-serif"; ctx.fillStyle = "#8A5A33"; ctx.fillText(galFitText(b, 330), bx + 180, by + 58);
    }
  }
  // 공연 안내판: 천장 가까이 얇게 걸어서 무대가 답답해 보이지 않게 (제목이 두 줄일 때만 조금 길어진다)
  let TL = null;
  if (S && S.phase !== "end") TL = musTitleLines("♪ " + (S.song.title ? "「" + S.song.title + "」" : "지금 공연 중"), 12 * TILE - 40);
  const two = !!(TL && TL.lines.length > 1);
  const mx = 5 * TILE - cx, my = 0.1 * TILE - cy, mw = 12 * TILE, mh = S ? (two ? 2.0 : 1.55) * TILE : 1.2 * TILE, X = mx + mw / 2;
  ctx.fillStyle = "#1F2A44"; ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = "#E0B24A"; ctx.lineWidth = 4; ctx.strokeRect(mx + 2, my + 2, mw - 4, mh - 4);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(mx, my, mw, mh);
  ctx.fillStyle = "#FFE7A3";
  for (let x = mx + 14; x < mx + mw - 8; x += 22) ctx.fillRect(x, my + 6, 4, 4); // 전구 (깜빡이지 않는다)
  if (S && S.phase === "end") {
    musText("멋진 공연이었어요!", X, my + 27, 22, "#FFF3D6", mw - 40);
    musText("모두 박수를 보내요", X, my + 50, 16, "#FFD98A", mw - 40);
  } else if (S) {
    TL.lines.forEach((ln, i) => musText(ln, X, my + (two ? 24 + i * 21 : 26), TL.size, "#FFF3D6", mw - 40));
    // 둘째 줄: 노래가 나오는 동안은 "공연: 닉네임"(4초)과 노래 소개(6초)를 번갈아 보여 준다
    const who = S.song.nick ? "공연: " + S.song.nick : "지금 공연 중이에요";
    const showDesc = S.phase === "play" && S.song.desc && (S.off % 10) >= (musShowSpot(S) === "dance" ? 6 : 4); // 춤: 이름표가 없으니 "공연: 이름"을 6초 보여 준다
    const line2 = S.phase === "load" ? "음악을 준비하고 있어요. 잠깐만 기다려요." : showDesc ? S.song.desc : who;
    ctx.font = "bold 16px 'Malgun Gothic', sans-serif";
    const sz2 = ctx.measureText(line2).width <= mw - 40 ? 16 : 14; // 길면 글자를 조금 줄인다
    musText(line2, X, my + (two ? 66 : 49), sz2, "#FFD98A", mw - 40);
  } else {
    musText(GAL.hallName || "마을 음악당", X, my + mh / 2 + 3, 22, "#FFF3D6", mw - 40);
  }
}
// 발레 배경막: 해 질 녘 궁전 정원을 그린 큰 막 (진짜 발레 무대의 그림 막처럼 깊고 차분한 색)
// 뒤에서부터: 노을 하늘·구름 → 먼 나무(안개 속) → 궁전(창문 불빛, 노을빛 테두리) → 안개 → 가까운 정원수 → 가로등 → 돌 난간·화분 → 양옆 기둥
// 별·창문·가로등·금빛 먼지만 아주 천천히 움직인다 (동작 줄이기면 가만히)
function musDrawBackdrop() {
  const cx = cam.x, cy = cam.y, L = 3 * TILE, R = 19 * TILE, B = 3.3 * TILE, W = R - L, M = 11 * TILE;
  const t = REDUCED ? 0 : performance.now() / 1000;
  const X = (x) => x - cx, Y = (y) => y - cy;
  const glow = (x, y, r, col, a) => { const gg = ctx.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r); gg.addColorStop(0, `rgba(${col},${a})`); gg.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = gg; ctx.fillRect(X(x - r), Y(y - r), r * 2, r * 2); };
  ctx.save();
  ctx.beginPath(); ctx.rect(X(L), Y(0), W, B); ctx.clip();
  // 1) 하늘: 깊은 남색 → 자줏빛 → 장밋빛 → 지평선 금빛
  const g = ctx.createLinearGradient(0, Y(0), 0, Y(2.95 * TILE));
  g.addColorStop(0, "#121733"); g.addColorStop(0.35, "#262651"); g.addColorStop(0.6, "#4E3F6C"); g.addColorStop(0.78, "#9A6A7E"); g.addColorStop(0.92, "#D79A78"); g.addColorStop(1, "#F0C48E");
  ctx.fillStyle = g; ctx.fillRect(X(L), Y(0), W, B);
  glow(M, 2.85 * TILE, 7.5 * TILE, "255,206,150", 0.5);  // 지평선 노을빛
  // 별
  for (let i = 0; i < 18; i++) {
    const sx = L + 10 + ((i * 173) % (W - 20)), sy = 6 + ((i * 61) % 58);
    const a = REDUCED ? 0.55 : 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.7 + i * 2.1));
    ctx.fillStyle = `rgba(255,244,220,${a.toFixed(2)})`;
    if (i % 5 === 0) { ctx.fillRect(X(sx - 1), Y(sy), 3, 1); ctx.fillRect(X(sx), Y(sy - 1), 1, 3); } else ctx.fillRect(X(sx), Y(sy), 1.5, 1.5);
  }
  // 달 (초승달 + 빛무리)
  const mx = 17.75 * TILE, my = 1.05 * TILE;
  glow(mx, my, 40, "255,236,200", 0.35);
  ctx.fillStyle = "#F7E9C8"; ctx.beginPath(); ctx.arc(X(mx), Y(my), 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3A3260"; ctx.beginPath(); ctx.arc(X(mx + 4), Y(my - 3), 8, 0, Math.PI * 2); ctx.fill();
  // 노을 구름 (얇고 길게, 아래쪽이 금빛으로 물든다)
  const cloud = (x, y, w, h) => {
    ctx.fillStyle = "rgba(120,80,120,0.35)"; ctx.beginPath(); ctx.ellipse(X(x), Y(y), w, h, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,190,150,0.35)"; ctx.beginPath(); ctx.ellipse(X(x + w * 0.1), Y(y + h * 0.45), w * 0.8, h * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  };
  cloud(5.6 * TILE, 1.9 * TILE, 52, 5); cloud(7.2 * TILE, 2.15 * TILE, 40, 4); cloud(15.6 * TILE, 1.95 * TILE, 58, 5); cloud(14.0 * TILE, 2.2 * TILE, 34, 3.5); cloud(4.4 * TILE, 1.35 * TILE, 30, 4);
  // 2) 먼 나무 (안개 속 흐린 보랏빛)
  for (let i = 0; i < 22; i++) {
    const x = L + 6 + i * (W / 21) + ((i * 7) % 9) - 4, h = 0.55 * TILE + ((i * 13) % 14), w = 7 + (i % 3) * 2, base = 2.9 * TILE;
    ctx.fillStyle = "#5B4A74"; ctx.beginPath(); ctx.moveTo(X(x - w), Y(base)); ctx.quadraticCurveTo(X(x - w * 0.6), Y(base - h * 0.7), X(x), Y(base - h)); ctx.quadraticCurveTo(X(x + w * 0.6), Y(base - h * 0.7), X(x + w), Y(base)); ctx.fill();
  }
  // 3) 궁전 (가운데)
  const by = 2.86 * TILE, wall = "#463A66", wallL = "#56497A", rim = "rgba(255,206,150,0.75)";
  const block = (x0, y0, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(X(x0), Y(y0), w, h); ctx.fillStyle = rim; ctx.fillRect(X(x0), Y(y0), w, 1); };
  block(M - 3.4 * TILE, by - 15, 6.8 * TILE, 15, wall);                       // 긴 날개
  block(M - 1.25 * TILE, by - 27, 2.5 * TILE, 27, wallL);                     // 가운데 본채
  for (const sd of [-1, 1]) {                                                 // 양쪽 별채 + 뾰족 지붕 탑
    const tx = M + sd * 2.75 * TILE;
    block(tx - 10, by - 24, 20, 24, wall);
    ctx.fillStyle = "#3B3058"; ctx.beginPath(); ctx.moveTo(X(tx - 12), Y(by - 24)); ctx.lineTo(X(tx), Y(by - 40)); ctx.lineTo(X(tx + 12), Y(by - 24)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rim; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(tx), Y(by - 40)); ctx.lineTo(X(tx + sd * -12), Y(by - 24)); ctx.stroke(); // 가운데(노을) 쪽 지붕선이 빛난다
    ctx.fillStyle = "#F0C48E"; ctx.fillRect(X(tx - 0.5), Y(by - 45), 1, 5);
  }
  const dg = ctx.createLinearGradient(X(M - 18), 0, X(M + 18), 0);              // 둥근 지붕 (가운데가 밝게)
  dg.addColorStop(0, "#3B3058"); dg.addColorStop(0.5, "#6A5A8A"); dg.addColorStop(1, "#3B3058");
  ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(X(M), Y(by - 27), 18, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(M), Y(by - 27), 18, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.fillStyle = "#56497A"; ctx.fillRect(X(M - 3), Y(by - 51), 6, 7);           // 꼭대기 작은 탑
  ctx.fillStyle = "#F0C48E"; ctx.fillRect(X(M - 0.5), Y(by - 58), 1, 7);
  for (let k = -2; k <= 2; k++) { ctx.fillStyle = "rgba(255,206,150,0.35)"; ctx.fillRect(X(M + k * 9 - 1), Y(by - 25), 2, 22); } // 본채 기둥
  // 창문 (아치 모양, 금빛 불 + 작은 빛무리)
  const win = (x, y, h, n) => {
    const a = REDUCED ? 0.85 : 0.7 + 0.2 * Math.sin(t * 0.5 + n * 1.7);
    glow(x, y + h / 2, 6, "255,200,120", 0.35 * a);
    ctx.fillStyle = `rgba(255,214,140,${a.toFixed(2)})`; ctx.fillRect(X(x - 1.5), Y(y + 1), 3, h - 1); ctx.fillRect(X(x - 0.5), Y(y), 1, 1);
  };
  let n = 0;
  for (let k = -3; k <= 3; k++) if (k) win(M + k * 0.46 * TILE + (k > 0 ? 6 : -6), by - 11, 6, n++);   // 날개 창문
  for (let k = -2; k <= 2; k += 1) win(M + k * 9 + 4.5 * Math.sign(k || 1) * 0, by - 21, 7, n++);      // 본채 창문
  for (const sd of [-1, 1]) win(M + sd * 2.75 * TILE, by - 19, 7, n++);                               // 별채 창문
  // 4) 안개 (궁전 발치를 감싼다)
  const fg = ctx.createLinearGradient(0, Y(2.62 * TILE), 0, Y(3.0 * TILE));
  fg.addColorStop(0, "rgba(240,196,142,0)"); fg.addColorStop(1, "rgba(240,196,142,0.55)");
  ctx.fillStyle = fg; ctx.fillRect(X(L), Y(2.62 * TILE), W, 0.4 * TILE);
  // 5) 가까운 정원수: 키 큰 사이프러스 + 둥근 토피어리 (좌우 대칭, 노을 쪽 테두리 빛, 잎 결)
  const base = 3.04 * TILE;
  const cypress = (x, h, w) => {
    const toC = Math.sign(M - x) || 1;
    const tg = ctx.createLinearGradient(X(x - w), 0, X(x + w), 0);
    tg.addColorStop(toC > 0 ? 0 : 1, "#162129"); tg.addColorStop(toC > 0 ? 1 : 0, "#2A3B40");
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(X(x - w), Y(base)); ctx.bezierCurveTo(X(x - w * 1.1), Y(base - h * 0.5), X(x - w * 0.4), Y(base - h * 0.9), X(x), Y(base - h)); ctx.bezierCurveTo(X(x + w * 0.4), Y(base - h * 0.9), X(x + w * 1.1), Y(base - h * 0.5), X(x + w), Y(base)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,140,0.45)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(x + toC * w * 0.15), Y(base - h * 0.97)); ctx.bezierCurveTo(X(x + toC * w * 0.5), Y(base - h * 0.85), X(x + toC * w * 1.05), Y(base - h * 0.5), X(x + toC * w), Y(base - 4)); ctx.stroke();
    ctx.fillStyle = "rgba(10,18,22,0.5)"; for (let k = 1; k < 6; k++) ctx.fillRect(X(x - toC * w * 0.3 + ((k * 5) % 7) - 3), Y(base - h * k / 6.5), 3, 1); // 잎 결
  };
  const topiary = (x, r) => {
    const toC = Math.sign(M - x) || 1;
    ctx.fillStyle = "#1F2D33"; ctx.beginPath(); ctx.arc(X(x), Y(base - r), r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,140,0.4)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(X(x), Y(base - r), r - 0.5, toC > 0 ? -Math.PI * 0.45 : Math.PI * 1.05, toC > 0 ? Math.PI * 0.05 : Math.PI * 1.45); ctx.stroke();
  };
  for (const sd of [-1, 1]) {
    cypress(M + sd * 6.9 * TILE, 1.6 * TILE, 11);
    cypress(M + sd * 5.7 * TILE, 2.05 * TILE, 13);
    topiary(M + sd * 4.85 * TILE, 9);
    cypress(M + sd * 4.1 * TILE, 1.45 * TILE, 10);
    topiary(M + sd * 3.55 * TILE, 7);
  }
  ctx.fillStyle = "#1B272D"; ctx.fillRect(X(L), Y(base - 6), W, 7);            // 낮게 다듬은 울타리
  ctx.fillStyle = "rgba(255,196,140,0.25)"; ctx.fillRect(X(L), Y(base - 6), W, 1);
  // 6) 가로등 두 개 (따뜻한 불빛이 살짝 일렁인다)
  for (const lx of [M - 3.05 * TILE, M + 3.05 * TILE]) {
    const fl = REDUCED ? 1 : 0.9 + 0.1 * Math.sin(t * 3.1 + lx);
    glow(lx, base - 34, 26, "255,200,120", 0.4 * fl);
    ctx.fillStyle = "#1A1A22"; ctx.fillRect(X(lx - 1), Y(base - 30), 2, 30); ctx.fillRect(X(lx - 4), Y(base - 30), 8, 2);
    ctx.fillStyle = "#FFE2A0"; ctx.fillRect(X(lx - 3), Y(base - 37), 6, 6);
    ctx.fillStyle = "#1A1A22"; ctx.fillRect(X(lx - 4), Y(base - 39), 8, 2); ctx.fillRect(X(lx - 1), Y(base - 41), 2, 2);
  }
  // 7) 돌 난간: 윗단(밝은 상아색 + 노을빛), 볼록한 난간동자, 일정한 간격의 기둥 위 화분
  const ry = base + 1, rh = B - ry;
  ctx.fillStyle = "rgba(20,14,24,0.45)"; ctx.fillRect(X(L), Y(ry + 6), W, rh - 6); // 난간 사이 그늘
  for (let x = L + 5; x < R; x += 8) {
    const mid = ry + 6 + (rh - 10) / 2;
    ctx.fillStyle = "#B4A891"; ctx.fillRect(X(x), Y(ry + 6), 3, rh - 10); ctx.fillRect(X(x - 1), Y(mid - 2), 5, 4);  // 볼록한 동자
    ctx.fillStyle = "#857A68"; ctx.fillRect(X(x + 2), Y(ry + 6), 1, rh - 10); ctx.fillRect(X(x + 3), Y(mid - 2), 1, 4);
  }
  ctx.fillStyle = "#CFC3AC"; ctx.fillRect(X(L), Y(ry), W, 6);                    // 윗단
  ctx.fillStyle = "#F2E4C8"; ctx.fillRect(X(L), Y(ry), W, 2);
  ctx.fillStyle = "#8C806C"; ctx.fillRect(X(L), Y(ry + 5), W, 1);
  ctx.fillStyle = "#A39782"; ctx.fillRect(X(L), Y(B - 4), W, 4);                 // 아랫단
  for (const px of [M - 5.2 * TILE, M - 2.1 * TILE, M + 2.1 * TILE, M + 5.2 * TILE]) { // 기둥 + 화분
    ctx.fillStyle = "#C2B69E"; ctx.fillRect(X(px - 5), Y(ry - 2), 10, B - ry + 2);
    ctx.fillStyle = "#8C806C"; ctx.fillRect(X(px + 3), Y(ry - 2), 2, B - ry + 2);
    ctx.fillStyle = "#F2E4C8"; ctx.fillRect(X(px - 6), Y(ry - 4), 12, 2);
    ctx.fillStyle = "#2A2A30"; ctx.beginPath(); ctx.moveTo(X(px - 5), Y(ry - 4)); ctx.quadraticCurveTo(X(px - 6), Y(ry - 12), X(px - 3), Y(ry - 13)); ctx.lineTo(X(px + 3), Y(ry - 13)); ctx.quadraticCurveTo(X(px + 6), Y(ry - 12), X(px + 5), Y(ry - 4)); ctx.fill(); // 화분
    ctx.fillStyle = "#243A34"; ctx.beginPath(); ctx.arc(X(px), Y(ry - 16), 6, 0, Math.PI * 2); ctx.fill();          // 화분 꽃나무
    ctx.fillStyle = "rgba(255,196,140,0.35)"; ctx.fillRect(X(px - 3), Y(ry - 13), 6, 1);
  }
  // 8) 양옆 대리석 기둥 (세로 홈 + 금빛 머리·받침)
  for (const px of [3.45 * TILE, 18.55 * TILE]) {
    const pw = 16;
    const cg = ctx.createLinearGradient(X(px - pw / 2), 0, X(px + pw / 2), 0);
    cg.addColorStop(0, "#8E8374"); cg.addColorStop(0.4, "#ECE4D5"); cg.addColorStop(1, "#7E7466");
    ctx.fillStyle = cg; ctx.fillRect(X(px - pw / 2), Y(0), pw, B);
    ctx.fillStyle = "rgba(80,70,60,0.4)"; for (let k = -1; k <= 1; k++) ctx.fillRect(X(px + k * 4 - 0.5), Y(0), 1, B - 9);
    ctx.fillStyle = "#C9A34E"; ctx.fillRect(X(px - pw / 2 - 3), Y(B - 9), pw + 6, 9);
    ctx.fillStyle = "#F0CC6A"; ctx.fillRect(X(px - pw / 2 - 3), Y(B - 9), pw + 6, 2);
  }
  // 금빛 먼지 (아주 천천히 떠오른다)
  for (let i = 0; i < 10; i++) {
    const px = L + 30 + ((i * 151) % (W - 60)), py = B - 12 - ((i * 37 + t * (4 + i % 3)) % (B - 30));
    const a = REDUCED ? 0.35 : 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(t + i));
    ctx.fillStyle = `rgba(255,226,160,${a.toFixed(2)})`; ctx.fillRect(X(px), Y(py), 2, 2);
  }
  // 가장자리를 살짝 어둡게 (그림 막에 깊이감)
  const vg = ctx.createRadialGradient(X(M), Y(2.4 * TILE), 3 * TILE, X(M), Y(2.4 * TILE), 9 * TILE);
  vg.addColorStop(0, "rgba(10,6,20,0)"); vg.addColorStop(1, "rgba(10,6,20,0.35)");
  ctx.fillStyle = vg; ctx.fillRect(X(L), Y(0), W, B);
  // 막 아래 그늘 (무대 바닥과 이어지게)
  const sg = ctx.createLinearGradient(0, Y(B - 10), 0, Y(B));
  sg.addColorStop(0, "rgba(30,15,25,0)"); sg.addColorStop(1, "rgba(30,15,25,0.45)");
  ctx.fillStyle = sg; ctx.fillRect(X(L), Y(B - 10), W, 10);
  ctx.restore();
  ctx.fillStyle = "rgba(30,15,25,0.6)"; ctx.fillRect(X(L), Y(B), W, 2); // 막 아랫단
}
// 무대 왼쪽 그랜드 피아노 (옆모습, 뚜껑을 연 검은 피아노 + 의자). 가만히 있는 장식
const MUS_PIANO = { x: 4.3 * TILE, y: 5.0 * TILE }; // 왼쪽 끝(꼬리)과 다리가 닿는 바닥
const MUS_PIANO_SEAT = { x: MUS_PIANO.x + 175, y: MUS_PIANO.y - 50 }; // 피아노 의자 (여기 앉아서 공연)
function musDrawPiano() {
  const x = Math.round(MUS_PIANO.x - cam.x), y = Math.round(MUS_PIANO.y - cam.y);
  if (x > canvas.width + 20 || x < -220) return;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "rgba(40,20,10,0.25)"; ctx.beginPath(); ctx.ellipse(84, 2, 92, 6, 0, 0, Math.PI * 2); ctx.fill(); // 그림자
  // 의자 (건반 앞)
  // 다리 세 개
  ctx.fillStyle = "#1E1822";
  for (const lx of [16, 74, 134]) { ctx.fillRect(lx, -34, 8, 34); ctx.fillStyle = "#E0B24A"; ctx.fillRect(lx, -4, 8, 3); ctx.fillStyle = "#1E1822"; }
  // 열린 뚜껑 (받침대로 비스듬히 세움)
  ctx.strokeStyle = "#1E1822"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(104, -60); ctx.lineTo(98, -84); ctx.stroke(); // 받침대
  ctx.fillStyle = "#3A2F45";
  ctx.beginPath(); ctx.moveTo(146, -60); ctx.lineTo(34, -60); ctx.quadraticCurveTo(10, -62, 22, -76); ctx.lineTo(126, -92); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = "#6A5A7A"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30, -74); ctx.lineTo(124, -88); ctx.stroke(); // 뚜껑 윤기
  // 몸통 (왼쪽 꼬리는 둥글게)
  ctx.fillStyle = "#2B2230";
  ctx.beginPath(); ctx.moveTo(150, -60); ctx.lineTo(36, -60); ctx.quadraticCurveTo(2, -60, 4, -47); ctx.quadraticCurveTo(6, -34, 32, -34); ctx.lineTo(150, -34); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#4D405C"; ctx.fillRect(36, -58, 110, 3);   // 윗면 윤기
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(34, -40, 112, 2);   // 금색 줄
  // 악보대 + 악보
  ctx.fillStyle = "#1E1822"; ctx.fillRect(128, -76, 4, 16);
  ctx.fillStyle = "#FFF8EC"; ctx.fillRect(120, -76, 14, 11); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.strokeRect(120, -76, 14, 11);
  ctx.fillStyle = "#8A7A6A"; ctx.fillRect(122, -73, 10, 1); ctx.fillRect(122, -70, 10, 1);
  // 건반 (옆에서 본 모습: 앞으로 조금 나온 건반받침 위에 흰 건반, 그 뒤에 검은 건반)
  ctx.fillStyle = "#2B2230"; ctx.fillRect(146, -46, 14, 8); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(146, -46, 14, 8);
  ctx.fillStyle = "#1E1822"; ctx.fillRect(146, -50, 6, 2);   // 검은 건반 (뒤쪽, 조금 높다)
  ctx.fillStyle = "#FFF8EC"; ctx.fillRect(146, -48, 14, 2);  // 흰 건반 (앞 끝까지)
  ctx.restore();
}
// 피아노 의자 (옆모습). 앉은 사람보다 나중에 그려서 엉덩이·발이 방석과 의자 옆면 뒤로 가려진다 = 의자에 앉은 모습
function musDrawPianoBench() {
  const x = Math.round(MUS_PIANO.x - cam.x), y = Math.round(MUS_PIANO.y - cam.y);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "#1E1822"; ctx.fillRect(167, -24, 3, 24); ctx.fillRect(180, -24, 3, 24); // 다리
  ctx.fillStyle = "#E0B24A"; ctx.fillRect(167, -3, 3, 2); ctx.fillRect(180, -3, 3, 2);
  ctx.fillStyle = "#7A3046"; ctx.fillRect(164, -33, 22, 5);   // 자주색 방석
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.strokeRect(164, -33, 22, 5);
  ctx.fillStyle = "#2B2230"; ctx.fillRect(165, -28, 20, 5);   // 의자 옆면
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(165, -28, 20, 5);
  ctx.restore();
}
function musDrawMicStand() {
  const x = MUS_STAGE.x + 22 - cam.x, y = MUS_STAGE.y + 6 - cam.y;
  ctx.fillStyle = "rgba(40,20,10,0.25)"; ctx.beginPath(); ctx.ellipse(x, y + 2, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3A3036"; ctx.fillRect(x - 8, y - 2, 16, 3); ctx.fillRect(x - 1.5, y - 36, 3, 34);
  ctx.fillStyle = "#4C4250"; ctx.beginPath(); ctx.arc(x - 3, y - 40, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.stroke();
}
// 노래가 나오는 동안 공연하는 캐릭터가 박자에 맞춰 살짝 좌우로 흔들고 통통 (동작 줄이기면 가만히)
function musSway() {
  const S = MUS.show;
  if (!S || S.phase !== "play" || REDUCED) return { x: 0, z: 0 };
  const t = performance.now() / 1000, piano = musShowSpot(S) === "piano";
  if (piano) { // 빠르기가 있는 피아노 곡: 노래 박자에 맞춰 4박자마다 좌우로 살짝 (소리 전·끝난 뒤에는 가만히)
    const tp = musTempo(S);
    if (tp) return { x: tp.beat === null ? 0 : Math.sin(tp.beat * Math.PI / 4) * 1.5, z: 0 };
  }
  return {
    x: Math.round(Math.sin(t * Math.PI * 2 / 2.0) * (piano ? 1.5 : 2)),
    z: Math.max(0, Math.sin(t * Math.PI * 2 / 1.0)) * (piano ? 1 : 1.5)
  };
}
function musPerformer(k, now) { // 무대 위 노래하는 친구 캐릭터 (내 공연이면 null: 내가 직접 선다)
  const S = MUS.show;
  if (!S || S.mine || k <= 0.02) return null;
  const a = MUS.actor || (MUS.actor = { blinkSeed: 777, x: MUS_STAGE.x, y: MUS_STAGE.y, dir: "down", moving: false });
  const c = S.song.ch;
  a.name = S.song.nick || "마스코트";
  a.mascot = !c;
  a.bread = c ? (BREADS.some((b) => b.id === c.bread) ? c.bread : "bun") : "bun";
  a.colorIdx = c ? Math.max(0, Math.min(5, Number(c.color) || 0)) : 4; // 마스코트는 크림색
  a.prop = c ? keepProp(c.prop) : null;
  a.bagProp = c ? gearOk(c.bagp, "bag") : null;
  a.shoeProp = c ? gearOk(c.shoe, "shoe") : null;
  const spot = musShowSpot(S), P = musSpotXY(spot);
  a.x = P.x; a.y = P.y; a.dir = spot === "piano" ? "left" : "down";
  a.musSeat = spot === "piano" ? MUS_PIANO_SIT : null;
  if (spot === "dance") { // 발레
    const dm = musDanceMove(S);
    a.x += dm.x; a.dir = dm.dir; a.pose = musPoseStr(dm.arms, S); a.moving = dm.moving;
    a.hopZ = musJumpZ() + dm.z;
  } else {
    const sw = musSway();
    a.x += sw.x; a.pose = musPoseStr(false, S); a.moving = false;
    a.hopZ = musJumpZ() + sw.z; // 노래하는 동안 살짝 흔들흔들, 박수를 받으면 폴짝
  }
  return a;
}
function musDrawLights() {
  const S = MUS.show;
  if (!S || (S.phase !== "play" && S.phase !== "end")) return;
  const P = musSpotXY(musShowSpot(S));
  const x = P.x - cam.x, y = MUS_STAGE.y + 6 - cam.y;
  // 위에서 내려오는 조명 빛줄기 (아주 옅게)
  const bg = ctx.createLinearGradient(0, -cam.y, 0, y);
  bg.addColorStop(0, "rgba(255,240,200,0)"); bg.addColorStop(1, "rgba(255,240,200,0.12)");
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(x - 18, -cam.y); ctx.lineTo(x + 18, -cam.y); ctx.lineTo(x + 90, y); ctx.lineTo(x - 90, y); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.4);
  const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 110);
  g.addColorStop(0, "rgba(255,240,190,0.55)"); g.addColorStop(1, "rgba(255,240,190,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 110, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
// 발레 공연 중 눈송이·금빛 반짝이 (무대 위에만, 동작 줄이기면 안 내린다). 시곗바늘로만 자리를 정해서 따로 기억할 것이 없다
// 진짜 호두까기 인형처럼 눈송이는 무대 바닥에 내려앉았다가 사라진다 (미끄러우면 안 되니 바닥에는 아주 조금만 남는다)
// layer "floor": 바닥에 내려앉은 눈·쌓인 눈 (무용수보다 먼저 그려서 발 아래에 깔린다) / "air": 내리는 눈·반짝이 (무용수 위로)
const MUS_SNOW_L = 3 * TILE, MUS_SNOW_R = 19 * TILE, MUS_SNOW_TOP = 1.65 * TILE, MUS_SNOW_FLOOR = 3.45 * TILE;
function musSnowK(S) {
  if (REDUCED || !S || (S.phase !== "play" && S.phase !== "end")) return 0;
  return S.phase === "play" ? Math.min(1, S.off / 2) : Math.max(0, 1 - S.t / 3); // 노래가 시작되면 천천히 내리기 시작, 끝나면 잦아든다
}
function musDrawSnow(layer) {
  const S = MUS.show, k = musSnowK(S);
  if (k <= 0) return;
  const L = MUS_SNOW_L, W = MUS_SNOW_R - L, top = MUS_SNOW_TOP, F0 = MUS_SNOW_FLOOR, FH = MUS_STAGE_FRONT - 4 - F0, t = performance.now() / 1000;
  const fr = (v) => v - Math.floor(v);
  ctx.save();
  if (layer === "floor") {
    ctx.beginPath(); ctx.rect(L - cam.x, 3.3 * TILE - cam.y, W, MUS_STAGE_FRONT - 3.3 * TILE); ctx.clip();
    // 1) 남은 눈: 공연 1분 동안 아주 조금만 늘어난다 (무대가 미끄러우면 안 되니 소복이 쌓이지는 않게, 작은 눈 조각만 드문드문)
    const m = Math.round(24 * Math.min(1, (S.off || 0) / 60));
    for (let j = 0; j < m; j++) {
      const x = L + 6 + fr(j * 0.6180339) * (W - 12), y = F0 + 2 + fr(j * 0.7548777 + 0.31) * FH;
      const rx = 1.5 + (j % 2), a = (0.3 + 0.25 * fr(j * 0.37)) * k;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.beginPath(); ctx.ellipse(x - cam.x, y - cam.y, rx, rx * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.beginPath(); ctx.rect(L - cam.x, top - cam.y, W, MUS_STAGE_FRONT + 8 - top); ctx.clip();
  }
  // 2) 눈송이 하나하나: 위에서 내려와 → 바닥에 내려앉아 잠깐 머물다 → 사라지고 다시 위에서
  const n = Math.round(56 * k), REST = 2.5;
  for (let i = 0; i < n; i++) {
    const gold = i % 4 === 0, sp = 16 + (i % 5) * 5;
    const land = F0 + 2 + fr(i * 0.4142 + 0.2) * FH;         // 내려앉을 자리 (무대 바닥 앞뒤 여기저기)
    const fall = (land - top) / sp, cyc = fall + (gold ? 0 : REST);
    const u = (t + i * 1.37) % cyc;
    const sway = (tt) => Math.sin(tt * 0.8 + i * 1.9) * 10;
    const x0 = L + fr(i * 0.7071) * W;
    if (u < fall) { // 내리는 중
      if (layer !== "air") continue;
      const X = x0 + sway(t) - cam.x, Y = top + u * sp - cam.y;
      if (gold) { // 금빛 반짝이: 반짝 빛났다 사라졌다
        const a = 0.4 + 0.6 * Math.max(0, Math.sin(t * 4 + i * 2.3));
        ctx.fillStyle = `rgba(255,214,120,${a.toFixed(2)})`; ctx.fillRect(X - 3, Y, 7, 1.5); ctx.fillRect(X - 0.25, Y - 3, 1.5, 7.5); // 십자 반짝
        ctx.fillStyle = `rgba(255,246,210,${a.toFixed(2)})`; ctx.fillRect(X - 1, Y - 1, 3, 3);
      } else { // 눈송이 (크고 작은 것 섞어서)
        const sz = i % 3 ? 3 : 4.5;
        ctx.fillStyle = i % 3 ? "rgba(255,255,255,0.9)" : "rgba(235,240,255,0.7)"; ctx.beginPath(); ctx.arc(X, Y, sz / 2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (layer === "floor") { // 바닥에 내려앉은 눈송이: 납작해지며 천천히 사라진다
      const a = 0.9 * (1 - (u - fall) / REST), sz = i % 3 ? 3 : 4.5;
      const X = x0 + sway(t - (u - fall)) - cam.x, Y = land - cam.y;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`; ctx.beginPath(); ctx.ellipse(X, Y, sz / 2 + 0.5, sz / 4 + 0.3, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
function musUpdateFx(dt, now) {
  for (let i = MUS.hearts.length - 1; i >= 0; i--) { const h = MUS.hearts[i]; h.t += dt; h.y -= 55 * dt; if (h.t >= h.life) MUS.hearts.splice(i, 1); }
  for (let i = MUS.notes.length - 1; i >= 0; i--) { const n = MUS.notes[i]; n.t += dt; n.y -= 28 * dt; if (n.t >= n.life) MUS.notes.splice(i, 1); }
  const S = MUS.show, playing = S && S.phase === "play";
  // NPC 관객: 공연 중에는 박자에 맞춰 살짝 들썩이고, 가끔 한 명씩 하트를 보낸다
  for (const a of MUS_AUD) a.hopZ = playing && !REDUCED ? Math.max(0, Math.sin(now / 280 + a.ph)) * 2.5 : 0;
  if (playing && now - MUS.audAt > 2200) { MUS.audAt = now; musSpawnHearts(1, MUS_AUD[Math.floor(Math.random() * MUS_AUD.length)]); }
  if (!REDUCED && playing && now - MUS.noteAt > 1300) { // 오케스트라석에서 음표가 피어오른다 (왼쪽·오른쪽 번갈아)
    MUS.noteAt = now;
    const left = (Math.floor(now / 1300) % 2) === 0;
    MUS.notes.push({ x: (left ? 2.5 + Math.random() * 5 : 14.5 + Math.random() * 5) * TILE, y: (MUS_FLOOR - 0.4) * TILE, t: 0, life: 3, ch: Math.random() < 0.5 ? "♪" : "♫" });
  }
}
function musDrawFx() {
  for (const n of MUS.notes) {
    const a = n.t > n.life * 0.6 ? 1 - (n.t - n.life * 0.6) / (n.life * 0.4) : Math.min(1, n.t / 0.4);
    ctx.globalAlpha = Math.max(0, a); musText(n.ch, n.x - cam.x, n.y - cam.y, 24, "#FFE7A3"); ctx.globalAlpha = 1;
  }
  for (const h of MUS.hearts) {
    const a = h.t > h.life * 0.6 ? 1 - (h.t - h.life * 0.6) / (h.life * 0.4) : 1;
    ctx.globalAlpha = Math.max(0, a); musDrawHeart(h.x + Math.sin(h.ph + h.t * 2) * 8 - cam.x, h.y - cam.y, 3, h.col); ctx.globalAlpha = 1;
  }
}

const MUS_NOTE = "객석에 친구가 보이지만, 무대에는 내가 고른 노래가 나와요.";
/* ---------- 한 프레임 (음악당 안) ---------- */
function musicHallFrame(now, dt) {
  musUpdateStageMove(dt);
  if (me.onStage && !me.stageMove) { // 내 공연: 노래하는 동안 살짝 흔들흔들, 박수를 받으면 폴짝
    const spot = musShowSpot(MUS.show), P = musSpotXY(spot);
    if (MUS.show && MUS.show.mine && spot === "dance") { // 내 공연: 발레
      const dm = musDanceMove(MUS.show);
      me.x = P.x + dm.x; me.dir = dm.dir; me.pose = musPoseStr(dm.arms, MUS.show); me.moving = dm.moving;
      me.hopZ = musJumpZ() + dm.z;
    } else {
      const sw = musSway();
      me.hopZ = musJumpZ() + sw.z; me.pose = MUS.show && MUS.show.mine ? musPoseStr(false, MUS.show) : null;
      if (MUS.show && MUS.show.mine) me.x = P.x + sw.x;
    }
  }
  // 무대 옆에서 자리로 걸어 나올 때·공연 뒤 무대 옆으로 들어갈 때: 이미 갈아입은 공연 옷 그대로 걷는다
  if (me.stageMove && MUS.show && MUS.show.mine && MUS.show.dressed && me.y <= MUS_STAGE_FRONT) me.pose = musPoseStr(false, MUS.show);
  moveActor(me, PLAYER_SPEED, dt);
  updateFriends(now, dt); // 객석의 친구들
  // 계단식 객석: 계단 턱을 지날 때 한 발 올라서듯 살짝 폴짝 (동작 줄이기면 그대로)
  if (!me.onStage && !me.stageMove && !me.backstage) me.hopZ = me.moving && !me.sitting ? musStepBob(me.y) : 0;
  for (const fr of friends) fr.hopZ = fr.moving && !seatedInfo(fr) ? musStepBob(fr.y) : 0;
  applySeparation(dt);

  const W = MUS_W * TILE, H = GAL_ROWS * TILE;
  // 카메라: 나와 무대가 함께 보이게 (나는 늘 화면 안)
  cam.x = Math.round((me.x + MUS_STAGE.x) / 2 - canvas.width / 2);
  cam.y = Math.round((me.y + MUS_STAGE.y - 40) / 2 - canvas.height / 2);
  cam.x = Math.max(me.x - canvas.width + 70, Math.min(me.x - 70, cam.x));
  cam.y = Math.max(me.y - canvas.height + 60, Math.min(me.y - 110, cam.y));
  cam.x = Math.max(0, Math.min(W - canvas.width, cam.x));
  cam.y = Math.max(0, Math.min(H - canvas.height, cam.y));
  if (W < canvas.width) cam.x = (W - canvas.width) / 2;
  if (canvas.width <= 480) { // 휴대폰: 무대가 위쪽 버튼(장바구니·마을로 가기) 아래에 보이게. 내가 뒤쪽 줄에 가면 그만큼 따라 내려간다
    const PAD = 150;
    cam.y = Math.max(-PAD, Math.min(Math.round(me.y + 130 - canvas.height), H + 100 - canvas.height));
  } else if (H < canvas.height) cam.y = (H - canvas.height) / 2;

  musUpdateShow(dt);
  const meHide = musMeIsActor(); // 숨을 때·다시 나타날 때 그 자리에서 반짝 (동작 줄이기면 반짝 없이)
  if (meHide !== !!MUS.meHidden) { MUS.meHidden = meHide; musPoof(dispX(me), dispY(me)); }
  const actFr = friends.find((fr) => musFriendIsActor(fr)) || null; // 친구 노래 주인공: 숨을 때·나타날 때 그 자리에서 반짝
  if ((actFr ? actFr.name : null) !== (MUS.frHidden ? MUS.frHidden.name : null)) { const p = actFr || MUS.frHidden; if (p && friends.includes(p)) musPoof(dispX(p), dispY(p)); MUS.frHidden = actFr; }
  // 노래가 나오는 동안은 아래 안내 자리에 노래 소개(음악 출처)를 보여 준다. 소개가 없거나 공연이 없으면 음악당 안내
  const Sh = MUS.show;
  updateStickyToast(Sh && Sh.song.desc && Sh.phase === "play" ? Sh.song.desc : MUS_NOTE); // 노래가 나오기 시작할 때 소개를 아래에도 한 번 보여 준다
  const k = musCurtain();
  updateGalleryButton();
  musUpdateButtons();
  updatePartyBgm();
  updateGalleryMusic();
  updateCarol();
  musUpdateAudio();
  musUpdateFx(dt, now);

  const mainCtx = ctx;
  mainCtx.clearRect(0, 0, canvas.width, canvas.height);
  ctx = galCtx;
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    musDrawRoom();
    const balletShow = MUS.show && musShowSpot(MUS.show) === "dance";
    if (balletShow) musDrawBackdrop(); // 발레 공연: 무대 뒤에 꽃 정원 배경막 (피아노는 치운다)
    musDrawPit();
    musDrawSideCurtains();
    musDrawLights();
    if (balletShow) musDrawSnow("floor"); // 발레: 무대 바닥에 내려앉은 눈·쌓인 눈 (무용수 발 아래)
    drawWalkMarker(now);
    const items = [];
    const perf = musPerformer(k, now);
    if (perf) items.push({ y: perf.y, draw: () => drawCharacter(perf, false, now) });
    const pianoShow = MUS.show && musShowSpot(MUS.show) === "piano";
    if (MUS.show && k > 0.02 && musShowSpot(MUS.show) === "mic") items.push({ y: MUS_STAGE.y + 8, draw: musDrawMicStand });
    if (!balletShow) {
      items.push({ y: pianoShow ? MUS_PIANO_SEAT.y - 1 : MUS_STAGE.y - 4, draw: musDrawPiano });
      items.push({ y: MUS_PIANO_SEAT.y - 0.5, draw: musDrawPianoBench });
    } // 앉은 사람보다 먼저 그린다 (다리와 발이 의자 앞으로 보이게) // 그랜드 피아노: 늘 커튼보다 먼저 그린다 (커튼이 닫히면 가려진다)
    // 내가 무대에 서면 커튼 앞에 선다. 다만 공연 전 커튼이 닫혀 있는 동안은 커튼 뒤에서 기다린다 (커튼이 열리면 짠 하고 보인다)
    const meFront = !musMeBehindCurtain() && ((MUS.show && MUS.show.mine) || me.onStage || me.stageMove);
    items.push({ y: meFront ? MUS_STAGE.y - 2 : MUS_STAGE_FRONT, draw: () => musDrawCurtain(k) });
    // (무대 앞 바닥 스피커는 뺐다: 진짜 공연장에는 바닥에 스피커가 없다)
    for (const b of MUS_BENCHES) for (const s of b.seats) {
      items.push({ y: s.y - 1, draw: () => musDrawSeat(s, "seat") });
      items.push({ y: s.y + 12, draw: () => musDrawSeat(s, "back") });
    }
    for (const a of MUS_AUD) items.push({ y: a.y, draw: () => drawCharacter(a, false, now) });
    const drawInHall = (ch, isMe) => { // 옆문으로 나가는 중이면 문의 왼쪽 선에서 잘려 보인다 → 문 안으로 들어가 사라진다 (문 위를 지나가지 않는다)
      if (dispX(ch) < 20.4 * TILE) { drawCharacter(ch, isMe, now); return; }
      ctx.save(); ctx.beginPath(); ctx.rect(-cam.x, -cam.y, (MUS_W - 1) * TILE + 4, GAL_ROWS * TILE); ctx.clip(); drawCharacter(ch, isMe, now); ctx.restore();
    };
    for (const fr of friends) if (!(dispX(fr) > 19 * TILE && dispY(fr) < MUS_STAGE_FRONT) && !musFriendIsActor(fr)) items.push({ y: dispY(fr), draw: () => drawInHall(fr, false) }); // 객석의 친구들 (무대 옆 커튼 뒤에서 기다리는 친구는 안 보인다)
    if (!me.backstage && !musMeIsActor()) items.push({ y: dispY(me), draw: () => drawInHall(me, true) }); // 무대 뒤에 있으면 안 보인다
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    if (balletShow) musDrawSnow("air"); // 발레: 위에서 눈송이·금빛 반짝이가 천천히 내린다
    // 공연 중에는 객석 조명이 은은하게 어두워진다 (진짜 공연장처럼. 무대는 밝게)
    const dim = Sh && (Sh.phase === "play" || Sh.phase === "end" || Sh.phase === "open" || Sh.phase === "close") ? k * 0.22 : 0;
    if (dim > 0.005) { ctx.fillStyle = `rgba(12,4,20,${dim.toFixed(3)})`; ctx.fillRect(TILE - cam.x, MUS_FLOOR * TILE - cam.y, (MUS_W - 2) * TILE, (GAL_ROWS - 1 - MUS_FLOOR) * TILE); }
    if (perf && perf.mascot) musText("♪", perf.x + 22 - cam.x, perf.y - 78 - cam.y, 24, "#FFE7A3"); // 마스코트 머리 위 음표
    musDrawFx();
    layoutAndDrawLabels(dt);
    drawBubbles(now);
  } finally {
    ctx = mainCtx;
  }
}

/* ---------- 한 프레임 (loop가 미술관 안일 때 부른다) ---------- */
function galleryFrame(now, dt) {
  if (gatherSpot || !$("gatherBtn").classList.contains("hidden")) { gatherSpot = null; $("gatherBtn").classList.add("hidden"); } // 마을 줍기 버튼이 안에 남지 않게
  if (GAL.kind === "music") { musicHallFrame(now, dt); return; } // 마을 음악당 (콘서트홀)
  moveActor(me, PLAYER_SPEED, dt);
  updateFriends(now, dt);
  applySeparation(dt);

  const W = GAL.cols * TILE, H = GAL_ROWS * TILE;
  cam.x = Math.round(me.x - canvas.width / 2);
  cam.y = Math.round(me.y - canvas.height / 2);
  cam.x = Math.max(0, Math.min(W - canvas.width, cam.x));
  cam.y = Math.max(0, Math.min(H - canvas.height, cam.y));
  if (W < canvas.width) cam.x = (W - canvas.width) / 2;
  if (H < canvas.height) cam.y = (H - canvas.height) / 2;

  updateGalleryButton();
  updatePartyBgm(); // 미술관 안에서는 파티 음악이 천천히 꺼진다
  updateGalleryMusic(); // 미술관 음악 (미뉴에트)
  updateCarol();        // 캐롤은 미술관 안에서 꺼진다
  galLoadTick();

  const mainCtx = ctx;
  // 마을 그림판은 매번 비운다: 건물까지 걸어가서 들어가면, 들어간 그 순간에 마을이 한 번 더 그려져서
  // 미술관 위에 마을 그림이 멈춘 채로 남아 있었다 (버튼만 미술관 것이 보이던 문제)
  mainCtx.clearRect(0, 0, canvas.width, canvas.height);
  ctx = galCtx;
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGalleryRoom(now);
    drawWalkMarker(now);
    const items = [{ y: GAL_PART * TILE + 1, draw: () => drawGalleryPartition(now) }];
    for (const [c, r, k] of galDecor()) {
      if (k === "statue") items.push({ y: (r + 1) * TILE, draw: () => (HALL().statue === "cake" ? drawDessertCake : drawGallerySculpture)(c, r) });
      else if (r !== 5) items.push({ y: (r + 1) * TILE, draw: () => (HALL().decor === "stand" ? drawDessertStand : drawGalleryPlant)(c, r) });
    }
    for (const fr of friends) items.push({ y: dispY(fr), draw: () => drawCharacter(fr, false, now) });
    items.push({ y: dispY(me), draw: () => drawCharacter(me, true, now) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    layoutAndDrawLabels(dt);
    drawBubbles(now);
  } finally {
    ctx = mainCtx;
  }
}

/* ============================================================
   메인 루프
   ============================================================ */
let lastT = performance.now();

/* ---------- 점프: 제자리에서 폴짝 (0.4초, 내 화면에서만. 착지해야 다시 뛴다) ----------
   앉기·낚시·배·무대 위에서는 쉬고, 동작 줄이기면 아주 낮게 */
const JUMP_MS = 400;
function canJump() {
  return !me.sitting && !me.fishing && !me.boat && !me.boarding && !me.onStage && !me.stageMove && !rippleGame;
}
function doJump() {
  const now = performance.now();
  if (!canJump() || !noModalOpen()) return;
  if (me.jumpAt && now - me.jumpAt < JUMP_MS) return; // 아직 공중
  me.jumpAt = now;
}
function jumpZ(now) {
  if (!me.jumpAt) return 0;
  const t = (now - me.jumpAt) / JUMP_MS;
  if (t < 0 || t >= 1) return 0;
  return Math.sin(Math.PI * t) * (REDUCED ? 4 : 18);
}
function updateJumpBtn() {
  const b = $("jumpBtn");
  b.classList.toggle("hidden", !canJump());
  b.classList.toggle("in-music", GAL.on && GAL.kind === "music"); // 음악당: 박수·무대 버튼 위로
}

function loop(now) {
  requestAnimationFrame(loop);
  if (villageEl.classList.contains("hidden")) {
    lastT = now;
    // 마을 화면이 아니면(첫 화면·내 모습 바꾸기) 미술관에서도 나오고 음악은 모두 바로 끈다
    if (GAL.on) exitGallery();
    gbgmStop(true); carol.wanted = false; carolStop();
    return;
  }
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  updateJumpBtn();
  updateSnowBtn();
  if (GAL.on) { galleryFrame(now, dt); return; } // 마을 미술관 안

  updateBoat(dt);          // 배를 타고 있으면 뱃길을 따라간다
  updateWakes(dt);         // 배 뒤 물결
  moveActor(me, PLAYER_SPEED, dt);
  snowStepSound(dt);       // 크리스마스 눈밭을 걸으면 작게 뽀득뽀득
  updateFriends(now, dt);
  applySeparation(dt); // 겹치면 살짝 밀려나기

  // 카메라가 내 캐릭터를 따라간다
  cam.x = Math.round(me.x - canvas.width / 2);
  cam.y = Math.round(me.y - canvas.height / 2);
  cam.x = Math.max(0, Math.min(WORLD_W - canvas.width, cam.x));
  cam.y = Math.max(0, Math.min(WORLD_H - canvas.height, cam.y));
  if (WORLD_W < canvas.width) cam.x = (WORLD_W - canvas.width) / 2;
  if (WORLD_H < canvas.height) cam.y = (WORLD_H - canvas.height) / 2;

  updateEnterButton();     // 문·벤치 앞이면 버튼 보이기
  updateGatherButton(now); // 열매 나무·바다·반짝이 근처면 줍기 버튼 보이기
  updateGroundSpots(now);  // 땅의 반짝이는 재료 자리 관리
  updateMission();         // 사무소 캐릭터 대화와 미션 도착 확인
  updatePartyBgm();        // 바구니를 다 채운 뒤 10분: 식탁 가까이 가면 파티 음악
  updateCarol();           // 크리스마스: 트리 근처 [캐롤 듣기]를 누르면 징글벨
  updateCarolBtn();
  updateHost(Date.now());  // 파티 동안 반죽 촌장은 식탁에서 진행 (모두에게 같은 자리)
  updateGiftOffer(now);    // 선생님 선물 카드 (공지·미션 대화가 끝난 뒤에)
  updateRipple(now);       // 물결 맞추기 (물고기를 낚을 때)

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGround(now);
  drawWakes();      // 배가 지나간 물결 (바닥 바로 위)
  drawSeaAnimals(); // 바다 동물 (바닥 바로 위)
  drawShells();
  drawGroundSpots(now);
  drawWalkMarker(now);

  // 세로 위치 순서대로 그리기 (멀리 있는 것 먼저)
  const items = [];
  for (const f of FACILITIES) items.push({ y: f.baseY, draw: () => drawBuilding(f) });
  for (const [c, r] of borderTrees) items.push({ y: (r + 1) * TILE, draw: () => drawPlantAt(c, r, "P", 0) });
  for (const t of TREES) items.push({ y: (t.r + 1) * TILE, draw: () => drawPlantAt(t.c, t.r, t.kind, t.fruit) });
  ROCKS.forEach((k, i) => items.push({ y: (k.r + 1) * TILE, draw: () => drawRockAt(k, i) }));
  // 벤치는 캐릭터 뒤에 깔려서, 앉으면 의자 위에 걸터앉은 모습이 보인다
  for (const b of BENCHES) items.push({ y: b.r * TILE + 4, draw: () => drawBenchAt(b) });
  items.push({ y: (LONG_TABLE.r0 + 1) * TILE, draw: drawLongTable }); // 모두 모이는 긴 식탁
  // 농장 울타리와 동물 (동물 자리는 시간으로 정해져 모두에게 같다)
  for (const fc of FARM_FENCE) items.push({ y: (fc.r + 1) * TILE, draw: () => drawFenceCell(fc) });
  for (const a of ANIMALS) {
    const p = animalPosAt(a, Date.now());
    items.push({ y: p.y + 2, draw: () => drawAnimalAt(a, p, now) });
  }
  if (XMAS_FORCE && !XMAS) applyChristmas(true); // 주소에 ?xmas=1 이면 켠다
  if (XMAS) {
    items.push({ y: (XMAS_TREE.r + 1) * TILE, draw: () => drawXmasTree(now) }); // 광장 쿠키 트리
    XMAS_SNOWMEN.forEach((sm, i) => items.push({ y: (sm.r + 1) * TILE, draw: () => drawSnowman(sm, i) })); // 슈크림 눈사람들
    for (const m of SNOW.men) items.push({ y: (m.r + 1) * TILE, draw: () => drawSnowman(m, m.v) }); // 반 친구들이 만든 눈사람 (닉네임은 아래에서 맨 나중에)
    if (SNOW.site && SNOW.n) items.push({ y: (SNOW.site.r + 1) * TILE, draw: drawSnowWork });     // 뭉치는 중인 눈
  }
  // 가게 앞 나무 팻말: 카페는 공사 중, 닫힌 가게는 준비 중
  for (const f of FACILITIES) {
    if (f.board) continue;
    if (!facShownOpen(f)) items.push({ y: (f.r0 + 4) * TILE + 1, draw: () => drawStandSign(f, "준비 중") });
  }
  collectSprouts(items, now); // 쉬는 중 새싹 (캐릭터 뒤에 깔린다)
  for (const npc of activeNpcs()) items.push({ y: npc.y, draw: () => drawCharacter(npc, false, now) });
  for (const L of LANDINGS) items.push({ y: L.boat.y - 1, draw: () => drawDockedBoat(L) }); // 선착장마다 매어 둔 배
  items.push({ y: (DOCK_SIGN.r + 1) * TILE - 4, draw: drawDockSign }); // "소보로섬 선착장" 팻말
  for (const fr of friends) items.push({ y: dispY(fr), draw: () => drawCharacter(fr, false, now) });
  if (!inBakery()) items.push({ y: dispY(me), draw: () => drawCharacter(me, true, now) }); // 빵집 안에 있으면 마을에 없다
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    it.draw();
  }

  if (XMAS) for (const m of SNOW.men) drawSnowmanName(m); // 눈사람 닉네임 (건물·나무에 가려지지 않게)
  updateDrawDrops(now, dt); // 떨어지는 열매

  // 이름표는 맨 마지막에 (겹침 비켜 그리기 + 내 이름표 항상 맨 위)
  layoutAndDrawLabels(dt);
  drawBubbles(now); // 친구 인사 말풍선

  // 사무소 캐릭터 "!", 미션 화살표, 물고기 입질 "!", 떠오르는 재료, 반짝이 효과, 생크림 구름
  drawNpcMark(now);
  drawHostBubble(now);      // 반죽 촌장 말풍선 (도움말 · 파티 진행 말)
  drawMissionArrow(now);
  drawBiteMark(now);
  drawRippleGame(now);    // 물결 맞추기: 찌 위의 목표 원·물결·동그라미
  drawFriendCatches(now); // 친구가 낚은 것 (머리 위 그림 2초)
  drawDanceNotes();       // 동작 줄이기일 때 춤 대신 ♪
  drawCatchAnim(now); // 낚아채는 모션: 물보라와 날아오는 재료·물고기
  drawFloatItem();
  drawFireworks(); // 우리 반 바구니를 다 채운 순간 식탁 위 폭죽
  drawPartyConfetti(); // 파티 동안 식탁 위로 천천히 내려오는 색종이
  updateDrawParticles(dt);
  // (마을 위를 지나가던 생크림 구름은 뺐다. 로그인 화면 구름은 그대로)
  drawSnowfall(dt); // 크리스마스면 눈이 천천히 내린다
}

/* ============================================================
   화면 아이콘 끼우기 (이모지 대신 도트 그림)
   ============================================================ */
function setupIcons() {
  // 입장 화면 제목
  document.querySelector(".logo").prepend(mkIcon(charSprite("bun", COLORS[0].hex, "down", 0, false, false)));
  // 오른쪽 위 버튼들 (셋 다 같은 크기의 도트 아이콘)
  $("photoBtn").appendChild(mkIcon(uiIcon("camera")));
  $("dexBtn").appendChild(mkIcon(uiIcon("book")));
  $("bagBtn").appendChild(mkIcon(uiIcon("bag")));
  // 창 제목들
  $("bagTitle").prepend(mkIcon(uiIcon("bag")));
  $("dexTitle").prepend(mkIcon(uiIcon("book")));
  $("boardTitle").prepend(mkIcon(uiIcon("pin")));
  $("boardNoticeTitle").prepend(mkIcon(uiIcon("megaphone")));
  $("photoTitle").prepend(mkIcon(uiIcon("camera")));
  // 공지 말풍선
  $("notice").prepend(mkIcon(uiIcon("megaphone")));
  // 우리 반 바구니
  $("basketHudIco").appendChild(mkIcon(uiIcon("basket")));
  $("basketTitle").prepend(mkIcon(uiIcon("basket")));
  // 칭찬 배너의 도트 별
  $("praiseStar").appendChild(mkIcon(uiIcon("spark")));
}

/* ============================================================
   시작
   ============================================================ */
setupIcons();
setupSoundBtn();
setupEntry();
setupBag();
resize();
requestAnimationFrame(loop);
