/* ==========================================================================
   오타 몬스터 우리말 학습만화 뷰어 (100컷) - Core Application Logic
   ========================================================================== */

const TOTAL_CUTS = CUTS.length;
const STORAGE_KEY_V2 = "ota_monster_viewer_v2";
const STORAGE_KEY_V1 = "ota_monster_viewer_v1";
const IMAGE_TIMEOUT_MS = 8500;

// --------------------------------------------------------------------------
// Helpers & Drive URL Fallback Chain
// --------------------------------------------------------------------------
function pad3(n) {
  return String(n).padStart(3, "0");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

function getEpById(epId) {
  return EPISODES.find(e => e.id === epId) || EPISODES[0];
}

function getCutByNum(num) {
  const idx = Math.max(0, Math.min(TOTAL_CUTS - 1, (parseInt(num, 10) || 1) - 1));
  return CUTS[idx];
}

function getDriveViewUrl(fileId) {
  return `https://drive.google.com/file/d/${fileId}/view?usp=drivesdk`;
}

function getRawDriveCandidates(fileId, width = 1600, bustCache = false) {
  const cb = bustCache ? Date.now() : "";
  return [
    {
      origIdx: 0,
      url: `https://lh3.googleusercontent.com/d/${fileId}=w${width}${cb ? `?t=${cb}` : ""}`
    },
    {
      origIdx: 1,
      url: `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}${cb ? `&t=${cb}` : ""}`
    },
    {
      origIdx: 2,
      url: `https://drive.google.com/uc?export=view&id=${fileId}${cb ? `&t=${cb}` : ""}`
    }
  ];
}

function getOrderedImageCandidates(fileId, width = 1600, bustCache = false) {
  const raw = getRawDriveCandidates(fileId, width, bustCache);
  const pref = state.preferredUrlIdx;
  if (pref > 0 && pref < raw.length) {
    return [raw[pref], ...raw.filter((_, i) => i !== pref)];
  }
  return raw;
}

// --------------------------------------------------------------------------
// Application State
// --------------------------------------------------------------------------
const state = {
  currentNum: 1,
  mode: "slide", // "slide" | "webtoon"
  sideTab: "episodes", // "episodes" | "bookmarks"
  searchQuery: "",
  readSet: new Set(),
  bookmarks: new Set(),
  notes: {}, // { [cutNum]: string }
  quizPassed: {}, // { [epId|"all"]: { best: number, total: number } }
  hideMode: 0, // 0: show all, 1: hide cut title, 2: hide cut title + ep topic
  peekCutNum: null,
  presenter: false,
  theme: "light", // "light" | "dark"
  studentName: "",
  celebratedAllRead: false,
  preferredUrlIdx: 0,
  savedLastCut: 1,
  resumePending: false,
  reviewMode: false,

  // Zoom & Pan
  zoom: 1,
  panX: 0,
  panY: 0,
  loadToken: 0,
  loadTimer: null,

  // Grid Modal Filters
  gridEpFilter: "all",
  gridStatusFilter: "all",
  gridSearch: "",
  gridShowThumbs: false,

  // Classroom Draw / Annotation
  drawActive: false,
  drawPen: "highlighter",
  drawStrokes: [],

  // Slideshow Autoplay
  autoplayActive: false,
  autoplayIntervalSec: 5,
  autoplayRemaining: 5,
  autoplayTimer: null,

  // Quiz Session
  quizSession: null
};

// --------------------------------------------------------------------------
// Safe localStorage Persistence (with automatic v1 -> v2 migration)
// --------------------------------------------------------------------------
function loadState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY_V2);
    let isV1 = false;
    if (!raw) {
      raw = localStorage.getItem(STORAGE_KEY_V1);
      isV1 = Boolean(raw);
    }
    if (!raw) return;
    const data = JSON.parse(raw);

    if (Array.isArray(data.read)) {
      data.read.forEach(n => {
        if (typeof n === "number" && n >= 1 && n <= TOTAL_CUTS) state.readSet.add(n);
      });
    }
    if (Array.isArray(data.bookmarks)) {
      data.bookmarks.forEach(n => {
        if (typeof n === "number" && n >= 1 && n <= TOTAL_CUTS) state.bookmarks.add(n);
      });
    }
    if (typeof data.lastCut === "number" && data.lastCut >= 1 && data.lastCut <= TOTAL_CUTS) {
      state.savedLastCut = data.lastCut;
    }
    if (!isV1) {
      if (data.notes && typeof data.notes === "object") state.notes = data.notes;
      if (data.quizPassed && typeof data.quizPassed === "object") state.quizPassed = data.quizPassed;
      if (data.theme === "dark" || data.theme === "light") state.theme = data.theme;
      if (typeof data.studentName === "string") state.studentName = data.studentName;
      if (typeof data.celebratedAllRead === "boolean") state.celebratedAllRead = data.celebratedAllRead;
      if (typeof data.preferredUrlIdx === "number" && data.preferredUrlIdx >= 0 && data.preferredUrlIdx <= 2) {
        state.preferredUrlIdx = data.preferredUrlIdx;
      }
    }
  } catch (e) {}
}

function saveState(opts = {}) {
  try {
    const lastCutToStore = opts.preserveLastCut ? state.savedLastCut : state.currentNum;
    if (!opts.preserveLastCut) state.savedLastCut = state.currentNum;
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify({
      lastCut: lastCutToStore,
      read: Array.from(state.readSet),
      bookmarks: Array.from(state.bookmarks),
      notes: state.notes,
      quizPassed: state.quizPassed,
      theme: state.theme,
      studentName: state.studentName,
      celebratedAllRead: state.celebratedAllRead,
      preferredUrlIdx: state.preferredUrlIdx
    }));
  } catch (e) {}
}

// --------------------------------------------------------------------------
// DOM References
// --------------------------------------------------------------------------
const el = {
  app: document.getElementById("app"),
  progressRail: document.getElementById("progressRail"),
  progressFill: document.getElementById("progressFill"),
  progressText: document.getElementById("progressText"),
  totalCutsBadge: document.getElementById("totalCutsBadge"),
  totalCutsBottom: document.getElementById("totalCutsBottom"),
  driveRootLink: document.getElementById("driveRootLink"),

  // Topbar
  btnToggleSidebar: document.getElementById("btnToggleSidebar"),
  sidebar: document.getElementById("sidebar"),
  sidebarBackdrop: document.getElementById("sidebarBackdrop"),
  brandHome: document.getElementById("brandHome"),
  epSelect: document.getElementById("epSelect"),
  modeSlideBtn: document.getElementById("modeSlideBtn"),
  modeWebtoonBtn: document.getElementById("modeWebtoonBtn"),
  btnStudyTip: document.getElementById("btnStudyTip"),
  btnQuizOpen: document.getElementById("btnQuizOpen"),
  btnGridOpen: document.getElementById("btnGridOpen"),
  btnPresenter: document.getElementById("btnPresenter"),
  btnThemeToggle: document.getElementById("btnThemeToggle"),
  themeIcon: document.getElementById("themeIcon"),
  btnFullscreen: document.getElementById("btnFullscreen"),
  fsIcon: document.getElementById("fsIcon"),
  btnMoreMenu: document.getElementById("btnMoreMenu"),
  morePopover: document.getElementById("morePopover"),
  menuStudyTip: document.getElementById("menuStudyTip"),
  menuQuizOpen: document.getElementById("menuQuizOpen"),
  menuGridOpen: document.getElementById("menuGridOpen"),
  menuPresenter: document.getElementById("menuPresenter"),
  menuThemeToggle: document.getElementById("menuThemeToggle"),
  menuFullscreen: document.getElementById("menuFullscreen"),
  menuCertOpen: document.getElementById("menuCertOpen"),
  menuAutoplay: document.getElementById("menuAutoplay"),
  menuAutoplayText: document.getElementById("menuAutoplayText"),
  menuCopyLink: document.getElementById("menuCopyLink"),
  menuShortcuts: document.getElementById("menuShortcuts"),
  menuResetOpen: document.getElementById("menuResetOpen"),

  // Sidebar
  searchInput: document.getElementById("searchInput"),
  searchClear: document.getElementById("searchClear"),
  tabEpisodes: document.getElementById("tabEpisodes"),
  tabBookmarks: document.getElementById("tabBookmarks"),
  bmCount: document.getElementById("bmCount"),
  sidebarList: document.getElementById("sidebarList"),
  btnCertSidebar: document.getElementById("btnCertSidebar"),
  certBtnIcon: document.getElementById("certBtnIcon"),
  certBtnLabel: document.getElementById("certBtnLabel"),
  btnResetSidebar: document.getElementById("btnResetSidebar"),

  // Banners
  resumeBanner: document.getElementById("resumeBanner"),
  resumeText: document.getElementById("resumeText"),
  btnResumeGo: document.getElementById("btnResumeGo"),
  btnResumeClose: document.getElementById("btnResumeClose"),
  reviewBanner: document.getElementById("reviewBanner"),
  reviewText: document.getElementById("reviewText"),
  btnExitReview: document.getElementById("btnExitReview"),

  // Slide View
  slideView: document.getElementById("slideView"),
  slideEpTag: document.getElementById("slideEpTag"),
  slideEpFull: document.getElementById("slideEpFull"),
  slideEpShort: document.getElementById("slideEpShort"),
  slideTitleBtn: document.getElementById("slideTitleBtn"),
  slideTitle: document.getElementById("slideTitle"),
  btnHideTitle: document.getElementById("btnHideTitle"),
  hideTitleLabel: document.getElementById("hideTitleLabel"),
  btnNoteToggle: document.getElementById("btnNoteToggle"),
  noteDrawer: document.getElementById("noteDrawer"),
  noteInput: document.getElementById("noteInput"),
  btnNoteClear: document.getElementById("btnNoteClear"),
  btnDrawToggle: document.getElementById("btnDrawToggle"),
  btnBookmark: document.getElementById("btnBookmark"),
  bmIcon: document.getElementById("bmIcon"),
  btnShareCut: document.getElementById("btnShareCut"),
  btnOpenOriginal: document.getElementById("btnOpenOriginal"),

  canvasArea: document.getElementById("canvasArea"),
  imgFrame: document.getElementById("imgFrame"),
  loadingState: document.getElementById("loadingState"),
  loadingText: document.getElementById("loadingText"),
  comicImg: document.getElementById("comicImg"),
  drawCanvas: document.getElementById("drawCanvas"),
  drawToolbar: document.getElementById("drawToolbar"),
  btnDrawUndo: document.getElementById("btnDrawUndo"),
  btnDrawClear: document.getElementById("btnDrawClear"),
  btnDrawDone: document.getElementById("btnDrawDone"),
  autoplayPill: document.getElementById("autoplayPill"),
  autoplayCountdown: document.getElementById("autoplayCountdown"),
  btnAutoplayStopPill: document.getElementById("btnAutoplayStopPill"),
  zoomFloatPill: document.getElementById("zoomFloatPill"),
  zoomFloatText: document.getElementById("zoomFloatText"),
  btnZoomFloatReset: document.getElementById("btnZoomFloatReset"),
  epEndChip: document.getElementById("epEndChip"),
  epEndChipLabel: document.getElementById("epEndChipLabel"),
  btnEndChipTip: document.getElementById("btnEndChipTip"),
  btnEndChipQuiz: document.getElementById("btnEndChipQuiz"),
  errorState: document.getElementById("errorState"),
  btnRetryImg: document.getElementById("btnRetryImg"),
  btnFallbackDrive: document.getElementById("btnFallbackDrive"),
  arrowPrev: document.getElementById("arrowPrev"),
  arrowNext: document.getElementById("arrowNext"),

  // Bottom bar
  btnPrev: document.getElementById("btnPrev"),
  btnNext: document.getElementById("btnNext"),
  jumpInput: document.getElementById("jumpInput"),
  scrubber: document.getElementById("scrubber"),
  btnZoomOut: document.getElementById("btnZoomOut"),
  btnZoomIn: document.getElementById("btnZoomIn"),
  btnZoomReset: document.getElementById("btnZoomReset"),
  zoomLabel: document.getElementById("zoomLabel"),
  btnAutoplay: document.getElementById("btnAutoplay"),
  autoplaySpeed: document.getElementById("autoplaySpeed"),

  // Webtoon View
  webtoonView: document.getElementById("webtoonView"),

  // Modals
  gridModal: document.getElementById("gridModal"),
  gridModalTitle: document.getElementById("gridModalTitle"),
  gridBody: document.getElementById("gridBody"),
  gridSearchInput: document.getElementById("gridSearchInput"),
  gridStatusFilters: document.getElementById("gridStatusFilters"),
  gridEpFilters: document.getElementById("gridEpFilters"),
  btnGridThumbToggle: document.getElementById("btnGridThumbToggle"),
  btnGridClose: document.getElementById("btnGridClose"),

  tipModal: document.getElementById("tipModal"),
  tipEpSelect: document.getElementById("tipEpSelect"),
  tipBody: document.getElementById("tipBody"),
  btnTipClose: document.getElementById("btnTipClose"),

  quizModal: document.getElementById("quizModal"),
  quizModeSelect: document.getElementById("quizModeSelect"),
  quizBody: document.getElementById("quizBody"),
  btnQuizClose: document.getElementById("btnQuizClose"),

  certModal: document.getElementById("certModal"),
  certBody: document.getElementById("certBody"),
  btnCertClose: document.getElementById("btnCertClose"),

  shortcutsModal: document.getElementById("shortcutsModal"),
  btnShortcutsClose: document.getElementById("btnShortcutsClose"),

  resetModal: document.getElementById("resetModal"),
  btnResetClose: document.getElementById("btnResetClose"),
  btnResetReadOnly: document.getElementById("btnResetReadOnly"),
  btnResetQuizzesOnly: document.getElementById("btnResetQuizzesOnly"),
  btnResetEverything: document.getElementById("btnResetEverything"),

  // Toast
  toast: document.getElementById("toast"),
  toastText: document.getElementById("toastText"),
  toastAction: document.getElementById("toastAction")
};

// --------------------------------------------------------------------------
// Toast (supports optional inline action button like Undo / View Certificate)
// --------------------------------------------------------------------------
let toastTimer = null;
let toastActionHandler = null;

function showToast(msg, opts = {}) {
  el.toastText.textContent = msg;
  if (opts.actionLabel && typeof opts.onAction === "function") {
    el.toastAction.textContent = opts.actionLabel;
    el.toastAction.style.display = "inline-block";
    toastActionHandler = opts.onAction;
  } else {
    el.toastAction.style.display = "none";
    toastActionHandler = null;
  }
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.remove("show");
  }, opts.duration || (opts.actionLabel ? 4200 : 2200));
}

// --------------------------------------------------------------------------
// Modal Management (Accessible Focus Trap + Layer Stack)
// --------------------------------------------------------------------------
const ALL_MODALS = [
  el.gridModal,
  el.tipModal,
  el.quizModal,
  el.certModal,
  el.shortcutsModal,
  el.resetModal
];
let lastFocusedBeforeModal = null;

function getOpenModal() {
  return ALL_MODALS.find(m => m.classList.contains("show")) || null;
}

function openModal(modalEl) {
  closeMoreMenu();
  ALL_MODALS.forEach(m => {
    if (m !== modalEl) m.classList.remove("show");
  });
  if (!lastFocusedBeforeModal) {
    lastFocusedBeforeModal = document.activeElement;
  }
  modalEl.classList.add("show");
  const focusable = modalEl.querySelector("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
  if (focusable) setTimeout(() => focusable.focus(), 20);
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("show");
  if (!getOpenModal() && lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
    lastFocusedBeforeModal.focus();
    lastFocusedBeforeModal = null;
  }
}

function closeAllModals() {
  const open = getOpenModal();
  if (open) closeModal(open);
}

// --------------------------------------------------------------------------
// More Popover Menu
// --------------------------------------------------------------------------
function setMoreMenuOpen(open) {
  el.morePopover.classList.toggle("show", open);
  el.btnMoreMenu.setAttribute("aria-expanded", String(open));
}

function closeMoreMenu() {
  setMoreMenuOpen(false);
}

// --------------------------------------------------------------------------
// Theme & Presenter Mode
// --------------------------------------------------------------------------
function applyTheme() {
  const isDark = state.theme === "dark";
  document.documentElement.setAttribute("data-theme", state.theme);
  el.btnThemeToggle.setAttribute("aria-pressed", String(isDark));
  el.btnThemeToggle.classList.toggle("active", isDark);
  el.menuThemeToggle.classList.toggle("active-item", isDark);
  el.themeIcon.innerHTML = isDark
    ? '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>'
    : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  applyTheme();
  saveState({ preserveLastCut: state.resumePending });
  showToast(state.theme === "dark" ? "다크 모드로 전환했어요" : "라이트 모드로 전환했어요");
}

function setPresenter(on) {
  state.presenter = Boolean(on);
  document.body.classList.toggle("presenter", state.presenter);
  el.btnPresenter.classList.toggle("active", state.presenter);
  el.btnPresenter.setAttribute("aria-pressed", String(state.presenter));
  el.menuPresenter.classList.toggle("active-item", state.presenter);
  requestAnimationFrame(() => {
    clampPan();
    applyTransform();
    resizeDrawCanvas(true);
  });
}

// --------------------------------------------------------------------------
// Responsive Sidebar & Resize Handling
// --------------------------------------------------------------------------
function isMobile() {
  return window.innerWidth <= 960;
}

function setSidebarOpen(open) {
  if (open) {
    el.sidebar.classList.remove("collapsed");
    el.btnToggleSidebar.setAttribute("aria-expanded", "true");
    if (isMobile() && !state.presenter) {
      el.sidebarBackdrop.classList.add("show");
    } else {
      el.sidebarBackdrop.classList.remove("show");
    }
  } else {
    el.sidebar.classList.add("collapsed");
    el.btnToggleSidebar.setAttribute("aria-expanded", "false");
    el.sidebarBackdrop.classList.remove("show");
  }
  setTimeout(() => {
    clampPan();
    applyTransform();
    resizeDrawCanvas(true);
  }, 260);
}

let lastWasMobile = isMobile();
function handleResize() {
  const nowMobile = isMobile();
  if (nowMobile !== lastWasMobile) {
    lastWasMobile = nowMobile;
    if (nowMobile) {
      // Entering mobile: collapse sidebar and hide backdrop cleanly
      setSidebarOpen(false);
    } else {
      // Returning to desktop: never leave stale backdrop
      el.sidebarBackdrop.classList.remove("show");
    }
  } else if (!nowMobile) {
    el.sidebarBackdrop.classList.remove("show");
  }
  clampPan();
  applyTransform();
  resizeDrawCanvas(true);
}

// --------------------------------------------------------------------------
// Episode Dropdown & Dynamic Labels
// --------------------------------------------------------------------------
function populateEpSelect() {
  const hideTopics = state.hideMode === 2;
  const currentVal = el.epSelect.value;
  el.epSelect.innerHTML = EPISODES.map(ep => {
    const label = hideTopics
      ? `${ep.label} (${ep.start}~${ep.end}컷)`
      : `${ep.label} · ${ep.topic} (${ep.start}~${ep.end}컷)`;
    return `<option value="${ep.id}">${escapeHtml(label)}</option>`;
  }).join("");
  if (currentVal) el.epSelect.value = currentVal;
}

function initStaticBindings() {
  el.totalCutsBadge.textContent = `${TOTAL_CUTS}컷`;
  el.totalCutsBottom.textContent = `/ ${TOTAL_CUTS}`;
  el.jumpInput.max = String(TOTAL_CUTS);
  el.scrubber.max = String(TOTAL_CUTS);
  el.gridModalTitle.textContent = `전체 ${TOTAL_CUTS}컷 한눈에 보기`;
  el.tabEpisodes.textContent = `에피소드 (${EPISODES.length}화)`;
  if (typeof DRIVE_ROOT_FOLDER_URL === "string") {
    el.driveRootLink.href = DRIVE_ROOT_FOLDER_URL;
  }

  populateEpSelect();

  el.tipEpSelect.innerHTML = EPISODES.map(ep =>
    `<option value="${ep.id}">${ep.label} · ${escapeHtml(ep.topic)}</option>`
  ).join("");

  el.quizModeSelect.innerHTML = [
    ...EPISODES.map(ep => `<option value="ep-${ep.id}">${ep.label} · ${escapeHtml(ep.shortTopic)}</option>`),
    `<option value="all">🏆 전체 종합 테스트 (11문제)</option>`
  ].join("");
}

// --------------------------------------------------------------------------
// Progress & Sidebar Rendering
// --------------------------------------------------------------------------
function updateProgressUI() {
  const count = state.readSet.size;
  const pct = Math.round((count / TOTAL_CUTS) * 100);
  el.progressFill.style.width = `${pct}%`;
  el.progressRail.setAttribute("aria-valuenow", String(pct));
  el.progressText.textContent = `읽음 ${count} / ${TOTAL_CUTS}컷 (${pct}%)`;
  el.bmCount.textContent = String(state.bookmarks.size);

  const clearedQuizCount = EPISODES.filter(ep => {
    const rec = state.quizPassed[ep.id];
    return rec && rec.best >= rec.total;
  }).length;

  const isAllDone = count >= TOTAL_CUTS;
  el.btnCertSidebar.classList.toggle("completed", isAllDone);
  el.certBtnIcon.textContent = isAllDone ? "🏆" : "🏅";
  el.certBtnLabel.textContent = isAllDone
    ? `완독! 임명장 받기 (퀴즈 ${clearedQuizCount}/${EPISODES.length})`
    : `수호대 도장판 · 임명장 (퀴즈 ${clearedQuizCount}/${EPISODES.length})`;

  // Trigger one-time celebration when reaching 100% read
  if (isAllDone && !state.celebratedAllRead) {
    state.celebratedAllRead = true;
    saveState({ preserveLastCut: state.resumePending });
    showToast(`🎉 ${TOTAL_CUTS}컷 완독을 축하해요! 말끝 수호대 임명장이 열렸어요.`, {
      actionLabel: "임명장 보기",
      duration: 6000,
      onAction: () => openCertModal()
    });
  }
}

function renderSidebar() {
  const q = state.searchQuery.trim().toLowerCase();
  el.searchClear.style.display = q ? "block" : "none";

  if (q) {
    const matches = CUTS.filter(c => {
      const ep = getEpById(c.ep);
      const note = state.notes[c.num] || "";
      const hay = `${c.num} ${pad3(c.num)} ${c.title} ${c.file} ${ep.label} ${ep.topic} ${note}`.toLowerCase();
      return hay.includes(q);
    });
    if (!matches.length) {
      el.sidebarList.innerHTML = `<div class="sidebar-empty">"${escapeHtml(state.searchQuery)}" 검색 결과가 없어요.</div>`;
      return;
    }
    el.sidebarList.innerHTML = matches.map(c => {
      const ep = getEpById(c.ep);
      const active = c.num === state.currentNum ? "active" : "";
      const star = state.bookmarks.has(c.num) ? " ★" : "";
      const note = state.notes[c.num];
      return `<button class="search-result-item ${active}" type="button" data-cut="${c.num}">
        <span class="cut-pill">${pad3(c.num)}</span>
        <div class="cut-info">
          <div class="cut-info-title">${escapeHtml(c.title)}${star}</div>
          <div class="cut-info-ep">${ep.label} · ${escapeHtml(ep.topic)}</div>
          ${note ? `<div class="cut-info-note">✎ ${escapeHtml(note)}</div>` : ""}
        </div>
      </button>`;
    }).join("");
    return;
  }

  if (state.sideTab === "bookmarks") {
    const bms = Array.from(state.bookmarks).sort((a, b) => a - b);
    if (!bms.length) {
      el.sidebarList.innerHTML = `<div class="sidebar-empty">아직 즐겨찾기한 컷이 없어요.<br>별 버튼(☆)이나 <strong>B</strong> 키로<br>중요한 컷을 저장해 보세요!</div>`;
      return;
    }
    const reviewLabel = state.reviewMode ? "★ 복습 모드 진행 중 (종료)" : `★ 즐겨찾기 ${bms.length}컷 연속 복습`;
    const toolbarHtml = `<div class="bm-toolbar">
      <button class="bm-review-btn ${state.reviewMode ? "active" : ""}" id="btnToggleBmReview" type="button">${reviewLabel}</button>
    </div>`;

    const itemsHtml = bms.map(num => {
      const c = getCutByNum(num);
      const ep = getEpById(c.ep);
      const active = c.num === state.currentNum ? "active" : "";
      const note = state.notes[c.num];
      return `<div class="bm-row ${active}">
        <button class="bm-main-btn" type="button" data-cut="${c.num}">
          <span class="cut-pill accent">${pad3(c.num)}</span>
          <div class="cut-info">
            <div class="cut-info-title">${escapeHtml(c.title)}</div>
            <div class="cut-info-ep">${ep.label} · ${escapeHtml(ep.topic)}</div>
            ${note ? `<div class="cut-info-note">✎ ${escapeHtml(note)}</div>` : ""}
          </div>
        </button>
        <button class="bm-remove-btn" type="button" data-bm-remove="${c.num}" title="즐겨찾기 해제" aria-label="${pad3(c.num)}컷 즐겨찾기 해제">×</button>
      </div>`;
    }).join("");
    el.sidebarList.innerHTML = toolbarHtml + itemsHtml;
    return;
  }

  const currentCut = getCutByNum(state.currentNum);
  const hideTopics = state.hideMode === 2;
  el.sidebarList.innerHTML = EPISODES.map(ep => {
    const total = ep.end - ep.start + 1;
    let readInEp = 0;
    for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
    const pct = Math.round((readInEp / total) * 100);
    const active = currentCut.ep === ep.id ? "active" : "";
    const qRec = state.quizPassed[ep.id];
    const quizClear = qRec && qRec.best >= qRec.total;
    const topicDisplay = hideTopics ? "주제 숨김" : ep.topic;

    return `<button class="ep-item ${active}" type="button" data-ep="${ep.id}">
      <div class="ep-item-top">
        <div class="ep-item-badges">
          <span class="ep-num">${ep.label}</span>
          ${quizClear ? `<span class="ep-quiz-badge">★ 정화</span>` : ""}
        </div>
        <span class="ep-range">${ep.start}~${ep.end}컷 (${readInEp}/${total})</span>
      </div>
      <div class="ep-title">${escapeHtml(topicDisplay)}</div>
      <div class="ep-meta-bar"><div class="ep-meta-fill" style="width:${pct}%"></div></div>
    </button>`;
  }).join("");
}

// --------------------------------------------------------------------------
// Hide Title / Topic Masking (3-stage)
// --------------------------------------------------------------------------
function updateMaskingUI() {
  const cut = getCutByNum(state.currentNum);
  const ep = getEpById(cut.ep);
  const isPeeked = state.peekCutNum === cut.num;
  const titleMasked = state.hideMode >= 1 && !isPeeked;
  const topicMasked = state.hideMode === 2 && !isPeeked;

  el.slideEpFull.textContent = topicMasked ? `${ep.label} · 주제 숨김` : `${ep.label} · ${ep.topic}`;
  el.slideEpShort.textContent = ep.label;
  el.slideEpTag.classList.toggle("masked", topicMasked);
  el.slideEpTag.title = topicMasked ? "클릭해서 주제 잠깐 보기" : `${ep.label} · ${ep.topic}`;

  el.slideTitleBtn.classList.toggle("is-masked", titleMasked);
  if (titleMasked) {
    el.slideTitle.textContent = `${pad3(cut.num)}컷 · 🔒 제목 숨김 (클릭해 확인)`;
    el.slideTitleBtn.title = "클릭해서 이 컷 제목 확인하기";
  } else {
    el.slideTitle.textContent = `${pad3(cut.num)}컷 · ${cut.title}`;
    el.slideTitleBtn.title = `${pad3(cut.num)}컷 · ${cut.title}`;
  }

  const labels = ["가리기", "제목 숨김", "주제+숨김"];
  el.hideTitleLabel.textContent = labels[state.hideMode];
  el.btnHideTitle.classList.toggle("active", state.hideMode > 0);
  el.btnHideTitle.setAttribute("aria-pressed", String(state.hideMode > 0));
}

function cycleHideMode() {
  state.hideMode = (state.hideMode + 1) % 3;
  state.peekCutNum = null;
  populateEpSelect();
  el.epSelect.value = String(getCutByNum(state.currentNum).ep);
  updateMaskingUI();
  renderSidebar();
  if (state.mode === "webtoon") applyWebtoonMasking();
  const msgs = [
    "제목과 주제를 모두 표시해요",
    "퀴즈용: 컷 제목을 가렸어요 (클릭해 확인 가능)",
    "퀴즈용: 컷 제목과 에피소드 주제까지 모두 가렸어요"
  ];
  showToast(msgs[state.hideMode]);
}

// --------------------------------------------------------------------------
// Zoom & Clamped Pan Helpers
// --------------------------------------------------------------------------
function clampPan() {
  if (state.zoom <= 1.01) {
    state.panX = 0;
    state.panY = 0;
    return;
  }
  const frameW = el.imgFrame.clientWidth || 1;
  const frameH = el.imgFrame.clientHeight || 1;
  const imgW = el.comicImg.offsetWidth || frameW;
  const imgH = el.comicImg.offsetHeight || frameH;
  const maxX = Math.max(0, (imgW * state.zoom - frameW) / 2 + 40);
  const maxY = Math.max(0, (imgH * state.zoom - frameH) / 2 + 40);
  state.panX = Math.max(-maxX, Math.min(maxX, state.panX));
  state.panY = Math.max(-maxY, Math.min(maxY, state.panY));
}

function applyTransform() {
  el.comicImg.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  const pct = Math.round(state.zoom * 100);
  el.zoomLabel.textContent = `${pct}%`;
  el.zoomFloatText.textContent = `${pct}%`;
  const isZoomed = state.zoom > 1.05;
  el.comicImg.classList.toggle("zoomed", isZoomed);
  el.zoomFloatPill.classList.toggle("show", Math.abs(state.zoom - 1) > 0.02);
}

function resetZoom() {
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  applyTransform();
}

function setZoom(next) {
  state.zoom = Math.max(0.6, Math.min(3.0, Math.round(next * 100) / 100));
  clampPan();
  applyTransform();
}

// --------------------------------------------------------------------------
// Image Loading with Remembered Drive Host + Timeout Fallback
// --------------------------------------------------------------------------
function clearLoadTimer() {
  if (state.loadTimer) {
    clearTimeout(state.loadTimer);
    state.loadTimer = null;
  }
}

function loadSlideImage(cut, attempt = 0, bustCache = false) {
  const token = ++state.loadToken;
  clearLoadTimer();
  const candidates = getOrderedImageCandidates(cut.id, 1600, bustCache);

  el.loadingState.classList.remove("hidden");
  el.errorState.classList.remove("show");
  el.comicImg.classList.add("hidden");
  el.loadingText.textContent = attempt === 0
    ? `${pad3(cut.num)}컷을 불러오는 중...`
    : `다른 경로로 다시 불러오는 중 (${attempt + 1}/${candidates.length})...`;

  const cand = candidates[attempt];

  const handleFailure = () => {
    if (token !== state.loadToken) return;
    clearLoadTimer();
    if (attempt + 1 < candidates.length) {
      loadSlideImage(cut, attempt + 1, bustCache);
    } else {
      el.loadingState.classList.add("hidden");
      el.comicImg.classList.add("hidden");
      el.errorState.classList.add("show");
    }
  };

  el.comicImg.onload = () => {
    if (token !== state.loadToken) return;
    clearLoadTimer();
    if (state.preferredUrlIdx !== cand.origIdx) {
      state.preferredUrlIdx = cand.origIdx;
      saveState({ preserveLastCut: state.resumePending });
    }
    el.loadingState.classList.add("hidden");
    el.errorState.classList.remove("show");
    el.comicImg.classList.remove("hidden");
    el.comicImg.alt = `${pad3(cut.num)}컷 ${cut.title}`;
    clampPan();
    applyTransform();
    preloadAdjacent(cut.num);
  };

  el.comicImg.onerror = handleFailure;

  state.loadTimer = setTimeout(() => {
    handleFailure();
  }, IMAGE_TIMEOUT_MS);

  el.comicImg.src = cand.url;
}

const preloadCache = new Set();
function preloadAdjacent(num) {
  [num + 1, num + 2, num - 1].forEach(n => {
    if (n < 1 || n > TOTAL_CUTS) return;
    const key = `${n}-${state.preferredUrlIdx}`;
    if (preloadCache.has(key)) return;
    preloadCache.add(key);
    const img = new Image();
    img.src = getOrderedImageCandidates(getCutByNum(n).id, 1600, false)[0].url;
  });
}

// --------------------------------------------------------------------------
// URL Hash Deep-Linking (#cut=36&mode=slide)
// --------------------------------------------------------------------------
function parseHash() {
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const res = {};
  if (params.has("cut")) {
    const n = parseInt(params.get("cut"), 10);
    if (!Number.isNaN(n) && n >= 1 && n <= TOTAL_CUTS) res.cut = n;
  } else if (params.has("ep")) {
    const epId = parseInt(params.get("ep"), 10);
    const ep = EPISODES.find(e => e.id === epId);
    if (ep) res.cut = ep.start;
  }
  if (params.get("mode") === "webtoon" || params.get("mode") === "slide") {
    res.mode = params.get("mode");
  }
  return Object.keys(res).length ? res : null;
}

let hashSyncTimer = null;
function syncHash(immediate = false) {
  const run = () => {
    try {
      const targetHash = `#cut=${state.currentNum}&mode=${state.mode}`;
      if (window.location.hash !== targetHash) {
        history.replaceState(null, "", targetHash);
      }
    } catch (e) {}
  };
  if (immediate) {
    clearTimeout(hashSyncTimer);
    run();
  } else {
    clearTimeout(hashSyncTimer);
    hashSyncTimer = setTimeout(run, 180);
  }
}

function copyCurrentCutLink() {
  syncHash(true);
  const url = window.location.href;
  const cut = getCutByNum(state.currentNum);
  const msg = `${pad3(cut.num)}컷 링크를 복사했어요!`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => showToast(msg)).catch(() => fallbackCopy(url, msg));
  } else {
    fallbackCopy(url, msg);
  }
}

function fallbackCopy(text, msg) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(msg);
  } catch (e) {
    showToast("링크를 복사하지 못했어요. 주소창에서 직접 복사해 주세요.");
  }
}

// --------------------------------------------------------------------------
// Bookmark Review Mode Helpers
// --------------------------------------------------------------------------
function getSortedBookmarks() {
  return Array.from(state.bookmarks).sort((a, b) => a - b);
}

function updateReviewBannerUI() {
  const bms = getSortedBookmarks();
  if (!state.reviewMode || !bms.length) {
    state.reviewMode = false;
    el.reviewBanner.classList.remove("show");
    return;
  }
  const idx = bms.indexOf(state.currentNum);
  const pos = idx >= 0 ? idx + 1 : 1;
  el.reviewText.textContent = `★ 즐겨찾기 복습 모드 (${pos} / ${bms.length}컷)`;
  el.reviewBanner.classList.add("show");
}

function setReviewMode(on) {
  const bms = getSortedBookmarks();
  if (on && !bms.length) {
    showToast("복습할 즐겨찾기 컷이 없어요. 먼저 별(☆)로 컷을 저장해 주세요!");
    return;
  }
  state.reviewMode = Boolean(on);
  if (state.reviewMode) {
    if (state.mode !== "slide") setMode("slide", { skipGoTo: true });
    const target = bms.includes(state.currentNum) ? state.currentNum : bms[0];
    goToCut(target, { closeMobileSidebar: true });
    showToast(`즐겨찾기 ${bms.length}컷 복습 모드를 시작했어요 ★`);
  } else {
    updateReviewBannerUI();
    updateNavButtonStates();
    renderSidebar();
    showToast("즐겨찾기 복습 모드를 종료했어요");
  }
}

function stepCut(delta) {
  if (state.reviewMode) {
    const bms = getSortedBookmarks();
    if (!bms.length) {
      setReviewMode(false);
      return;
    }
    const idx = bms.indexOf(state.currentNum);
    let nextIdx;
    if (idx === -1) {
      nextIdx = delta > 0 ? 0 : bms.length - 1;
    } else {
      nextIdx = idx + delta;
    }
    if (nextIdx < 0 || nextIdx >= bms.length) {
      if (state.autoplayActive) stopAutoplay();
      showToast(delta > 0 ? "즐겨찾기 복습의 마지막 컷이에요!" : "즐겨찾기 복습의 첫 번째 컷이에요!");
      return;
    }
    goToCut(bms[nextIdx]);
    return;
  }

  const nextNum = state.currentNum + delta;
  if (nextNum < 1 || nextNum > TOTAL_CUTS) {
    if (state.autoplayActive) stopAutoplay();
    return;
  }
  goToCut(nextNum);
}

function updateNavButtonStates() {
  if (state.reviewMode) {
    const bms = getSortedBookmarks();
    const idx = bms.indexOf(state.currentNum);
    const atStart = idx <= 0;
    const atEnd = idx === -1 || idx >= bms.length - 1;
    el.arrowPrev.disabled = atStart;
    el.btnPrev.disabled = atStart;
    el.arrowNext.disabled = atEnd;
    el.btnNext.disabled = atEnd;
  } else {
    el.arrowPrev.disabled = state.currentNum <= 1;
    el.btnPrev.disabled = state.currentNum <= 1;
    el.arrowNext.disabled = state.currentNum >= TOTAL_CUTS;
    el.btnNext.disabled = state.currentNum >= TOTAL_CUTS;
  }
}

// --------------------------------------------------------------------------
// Core Navigation: goToCut
// --------------------------------------------------------------------------
function updateNoteUI() {
  const note = state.notes[state.currentNum] || "";
  el.noteInput.value = note;
  el.btnNoteToggle.classList.toggle("has-dot", Boolean(note.trim()));
}

function updateEpEndChip() {
  const cut = getCutByNum(state.currentNum);
  const ep = getEpById(cut.ep);
  const isEnd = cut.num === ep.end && state.mode === "slide" && !state.drawActive;
  el.epEndChip.classList.toggle("show", isEnd);
  if (isEnd) {
    el.epEndChipLabel.textContent = cut.num === TOTAL_CUTS
      ? `🎉 ${TOTAL_CUTS}컷 완결!`
      : `${ep.label} 마지막 컷!`;
    el.btnEndChipQuiz.textContent = cut.num === TOTAL_CUTS ? "종합 퀴즈" : "정화 퀴즈";
  }
}

function goToCut(num, opts = {}) {
  const clamped = Math.max(1, Math.min(TOTAL_CUTS, parseInt(num, 10) || 1));
  const changed = clamped !== state.currentNum;

  state.currentNum = clamped;
  state.peekCutNum = null;

  if (!opts.skipReadMark && state.mode === "slide") {
    state.readSet.add(clamped);
  }

  // Only dismiss pending resume when user actively navigated
  if (!opts.preserveLastCut) {
    state.resumePending = false;
    el.resumeBanner.classList.remove("show");
  }

  if (!opts.skipSave) {
    saveState({ preserveLastCut: Boolean(opts.preserveLastCut) });
  }

  const cut = getCutByNum(clamped);
  const ep = getEpById(cut.ep);

  el.epSelect.value = String(ep.id);
  updateMaskingUI();

  const driveUrl = getDriveViewUrl(cut.id);
  el.btnOpenOriginal.href = driveUrl;
  el.btnFallbackDrive.href = driveUrl;

  el.jumpInput.value = String(clamped);
  el.scrubber.value = String(clamped);

  updateReviewBannerUI();
  updateNavButtonStates();
  updateBookmarkBtn();
  updateNoteUI();
  updateProgressUI();
  renderSidebar();
  updateEpEndChip();

  if (!opts.skipHash) syncHash(false);

  if (changed && state.drawStrokes.length) {
    clearDrawCanvas();
  }

  if (state.mode === "slide") {
    resetZoom();
    loadSlideImage(cut, 0, false);
  } else {
    renderWebtoonEpisode(ep.id, clamped);
  }

  if (opts.closeMobileSidebar && isMobile()) setSidebarOpen(false);
}

// --------------------------------------------------------------------------
// Bookmarks
// --------------------------------------------------------------------------
function updateBookmarkBtn() {
  const active = state.bookmarks.has(state.currentNum);
  el.btnBookmark.classList.toggle("accent-active", active);
  el.btnBookmark.setAttribute("aria-pressed", String(active));
  el.bmIcon.setAttribute("fill", active ? "currentColor" : "none");
}

function toggleBookmark(num = state.currentNum) {
  if (state.bookmarks.has(num)) {
    state.bookmarks.delete(num);
    showToast(`${pad3(num)}컷 즐겨찾기를 해제했어요`);
  } else {
    state.bookmarks.add(num);
    showToast(`${pad3(num)}컷을 즐겨찾기에 추가했어요 ★`);
  }
  saveState({ preserveLastCut: state.resumePending });
  updateBookmarkBtn();
  updateReviewBannerUI();
  updateNavButtonStates();
  updateProgressUI();
  renderSidebar();
  if (state.mode === "webtoon") {
    const btn = el.webtoonView.querySelector(`[data-wt-bm="${num}"]`);
    if (btn) {
      const on = state.bookmarks.has(num);
      btn.textContent = on ? "★ 저장됨" : "☆ 즐겨찾기";
      btn.classList.toggle("accent-active", on);
    }
  }
}

// --------------------------------------------------------------------------
// Webtoon Scroll Mode (with IntersectionObserver, Skeleton, Retry & Sync)
// --------------------------------------------------------------------------
let currentWtEpId = null;
let wtObserver = null;
let wtVisibleRatios = new Map();
let wtTargetCutForScroll = null;
let wtUserScrolled = false;

function disconnectWtObserver() {
  if (wtObserver) {
    wtObserver.disconnect();
    wtObserver = null;
  }
  wtVisibleRatios.clear();
}

function loadWebtoonCardImage(img, attempt = 0, bustCache = false) {
  const fileId = img.dataset.fileId;
  const wrap = img.closest(".wt-img-wrap");
  const loadingEl = wrap ? wrap.querySelector(".wt-loading") : null;
  const fallbackEl = wrap ? wrap.querySelector(".wt-fallback") : null;
  const candidates = getOrderedImageCandidates(fileId, 1600, bustCache);
  const cand = candidates[attempt];

  img.style.display = "block";
  if (loadingEl) loadingEl.classList.remove("hidden");
  if (fallbackEl) fallbackEl.classList.remove("show");

  const token = String((parseInt(img.dataset.token || "0", 10) || 0) + 1);
  img.dataset.token = token;

  let timer = null;
  const onFail = () => {
    if (img.dataset.token !== token) return;
    clearTimeout(timer);
    if (attempt + 1 < candidates.length) {
      loadWebtoonCardImage(img, attempt + 1, bustCache);
    } else {
      img.style.display = "none";
      if (loadingEl) loadingEl.classList.add("hidden");
      if (fallbackEl) fallbackEl.classList.add("show");
    }
  };

  img.onload = () => {
    if (img.dataset.token !== token) return;
    clearTimeout(timer);
    if (state.preferredUrlIdx !== cand.origIdx) {
      state.preferredUrlIdx = cand.origIdx;
      saveState({ preserveLastCut: state.resumePending });
    }
    if (loadingEl) loadingEl.classList.add("hidden");
    if (wrap) wrap.classList.add("loaded");

    // Stabilize target cut scroll position if earlier images finished loading
    if (wtTargetCutForScroll && !wtUserScrolled) {
      const cardNum = parseInt(img.dataset.cutNum, 10);
      if (cardNum <= wtTargetCutForScroll) {
        const target = document.getElementById(`wt-cut-${wtTargetCutForScroll}`);
        if (target) target.scrollIntoView({ behavior: "auto", block: "start" });
      }
    }
  };

  img.onerror = onFail;
  timer = setTimeout(onFail, IMAGE_TIMEOUT_MS);
  img.src = cand.url;
}

function applyWebtoonMasking() {
  const hideTitle = state.hideMode >= 1;
  const hideTopic = state.hideMode === 2;
  const headerTitle = el.webtoonView.querySelector(".wt-header h2");
  if (headerTitle && currentWtEpId) {
    const ep = getEpById(currentWtEpId);
    headerTitle.textContent = hideTopic ? `${ep.label} · 주제 숨김` : `${ep.label} · ${ep.topic}`;
  }
  el.webtoonView.querySelectorAll(".wt-card-title").forEach(span => {
    const num = parseInt(span.dataset.titleCut, 10);
    const cut = getCutByNum(num);
    const revealed = span.dataset.revealed === "1";
    if (hideTitle && !revealed) {
      span.classList.add("masked");
      span.textContent = "🔒 제목 숨김 (클릭해 확인)";
    } else {
      span.classList.remove("masked");
      span.textContent = cut.title;
    }
  });
}

function setupWebtoonObserver() {
  disconnectWtObserver();
  if (typeof IntersectionObserver === "undefined") return;

  wtObserver = new IntersectionObserver(entries => {
    let readAdded = false;
    entries.forEach(entry => {
      const num = parseInt(entry.target.dataset.cutNum, 10);
      if (entry.isIntersecting) {
        wtVisibleRatios.set(num, entry.intersectionRatio);
        if (entry.intersectionRatio >= 0.3 && !state.readSet.has(num)) {
          state.readSet.add(num);
          readAdded = true;
        }
      } else {
        wtVisibleRatios.delete(num);
      }
    });

    // Pick highest-visibility cut (tie-break: closest to top of viewport)
    if (wtVisibleRatios.size) {
      let bestNum = null;
      let bestScore = -1;
      const viewRect = el.webtoonView.getBoundingClientRect();
      const anchorY = viewRect.top + viewRect.height * 0.3;

      wtVisibleRatios.forEach((ratio, num) => {
        const card = document.getElementById(`wt-cut-${num}`);
        if (!card) return;
        const r = card.getBoundingClientRect();
        const center = (r.top + r.bottom) / 2;
        const distPenalty = Math.abs(center - anchorY) / Math.max(1, viewRect.height);
        const score = ratio - distPenalty * 0.45;
        if (score > bestScore) {
          bestScore = score;
          bestNum = num;
        }
      });

      if (bestNum && bestNum !== state.currentNum) {
        state.currentNum = bestNum;
        state.resumePending = false;
        el.jumpInput.value = String(bestNum);
        el.scrubber.value = String(bestNum);
        updateBookmarkBtn();
        updateMaskingUI();
        updateNoteUI();
        el.webtoonView.querySelectorAll(".wt-card.is-current").forEach(c => c.classList.remove("is-current"));
        const activeCard = document.getElementById(`wt-cut-${bestNum}`);
        if (activeCard) activeCard.classList.add("is-current");
        saveState();
        syncHash(false);
        renderSidebar();
      }
    }

    if (readAdded) {
      saveState();
      updateProgressUI();
      renderSidebar();
    }
  }, {
    root: el.webtoonView,
    threshold: [0.15, 0.35, 0.65]
  });

  el.webtoonView.querySelectorAll(".wt-card").forEach(card => wtObserver.observe(card));
}

function renderWebtoonEpisode(epId, scrollToCutNum = null) {
  const ep = getEpById(epId);
  const needRebuild = currentWtEpId !== ep.id;

  if (needRebuild) {
    currentWtEpId = ep.id;
    const epCuts = CUTS.filter(c => c.ep === ep.id);
    const prevEp = ep.id > 1 ? getEpById(ep.id - 1) : null;
    const nextEp = ep.id < EPISODES.length ? getEpById(ep.id + 1) : null;
    const topicText = state.hideMode === 2 ? "주제 숨김" : ep.topic;

    el.webtoonView.innerHTML = `
      <div class="wt-header">
        <div>
          <h2>${ep.label} · ${escapeHtml(topicText)}</h2>
          <p>${ep.start}~${ep.end}컷 (${epCuts.length}컷 세로 웹툰 보기)</p>
        </div>
        <div class="wt-header-actions">
          <button class="icon-btn compact" type="button" data-wt-tip="${ep.id}">💡 핵심 비법</button>
          <button class="icon-btn compact" type="button" data-wt-quiz="${ep.id}">✔ 정화 퀴즈</button>
          ${prevEp ? `<button class="icon-btn compact" type="button" data-wt-ep="${prevEp.id}">← ${prevEp.label}</button>` : ""}
          ${nextEp ? `<button class="icon-btn compact active" type="button" data-wt-ep="${nextEp.id}">${nextEp.label} →</button>` : ""}
        </div>
      </div>
      ${epCuts.map(c => {
        const bmOn = state.bookmarks.has(c.num);
        const driveUrl = getDriveViewUrl(c.id);
        const isCurrent = c.num === (scrollToCutNum || state.currentNum);
        const eager = scrollToCutNum ? c.num <= scrollToCutNum + 1 : c.num <= ep.start + 2;
        const hideT = state.hideMode >= 1;
        return `<article class="wt-card ${isCurrent ? "is-current" : ""}" id="wt-cut-${c.num}" data-cut-num="${c.num}">
          <div class="wt-card-bar">
            <div class="wt-card-left">
              <span class="cut-pill">${pad3(c.num)}</span>
              <span class="wt-card-title ${hideT ? "masked" : ""}" data-title-cut="${c.num}" data-revealed="0">${hideT ? "🔒 제목 숨김 (클릭해 확인)" : escapeHtml(c.title)}</span>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
              <button class="icon-btn compact ${bmOn ? "accent-active" : ""}" type="button" data-wt-bm="${c.num}">${bmOn ? "★ 저장됨" : "☆ 즐겨찾기"}</button>
              <a class="icon-btn compact" href="${driveUrl}" target="_blank" rel="noopener noreferrer">원본 ↗</a>
            </div>
          </div>
          <div class="wt-img-wrap">
            <div class="wt-loading">
              <div class="spinner" style="width:28px;height:28px;border-width:3px;"></div>
              <span>${pad3(c.num)}컷 불러오는 중...</span>
            </div>
            <img data-file-id="${c.id}" data-cut-num="${c.num}" alt="${pad3(c.num)}컷 ${escapeHtml(c.title)}" loading="${eager ? "eager" : "lazy"}">
            <div class="wt-fallback">
              <div style="font-weight:800;font-size:14px;">${pad3(c.num)}컷 이미지를 불러오지 못했어요</div>
              <div style="font-size:12.5px;color:var(--ink-muted);">잠시 후 다시 시도하거나 구글 드라이브에서 원본을 열어 보세요.</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                <button class="icon-btn compact active" type="button" data-wt-retry="${c.num}">다시 시도</button>
                <a class="icon-btn compact" href="${driveUrl}" target="_blank" rel="noopener noreferrer">구글 드라이브에서 보기 ↗</a>
              </div>
            </div>
          </div>
        </article>`;
      }).join("")}
      <div class="wt-study-box">
        <div>
          <h3>✨ ${ep.label} 학습 정리 · ${escapeHtml(ep.topic)}</h3>
          <p>${escapeHtml(ep.ruleBadge)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="nav-btn-mobile secondary" type="button" data-wt-tip="${ep.id}">핵심 비법 보기</button>
          <button class="nav-btn-mobile mint" type="button" data-wt-quiz="${ep.id}">${ep.label} 정화 퀴즈 도전</button>
        </div>
      </div>
      <div class="wt-nav-footer">
        ${prevEp ? `<button class="nav-btn-mobile secondary" type="button" data-wt-ep="${prevEp.id}">← 이전화 (${prevEp.label})</button>` : `<span></span>`}
        ${nextEp
          ? `<button class="nav-btn-mobile" type="button" data-wt-ep="${nextEp.id}">다음화 (${nextEp.label}) →</button>`
          : `<button class="nav-btn-mobile mint" type="button" id="wtCertBtn">🏆 말끝 수호대 임명장 받기</button>`}
      </div>
    `;

    el.webtoonView.querySelectorAll("img[data-file-id]").forEach(img => {
      loadWebtoonCardImage(img, 0, false);
    });

    setupWebtoonObserver();
  }

  if (!needRebuild && scrollToCutNum) {
    el.webtoonView.querySelectorAll(".wt-card.is-current").forEach(c => c.classList.remove("is-current"));
    const activeCard = document.getElementById(`wt-cut-${scrollToCutNum}`);
    if (activeCard) activeCard.classList.add("is-current");
  }

  wtUserScrolled = false;
  if (scrollToCutNum && scrollToCutNum !== ep.start) {
    wtTargetCutForScroll = scrollToCutNum;
    const target = document.getElementById(`wt-cut-${scrollToCutNum}`);
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: needRebuild ? "auto" : "smooth", block: "start" });
      });
    }
  } else {
    wtTargetCutForScroll = null;
    el.webtoonView.scrollTop = 0;
  }
}

function setMode(mode, opts = {}) {
  if (mode === state.mode && !opts.force) return;
  if (mode === "webtoon") {
    stopAutoplay();
    if (state.drawActive) setDrawMode(false);
    if (state.reviewMode) {
      state.reviewMode = false;
      updateReviewBannerUI();
    }
  }
  state.mode = mode;
  const isSlide = mode === "slide";
  el.modeSlideBtn.classList.toggle("active", isSlide);
  el.modeSlideBtn.setAttribute("aria-selected", String(isSlide));
  el.modeWebtoonBtn.classList.toggle("active", !isSlide);
  el.modeWebtoonBtn.setAttribute("aria-selected", String(!isSlide));
  el.slideView.classList.toggle("hidden", !isSlide);
  el.webtoonView.classList.toggle("active", !isSlide);

  if (isSlide) {
    disconnectWtObserver();
    if (!opts.skipGoTo) goToCut(state.currentNum);
  } else {
    const cut = getCutByNum(state.currentNum);
    currentWtEpId = null;
    renderWebtoonEpisode(cut.ep, cut.num);
    syncHash(false);
  }
}

// --------------------------------------------------------------------------
// 100-Cut Grid Modal (Episode Grouping, Filters, Thumbnails, Auto-scroll)
// --------------------------------------------------------------------------
function renderGridEpFilterPills() {
  const pills = [
    `<button class="pill-btn ${state.gridEpFilter === "all" ? "active" : ""}" data-grid-ep="all" type="button">전체 (${EPISODES.length}화)</button>`,
    ...EPISODES.map(ep =>
      `<button class="pill-btn ${String(state.gridEpFilter) === String(ep.id) ? "active" : ""}" data-grid-ep="${ep.id}" type="button">${ep.label}</button>`
    )
  ];
  el.gridEpFilters.innerHTML = pills.join("");
}

function renderGridModalBody() {
  const q = state.gridSearch.trim().toLowerCase();
  const targetEps = state.gridEpFilter === "all"
    ? EPISODES
    : EPISODES.filter(ep => String(ep.id) === String(state.gridEpFilter));

  const sectionsHtml = targetEps.map(ep => {
    const epCuts = CUTS.filter(c => c.ep === ep.id).filter(c => {
      if (state.gridStatusFilter === "read" && !state.readSet.has(c.num)) return false;
      if (state.gridStatusFilter === "unread" && state.readSet.has(c.num)) return false;
      if (state.gridStatusFilter === "bookmarked" && !state.bookmarks.has(c.num)) return false;
      if (state.gridStatusFilter === "noted" && !state.notes[c.num]) return false;
      if (q) {
        const note = state.notes[c.num] || "";
        const hay = `${c.num} ${pad3(c.num)} ${c.title} ${c.file} ${ep.label} ${ep.topic} ${note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!epCuts.length) return "";

    const totalInEp = ep.end - ep.start + 1;
    let readInEp = 0;
    for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
    const qRec = state.quizPassed[ep.id];
    const quizClear = qRec && qRec.best >= qRec.total;

    const cardsHtml = epCuts.map(c => {
      const active = c.num === state.currentNum ? "active" : "";
      const bm = state.bookmarks.has(c.num) ? `<span class="grid-card-bm" title="즐겨찾기">★</span>` : "";
      const memo = state.notes[c.num] ? `<span class="grid-card-memo" title="메모 있음">✎</span>` : "";
      const isRead = state.readSet.has(c.num);
      const thumbHtml = state.gridShowThumbs
        ? `<div class="grid-thumb-box"><img src="${getOrderedImageCandidates(c.id, 320, false)[0].url}" alt="${pad3(c.num)}컷" loading="lazy" onerror="this.style.display='none'"></div>`
        : "";
      return `<button class="grid-card ${active}" type="button" data-grid-cut="${c.num}">
        ${thumbHtml}
        <div class="grid-card-top">
          <span class="grid-card-num">${pad3(c.num)}컷</span>
          <span class="grid-card-icons">${memo}${bm}</span>
        </div>
        <div class="grid-card-title">${escapeHtml(c.title)}</div>
        <div class="grid-card-foot">
          <span class="${isRead ? "grid-card-read" : "grid-card-unread"}">${isRead ? "✓ 읽음" : "안 읽음"}</span>
        </div>
      </button>`;
    }).join("");

    return `<section class="grid-ep-section">
      <div class="grid-ep-heading">
        <h4>${ep.label} · ${escapeHtml(ep.topic)} ${quizClear ? `<span class="ep-quiz-badge">★ 정화 완료</span>` : ""}</h4>
        <span class="grid-ep-stats">${readInEp}/${totalInEp} 읽음</span>
      </div>
      <div class="grid-cards">${cardsHtml}</div>
    </section>`;
  }).filter(Boolean).join("");

  el.gridBody.innerHTML = sectionsHtml || `<div class="sidebar-empty">조건에 맞는 컷이 없어요. 필터나 검색어를 바꿔 보세요!</div>`;
}

function openGridModal() {
  renderGridEpFilterPills();
  renderGridModalBody();
  openModal(el.gridModal);
  requestAnimationFrame(() => {
    const activeCard = el.gridBody.querySelector(".grid-card.active");
    if (activeCard) activeCard.scrollIntoView({ behavior: "auto", block: "center" });
  });
}

// --------------------------------------------------------------------------
// Study Tip Modal (Episode Spelling Rules & Examples)
// --------------------------------------------------------------------------
function renderStudyTip(epId) {
  const ep = getEpById(epId);
  el.tipEpSelect.value = String(ep.id);
  const tipCutObj = getCutByNum(ep.tipCut);

  el.tipBody.innerHTML = `
    <div class="tip-rule-banner">
      <div class="tip-rule-kicker">${ep.label} · ${escapeHtml(ep.monster)} 격파 비법</div>
      <div class="tip-rule-main">${escapeHtml(ep.ruleBadge)}</div>
    </div>
    <p class="tip-summary">${escapeHtml(ep.summary)}</p>
    <div class="tip-compare-grid">
      ${ep.comparisons.map(item => `
        <div class="tip-compare-card">
          <div class="tip-word-title">${escapeHtml(item.word)}</div>
          <div class="tip-word-desc">${escapeHtml(item.meaning)}</div>
          <div class="tip-ex good">✓ ${escapeHtml(item.good)}</div>
          <div class="tip-ex bad">✕ ${escapeHtml(item.bad)}</div>
        </div>
      `).join("")}
    </div>
    <div class="tip-actions">
      <button class="nav-btn-mobile secondary" type="button" id="btnTipJumpCut">
        📖 비법 만화 ${pad3(tipCutObj.num)}컷 바로가기
      </button>
      <button class="nav-btn-mobile mint" type="button" id="btnTipStartQuiz">
        ⚡ ${ep.label} 오타 몬스터 정화 퀴즈
      </button>
    </div>
  `;

  document.getElementById("btnTipJumpCut").addEventListener("click", () => {
    closeModal(el.tipModal);
    goToCut(ep.tipCut);
  });
  document.getElementById("btnTipStartQuiz").addEventListener("click", () => {
    openQuizModal(`ep-${ep.id}`);
  });
}

function openStudyTipModal(epId = getCutByNum(state.currentNum).ep) {
  renderStudyTip(epId);
  openModal(el.tipModal);
}

// --------------------------------------------------------------------------
// Purification Quiz Modal (Per Episode & Comprehensive 11-Question Test)
// --------------------------------------------------------------------------
function startQuizSession(modeKey) {
  el.quizModeSelect.value = modeKey;
  let questions = [];
  let title = "";
  let recordKey = modeKey;

  if (modeKey === "all") {
    title = "🏆 전체 11화 종합 정화 테스트";
    questions = EPISODES.map(ep => {
      const pick = ep.quizzes[Math.floor(Math.random() * ep.quizzes.length)];
      return { ...pick, epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id };
    });
  } else {
    const epId = parseInt(modeKey.replace("ep-", ""), 10) || 1;
    const ep = getEpById(epId);
    recordKey = ep.id;
    title = `${ep.label} · ${ep.monster} 정화 퀴즈`;
    questions = ep.quizzes.map(q => ({ ...q, epLabel: `${ep.label} · ${ep.topic}`, epId: ep.id }));
  }

  state.quizSession = {
    modeKey,
    recordKey,
    title,
    questions,
    index: 0,
    score: 0,
    answered: false
  };
  renderQuizStep();
}

function renderQuizStep() {
  const s = state.quizSession;
  if (!s) return;

  if (s.index >= s.questions.length) {
    const prev = state.quizPassed[s.recordKey];
    const best = Math.max(prev ? prev.best : 0, s.score);
    state.quizPassed[s.recordKey] = { best, total: s.questions.length };
    saveState({ preserveLastCut: state.resumePending });
    updateProgressUI();
    renderSidebar();

    const perfect = s.score === s.questions.length;
    const nextEpId = typeof s.recordKey === "number" && s.recordKey < EPISODES.length ? s.recordKey + 1 : null;

    el.quizBody.innerHTML = `
      <div class="quiz-result-box">
        <div style="font-size:44px;margin-bottom:4px;">${perfect ? "✨🎉✨" : "💪"}</div>
        <div style="font-size:13px;font-weight:800;color:var(--ink-muted);">${escapeHtml(s.title)}</div>
        <div class="quiz-result-score">${s.score} / ${s.questions.length}</div>
        <div class="quiz-result-msg">
          ${perfect
            ? "완벽해요! 오타 몬스터를 완전히 정화했어요! ★"
            : "아쉽지만 잘했어요! 핵심 비법을 다시 보고 한 번 더 도전해 볼까요?"}
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <button class="nav-btn-mobile secondary" type="button" id="btnQuizRetry">다시 풀기</button>
          ${typeof s.recordKey === "number" ? `<button class="nav-btn-mobile secondary" type="button" id="btnQuizViewTip">핵심 비법 보기</button>` : ""}
          ${nextEpId ? `<button class="nav-btn-mobile" type="button" id="btnQuizNextEp">${nextEpId}화 퀴즈 도전 →</button>` : `<button class="nav-btn-mobile mint" type="button" id="btnQuizOpenCert">🏅 수호대 임명장 보기</button>`}
        </div>
      </div>
    `;

    document.getElementById("btnQuizRetry").addEventListener("click", () => startQuizSession(s.modeKey));
    const tipBtn = document.getElementById("btnQuizViewTip");
    if (tipBtn) tipBtn.addEventListener("click", () => openStudyTipModal(s.recordKey));
    const nextBtn = document.getElementById("btnQuizNextEp");
    if (nextBtn) nextBtn.addEventListener("click", () => startQuizSession(`ep-${nextEpId}`));
    const certBtn = document.getElementById("btnQuizOpenCert");
    if (certBtn) certBtn.addEventListener("click", () => openCertModal());
    return;
  }

  const q = s.questions[s.index];
  const pct = Math.round((s.index / s.questions.length) * 100);

  el.quizBody.innerHTML = `
    <div class="quiz-progress-row">
      <span>${escapeHtml(s.title)}</span>
      <span>문제 ${s.index + 1} / ${s.questions.length} · 현재 ${s.score}점</span>
    </div>
    <div class="quiz-bar"><div class="quiz-bar-fill" style="width:${pct}%"></div></div>
    <div class="quiz-question-card">
      <span class="quiz-ep-chip">${escapeHtml(q.epLabel)}</span>
      <p class="quiz-q-text">${escapeHtml(q.q)}</p>
    </div>
    <div class="quiz-choices" id="quizChoices">
      ${q.choices.map((ch, idx) => `<button class="quiz-choice-btn" type="button" data-choice="${idx}">${escapeHtml(ch)}</button>`).join("")}
    </div>
    <div class="quiz-feedback" id="quizFeedback"></div>
    <div style="display:flex;justify-content:flex-end;">
      <button class="nav-btn-mobile" id="btnQuizNext" type="button" style="display:none;">
        ${s.index + 1 === s.questions.length ? "결과 보기 →" : "다음 문제 →"}
      </button>
    </div>
  `;

  const choicesWrap = document.getElementById("quizChoices");
  const feedbackEl = document.getElementById("quizFeedback");
  const nextBtn = document.getElementById("btnQuizNext");

  choicesWrap.addEventListener("click", e => {
    const btn = e.target.closest("[data-choice]");
    if (!btn || s.answered) return;
    s.answered = true;
    const picked = parseInt(btn.dataset.choice, 10);
    const isCorrect = picked === q.answer;
    if (isCorrect) s.score++;

    choicesWrap.querySelectorAll(".quiz-choice-btn").forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.classList.add("correct");
      else if (i === picked && !isCorrect) b.classList.add("wrong");
    });

    feedbackEl.className = `quiz-feedback show ${isCorrect ? "is-good" : "is-bad"}`;
    feedbackEl.textContent = (isCorrect ? "⭕ 정답! " : "❌ 아쉬워요! ") + q.explain;
    nextBtn.style.display = "inline-flex";
    nextBtn.focus();
  });

  nextBtn.addEventListener("click", () => {
    s.index++;
    s.answered = false;
    renderQuizStep();
  });
}

function openQuizModal(modeKey = `ep-${getCutByNum(state.currentNum).ep}`) {
  startQuizSession(modeKey);
  openModal(el.quizModal);
}

// --------------------------------------------------------------------------
// Certificate & Stamp Board Modal (with PNG Canvas Export & Print)
// --------------------------------------------------------------------------
function renderCertModal() {
  const readCount = state.readSet.size;
  const clearedEps = EPISODES.filter(ep => {
    const rec = state.quizPassed[ep.id];
    return rec && rec.best >= rec.total;
  }).length;
  const displayName = state.studentName.trim() || "우리말 지킴이";
  const todayStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

  const stampsHtml = EPISODES.map(ep => {
    const total = ep.end - ep.start + 1;
    let readInEp = 0;
    for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
    const readDone = readInEp >= total;
    const qRec = state.quizPassed[ep.id];
    const quizDone = qRec && qRec.best >= qRec.total;
    const badge = readDone && quizDone ? "🏆" : readDone ? "📖" : quizDone ? "⭐" : "○";
    return `<button class="stamp-card ${readDone && quizDone ? "done-all" : ""}" type="button" data-stamp-ep="${ep.id}">
      <div class="stamp-top"><span>${ep.label}</span><span>${badge}</span></div>
      <div class="stamp-topic">${escapeHtml(ep.shortTopic)}</div>
      <div class="stamp-status">읽음 ${readInEp}/${total} · ${quizDone ? "퀴즈 정화 ★" : "퀴즈 도전 전"}</div>
    </button>`;
  }).join("");

  el.certBody.innerHTML = `
    <div style="font-size:13px;font-weight:800;color:var(--ink-muted);margin-bottom:8px;">
      11화 학습 도장판 (클릭하면 해당 화로 이동해요)
    </div>
    <div class="stamp-grid" id="stampGrid">${stampsHtml}</div>

    <div class="cert-paper" id="certPaper">
      <div class="cert-kicker">OTA MONSTER KOREAN GUARDIAN</div>
      <h4 class="cert-title">말끝 수호대 공식 임명장</h4>
      <div class="cert-name-line">수호대원: <span id="certNamePreview">${escapeHtml(displayName)}</span></div>
      <p class="cert-body">
        위 대원은 「오타 몬스터 우리말 학습만화」를 성실히 읽고 바른 우리말 맞춤법과 띄어쓰기를 익혀,
        오타 몬스터로부터 우리말을 지키는 <strong>말끝 수호대원</strong>으로 임명합니다.
      </p>
      <div class="cert-stats-row">
        <span class="cert-stat-pill">📖 만화 읽음 ${readCount} / ${TOTAL_CUTS}컷</span>
        <span class="cert-stat-pill">⭐ 몬스터 정화 ${clearedEps} / ${EPISODES.length}화</span>
      </div>
      <div class="cert-seal">${escapeHtml(todayStr)} · 말끝 수호대 본부 (말끄미 대장)</div>
    </div>

    <div class="cert-controls">
      <input type="text" class="cert-name-input" id="certNameInput" maxlength="24" placeholder="임명장에 넣을 이름 입력 (예: 김하늘)" value="${escapeHtml(state.studentName)}">
      <button class="nav-btn-mobile secondary" type="button" id="btnCertPrint">🖨 인쇄하기</button>
      <button class="nav-btn-mobile mint" type="button" id="btnCertDownload">⬇ 이미지 저장 (PNG)</button>
    </div>
  `;

  document.getElementById("stampGrid").addEventListener("click", e => {
    const btn = e.target.closest("[data-stamp-ep]");
    if (!btn) return;
    const ep = getEpById(parseInt(btn.dataset.stampEp, 10));
    closeModal(el.certModal);
    goToCut(ep.start);
  });

  const nameInput = document.getElementById("certNameInput");
  const namePreview = document.getElementById("certNamePreview");
  nameInput.addEventListener("input", () => {
    state.studentName = nameInput.value;
    namePreview.textContent = state.studentName.trim() || "우리말 지킴이";
    saveState({ preserveLastCut: state.resumePending });
  });

  document.getElementById("btnCertPrint").addEventListener("click", () => window.print());
  document.getElementById("btnCertDownload").addEventListener("click", () => downloadCertificatePng(readCount, clearedEps, todayStr));
}

function downloadCertificatePng(readCount, clearedEps, todayStr) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 840;
  const ctx = canvas.getContext("2d");

  // Warm parchment background
  const grad = ctx.createLinearGradient(0, 0, 0, 840);
  grad.addColorStop(0, "#FFFDF7");
  grad.addColorStop(1, "#FFF4DC");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 840);

  // Double gold border
  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 36, 1128, 768);
  ctx.strokeStyle = "#F59E0B";
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 54, 1092, 732);

  // Top badge
  ctx.fillStyle = "#2563EB";
  ctx.beginPath();
  ctx.arc(600, 140, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 40px 'Noto Sans KR', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("오", 600, 142);

  // Kicker & Title
  ctx.fillStyle = "#B45309";
  ctx.font = "800 20px 'Noto Sans KR', sans-serif";
  ctx.fillText("OTA MONSTER KOREAN GUARDIAN", 600, 218);

  ctx.fillStyle = "#1E3A8A";
  ctx.font = "900 58px 'Jua', 'Noto Sans KR', sans-serif";
  ctx.fillText("말끝 수호대 공식 임명장", 600, 290);

  // Recipient Name
  const name = state.studentName.trim() || "우리말 지킴이";
  ctx.fillStyle = "#111827";
  ctx.font = "900 38px 'Noto Sans KR', sans-serif";
  ctx.fillText(`수호대원: ${name}`, 600, 382);

  // Divider
  ctx.strokeStyle = "#E5D5B5";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(240, 422);
  ctx.lineTo(960, 422);
  ctx.stroke();

  // Body text
  ctx.fillStyle = "#374151";
  ctx.font = "600 26px 'Noto Sans KR', sans-serif";
  ctx.fillText("위 대원은 「오타 몬스터 우리말 학습만화」를 성실히 읽고", 600, 480);
  ctx.fillText("바른 우리말 맞춤법과 띄어쓰기를 익혀, 오타 몬스터로부터", 600, 524);
  ctx.fillText("우리말을 지키는 말끝 수호대원으로 임명합니다.", 600, 568);

  // Stats pill
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#F59E0B";
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(270, 622, 660, 56, 28);
  } else {
    ctx.rect(270, 622, 660, 56);
  }
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#92400E";
  ctx.font = "800 24px 'Noto Sans KR', sans-serif";
  ctx.fillText(`만화 읽음 ${readCount}/${TOTAL_CUTS}컷   ·   몬스터 정화 ${clearedEps}/${EPISODES.length}화`, 600, 651);

  // Footer seal
  ctx.fillStyle = "#6B7280";
  ctx.font = "700 22px 'Noto Sans KR', sans-serif";
  ctx.fillText(`${todayStr} · 말끝 수호대 본부 (말끄미 대장)`, 600, 738);

  const link = document.createElement("a");
  link.download = `말끝수호대_임명장_${name}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
  showToast("말끝 수호대 임명장 이미지를 저장했어요! 🏅");
}

function openCertModal() {
  renderCertModal();
  openModal(el.certModal);
}

// --------------------------------------------------------------------------
// Classroom Drawing / Highlighter Overlay
// --------------------------------------------------------------------------
const PEN_STYLES = {
  highlighter: { color: "rgba(250, 204, 21, 0.42)", width: 22 },
  red: { color: "#EF4444", width: 4 },
  blue: { color: "#2563EB", width: 4 },
  green: { color: "#10B981", width: 4 }
};
let drawingNow = false;
let currentStroke = null;

function resizeDrawCanvas(redraw = false) {
  const rect = el.imgFrame.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.drawCanvas.width = Math.round(rect.width * dpr);
  el.drawCanvas.height = Math.round(rect.height * dpr);
  const ctx = el.drawCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (redraw) redrawStrokes();
}

function redrawStrokes() {
  const rect = el.imgFrame.getBoundingClientRect();
  const ctx = el.drawCanvas.getContext("2d");
  ctx.clearRect(0, 0, rect.width, rect.height);
  state.drawStrokes.forEach(s => {
    if (s.points.length < 2) return;
    const style = PEN_STYLES[s.pen] || PEN_STYLES.red;
    ctx.save();
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s.points[0].x * rect.width, s.points[0].y * rect.height);
    for (let i = 1; i < s.points.length; i++) {
      ctx.lineTo(s.points[i].x * rect.width, s.points[i].y * rect.height);
    }
    ctx.stroke();
    ctx.restore();
  });
}

function clearDrawCanvas() {
  state.drawStrokes = [];
  redrawStrokes();
}

function setDrawMode(on) {
  if (on && state.mode !== "slide") {
    showToast("판서 도구는 슬라이드 모드에서 사용할 수 있어요!");
    return;
  }
  state.drawActive = Boolean(on);
  el.drawCanvas.classList.toggle("active", state.drawActive);
  el.drawToolbar.classList.toggle("show", state.drawActive);
  el.btnDrawToggle.classList.toggle("active", state.drawActive);
  el.btnDrawToggle.setAttribute("aria-pressed", String(state.drawActive));
  updateEpEndChip();
  if (state.drawActive) {
    resizeDrawCanvas(true);
    showToast("판서 모드를 켰어요. 화면 위에 자유롭게 표시해 보세요!");
  }
}

// --------------------------------------------------------------------------
// Slideshow Auto-Play
// --------------------------------------------------------------------------
function updateAutoplayUI() {
  const on = state.autoplayActive;
  el.btnAutoplay.classList.toggle("active", on);
  el.btnAutoplay.setAttribute("aria-pressed", String(on));
  el.btnAutoplay.textContent = on ? "⏸ 중지" : "▶ 자동";
  el.menuAutoplayText.textContent = on ? "자동 넘김 중지" : "자동 넘김 시작";
  el.menuAutoplay.classList.toggle("active-item", on);
  el.autoplayPill.classList.toggle("show", on);
  el.autoplayCountdown.textContent = `${state.autoplayRemaining}초`;
}

function stopAutoplay() {
  if (!state.autoplayActive) return;
  state.autoplayActive = false;
  clearInterval(state.autoplayTimer);
  state.autoplayTimer = null;
  updateAutoplayUI();
}

function startAutoplay() {
  if (state.mode !== "slide") {
    setMode("slide");
  }
  state.autoplayIntervalSec = parseInt(el.autoplaySpeed.value, 10) || 5;
  state.autoplayRemaining = state.autoplayIntervalSec;
  state.autoplayActive = true;
  updateAutoplayUI();

  clearInterval(state.autoplayTimer);
  state.autoplayTimer = setInterval(() => {
    state.autoplayRemaining--;
    if (state.autoplayRemaining <= 0) {
      const before = state.currentNum;
      stepCut(1);
      if (state.currentNum === before) {
        stopAutoplay();
        showToast("마지막 컷에 도달해 자동 넘김을 마쳤어요.");
        return;
      }
      state.autoplayRemaining = state.autoplayIntervalSec;
    }
    el.autoplayCountdown.textContent = `${state.autoplayRemaining}초`;
  }, 1000);
  showToast(`${state.autoplayIntervalSec}초 간격 자동 넘김을 시작했어요 ▶`);
}

function toggleAutoplay() {
  if (state.autoplayActive) {
    stopAutoplay();
    showToast("자동 넘김을 중지했어요");
  } else {
    startAutoplay();
  }
}

// --------------------------------------------------------------------------
// Fullscreen Toggle (with Icon & State Sync)
// --------------------------------------------------------------------------
function updateFullscreenUI() {
  const isFs = Boolean(document.fullscreenElement);
  el.btnFullscreen.classList.toggle("active", isFs);
  el.btnFullscreen.setAttribute("aria-pressed", String(isFs));
  el.menuFullscreen.classList.toggle("active-item", isFs);
  el.fsIcon.innerHTML = isFs
    ? '<path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>'
    : '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>';
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    if (el.app.requestFullscreen) {
      el.app.requestFullscreen().catch(() => {
        showToast("이 브라우저에서는 전체화면을 지원하지 않아요. 수업 모드를 활용해 보세요!");
      });
    } else {
      showToast("전체화면 대신 수업 모드로 크게 볼 수 있어요!");
    }
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

// --------------------------------------------------------------------------
// Event Bindings
// --------------------------------------------------------------------------
function blurIfMouseClick(e) {
  if (e.detail > 0 && e.currentTarget && typeof e.currentTarget.blur === "function") {
    e.currentTarget.blur();
  }
}

function bindEvents() {
  // Toast action button
  el.toastAction.addEventListener("click", () => {
    if (typeof toastActionHandler === "function") toastActionHandler();
    el.toast.classList.remove("show");
  });

  // Topbar controls
  el.btnToggleSidebar.addEventListener("click", e => {
    blurIfMouseClick(e);
    setSidebarOpen(el.sidebar.classList.contains("collapsed"));
  });
  el.sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));

  el.brandHome.addEventListener("click", e => {
    blurIfMouseClick(e);
    const prev = state.currentNum;
    if (prev === 1) {
      showToast("이미 첫 번째 컷(001컷)이에요!");
      return;
    }
    goToCut(1, { closeMobileSidebar: true });
    showToast("001컷으로 이동했어요", {
      actionLabel: `${pad3(prev)}컷 되돌리기`,
      onAction: () => goToCut(prev)
    });
  });

  el.epSelect.addEventListener("change", () => {
    const ep = getEpById(parseInt(el.epSelect.value, 10));
    goToCut(ep.start, { closeMobileSidebar: true });
    el.epSelect.blur();
  });

  el.modeSlideBtn.addEventListener("click", e => { blurIfMouseClick(e); setMode("slide"); });
  el.modeWebtoonBtn.addEventListener("click", e => { blurIfMouseClick(e); setMode("webtoon"); });

  el.btnStudyTip.addEventListener("click", e => { blurIfMouseClick(e); openStudyTipModal(); });
  el.btnQuizOpen.addEventListener("click", e => { blurIfMouseClick(e); openQuizModal(); });
  el.btnGridOpen.addEventListener("click", e => { blurIfMouseClick(e); openGridModal(); });
  el.btnPresenter.addEventListener("click", e => {
    blurIfMouseClick(e);
    setPresenter(!state.presenter);
    showToast(state.presenter ? "수업(발표) 모드를 켰어요" : "수업 모드를 종료했어요");
  });
  el.btnThemeToggle.addEventListener("click", e => { blurIfMouseClick(e); toggleTheme(); });
  el.btnFullscreen.addEventListener("click", e => { blurIfMouseClick(e); toggleFullscreen(); });
  document.addEventListener("fullscreenchange", updateFullscreenUI);

  // More Popover Menu
  el.btnMoreMenu.addEventListener("click", e => {
    e.stopPropagation();
    setMoreMenuOpen(!el.morePopover.classList.contains("show"));
  });
  document.addEventListener("click", e => {
    if (!el.morePopover.contains(e.target) && e.target !== el.btnMoreMenu && !el.btnMoreMenu.contains(e.target)) {
      closeMoreMenu();
    }
  });

  el.menuStudyTip.addEventListener("click", () => { closeMoreMenu(); openStudyTipModal(); });
  el.menuQuizOpen.addEventListener("click", () => { closeMoreMenu(); openQuizModal(); });
  el.menuGridOpen.addEventListener("click", () => { closeMoreMenu(); openGridModal(); });
  el.menuPresenter.addEventListener("click", () => {
    closeMoreMenu();
    setPresenter(!state.presenter);
    showToast(state.presenter ? "수업(발표) 모드를 켰어요" : "수업 모드를 종료했어요");
  });
  el.menuThemeToggle.addEventListener("click", () => { closeMoreMenu(); toggleTheme(); });
  el.menuFullscreen.addEventListener("click", () => { closeMoreMenu(); toggleFullscreen(); });
  el.menuCertOpen.addEventListener("click", () => { closeMoreMenu(); openCertModal(); });
  el.menuAutoplay.addEventListener("click", () => { closeMoreMenu(); toggleAutoplay(); });
  el.menuCopyLink.addEventListener("click", () => { closeMoreMenu(); copyCurrentCutLink(); });
  el.menuShortcuts.addEventListener("click", () => { closeMoreMenu(); openModal(el.shortcutsModal); });
  el.menuResetOpen.addEventListener("click", () => { closeMoreMenu(); openModal(el.resetModal); });

  // Sidebar footer actions
  el.btnCertSidebar.addEventListener("click", () => {
    if (isMobile()) setSidebarOpen(false);
    openCertModal();
  });
  el.btnResetSidebar.addEventListener("click", () => {
    if (isMobile()) setSidebarOpen(false);
    openModal(el.resetModal);
  });

  // Slide tools
  el.btnHideTitle.addEventListener("click", e => { blurIfMouseClick(e); cycleHideMode(); });
  el.slideTitleBtn.addEventListener("click", () => {
    if (state.hideMode >= 1 && state.peekCutNum !== state.currentNum) {
      state.peekCutNum = state.currentNum;
      updateMaskingUI();
    }
  });
  el.slideEpTag.addEventListener("click", () => {
    if (state.hideMode === 2 && state.peekCutNum !== state.currentNum) {
      state.peekCutNum = state.currentNum;
      updateMaskingUI();
    }
  });

  el.btnNoteToggle.addEventListener("click", e => {
    blurIfMouseClick(e);
    const open = !el.noteDrawer.classList.contains("show");
    el.noteDrawer.classList.toggle("show", open);
    el.btnNoteToggle.classList.toggle("active", open);
    el.btnNoteToggle.setAttribute("aria-pressed", String(open));
    if (open) el.noteInput.focus();
  });
  el.noteInput.addEventListener("input", () => {
    const val = el.noteInput.value.trim();
    if (val) state.notes[state.currentNum] = el.noteInput.value;
    else delete state.notes[state.currentNum];
    el.btnNoteToggle.classList.toggle("has-dot", Boolean(val));
    saveState({ preserveLastCut: state.resumePending });
    renderSidebar();
  });
  el.btnNoteClear.addEventListener("click", () => {
    el.noteInput.value = "";
    delete state.notes[state.currentNum];
    el.btnNoteToggle.classList.remove("has-dot");
    saveState({ preserveLastCut: state.resumePending });
    renderSidebar();
    showToast("이 컷의 메모를 지웠어요");
  });

  el.btnDrawToggle.addEventListener("click", e => {
    blurIfMouseClick(e);
    setDrawMode(!state.drawActive);
  });
  el.drawToolbar.addEventListener("click", e => {
    const swatch = e.target.closest("[data-pen]");
    if (!swatch) return;
    state.drawPen = swatch.dataset.pen;
    el.drawToolbar.querySelectorAll(".pen-swatch").forEach(s => s.classList.toggle("active", s === swatch));
  });
  el.btnDrawUndo.addEventListener("click", () => {
    state.drawStrokes.pop();
    redrawStrokes();
  });
  el.btnDrawClear.addEventListener("click", clearDrawCanvas);
  el.btnDrawDone.addEventListener("click", () => setDrawMode(false));

  el.btnBookmark.addEventListener("click", e => { blurIfMouseClick(e); toggleBookmark(state.currentNum); });
  el.btnShareCut.addEventListener("click", e => { blurIfMouseClick(e); copyCurrentCutLink(); });
  el.btnRetryImg.addEventListener("click", () => loadSlideImage(getCutByNum(state.currentNum), 0, true));

  // Episode end floating CTA
  el.btnEndChipTip.addEventListener("click", () => openStudyTipModal());
  el.btnEndChipQuiz.addEventListener("click", () => {
    if (state.currentNum === TOTAL_CUTS) openQuizModal("all");
    else openQuizModal(`ep-${getCutByNum(state.currentNum).ep}`);
  });

  // Slide navigation & scrubber
  el.arrowPrev.addEventListener("click", e => { blurIfMouseClick(e); stepCut(-1); });
  el.arrowNext.addEventListener("click", e => { blurIfMouseClick(e); stepCut(1); });
  el.btnPrev.addEventListener("click", e => { blurIfMouseClick(e); stepCut(-1); });
  el.btnNext.addEventListener("click", e => { blurIfMouseClick(e); stepCut(1); });

  el.jumpInput.addEventListener("change", () => goToCut(el.jumpInput.value));
  el.jumpInput.addEventListener("keydown", e => {
    if (e.key === "Enter") { goToCut(el.jumpInput.value); el.jumpInput.blur(); }
  });
  el.scrubber.addEventListener("input", () => {
    el.jumpInput.value = el.scrubber.value;
  });
  el.scrubber.addEventListener("change", () => {
    goToCut(el.scrubber.value);
    el.scrubber.blur();
  });

  // Zoom & Autoplay
  el.btnZoomIn.addEventListener("click", e => { blurIfMouseClick(e); setZoom(state.zoom + 0.25); });
  el.btnZoomOut.addEventListener("click", e => { blurIfMouseClick(e); setZoom(state.zoom - 0.25); });
  el.btnZoomReset.addEventListener("click", e => { blurIfMouseClick(e); resetZoom(); });
  el.btnZoomFloatReset.addEventListener("click", resetZoom);

  el.btnAutoplay.addEventListener("click", e => { blurIfMouseClick(e); toggleAutoplay(); });
  el.btnAutoplayStopPill.addEventListener("click", stopAutoplay);
  el.autoplaySpeed.addEventListener("change", () => {
    state.autoplayIntervalSec = parseInt(el.autoplaySpeed.value, 10) || 5;
    if (state.autoplayActive) {
      state.autoplayRemaining = state.autoplayIntervalSec;
      el.autoplayCountdown.textContent = `${state.autoplayRemaining}초`;
    }
    el.autoplaySpeed.blur();
  });

  el.comicImg.addEventListener("dblclick", () => {
    if (state.drawActive) return;
    if (state.zoom > 1.05) resetZoom();
    else setZoom(1.75);
  });

  // Sidebar search & tabs
  el.searchInput.addEventListener("input", () => {
    state.searchQuery = el.searchInput.value;
    renderSidebar();
  });
  el.searchClear.addEventListener("click", () => {
    el.searchInput.value = "";
    state.searchQuery = "";
    renderSidebar();
    el.searchInput.focus();
  });
  el.tabEpisodes.addEventListener("click", () => {
    state.sideTab = "episodes";
    el.tabEpisodes.classList.add("active");
    el.tabEpisodes.setAttribute("aria-selected", "true");
    el.tabBookmarks.classList.remove("active");
    el.tabBookmarks.setAttribute("aria-selected", "false");
    renderSidebar();
  });
  el.tabBookmarks.addEventListener("click", () => {
    state.sideTab = "bookmarks";
    el.tabBookmarks.classList.add("active");
    el.tabBookmarks.setAttribute("aria-selected", "true");
    el.tabEpisodes.classList.remove("active");
    el.tabEpisodes.setAttribute("aria-selected", "false");
    renderSidebar();
  });

  el.sidebarList.addEventListener("click", e => {
    if (e.target.closest("#btnToggleBmReview")) {
      setReviewMode(!state.reviewMode);
      return;
    }
    const rmBtn = e.target.closest("[data-bm-remove]");
    if (rmBtn) {
      e.stopPropagation();
      toggleBookmark(parseInt(rmBtn.dataset.bmRemove, 10));
      return;
    }
    const epBtn = e.target.closest("[data-ep]");
    if (epBtn) {
      const ep = getEpById(parseInt(epBtn.dataset.ep, 10));
      goToCut(ep.start, { closeMobileSidebar: true });
      return;
    }
    const cutBtn = e.target.closest("[data-cut]");
    if (cutBtn) {
      goToCut(parseInt(cutBtn.dataset.cut, 10), { closeMobileSidebar: true });
    }
  });

  // Webtoon delegated clicks & manual scroll detection
  el.webtoonView.addEventListener("wheel", () => { wtUserScrolled = true; }, { passive: true });
  el.webtoonView.addEventListener("touchstart", () => { wtUserScrolled = true; }, { passive: true });

  el.webtoonView.addEventListener("click", e => {
    const bmBtn = e.target.closest("[data-wt-bm]");
    if (bmBtn) { toggleBookmark(parseInt(bmBtn.dataset.wtBm, 10)); return; }

    const retryBtn = e.target.closest("[data-wt-retry]");
    if (retryBtn) {
      const card = document.getElementById(`wt-cut-${retryBtn.dataset.wtRetry}`);
      const img = card ? card.querySelector("img[data-file-id]") : null;
      if (img) loadWebtoonCardImage(img, 0, true);
      return;
    }

    const maskedTitle = e.target.closest(".wt-card-title.masked");
    if (maskedTitle) {
      maskedTitle.dataset.revealed = "1";
      applyWebtoonMasking();
      return;
    }

    const tipBtn = e.target.closest("[data-wt-tip]");
    if (tipBtn) { openStudyTipModal(parseInt(tipBtn.dataset.wtTip, 10)); return; }

    const quizBtn = e.target.closest("[data-wt-quiz]");
    if (quizBtn) { openQuizModal(`ep-${quizBtn.dataset.wtQuiz}`); return; }

    const epBtn = e.target.closest("[data-wt-ep]");
    if (epBtn) {
      const ep = getEpById(parseInt(epBtn.dataset.wtEp, 10));
      goToCut(ep.start);
      return;
    }

    if (e.target.closest("#wtCertBtn")) {
      openCertModal();
    }
  });

  // Resume & Review banners
  el.btnResumeGo.addEventListener("click", () => {
    state.resumePending = false;
    el.resumeBanner.classList.remove("show");
    goToCut(state.savedLastCut);
  });
  el.btnResumeClose.addEventListener("click", () => {
    state.resumePending = false;
    el.resumeBanner.classList.remove("show");
    saveState();
  });
  el.btnExitReview.addEventListener("click", () => setReviewMode(false));

  // Modals close & interactions
  ALL_MODALS.forEach(modal => {
    modal.addEventListener("click", e => {
      if (e.target === modal) closeModal(modal);
    });
  });

  el.btnGridClose.addEventListener("click", () => closeModal(el.gridModal));
  el.btnTipClose.addEventListener("click", () => closeModal(el.tipModal));
  el.btnQuizClose.addEventListener("click", () => closeModal(el.quizModal));
  el.btnCertClose.addEventListener("click", () => closeModal(el.certModal));
  el.btnShortcutsClose.addEventListener("click", () => closeModal(el.shortcutsModal));
  el.btnResetClose.addEventListener("click", () => closeModal(el.resetModal));

  // Grid Modal Filters
  el.gridSearchInput.addEventListener("input", () => {
    state.gridSearch = el.gridSearchInput.value;
    renderGridModalBody();
  });
  el.gridStatusFilters.addEventListener("click", e => {
    const btn = e.target.closest("[data-status]");
    if (!btn) return;
    state.gridStatusFilter = btn.dataset.status;
    el.gridStatusFilters.querySelectorAll(".pill-btn").forEach(b => b.classList.toggle("active", b === btn));
    renderGridModalBody();
  });
  el.gridEpFilters.addEventListener("click", e => {
    const btn = e.target.closest("[data-grid-ep]");
    if (!btn) return;
    state.gridEpFilter = btn.dataset.gridEp;
    renderGridEpFilterPills();
    renderGridModalBody();
  });
  el.btnGridThumbToggle.addEventListener("click", () => {
    state.gridShowThumbs = !state.gridShowThumbs;
    el.btnGridThumbToggle.classList.toggle("active", state.gridShowThumbs);
    el.btnGridThumbToggle.setAttribute("aria-pressed", String(state.gridShowThumbs));
    renderGridModalBody();
  });
  el.gridBody.addEventListener("click", e => {
    const btn = e.target.closest("[data-grid-cut]");
    if (!btn) return;
    closeModal(el.gridModal);
    goToCut(parseInt(btn.dataset.gridCut, 10));
  });

  // Tip & Quiz modal episode switchers
  el.tipEpSelect.addEventListener("change", () => {
    renderStudyTip(parseInt(el.tipEpSelect.value, 10));
  });
  el.quizModeSelect.addEventListener("change", () => {
    startQuizSession(el.quizModeSelect.value);
  });

  // Reset Progress options
  el.btnResetReadOnly.addEventListener("click", () => {
    state.readSet.clear();
    state.savedLastCut = 1;
    state.celebratedAllRead = false;
    closeModal(el.resetModal);
    goToCut(1);
    showToast("읽음 기록과 이어보기 위치를 초기화했어요");
  });
  el.btnResetQuizzesOnly.addEventListener("click", () => {
    state.quizPassed = {};
    saveState({ preserveLastCut: state.resumePending });
    updateProgressUI();
    renderSidebar();
    closeModal(el.resetModal);
    showToast("퀴즈 정화 기록을 초기화했어요");
  });
  el.btnResetEverything.addEventListener("click", () => {
    state.readSet.clear();
    state.bookmarks.clear();
    state.notes = {};
    state.quizPassed = {};
    state.studentName = "";
    state.savedLastCut = 1;
    state.celebratedAllRead = false;
    state.reviewMode = false;
    closeModal(el.resetModal);
    goToCut(1);
    showToast("모든 학습 기록을 깨끗하게 초기화했어요");
  });

  // Keyboard Shortcuts (Respects modifier keys, inputs, focused buttons, modal focus trap & layered Esc)
  document.addEventListener("keydown", e => {
    // Modal Focus Trap on Tab
    const openM = getOpenModal();
    if (openM && e.key === "Tab") {
      const focusables = Array.from(openM.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'))
        .filter(node => node.offsetParent !== null);
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }

    // Layered Escape closing (1 layer per press!)
    if (e.key === "Escape") {
      if (el.morePopover.classList.contains("show")) { closeMoreMenu(); return; }
      if (openM) { closeModal(openM); return; }
      if (state.drawActive) { setDrawMode(false); return; }
      if (isMobile() && !el.sidebar.classList.contains("collapsed")) { setSidebarOpen(false); return; }
      if (state.autoplayActive) { stopAutoplay(); showToast("자동 넘김을 중지했어요"); return; }
      if (state.presenter) { setPresenter(false); showToast("수업 모드를 종료했어요"); return; }
      return;
    }

    // Do NOT hijack browser shortcuts (Ctrl+F, Ctrl+Z, Alt+Left, etc.)
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Do NOT trigger shortcuts while typing in inputs/selects/textareas
    const tag = e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.target.isContentEditable) return;

    // Pause shortcuts while a modal is open (except ? toggling shortcuts modal)
    if (openM) {
      if (e.key === "?" && openM === el.shortcutsModal) {
        e.preventDefault();
        closeModal(el.shortcutsModal);
      }
      return;
    }

    // Let focused buttons/links handle Space naturally without double-triggering slide navigation
    if (e.key === " " && e.target.closest("button, a")) return;

    const k = e.key.toLowerCase();
    if (state.mode === "slide") {
      if (e.key === "ArrowLeft") { e.preventDefault(); stepCut(-1); return; }
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); stepCut(1); return; }
      if (e.key === "Home") { e.preventDefault(); goToCut(1); return; }
      if (e.key === "End") { e.preventDefault(); goToCut(TOTAL_CUTS); return; }
      if (k === "z") { resetZoom(); return; }
      if (e.key === "+" || e.key === "=") { setZoom(state.zoom + 0.25); return; }
      if (e.key === "-") { setZoom(state.zoom - 0.25); return; }
      if (k === "d") { setDrawMode(!state.drawActive); return; }
    }

    if (e.key === "[") {
      const curEp = getCutByNum(state.currentNum).ep;
      if (curEp > 1) goToCut(getEpById(curEp - 1).start);
    } else if (e.key === "]") {
      const curEp = getCutByNum(state.currentNum).ep;
      if (curEp < EPISODES.length) goToCut(getEpById(curEp + 1).start);
    } else if (k === "b") {
      toggleBookmark(state.currentNum);
    } else if (k === "f") {
      toggleFullscreen();
    } else if (k === "h") {
      cycleHideMode();
    } else if (k === "p") {
      setPresenter(!state.presenter);
      showToast(state.presenter ? "수업(발표) 모드를 켰어요" : "수업 모드를 종료했어요");
    } else if (k === "g") {
      openGridModal();
    } else if (k === "t") {
      openStudyTipModal();
    } else if (k === "q") {
      openQuizModal();
    } else if (k === "m") {
      setMode(state.mode === "slide" ? "webtoon" : "slide");
    } else if (e.key === "?") {
      e.preventDefault();
      openModal(el.shortcutsModal);
    }
  });

  // Classroom Drawing Pointer Events
  function getNormPoint(e) {
    const rect = el.drawCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height)
    };
  }

  el.drawCanvas.addEventListener("pointerdown", e => {
    if (!state.drawActive) return;
    e.preventDefault();
    el.drawCanvas.setPointerCapture(e.pointerId);
    drawingNow = true;
    currentStroke = { pen: state.drawPen, points: [getNormPoint(e)] };
    state.drawStrokes.push(currentStroke);
  });

  el.drawCanvas.addEventListener("pointermove", e => {
    if (!drawingNow || !currentStroke) return;
    e.preventDefault();
    currentStroke.points.push(getNormPoint(e));
    redrawStrokes();
  });

  const finishStroke = () => {
    drawingNow = false;
    currentStroke = null;
  };
  el.drawCanvas.addEventListener("pointerup", finishStroke);
  el.drawCanvas.addEventListener("pointercancel", finishStroke);

  // Touch Swipe + Pinch-to-Zoom + Zoomed Pan (isolated from mouse drag)
  let touchDragging = false;
  let wasPinching = false;
  let touchStartX = 0, touchStartY = 0;
  let touchOriginPanX = 0, touchOriginPanY = 0;
  let pinchStartDist = 0, pinchStartZoom = 1;
  let lastTapTime = 0;

  function getTouchDist(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  el.imgFrame.addEventListener("touchstart", e => {
    if (state.drawActive) return;
    if (e.touches.length === 2) {
      wasPinching = true;
      touchDragging = false;
      pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
      pinchStartZoom = state.zoom;
      el.comicImg.classList.add("dragging");
      return;
    }
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchOriginPanX = state.panX;
      touchOriginPanY = state.panY;
      touchDragging = true;
      if (state.zoom > 1.05) el.comicImg.classList.add("dragging");
    }
  }, { passive: true });

  el.imgFrame.addEventListener("touchmove", e => {
    if (state.drawActive) return;
    if (e.touches.length === 2 && wasPinching) {
      e.preventDefault();
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (pinchStartDist > 10) {
        setZoom(pinchStartZoom * (dist / pinchStartDist));
      }
      return;
    }
    if (touchDragging && e.touches.length === 1 && state.zoom > 1.05) {
      e.preventDefault();
      state.panX = touchOriginPanX + (e.touches[0].clientX - touchStartX);
      state.panY = touchOriginPanY + (e.touches[0].clientY - touchStartY);
      clampPan();
      applyTransform();
    }
  }, { passive: false });

  el.imgFrame.addEventListener("touchend", e => {
    if (state.drawActive) return;
    el.comicImg.classList.remove("dragging");

    // Wait until all fingers are lifted after a pinch so swipe never misfires
    if (wasPinching) {
      if (e.touches.length === 0) wasPinching = false;
      touchDragging = false;
      return;
    }
    if (!touchDragging) return;
    touchDragging = false;

    if (e.touches.length === 0 && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;

      // Double-tap zoom on touch screens
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        const now = Date.now();
        if (now - lastTapTime < 280) {
          if (state.zoom > 1.05) resetZoom();
          else setZoom(1.75);
          lastTapTime = 0;
          return;
        }
        lastTapTime = now;
      }

      // Single-finger swipe when not zoomed
      if (state.zoom <= 1.05 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) stepCut(1);
        else stepCut(-1);
      }
    }
  }, { passive: true });

  // Mouse Drag Pan (when zoomed)
  let mouseDragging = false;
  let mouseStartX = 0, mouseStartY = 0;
  let mouseOriginPanX = 0, mouseOriginPanY = 0;

  el.comicImg.addEventListener("mousedown", e => {
    if (state.drawActive || state.zoom <= 1.05 || e.button !== 0) return;
    mouseDragging = true;
    mouseStartX = e.clientX;
    mouseStartY = e.clientY;
    mouseOriginPanX = state.panX;
    mouseOriginPanY = state.panY;
    el.comicImg.classList.add("dragging");
    e.preventDefault();
  });

  window.addEventListener("mousemove", e => {
    if (!mouseDragging || state.zoom <= 1.05) return;
    state.panX = mouseOriginPanX + (e.clientX - mouseStartX);
    state.panY = mouseOriginPanY + (e.clientY - mouseStartY);
    clampPan();
    applyTransform();
  });

  window.addEventListener("mouseup", () => {
    if (!mouseDragging) return;
    mouseDragging = false;
    el.comicImg.classList.remove("dragging");
  });

  // Ctrl/Meta + Wheel zoom
  el.imgFrame.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom(state.zoom + (e.deltaY < 0 ? 0.18 : -0.18));
  }, { passive: false });

  // Window resize & Hashchange
  let resizeRaf = null;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(handleResize);
  });

  window.addEventListener("hashchange", () => {
    const parsed = parseHash();
    if (!parsed) return;
    if (parsed.mode && parsed.mode !== state.mode) {
      setMode(parsed.mode, { skipGoTo: true });
    }
    if (parsed.cut && parsed.cut !== state.currentNum) {
      goToCut(parsed.cut, { skipHash: true });
    }
  });
}

// --------------------------------------------------------------------------
// Initialization
// --------------------------------------------------------------------------
function init() {
  loadState();
  applyTheme();
  initStaticBindings();
  bindEvents();

  if (isMobile()) setSidebarOpen(false);
  else setSidebarOpen(true);

  const hashInit = parseHash();
  if (hashInit) {
    if (hashInit.mode === "webtoon") {
      state.mode = "webtoon";
      el.modeSlideBtn.classList.remove("active");
      el.modeSlideBtn.setAttribute("aria-selected", "false");
      el.modeWebtoonBtn.classList.add("active");
      el.modeWebtoonBtn.setAttribute("aria-selected", "true");
      el.slideView.classList.add("hidden");
      el.webtoonView.classList.add("active");
    }
    goToCut(hashInit.cut || 1, { skipHash: true });
  } else if (state.savedLastCut > 1) {
    // Non-destructive initial preview: do NOT overwrite savedLastCut or auto-mark cut 1 as read!
    state.resumePending = true;
    goToCut(1, { preserveLastCut: true, skipReadMark: true, skipSave: true, skipHash: true });
    const savedCut = getCutByNum(state.savedLastCut);
    const savedEp = getEpById(savedCut.ep);
    el.resumeText.textContent = `지난번 ${savedEp.label} ${pad3(state.savedLastCut)}컷(${savedCut.title})까지 읽었어요! 이어볼까요?`;
    el.resumeBanner.classList.add("show");
  } else {
    goToCut(1);
  }
}

init();
