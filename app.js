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

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightMatch(text, query) {
  const safe = escapeHtml(text);
  const q = String(query || "").trim();
  if (!q) return safe;
  try {
    const re = new RegExp(`(${escapeRegex(escapeHtml(q))})`, "gi");
    return safe.replace(re, '<mark class="search-hl">$1</mark>');
  } catch (e) {
    return safe;
  }
}

const EP_MAP = new Map(EPISODES.map(e => [e.id, e]));
const CUT_BY_ID_MAP = new Map(CUTS.map(c => [c.id, c]));
const CUT_SEARCH_INDEX = new Map(CUTS.map(c => {
  const ep = EP_MAP.get(c.ep) || EPISODES[0];
  const base = `${c.num} ${pad3(c.num)} ${c.title} ${c.file} ${ep.label} ${ep.topic} ${ep.monster} ${ep.ruleBadge} ${ep.summary}`.toLowerCase();
  return [c.num, base];
}));

function getEpById(epId) {
  return EP_MAP.get(epId) || EPISODES[0];
}

function getCutByNum(num) {
  const idx = Math.max(0, Math.min(TOTAL_CUTS - 1, (parseInt(num, 10) || 1) - 1));
  return CUTS[idx];
}

function cutMatchesQuery(c, qLower, notesMap) {
  if (!qLower) return true;
  const indexed = CUT_SEARCH_INDEX.get(c.num);
  if (indexed && indexed.includes(qLower)) return true;
  if (!indexed) {
    const ep = getEpById(c.ep);
    const hay = `${c.num} ${pad3(c.num)} ${c.title} ${c.file || ""} ${ep.label} ${ep.topic} ${ep.monster} ${ep.ruleBadge} ${ep.summary}`.toLowerCase();
    if (hay.includes(qLower)) return true;
  }
  const note = notesMap ? notesMap[c.num] : "";
  return Boolean(note && String(note).toLowerCase().includes(qLower));
}

function filterAndSortCuts(cutsList, opts = {}) {
  const qLower = String(opts.query || "").trim().toLowerCase();
  const epFilter = opts.epFilter != null ? String(opts.epFilter) : "all";
  const statusFilter = opts.statusFilter || "all";
  const sortMode = opts.sort || "num-asc";
  const readSet = opts.readSet || state.readSet;
  const bookmarks = opts.bookmarks || state.bookmarks;
  const notes = opts.notes || state.notes;

  const filtered = [];
  for (let i = 0; i < cutsList.length; i++) {
    const c = cutsList[i];
    if (epFilter !== "all" && String(c.ep) !== epFilter) continue;
    if (statusFilter === "read" && !readSet.has(c.num)) continue;
    if (statusFilter === "unread" && readSet.has(c.num)) continue;
    if (statusFilter === "bookmarked" && !bookmarks.has(c.num)) continue;
    if (statusFilter === "noted" && !notes[c.num]) continue;
    if (qLower && !cutMatchesQuery(c, qLower, notes)) continue;
    filtered.push(c);
  }

  if (sortMode === "num-desc") {
    filtered.sort((a, b) => b.num - a.num);
  } else if (sortMode === "unread-first") {
    filtered.sort((a, b) => {
      const aRead = readSet.has(a.num) ? 1 : 0;
      const bRead = readSet.has(b.num) ? 1 : 0;
      return aRead !== bRead ? aRead - bRead : a.num - b.num;
    });
  } else {
    filtered.sort((a, b) => a.num - b.num);
  }
  return filtered;
}

function getDriveViewUrl(fileId) {
  return `https://drive.google.com/file/d/${fileId}/view?usp=drivesdk`;
}

// 앱 안의 그림(cuts/)을 먼저 쓰고, 불러오지 못할 때만 구글 드라이브 원본을 차례로 시도한다.
function getOrderedImageCandidates(fileId, width = 1600, bustCache = false) {
  const w = width || 1600;
  const cb = bustCache ? Date.now() : "";
  const cut = CUT_BY_ID_MAP.get(fileId);
  const useSmall = w <= 480;
  return [
    ...(cut ? [{ url: `cuts/${useSmall ? "small/" : ""}${pad3(cut.num)}.webp${cb ? `?t=${cb}` : ""}` }] : []),
    { url: `https://lh3.googleusercontent.com/d/${fileId}=w${w}${cb ? `?t=${cb}` : ""}` },
    { url: `https://drive.google.com/thumbnail?id=${fileId}&sz=w${w}${cb ? `&t=${cb}` : ""}` },
    { url: `https://drive.google.com/uc?export=view&id=${fileId}${cb ? `&t=${cb}` : ""}` }
  ];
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
  wrongQuizzes: { choice: [], dictation: [] }, // { choice: ["epId:idx"], dictation: ["epId:idx"] }
  studyStreak: { count: 0, lastDate: "", dailyDoneDate: "" },
  flashMastered: [], // ["epId:compIdx"]
  hideMode: 0, // 0: show all, 1: hide cut title, 2: hide cut title + ep topic
  peekCutNum: null,
  presenter: false,
  theme: "light", // "light" | "sepia" | "dark"
  uiFontSize: "normal", // "normal" | "large"
  ttsRate: 0.96, // 0.78 | 0.96 | 1.15
  brightness: 100, // 55..100
  blueLight: false,
  sfxEnabled: false,
  loupeActive: false,
  homeOpen: false,
  introOpen: false,
  introPendingFirstCut: false,
  skipIntro: false,
  isFullscreen: false,
  immersive: false,
  tapNav: true,
  wheelNav: true,
  spreadMode: false,
  spreadRightCutNum: null,
  wtSeamless: false,
  wtWidth: "normal", // "narrow" | "normal" | "wide" | "full"
  wtAutoAppend: true,
  studentName: "",
  celebratedAllRead: false,
  savedLastCut: 1,
  resumePending: false,
  reviewMode: false,

  // Zoom & Pan
  zoom: 1,
  panX: 0,
  panY: 0,
  loadToken: 0,
  loadTimer: null,
  loadToken2: 0,
  loadTimer2: null,

  // Grid Modal Filters
  gridEpFilter: "all",
  gridStatusFilter: "all",
  gridSearch: "",
  gridSort: "num-asc",
  gridShowThumbs: false,

  // Classroom Draw / Annotation, Speech-Bubble Masks, Spotlight & Scoreboard
  drawActive: false,
  drawPen: "highlighter",
  drawWidthScale: 1,
  drawStraight: false,
  drawTool: "pen", // "pen" | "eraser" | "mask" | "spotlight"
  drawPersistPerCut: true,
  drawStrokes: [],
  drawByCut: {}, // { [annotationKey]: Stroke[] }
  masksByCut: {}, // { [annotationKey]: MaskBox[] }
  classGame: {
    teamAName: "청팀",
    teamBName: "백팀",
    scoreA: 0,
    scoreB: 0,
    timerPreset: 15,
    bigTimer: true,
    pickerMax: 28
  },

  // Slideshow Autoplay & Classroom Timer Runtime
  autoplayActive: false,
  autoplayIntervalSec: 5,
  autoplayRemaining: 5,
  autoplayTimer: null,
  timerRunning: false,

  // Quiz Session
  quizType: "choice", // "choice" | "dictation"
  quizBigFont: false,
  quizSession: null
};

// --------------------------------------------------------------------------
// Date, Learning Streak & Daily Warmup Helpers
// --------------------------------------------------------------------------
function getLocalDateKey(offsetDays = 0) {
  const d = new Date();
  if (offsetDays) d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function touchStudyStreak() {
  if (!state.studyStreak || typeof state.studyStreak !== "object") {
    state.studyStreak = { count: 0, lastDate: "", dailyDoneDate: "" };
  }
  const today = getLocalDateKey(0);
  if (state.studyStreak.lastDate === today) {
    if ((state.studyStreak.count || 0) < 1) state.studyStreak.count = 1;
    return false;
  }
  const yesterday = getLocalDateKey(-1);
  if (state.studyStreak.lastDate === yesterday) {
    state.studyStreak.count = Math.max(1, (state.studyStreak.count || 0) + 1);
  } else {
    state.studyStreak.count = 1;
  }
  state.studyStreak.lastDate = today;
  return true;
}

function getDailySeededIndices(dateKey, poolLen, pickCount) {
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = ((seed * 31) + dateKey.charCodeAt(i)) >>> 0;
  }
  const indices = Array.from({ length: poolLen }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return { indices: indices.slice(0, pickCount), seed };
}

// --------------------------------------------------------------------------
// Safe localStorage Persistence (with automatic v1 -> v2 migration & Quota fallback)
// --------------------------------------------------------------------------
let quotaWarned = false;

function compactDrawByCutForStorage(map) {
  const out = {};
  const keys = Object.keys(map || {}).slice(-36);
  keys.forEach(k => {
    const strokes = map[k];
    if (!Array.isArray(strokes) || !strokes.length) return;
    out[k] = strokes.slice(-40).map(s => ({
      pen: s.pen,
      scale: typeof s.scale === "number" ? s.scale : 1,
      points: (s.points || []).map(p => ({
        x: Math.round(p.x * 1000) / 1000,
        y: Math.round(p.y * 1000) / 1000
      }))
    }));
  });
  return out;
}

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
      if (data.wrongQuizzes && typeof data.wrongQuizzes === "object") {
        state.wrongQuizzes = {
          choice: Array.isArray(data.wrongQuizzes.choice) ? data.wrongQuizzes.choice.filter(x => typeof x === "string") : [],
          dictation: Array.isArray(data.wrongQuizzes.dictation) ? data.wrongQuizzes.dictation.filter(x => typeof x === "string") : []
        };
      }
      if (data.studyStreak && typeof data.studyStreak === "object") {
        state.studyStreak = {
          count: typeof data.studyStreak.count === "number" && data.studyStreak.count >= 0 ? Math.floor(data.studyStreak.count) : 0,
          lastDate: typeof data.studyStreak.lastDate === "string" ? data.studyStreak.lastDate : "",
          dailyDoneDate: typeof data.studyStreak.dailyDoneDate === "string" ? data.studyStreak.dailyDoneDate : ""
        };
      }
      if (Array.isArray(data.flashMastered)) {
        state.flashMastered = Array.from(new Set(data.flashMastered.filter(x => typeof x === "string")));
      }
      if (data.masksByCut && typeof data.masksByCut === "object") state.masksByCut = data.masksByCut;
      if (data.drawByCut && typeof data.drawByCut === "object") state.drawByCut = data.drawByCut;
      if (data.classGame && typeof data.classGame === "object") {
        if (typeof data.classGame.teamAName === "string") state.classGame.teamAName = data.classGame.teamAName;
        if (typeof data.classGame.teamBName === "string") state.classGame.teamBName = data.classGame.teamBName;
        if (typeof data.classGame.scoreA === "number" && data.classGame.scoreA >= 0) state.classGame.scoreA = data.classGame.scoreA;
        if (typeof data.classGame.scoreB === "number" && data.classGame.scoreB >= 0) state.classGame.scoreB = data.classGame.scoreB;
        if ([10, 15, 30, 60].includes(data.classGame.timerPreset)) state.classGame.timerPreset = data.classGame.timerPreset;
        if (typeof data.classGame.bigTimer === "boolean") state.classGame.bigTimer = data.classGame.bigTimer;
        if (typeof data.classGame.pickerMax === "number") {
          state.classGame.pickerMax = Math.max(2, Math.min(60, Math.round(data.classGame.pickerMax)));
        }
      }
      if (data.theme === "dark" || data.theme === "light" || data.theme === "sepia") state.theme = data.theme;
      if (data.uiFontSize === "normal" || data.uiFontSize === "large") state.uiFontSize = data.uiFontSize;
      if (typeof data.ttsRate === "number" && data.ttsRate >= 0.6 && data.ttsRate <= 1.4) state.ttsRate = data.ttsRate;
      if (typeof data.brightness === "number" && data.brightness >= 55 && data.brightness <= 100) state.brightness = data.brightness;
      if (typeof data.blueLight === "boolean") state.blueLight = data.blueLight;
      if (typeof data.sfxEnabled === "boolean") state.sfxEnabled = data.sfxEnabled;
      if (typeof data.tapNav === "boolean") state.tapNav = data.tapNav;
      if (typeof data.wheelNav === "boolean") state.wheelNav = data.wheelNav;
      if (typeof data.spreadMode === "boolean") state.spreadMode = data.spreadMode;
      if (typeof data.wtSeamless === "boolean") state.wtSeamless = data.wtSeamless;
      if (["narrow", "normal", "wide", "full"].includes(data.wtWidth)) state.wtWidth = data.wtWidth;
      if (typeof data.wtAutoAppend === "boolean") state.wtAutoAppend = data.wtAutoAppend;
      if (typeof data.studentName === "string") state.studentName = data.studentName;
      if (typeof data.celebratedAllRead === "boolean") state.celebratedAllRead = data.celebratedAllRead;
      if (typeof data.skipIntro === "boolean") state.skipIntro = data.skipIntro;
    }
  } catch (e) {}
}

function saveState(opts = {}) {
  const lastCutToStore = opts.preserveLastCut ? state.savedLastCut : state.currentNum;
  if (!opts.preserveLastCut) state.savedLastCut = state.currentNum;
  const basePayload = {
    lastCut: lastCutToStore,
    read: Array.from(state.readSet),
    bookmarks: Array.from(state.bookmarks),
    notes: state.notes,
    quizPassed: state.quizPassed,
    wrongQuizzes: state.wrongQuizzes,
    studyStreak: state.studyStreak,
    flashMastered: state.flashMastered,
    masksByCut: state.masksByCut,
    classGame: state.classGame,
    theme: state.theme,
    uiFontSize: state.uiFontSize,
    ttsRate: state.ttsRate,
    brightness: state.brightness,
    blueLight: state.blueLight,
    sfxEnabled: state.sfxEnabled,
    tapNav: state.tapNav,
    wheelNav: state.wheelNav,
    spreadMode: state.spreadMode,
    wtSeamless: state.wtSeamless,
    wtWidth: state.wtWidth,
    wtAutoAppend: state.wtAutoAppend,
    studentName: state.studentName,
    celebratedAllRead: state.celebratedAllRead,
    skipIntro: state.skipIntro
  };
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify({
      ...basePayload,
      drawByCut: compactDrawByCutForStorage(state.drawByCut)
    }));
  } catch (e) {
    // Fallback on QuotaExceededError: preserve core progress/notes/quizzes/masks without heavy strokes
    try {
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(basePayload));
      if (!quotaWarned && typeof showToast === "function") {
        quotaWarned = true;
        showToast("저장 공간이 부족해 판서 기록 일부를 제외하고 학습 진도를 안전하게 저장했어요");
      }
    } catch (err2) {}
  }
}

// --------------------------------------------------------------------------
// DOM References
// --------------------------------------------------------------------------
const el = {
  srCutStatus: document.getElementById("srCutStatus"),
  metaThemeColor: document.getElementById("metaThemeColor"),
  dimOverlay: document.getElementById("dimOverlay"),
  blueLightOverlay: document.getElementById("blueLightOverlay"),
  immersiveHud: document.getElementById("immersiveHud"),
  immersiveHudText: document.getElementById("immersiveHudText"),
  btnImmersiveExit: document.getElementById("btnImmersiveExit"),
  immersiveProgressFill: document.getElementById("immersiveProgressFill"),
  fullscreenHud: document.getElementById("fullscreenHud"),
  fsTitlePill: document.getElementById("fsTitlePill"),
  fsEpBadge: document.getElementById("fsEpBadge"),
  fsEpTitle: document.getElementById("fsEpTitle"),
  fsCutTitle: document.getElementById("fsCutTitle"),
  fsHudLabel: document.getElementById("fsHudLabel"),
  btnFsPrev: document.getElementById("btnFsPrev"),
  btnFsNext: document.getElementById("btnFsNext"),
  btnFsSpread: document.getElementById("btnFsSpread"),
  btnFsExit: document.getElementById("btnFsExit"),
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

  // Reading Comfort Settings Popover
  btnReadSettings: document.getElementById("btnReadSettings"),
  readSettingsPopover: document.getElementById("readSettingsPopover"),
  btnCloseReadSettings: document.getElementById("btnCloseReadSettings"),
  rsThemeName: document.getElementById("rsThemeName"),
  rsThemeGroup: document.getElementById("rsThemeGroup"),
  rsFontSizeVal: document.getElementById("rsFontSizeVal"),
  rsFontSizeGroup: document.getElementById("rsFontSizeGroup"),
  rsTtsRateVal: document.getElementById("rsTtsRateVal"),
  rsTtsRateGroup: document.getElementById("rsTtsRateGroup"),
  rsBrightnessVal: document.getElementById("rsBrightnessVal"),
  rsBrightnessSlider: document.getElementById("rsBrightnessSlider"),
  chkBlueLight: document.getElementById("chkBlueLight"),
  chkSpreadMode: document.getElementById("chkSpreadMode"),
  chkTapNav: document.getElementById("chkTapNav"),
  chkWheelNav: document.getElementById("chkWheelNav"),
  chkLoupeMode: document.getElementById("chkLoupeMode"),
  chkImmersiveMode: document.getElementById("chkImmersiveMode"),
  chkFullscreenMode: document.getElementById("chkFullscreenMode"),
  rsWtWidthVal: document.getElementById("rsWtWidthVal"),
  rsWtWidthGroup: document.getElementById("rsWtWidthGroup"),
  chkWtSeamless: document.getElementById("chkWtSeamless"),
  chkWtAutoAppend: document.getElementById("chkWtAutoAppend"),
  offlineCacheStatus: document.getElementById("offlineCacheStatus"),
  offlineProgressFill: document.getElementById("offlineProgressFill"),
  btnPreloadEpisode: document.getElementById("btnPreloadEpisode"),
  btnOfflineCacheAll: document.getElementById("btnOfflineCacheAll"),
  btnOfflineCacheClear: document.getElementById("btnOfflineCacheClear"),
  chkSfxEnabled: document.getElementById("chkSfxEnabled"),

  btnThemeToggle: document.getElementById("btnThemeToggle"),
  themeIcon: document.getElementById("themeIcon"),
  btnFullscreen: document.getElementById("btnFullscreen"),
  fsIcon: document.getElementById("fsIcon"),
  fsBtnLabel: document.getElementById("fsBtnLabel"),
  btnMoreMenu: document.getElementById("btnMoreMenu"),
  morePopover: document.getElementById("morePopover"),
  menuHomeView: document.getElementById("menuHomeView"),
  menuBestiary: document.getElementById("menuBestiary"),
  menuFlashcards: document.getElementById("menuFlashcards"),
  menuStudySheet: document.getElementById("menuStudySheet"),
  menuClassGame: document.getElementById("menuClassGame"),
  menuStudyTip: document.getElementById("menuStudyTip"),
  menuQuizOpen: document.getElementById("menuQuizOpen"),
  menuGridOpen: document.getElementById("menuGridOpen"),
  menuPresenter: document.getElementById("menuPresenter"),
  menuThemeToggle: document.getElementById("menuThemeToggle"),
  menuFullscreen: document.getElementById("menuFullscreen"),
  menuFullscreenText: document.getElementById("menuFullscreenText"),
  menuImmersive: document.getElementById("menuImmersive"),
  menuSpreadMode: document.getElementById("menuSpreadMode"),
  menuAppIntro: document.getElementById("menuAppIntro"),
  menuCertOpen: document.getElementById("menuCertOpen"),
  menuAutoplay: document.getElementById("menuAutoplay"),
  menuAutoplayText: document.getElementById("menuAutoplayText"),
  menuCopyLink: document.getElementById("menuCopyLink"),
  menuBackupOpen: document.getElementById("menuBackupOpen"),
  menuShortcuts: document.getElementById("menuShortcuts"),
  menuSwitchStudent: document.getElementById("menuSwitchStudent"),
  menuResetOpen: document.getElementById("menuResetOpen"),

  // Sidebar
  searchInput: document.getElementById("searchInput"),
  searchClear: document.getElementById("searchClear"),
  tabEpisodes: document.getElementById("tabEpisodes"),
  tabBookmarks: document.getElementById("tabBookmarks"),
  tabNotes: document.getElementById("tabNotes"),
  bmCount: document.getElementById("bmCount"),
  noteCount: document.getElementById("noteCount"),
  sidebarList: document.getElementById("sidebarList"),
  btnCertSidebar: document.getElementById("btnCertSidebar"),
  certBtnIcon: document.getElementById("certBtnIcon"),
  certBtnLabel: document.getElementById("certBtnLabel"),
  btnResetSidebar: document.getElementById("btnResetSidebar"),

  // Banners & Classroom Game Bar & Home View
  resumeBanner: document.getElementById("resumeBanner"),
  resumeText: document.getElementById("resumeText"),
  btnResumeGo: document.getElementById("btnResumeGo"),
  btnResumeClose: document.getElementById("btnResumeClose"),
  reviewBanner: document.getElementById("reviewBanner"),
  reviewText: document.getElementById("reviewText"),
  btnExitReview: document.getElementById("btnExitReview"),
  classGameBar: document.getElementById("classGameBar"),
  btnClassBigTimer: document.getElementById("btnClassBigTimer"),
  btnClassPicker: document.getElementById("btnClassPicker"),
  timerBigPopup: document.getElementById("timerBigPopup"),
  homeView: document.getElementById("homeView"),

  // Slide View
  slideView: document.getElementById("slideView"),
  slideEpTag: document.getElementById("slideEpTag"),
  slideEpFull: document.getElementById("slideEpFull"),
  slideEpShort: document.getElementById("slideEpShort"),
  slideTitleBtn: document.getElementById("slideTitleBtn"),
  slideTitle: document.getElementById("slideTitle"),
  btnHideTitle: document.getElementById("btnHideTitle"),
  hideTitleLabel: document.getElementById("hideTitleLabel"),
  btnLoupeToggle: document.getElementById("btnLoupeToggle"),
  btnNoteToggle: document.getElementById("btnNoteToggle"),
  noteDrawer: document.getElementById("noteDrawer"),
  noteInput: document.getElementById("noteInput"),
  btnNoteClear: document.getElementById("btnNoteClear"),
  btnDrawToggle: document.getElementById("btnDrawToggle"),
  btnBookmark: document.getElementById("btnBookmark"),
  bmIcon: document.getElementById("bmIcon"),
  btnSlideFullscreen: document.getElementById("btnSlideFullscreen"),
  btnShareCut: document.getElementById("btnShareCut"),
  btnOpenOriginal: document.getElementById("btnOpenOriginal"),

  canvasArea: document.getElementById("canvasArea"),
  imgFrame: document.getElementById("imgFrame"),
  spreadStage: document.getElementById("spreadStage"),
  spreadPane1: document.getElementById("spreadPane1"),
  spreadPane2: document.getElementById("spreadPane2"),
  spreadBadge1: document.getElementById("spreadBadge1"),
  spreadBadge2: document.getElementById("spreadBadge2"),
  btnSpreadBm1: document.getElementById("btnSpreadBm1"),
  btnSpreadOrig1: document.getElementById("btnSpreadOrig1"),
  btnSpreadBm2: document.getElementById("btnSpreadBm2"),
  btnSpreadOrig2: document.getElementById("btnSpreadOrig2"),
  loadingState: document.getElementById("loadingState"),
  loadingText: document.getElementById("loadingText"),
  comicImg: document.getElementById("comicImg"),
  errorState: document.getElementById("errorState"),
  btnRetryImg: document.getElementById("btnRetryImg"),
  btnFallbackDrive: document.getElementById("btnFallbackDrive"),
  loadingState2: document.getElementById("loadingState2"),
  loadingText2: document.getElementById("loadingText2"),
  comicImg2: document.getElementById("comicImg2"),
  errorState2: document.getElementById("errorState2"),
  btnRetryImg2: document.getElementById("btnRetryImg2"),
  btnFallbackDrive2: document.getElementById("btnFallbackDrive2"),
  tapZoneFlash: document.getElementById("tapZoneFlash"),
  loupeLens: document.getElementById("loupeLens"),
  drawCanvas: document.getElementById("drawCanvas"),
  maskLayer: document.getElementById("maskLayer"),
  maskPreviewRect: document.getElementById("maskPreviewRect"),
  spotlightOverlay: document.getElementById("spotlightOverlay"),
  drawToolbar: document.getElementById("drawToolbar"),
  btnDrawWidth: document.getElementById("btnDrawWidth"),
  btnDrawLineMode: document.getElementById("btnDrawLineMode"),
  btnDrawEraser: document.getElementById("btnDrawEraser"),
  btnDrawMaskTool: document.getElementById("btnDrawMaskTool"),
  btnDrawMaskToggleAll: document.getElementById("btnDrawMaskToggleAll"),
  btnDrawSpotlight: document.getElementById("btnDrawSpotlight"),
  btnDrawSpotSize: document.getElementById("btnDrawSpotSize"),
  btnDrawPersist: document.getElementById("btnDrawPersist"),
  btnDrawUndo: document.getElementById("btnDrawUndo"),
  btnDrawRedo: document.getElementById("btnDrawRedo"),
  btnDrawClear: document.getElementById("btnDrawClear"),
  btnDrawExport: document.getElementById("btnDrawExport"),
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
  arrowPrev: document.getElementById("arrowPrev"),
  arrowNext: document.getElementById("arrowNext"),

  // Bottom bar
  btnPrev: document.getElementById("btnPrev"),
  btnNext: document.getElementById("btnNext"),
  jumpInput: document.getElementById("jumpInput"),
  scrubberWrap: document.getElementById("scrubberWrap"),
  scrubberPreview: document.getElementById("scrubberPreview"),
  scrubberPreviewImg: document.getElementById("scrubberPreviewImg"),
  scrubberPreviewTop: document.getElementById("scrubberPreviewTop"),
  scrubberPreviewTitle: document.getElementById("scrubberPreviewTitle"),
  scrubber: document.getElementById("scrubber"),
  btnZoomOut: document.getElementById("btnZoomOut"),
  btnZoomIn: document.getElementById("btnZoomIn"),
  btnZoomReset: document.getElementById("btnZoomReset"),
  zoomLabel: document.getElementById("zoomLabel"),
  btnAutoplay: document.getElementById("btnAutoplay"),
  autoplaySpeed: document.getElementById("autoplaySpeed"),

  // Webtoon View & Floating Dock
  webtoonView: document.getElementById("webtoonView"),
  wtFloatDock: document.getElementById("wtFloatDock"),
  wtDockLabel: document.getElementById("wtDockLabel"),
  btnWtDockPrev: document.getElementById("btnWtDockPrev"),
  btnWtDockNext: document.getElementById("btnWtDockNext"),
  btnWtDockTop: document.getElementById("btnWtDockTop"),

  // Modals
  gridModal: document.getElementById("gridModal"),
  gridModalTitle: document.getElementById("gridModalTitle"),
  gridBody: document.getElementById("gridBody"),
  gridSearchInput: document.getElementById("gridSearchInput"),
  gridStatusFilters: document.getElementById("gridStatusFilters"),
  gridEpFilters: document.getElementById("gridEpFilters"),
  gridResultCount: document.getElementById("gridResultCount"),
  gridSortSelect: document.getElementById("gridSortSelect"),
  btnGridResetFilters: document.getElementById("btnGridResetFilters"),
  btnGridThumbToggle: document.getElementById("btnGridThumbToggle"),
  btnGridClose: document.getElementById("btnGridClose"),

  tipModal: document.getElementById("tipModal"),
  tipEpSelect: document.getElementById("tipEpSelect"),
  tipBody: document.getElementById("tipBody"),
  btnTipClose: document.getElementById("btnTipClose"),

  quizModal: document.getElementById("quizModal"),
  btnQuizShareLink: document.getElementById("btnQuizShareLink"),
  btnQuizBigFont: document.getElementById("btnQuizBigFont"),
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
  btnSwitchStudentReset: document.getElementById("btnSwitchStudentReset"),
  btnResetReadOnly: document.getElementById("btnResetReadOnly"),
  btnResetQuizzesOnly: document.getElementById("btnResetQuizzesOnly"),
  btnResetClassroomOnly: document.getElementById("btnResetClassroomOnly"),
  btnResetEverything: document.getElementById("btnResetEverything"),

  bestiaryModal: document.getElementById("bestiaryModal"),
  bestiaryBody: document.getElementById("bestiaryBody"),
  btnBestiaryClose: document.getElementById("btnBestiaryClose"),

  sheetModal: document.getElementById("sheetModal"),
  sheetScopeSelect: document.getElementById("sheetScopeSelect"),
  sheetModeGroup: document.getElementById("sheetModeGroup"),
  sheetBody: document.getElementById("sheetBody"),
  btnPrintSheet: document.getElementById("btnPrintSheet"),
  btnSheetClose: document.getElementById("btnSheetClose"),

  backupModal: document.getElementById("backupModal"),
  btnBackupClose: document.getElementById("btnBackupClose"),
  syncCodeArea: document.getElementById("syncCodeArea"),
  btnCopySyncCode: document.getElementById("btnCopySyncCode"),
  btnApplySyncCode: document.getElementById("btnApplySyncCode"),
  btnExportJson: document.getElementById("btnExportJson"),
  inputImportJson: document.getElementById("inputImportJson"),

  pickerModal: document.getElementById("pickerModal"),
  btnPickerClose: document.getElementById("btnPickerClose"),
  pickerMaxNum: document.getElementById("pickerMaxNum"),
  chkPickerNoRepeat: document.getElementById("chkPickerNoRepeat"),
  pickerResultDisplay: document.getElementById("pickerResultDisplay"),
  pickerSubLabel: document.getElementById("pickerSubLabel"),
  btnPickerRoll: document.getElementById("btnPickerRoll"),
  btnPickerReset: document.getElementById("btnPickerReset"),
  pickerHistoryList: document.getElementById("pickerHistoryList"),

  flashModal: document.getElementById("flashModal"),
  btnFlashShareLink: document.getElementById("btnFlashShareLink"),
  flashEpSelect: document.getElementById("flashEpSelect"),
  flashBody: document.getElementById("flashBody"),
  btnFlashClose: document.getElementById("btnFlashClose"),

  // App Intro Screen
  appIntroScreen: document.getElementById("appIntroScreen"),
  introCoverImg: document.getElementById("introCoverImg"),
  introProgressRow: document.getElementById("introProgressRow"),
  btnIntroStart: document.getElementById("btnIntroStart"),
  btnIntroFullscreen: document.getElementById("btnIntroFullscreen"),
  btnIntroBookcase: document.getElementById("btnIntroBookcase"),
  btnIntroToggleFs: document.getElementById("btnIntroToggleFs"),
  btnIntroClose: document.getElementById("btnIntroClose"),
  btnIntroSwitchStudent: document.getElementById("btnIntroSwitchStudent"),
  chkIntroSkip: document.getElementById("chkIntroSkip"),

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
  el.resetModal,
  el.bestiaryModal,
  el.sheetModal,
  el.backupModal,
  el.pickerModal,
  el.flashModal
];
let lastFocusedBeforeModal = null;

function getOpenModal() {
  return ALL_MODALS.find(m => m.classList.contains("show")) || null;
}

function openModal(modalEl) {
  closeMoreMenu();
  closeReadSettings();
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

let suppressModalBackdropUntil = 0;

function suppressModalBackdropClose(ms = 480) {
  suppressModalBackdropUntil = Math.max(suppressModalBackdropUntil, Date.now() + ms);
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("show");
  if (modalEl === el.resetModal && typeof disarmAllResetButtons === "function") {
    disarmAllResetButtons();
  }
  if (window.otaHooks && window.otaHooks.stopSpeech) window.otaHooks.stopSpeech();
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
// Popovers (More Menu & Reading Settings)
// --------------------------------------------------------------------------
function setMoreMenuOpen(open, opts = {}) {
  if (open) closeReadSettings();
  el.morePopover.classList.toggle("show", open);
  el.btnMoreMenu.setAttribute("aria-expanded", String(open));
  if (open) {
    requestAnimationFrame(() => {
      if (!el.morePopover.classList.contains("show")) return;
      const firstItem = Array.from(el.morePopover.querySelectorAll('[role="menuitem"]:not(:disabled)'))
        .find(node => node.offsetParent !== null);
      if (firstItem) firstItem.focus();
    });
  } else if (opts.restoreFocus && el.btnMoreMenu && typeof el.btnMoreMenu.focus === "function") {
    el.btnMoreMenu.focus();
  }
}

function closeMoreMenu(opts = {}) {
  const wasOpen = el.morePopover.classList.contains("show");
  el.morePopover.classList.remove("show");
  el.btnMoreMenu.setAttribute("aria-expanded", "false");
  if (wasOpen && opts.restoreFocus && el.btnMoreMenu && typeof el.btnMoreMenu.focus === "function") {
    el.btnMoreMenu.focus();
  }
}

function setReadSettingsOpen(open, opts = {}) {
  if (open) {
    closeMoreMenu();
    if (window.otaHooks && window.otaHooks.refreshOfflineCacheStatus) {
      window.otaHooks.refreshOfflineCacheStatus();
    }
  } else if (el.btnOfflineCacheClear) {
    disarmResetButton(el.btnOfflineCacheClear);
  }
  el.readSettingsPopover.classList.toggle("show", open);
  el.btnReadSettings.setAttribute("aria-expanded", String(open));
  el.btnReadSettings.classList.toggle("active", open);
  if (open) {
    requestAnimationFrame(() => {
      if (!el.readSettingsPopover.classList.contains("show")) return;
      if (el.btnCloseReadSettings && typeof el.btnCloseReadSettings.focus === "function") {
        el.btnCloseReadSettings.focus();
      }
    });
  } else if (opts.restoreFocus && el.btnReadSettings && typeof el.btnReadSettings.focus === "function") {
    el.btnReadSettings.focus();
  }
}

function closeReadSettings(opts = {}) {
  const wasOpen = el.readSettingsPopover.classList.contains("show");
  if (el.btnOfflineCacheClear) disarmResetButton(el.btnOfflineCacheClear);
  el.readSettingsPopover.classList.remove("show");
  el.btnReadSettings.setAttribute("aria-expanded", "false");
  el.btnReadSettings.classList.remove("active");
  if (wasOpen && opts.restoreFocus && el.btnReadSettings && typeof el.btnReadSettings.focus === "function") {
    el.btnReadSettings.focus();
  }
}

// --------------------------------------------------------------------------
// Reading Comfort: 3-Way Theme (Light / Sepia / Dark), Brightness, Immersive, Spread, Webtoon Comfort
// --------------------------------------------------------------------------
const THEME_META = {
  light: { label: "라이트", color: "#2563EB", toast: "라이트 테마로 전환했어요 ☀" },
  sepia: { label: "종이책 세피아", color: "#B45309", toast: "눈이 편한 종이책(세피아) 테마로 전환했어요 📜" },
  dark: { label: "다크", color: "#0D1526", toast: "야간 다크 테마로 전환했어요 🌙" }
};

const WT_WIDTH_MAP = {
  narrow: { css: "600px", label: "좁게 (600px)" },
  normal: { css: "780px", label: "보통 (780px)" },
  wide: { css: "980px", label: "넓게 (980px)" },
  full: { css: "100%", label: "최대 (100%)" }
};

function applyTheme() {
  const t = THEME_META[state.theme] ? state.theme : "light";
  state.theme = t;
  document.documentElement.setAttribute("data-theme", t);
  if (el.metaThemeColor) el.metaThemeColor.setAttribute("content", THEME_META[t].color);

  const nonLight = t !== "light";
  el.btnThemeToggle.setAttribute("aria-pressed", String(nonLight));
  el.btnThemeToggle.classList.toggle("active", t === "dark");
  el.btnThemeToggle.classList.toggle("accent-active", t === "sepia");
  el.menuThemeToggle.classList.toggle("active-item", nonLight);

  if (t === "dark") {
    el.themeIcon.innerHTML = '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>';
  } else if (t === "sepia") {
    el.themeIcon.innerHTML = '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>';
  } else {
    el.themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }

  el.rsThemeName.textContent = THEME_META[t].label;
  el.rsThemeGroup.querySelectorAll("[data-theme-pick]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.themePick === t);
  });
}

function setTheme(nextTheme, silent = false) {
  if (!THEME_META[nextTheme]) return;
  state.theme = nextTheme;
  applyTheme();
  saveState({ preserveLastCut: state.resumePending });
  if (!silent) showToast(THEME_META[nextTheme].toast);
}

function toggleTheme() {
  const order = ["light", "sepia", "dark"];
  const next = order[(order.indexOf(state.theme) + 1) % order.length];
  setTheme(next);
}

function applyBrightness() {
  const val = Math.max(55, Math.min(100, parseInt(state.brightness, 10) || 100));
  state.brightness = val;
  const dimOpacity = ((100 - val) / 100) * 0.72;
  el.dimOverlay.style.opacity = dimOpacity.toFixed(3);
  el.rsBrightnessSlider.value = String(val);
  el.rsBrightnessVal.textContent = `${val}%`;
}

function applyBlueLight() {
  el.blueLightOverlay.classList.toggle("show", Boolean(state.blueLight));
  el.chkBlueLight.checked = Boolean(state.blueLight);
}

function preloadCurrentEpisode() {
  if (window.otaHooks && window.otaHooks.cacheCurrentEpisodeOffline) {
    window.otaHooks.cacheCurrentEpisodeOffline();
    return;
  }
  const ep = getEpById(getCutByNum(state.currentNum).ep);
  const epCuts = CUTS.filter(c => c.ep === ep.id);
  let loaded = 0;
  epCuts.forEach(c => {
    const key = String(c.num);
    preloadCache.add(key);
    const img = new Image();
    img.onload = () => {
      loaded++;
      if (loaded === epCuts.length) {
        showToast(`⚡ ${ep.label} 전체 ${epCuts.length}컷 미리 불러오기 완료!`);
      }
    };
    img.src = getOrderedImageCandidates(c.id, null, false)[0].url;
  });
  showToast(`⚡ ${ep.label} (${epCuts.length}컷) 이미지를 미리 불러오는 중...`);
}

function updateSpreadPaneButtons() {
  const leftCut = getCutByNum(state.currentNum);
  const leftBm = state.bookmarks.has(leftCut.num);
  el.btnSpreadBm1.textContent = leftBm ? "★" : "☆";
  el.btnSpreadBm1.classList.toggle("bm-on", leftBm);
  el.btnSpreadBm1.setAttribute("aria-pressed", String(leftBm));
  el.btnSpreadOrig1.href = getDriveViewUrl(leftCut.id);

  if (state.spreadRightCutNum) {
    const rightCut = getCutByNum(state.spreadRightCutNum);
    const rightBm = state.bookmarks.has(rightCut.num);
    el.btnSpreadBm2.textContent = rightBm ? "★" : "☆";
    el.btnSpreadBm2.classList.toggle("bm-on", rightBm);
    el.btnSpreadBm2.setAttribute("aria-pressed", String(rightBm));
    el.btnSpreadOrig2.href = getDriveViewUrl(rightCut.id);
  }
}

function updateImmersiveHud() {
  const rightmost = state.spreadRightCutNum || state.currentNum;
  if (isSpreadActive() && state.spreadRightCutNum) {
    el.immersiveHudText.textContent = `${pad3(state.currentNum)}~${pad3(state.spreadRightCutNum)} / ${TOTAL_CUTS}`;
  } else {
    el.immersiveHudText.textContent = `${pad3(state.currentNum)} / ${TOTAL_CUTS}`;
  }
  if (el.immersiveProgressFill) {
    el.immersiveProgressFill.style.width = `${Math.round((rightmost / TOTAL_CUTS) * 100)}%`;
  }
  if (typeof updateFullscreenUI === "function") updateFullscreenUI();
}

function setImmersive(on, silent = false) {
  state.immersive = Boolean(on);
  if (state.immersive) {
    closeMoreMenu();
    closeReadSettings();
  }
  document.body.classList.toggle("immersive", state.immersive);
  el.chkImmersiveMode.checked = state.immersive;
  el.menuImmersive.classList.toggle("active-item", state.immersive);
  updateImmersiveHud();
  requestAnimationFrame(() => {
    clampPan();
    applyTransform();
    resizeDrawCanvas(true);
  });
  if (!silent) {
    showToast(state.immersive ? "몰입 모드를 켰어요 (가운데 탭 또는 Esc로 복귀)" : "메뉴를 다시 표시했어요");
  }
}

let tapFlashTimer = null;
function showTapZoneFlash(zone, text) {
  el.tapZoneFlash.className = `tap-zone-flash ${zone} show`;
  el.tapZoneFlash.textContent = text;
  clearTimeout(tapFlashTimer);
  tapFlashTimer = setTimeout(() => {
    el.tapZoneFlash.classList.remove("show");
  }, 360);
}

function isSpreadActive() {
  return state.spreadMode && state.mode === "slide" && !state.reviewMode && window.innerWidth > 760;
}

function getAnnotationKey(cutNum = state.currentNum, spreadOverride = null) {
  const spread = typeof spreadOverride === "boolean" ? spreadOverride : Boolean(state.spreadRightCutNum);
  return spread ? `spread-${cutNum}` : String(cutNum);
}

function getSpreadPair(num) {
  const clamped = Math.max(1, Math.min(TOTAL_CUTS, parseInt(num, 10) || 1));
  if (!isSpreadActive()) return { left: clamped, right: null };
  // All 11 episodes have even cut counts (8 or 10), so odd-even pairs stay cleanly inside each episode!
  const left = clamped % 2 === 1 ? clamped : Math.max(1, clamped - 1);
  const right = left + 1 <= TOTAL_CUTS ? left + 1 : null;
  return { left, right };
}

function setSpreadMode(on, silent = false) {
  state.spreadMode = Boolean(on);
  el.chkSpreadMode.checked = state.spreadMode;
  el.menuSpreadMode.classList.toggle("active-item", state.spreadMode);
  saveState({ preserveLastCut: state.resumePending });
  if (state.mode === "slide") {
    goToCut(state.currentNum, { skipHash: true });
  }
  if (!silent) {
    if (state.spreadMode && window.innerWidth <= 760) {
      showToast("양면 보기를 켰어요 (화면이 넓은 PC·가로 태블릿에서 2컷씩 펼쳐져요)");
    } else {
      showToast(state.spreadMode ? "양면(2컷) 펼침 보기를 켰어요 📖" : "한 컷씩 보기로 전환했어요");
    }
  }
}

function applyWebtoonComfortUI() {
  const wConf = WT_WIDTH_MAP[state.wtWidth] || WT_WIDTH_MAP.normal;
  document.documentElement.style.setProperty("--wt-max-w", wConf.css);
  el.webtoonView.classList.toggle("wt-seamless", state.wtSeamless);
  el.rsWtWidthVal.textContent = wConf.label;
  el.rsWtWidthGroup.querySelectorAll("[data-wt-width]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.wtWidth === state.wtWidth);
  });
  el.chkWtSeamless.checked = state.wtSeamless;
  el.chkWtAutoAppend.checked = state.wtAutoAppend;

  // Sync quick comfort bar inside webtoonView if rendered
  el.webtoonView.querySelectorAll("[data-wt-quick-width]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.wtQuickWidth === state.wtWidth);
  });
  const seamBtn = el.webtoonView.querySelector("#btnWtQuickSeamless");
  if (seamBtn) seamBtn.classList.toggle("active", state.wtSeamless);
  const autoBtn = el.webtoonView.querySelector("#btnWtQuickAuto");
  if (autoBtn) autoBtn.classList.toggle("active", state.wtAutoAppend);
}

function applyUiFontSize() {
  const isLarge = state.uiFontSize === "large";
  document.body.classList.toggle("ui-font-large", isLarge);
  if (el.rsFontSizeVal) el.rsFontSizeVal.textContent = isLarge ? "크게 (저학년·TV)" : "보통";
  if (el.rsFontSizeGroup) {
    el.rsFontSizeGroup.querySelectorAll("[data-font-size]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.fontSize === state.uiFontSize);
    });
  }
}

function applyTtsRate() {
  const rate = typeof state.ttsRate === "number" ? state.ttsRate : 0.96;
  const label = rate <= 0.85 ? "느리게 (0.8×)" : (rate >= 1.1 ? "빠르게 (1.2×)" : "보통 (1.0×)");
  if (el.rsTtsRateVal) el.rsTtsRateVal.textContent = label;
  if (el.rsTtsRateGroup) {
    el.rsTtsRateGroup.querySelectorAll("[data-tts-rate]").forEach(btn => {
      const btnVal = parseFloat(btn.dataset.ttsRate);
      btn.classList.toggle("active", Math.abs(btnVal - rate) < 0.05);
    });
  }
}

function buildLearningSummaryReport() {
  const readCount = state.readSet.size;
  const pct = Math.round((readCount / TOTAL_CUTS) * 100);
  const clearedEps = EPISODES.filter(ep => {
    const rec = state.quizPassed[ep.id];
    return rec && rec.best >= rec.total;
  });
  const totalFlash = EPISODES.reduce((acc, ep) => acc + (ep.comparisons ? ep.comparisons.length : 0), 0);
  const masteredFlash = Array.isArray(state.flashMastered) ? state.flashMastered.length : 0;
  const choiceWrong = (state.wrongQuizzes && Array.isArray(state.wrongQuizzes.choice)) ? state.wrongQuizzes.choice.length : 0;
  const dictWrong = (state.wrongQuizzes && Array.isArray(state.wrongQuizzes.dictation)) ? state.wrongQuizzes.dictation.length : 0;
  const today = getLocalDateKey(0);
  const yesterday = getLocalDateKey(-1);
  const st = state.studyStreak || {};
  const streakDays = (st.lastDate === today || st.lastDate === yesterday) ? Math.max(0, st.count || 0) : 0;
  const todayStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
  const name = String(state.studentName || "").trim();

  const weakEps = EPISODES.filter(ep => {
    const rec = state.quizPassed[ep.id];
    return !rec || rec.best < rec.total;
  }).slice(0, 3).map(ep => `${ep.label}(${ep.shortTopic})`);

  const lines = [
    `[오타 몬스터 우리말 학습만화 · 학습 요약 리포트]`,
    `날짜: ${todayStr}${name ? ` · 학생: ${name}` : ""}`,
    `- 만화 읽기: ${readCount} / ${TOTAL_CUTS}컷 (${pct}%)`,
    `- 오타 몬스터 정화: ${clearedEps.length} / ${EPISODES.length}화${clearedEps.length ? ` (${clearedEps.map(e => e.label).join(", ")})` : ""}`,
    `- 암기 카드 완료: ${masteredFlash} / ${totalFlash}장 · 연속 학습: ${streakDays}일`,
    `- 남은 오답 복습: 객관식 ${choiceWrong}문항 / 받아쓰기 ${dictWrong}문항`
  ];
  if (weakEps.length) {
    lines.push(`- 다음 추천 단원: ${weakEps.join(", ")}`);
  } else {
    lines.push(`- 🎉 전 단원(11화) 오타 몬스터 정화 완료!`);
  }
  return lines.join("\n");
}

function copyLearningSummaryReport() {
  const report = buildLearningSummaryReport();
  copyTextToClipboard(report, "학습 결과 요약을 클립보드에 복사했어요! 알림장·과제방에 붙여 넣어 보세요 📋");
}

function syncReadingSettingControls() {
  applyTheme();
  applyUiFontSize();
  applyTtsRate();
  applyBrightness();
  applyBlueLight();
  applyWebtoonComfortUI();
  el.chkSpreadMode.checked = state.spreadMode;
  el.menuSpreadMode.classList.toggle("active-item", state.spreadMode);
  el.chkTapNav.checked = state.tapNav;
  el.chkWheelNav.checked = state.wheelNav;
  el.chkLoupeMode.checked = state.loupeActive;
  el.chkImmersiveMode.checked = state.immersive;
  if (el.chkFullscreenMode) el.chkFullscreenMode.checked = state.isFullscreen;
  el.menuImmersive.classList.toggle("active-item", state.immersive);
  el.chkSfxEnabled.checked = state.sfxEnabled;
  if (el.btnDrawPersist) {
    el.btnDrawPersist.classList.toggle("active", state.drawPersistPerCut);
    el.btnDrawPersist.setAttribute("aria-pressed", String(state.drawPersistPerCut));
  }
}

// --------------------------------------------------------------------------
// Screen Wake Lock (Keep classroom / autoplay / timer / fullscreen screen awake gracefully)
// --------------------------------------------------------------------------
let wakeLockSentinel = null;

function syncWakeLock() {
  if (!("wakeLock" in navigator) || !navigator.wakeLock) return;
  const shouldHold = !document.hidden && (state.presenter || state.autoplayActive || state.timerRunning || state.isFullscreen);
  if (shouldHold) {
    if (wakeLockSentinel) return;
    navigator.wakeLock.request("screen").then(sentinel => {
      wakeLockSentinel = sentinel;
      sentinel.addEventListener("release", () => {
        if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
      });
    }).catch(() => {});
  } else if (wakeLockSentinel) {
    const s = wakeLockSentinel;
    wakeLockSentinel = null;
    s.release().catch(() => {});
  }
}

function syncQuizBigFontUI() {
  if (!el.quizModal) return;
  el.quizModal.classList.toggle("quiz-big-mode", Boolean(state.quizBigFont));
  if (el.btnQuizBigFont) {
    el.btnQuizBigFont.classList.toggle("active", Boolean(state.quizBigFont));
    el.btnQuizBigFont.setAttribute("aria-pressed", String(Boolean(state.quizBigFont)));
  }
}

let wasSidebarOpenBeforePresenter = null;

function setPresenter(on) {
  const next = Boolean(on);
  if (next && !state.presenter && !isMobile()) {
    wasSidebarOpenBeforePresenter = !el.sidebar.classList.contains("collapsed");
    if (wasSidebarOpenBeforePresenter) setSidebarOpen(false);
  }
  state.presenter = next;
  state.quizBigFont = state.presenter;
  syncQuizBigFontUI();
  document.body.classList.toggle("presenter", state.presenter);
  el.btnPresenter.classList.toggle("active", state.presenter);
  el.btnPresenter.setAttribute("aria-pressed", String(state.presenter));
  el.menuPresenter.classList.toggle("active-item", state.presenter);
  if (!state.presenter && !isMobile() && wasSidebarOpenBeforePresenter === true) {
    setSidebarOpen(true);
    wasSidebarOpenBeforePresenter = null;
  } else if (!state.presenter) {
    wasSidebarOpenBeforePresenter = null;
  }
  syncWakeLock();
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
    if (isMobile() && !state.presenter && !state.immersive) {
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
let lastSpreadActive = false;
function handleResize() {
  const nowMobile = isMobile();
  if (nowMobile !== lastWasMobile) {
    lastWasMobile = nowMobile;
    if (nowMobile) {
      setSidebarOpen(false);
    } else {
      el.sidebarBackdrop.classList.remove("show");
    }
  } else if (!nowMobile) {
    el.sidebarBackdrop.classList.remove("show");
  }

  const nowSpread = isSpreadActive();
  if (nowSpread !== lastSpreadActive && state.mode === "slide") {
    lastSpreadActive = nowSpread;
    goToCut(state.currentNum, { skipHash: true, skipSave: true });
    return;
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

function updateQuizModeOptions() {
  const prevVal = el.quizModeSelect.value;
  const wrongList = state.quizType === "dictation"
    ? (state.wrongQuizzes.dictation || [])
    : (state.wrongQuizzes.choice || []);
  const wrongCount = wrongList.length;
  const dailyDone = state.studyStreak && state.studyStreak.dailyDoneDate === getLocalDateKey(0);
  el.quizModeSelect.innerHTML = [
    `<option value="daily">${dailyDone ? "✅ 오늘의 3문제 워밍업 (완료)" : "⚡ 오늘의 3문제 워밍업"}</option>`,
    ...EPISODES.map(ep => `<option value="ep-${ep.id}">${ep.label} · ${escapeHtml(ep.shortTopic)}</option>`),
    `<option value="all">🏆 전체 종합 테스트 (11문제)</option>`,
    `<option value="wrong">🎯 오답 집중 복습 (${wrongCount}문항)</option>`
  ].join("");
  if (prevVal && el.quizModeSelect.querySelector(`option[value="${prevVal}"]`)) {
    el.quizModeSelect.value = prevVal;
  }
}

function initStaticBindings() {
  el.totalCutsBadge.textContent = `${TOTAL_CUTS}컷`;
  el.totalCutsBottom.textContent = `/ ${TOTAL_CUTS}`;
  el.jumpInput.max = String(TOTAL_CUTS);
  el.scrubber.max = String(TOTAL_CUTS);
  el.gridModalTitle.textContent = `전체 ${TOTAL_CUTS}컷 한눈에 보기`;
  el.tabEpisodes.textContent = `에피소드 (${EPISODES.length})`;
  if (typeof DRIVE_ROOT_FOLDER_URL === "string") {
    el.driveRootLink.href = DRIVE_ROOT_FOLDER_URL;
  }

  populateEpSelect();

  el.tipEpSelect.innerHTML = EPISODES.map(ep =>
    `<option value="${ep.id}">${ep.label} · ${escapeHtml(ep.topic)}</option>`
  ).join("");

  updateQuizModeOptions();
}

function getSortedNotedCutNums() {
  return Object.keys(state.notes || {})
    .map(k => parseInt(k, 10))
    .filter(n => !Number.isNaN(n) && n >= 1 && n <= TOTAL_CUTS && String(state.notes[n] || "").trim().length > 0)
    .sort((a, b) => a - b);
}

function buildNotesExportText() {
  const nums = getSortedNotedCutNums();
  const todayStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
  const lines = [
    `[오타 몬스터 우리말 학습만화 · 내 컷 메모 모음 (${nums.length}개)]`,
    `작성일: ${todayStr}`,
    ""
  ];
  nums.forEach(num => {
    const cut = getCutByNum(num);
    const ep = getEpById(cut.ep);
    lines.push(`${pad3(num)}컷 (${ep.label} · ${ep.shortTopic} · ${cut.title})`);
    lines.push(`  - ${String(state.notes[num]).trim()}`);
  });
  return lines.join("\n");
}

function copyAllNotes() {
  const nums = getSortedNotedCutNums();
  if (!nums.length) { showToast("복사할 메모가 없어요"); return; }
  const text = buildNotesExportText();
  const msg = `컷 메모 ${nums.length}개를 클립보드에 복사했어요! 📋`;
  copyTextToClipboard(text, msg);
}

function exportNotesTxt() {
  const nums = getSortedNotedCutNums();
  if (!nums.length) { showToast("저장할 메모가 없어요"); return; }
  const text = buildNotesExportText();
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const a = document.createElement("a");
  a.href = url;
  a.download = `오타몬스터_내메모_${ymd}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`컷 메모 ${nums.length}개를 텍스트 파일(.txt)로 저장했어요! ⬇`);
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
  if (el.noteCount) el.noteCount.textContent = String(getSortedNotedCutNums().length);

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
    if (window.otaHooks && window.otaHooks.playSfx) window.otaHooks.playSfx("fanfare");
    showToast(`🎉 ${TOTAL_CUTS}컷 완독을 축하해요! 말끝 수호대 임명장이 열렸어요.`, {
      actionLabel: "임명장 보기",
      duration: 6000,
      onAction: () => openCertModal()
    });
  }
}

function renderSidebar() {
  if (el.noteCount) el.noteCount.textContent = String(getSortedNotedCutNums().length);
  const rawQ = state.searchQuery.trim();
  const q = rawQ.toLowerCase();
  el.searchClear.style.display = q ? "block" : "none";

  if (q) {
    const matches = CUTS.filter(c => cutMatchesQuery(c, q, state.notes));
    if (!matches.length) {
      el.sidebarList.innerHTML = `<div class="sidebar-empty">
        <div>"${escapeHtml(state.searchQuery)}" 검색 결과가 없어요.</div>
        <button class="icon-btn compact sidebar-empty-btn" id="btnSidebarClearSearch" type="button">↺ 검색어 지우기</button>
      </div>`;
      return;
    }
    const metaHtml = `<div class="sidebar-search-meta">
      <span>검색 결과 ${matches.length}건</span>
      <button class="sidebar-link-btn" id="btnSidebarClearSearch" type="button">지우기</button>
    </div>`;
    el.sidebarList.innerHTML = metaHtml + matches.map(c => {
      const ep = getEpById(c.ep);
      const active = c.num === state.currentNum ? "active" : "";
      const star = state.bookmarks.has(c.num) ? " ★" : "";
      const note = state.notes[c.num];
      const monsterRule = `${ep.monster} · ${ep.ruleBadge}`;
      const matchMeta = monsterRule.toLowerCase().includes(q)
        ? monsterRule
        : (ep.summary && ep.summary.toLowerCase().includes(q) ? ep.summary : "");
      return `<button class="search-result-item ${active}" type="button" data-cut="${c.num}">
        <span class="cut-pill">${pad3(c.num)}</span>
        <div class="cut-info">
          <div class="cut-info-title">${highlightMatch(c.title, rawQ)}${star}</div>
          <div class="cut-info-ep">${ep.label} · ${highlightMatch(ep.topic, rawQ)}</div>
          ${matchMeta ? `<div class="cut-info-match">💡 ${highlightMatch(matchMeta, rawQ)}</div>` : ""}
          ${note ? `<div class="cut-info-note">✎ ${highlightMatch(note, rawQ)}</div>` : ""}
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

  if (state.sideTab === "notes") {
    const notedNums = getSortedNotedCutNums();
    if (!notedNums.length) {
      el.sidebarList.innerHTML = `<div class="sidebar-empty">아직 작성한 컷 메모가 없어요.<br>슬라이드나 웹툰 카드의 <strong>✎ 메모</strong> 버튼으로<br>기억할 맞춤법을 적어 보세요!</div>`;
      return;
    }
    const toolbarHtml = `<div class="notes-toolbar-row">
      <button class="bm-review-btn" id="btnCopyAllNotes" type="button">📋 메모 전체 복사</button>
      <button class="bm-review-btn" id="btnExportNotesTxt" type="button">⬇ .txt 저장</button>
    </div>`;

    const itemsHtml = notedNums.map(num => {
      const c = getCutByNum(num);
      const ep = getEpById(c.ep);
      const active = c.num === state.currentNum ? "active" : "";
      const note = String(state.notes[c.num] || "").trim();
      return `<div class="bm-row ${active}">
        <button class="bm-main-btn" type="button" data-cut="${c.num}">
          <span class="cut-pill">${pad3(c.num)}</span>
          <div class="cut-info">
            <div class="cut-info-title">${escapeHtml(c.title)}</div>
            <div class="cut-info-ep">${ep.label} · ${escapeHtml(ep.shortTopic)}</div>
            <div class="cut-info-note">✎ ${escapeHtml(note)}</div>
          </div>
        </button>
        <button class="bm-remove-btn" type="button" data-note-remove="${c.num}" title="메모 삭제" aria-label="${pad3(c.num)}컷 메모 삭제">×</button>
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
  const rightCut = state.spreadRightCutNum ? getCutByNum(state.spreadRightCutNum) : null;
  const ep = getEpById(cut.ep);
  const isPeeked = state.peekCutNum === cut.num;
  const titleMasked = state.hideMode >= 1 && !isPeeked;
  const topicMasked = state.hideMode === 2 && !isPeeked;

  el.slideEpFull.textContent = topicMasked ? `${ep.label} · 주제 숨김` : `${ep.label} · ${ep.topic}`;
  el.slideEpShort.textContent = ep.label;
  el.slideEpTag.classList.toggle("masked", topicMasked);
  el.slideEpTag.title = topicMasked ? "클릭해서 주제 잠깐 보기" : `${ep.label} · ${ep.topic}`;

  el.slideTitleBtn.classList.toggle("is-masked", titleMasked);
  const cutPrefix = rightCut ? `${pad3(cut.num)}~${pad3(rightCut.num)}컷` : `${pad3(cut.num)}컷`;
  if (titleMasked) {
    el.slideTitle.textContent = `${cutPrefix} · 🔒 제목 숨김 (클릭해 확인)`;
    el.slideTitleBtn.title = "클릭해서 이 컷 제목 확인하기";
  } else {
    const titleBody = rightCut ? `${cut.title} / ${rightCut.title}` : cut.title;
    el.slideTitle.textContent = `${cutPrefix} · ${titleBody}`;
    el.slideTitleBtn.title = `${cutPrefix} · ${titleBody}`;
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
  updateFullscreenUI();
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
  const targetW = isSpreadActive() ? frameW : (el.comicImg.offsetWidth || frameW);
  const targetH = isSpreadActive() ? frameH : (el.comicImg.offsetHeight || frameH);
  const maxX = Math.max(0, (targetW * state.zoom - frameW) / 2 + 40);
  const maxY = Math.max(0, (targetH * state.zoom - frameH) / 2 + 40);
  state.panX = Math.max(-maxX, Math.min(maxX, state.panX));
  state.panY = Math.max(-maxY, Math.min(maxY, state.panY));
}

function setStageDragging(on) {
  el.spreadStage.classList.toggle("dragging", on);
  if (el.drawCanvas) el.drawCanvas.classList.toggle("dragging", on);
  if (el.maskLayer) el.maskLayer.classList.toggle("dragging", on);
}

function applyTransform() {
  const tf = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  el.spreadStage.style.transform = tf;
  if (el.drawCanvas) el.drawCanvas.style.transform = tf;
  if (el.maskLayer) el.maskLayer.style.transform = tf;
  const pct = Math.round(state.zoom * 100);
  el.zoomLabel.textContent = `${pct}%`;
  el.zoomFloatText.textContent = `${pct}%`;
  const isZoomed = state.zoom > 1.05;
  el.comicImg.classList.toggle("zoomed", isZoomed);
  el.comicImg2.classList.toggle("zoomed", isZoomed);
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
// Image Loading with Remembered Drive Host + Timeout Fallback (Dual Slot)
// --------------------------------------------------------------------------
function clearLoadTimer(slot = 1) {
  if (slot === 2) {
    if (state.loadTimer2) { clearTimeout(state.loadTimer2); state.loadTimer2 = null; }
    if (state.spinTimer2) { clearTimeout(state.spinTimer2); state.spinTimer2 = null; }
  } else {
    if (state.loadTimer) { clearTimeout(state.loadTimer); state.loadTimer = null; }
    if (state.spinTimer) { clearTimeout(state.spinTimer); state.spinTimer = null; }
  }
}

function loadSlideImageSlot(slot, cut, attempt = 0, bustCache = false) {
  const isSecond = slot === 2;
  const imgEl = isSecond ? el.comicImg2 : el.comicImg;
  const loadingEl = isSecond ? el.loadingState2 : el.loadingState;
  const loadingTxt = isSecond ? el.loadingText2 : el.loadingText;
  const errEl = isSecond ? el.errorState2 : el.errorState;

  const token = isSecond ? ++state.loadToken2 : ++state.loadToken;
  clearLoadTimer(slot);
  const candidates = getOrderedImageCandidates(cut.id, null, bustCache);
  const cand = candidates[attempt];

  errEl.classList.remove("show");
  loadingTxt.textContent = attempt === 0
    ? `${pad3(cut.num)}컷을 불러오는 중...`
    : `다른 경로로 다시 불러오는 중 (${attempt + 1}/${candidates.length})...`;

  const hasVisibleCurrent = Boolean(imgEl.src && !imgEl.classList.contains("hidden") && attempt === 0 && !bustCache);
  if (hasVisibleCurrent) {
    // Flicker-free grace window: keep current cut visible for 120ms so cached/preloaded cuts swap seamlessly
    const sTimer = setTimeout(() => {
      const curToken = isSecond ? state.loadToken2 : state.loadToken;
      if (token !== curToken) return;
      loadingEl.classList.remove("hidden");
    }, 120);
    if (isSecond) state.spinTimer2 = sTimer;
    else state.spinTimer = sTimer;
  } else {
    loadingEl.classList.remove("hidden");
    imgEl.classList.add("hidden");
  }

  const handleFailure = () => {
    const curToken = isSecond ? state.loadToken2 : state.loadToken;
    if (token !== curToken) return;
    clearLoadTimer(slot);
    if (attempt + 1 < candidates.length) {
      loadSlideImageSlot(slot, cut, attempt + 1, bustCache);
    } else {
      loadingEl.classList.add("hidden");
      imgEl.classList.add("hidden");
      errEl.classList.add("show");
    }
  };

  const loader = new Image();
  loader.onload = () => {
    const curToken = isSecond ? state.loadToken2 : state.loadToken;
    if (token !== curToken) return;
    clearLoadTimer(slot);
    const finalizeSwap = () => {
      const latestToken = isSecond ? state.loadToken2 : state.loadToken;
      if (token !== latestToken) return;
      imgEl.src = cand.url;
      imgEl.alt = `${pad3(cut.num)}컷 ${cut.title}`;
      loadingEl.classList.add("hidden");
      errEl.classList.remove("show");
      imgEl.classList.remove("hidden");
      imgEl.classList.remove("fade-in");
      void imgEl.offsetWidth;
      imgEl.classList.add("fade-in");
      clampPan();
      applyTransform();
      preloadAdjacent(cut.num);
    };
    if (typeof loader.decode === "function") {
      loader.decode().then(finalizeSwap).catch(finalizeSwap);
    } else {
      finalizeSwap();
    }
  };

  loader.onerror = handleFailure;

  const tId = setTimeout(handleFailure, IMAGE_TIMEOUT_MS);
  if (isSecond) state.loadTimer2 = tId;
  else state.loadTimer = tId;

  loader.src = cand.url;
}

function loadSlideImage(cut, attempt = 0, bustCache = false) {
  loadSlideImageSlot(1, cut, attempt, bustCache);
}

const preloadCache = new Set();
function preloadAdjacent(num) {
  [num + 1, num + 2, num + 3, num - 1].forEach(n => {
    if (n < 1 || n > TOTAL_CUTS) return;
    const key = String(n);
    if (preloadCache.has(key)) return;
    preloadCache.add(key);
    const img = new Image();
    img.src = getOrderedImageCandidates(getCutByNum(n).id, null, false)[0].url;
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
    if (!Number.isNaN(n)) res.cut = Math.max(1, Math.min(TOTAL_CUTS, n));
  } else if (params.has("ep")) {
    const epId = parseInt(params.get("ep"), 10);
    const ep = EP_MAP.get(epId);
    if (ep) {
      res.ep = ep.id;
      res.cut = ep.start;
    }
  }
  if (params.get("mode") === "webtoon" || params.get("mode") === "slide") {
    res.mode = params.get("mode");
  }
  const act = params.get("action");
  if (["quiz", "daily", "bestiary", "flashcards", "sheet"].includes(act)) {
    res.action = act;
  }
  if (params.get("scope") === "all") {
    res.scope = "all";
  }
  const qt = params.get("type");
  if (qt === "dictation" || qt === "choice") {
    res.quizType = qt;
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

function copyTextToClipboard(text, msg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(msg)).catch(() => fallbackCopy(text, msg));
  } else {
    fallbackCopy(text, msg);
  }
}

function copyUrlWithHash(hashStr, msg) {
  const base = window.location.href.split("#")[0];
  const normalizedHash = hashStr.startsWith("#") ? hashStr : `#${hashStr}`;
  const url = `${base}${normalizedHash}`;
  copyTextToClipboard(url, msg);
}

function copyCurrentCutLink() {
  syncHash(true);
  const cut = getCutByNum(state.currentNum);
  copyUrlWithHash(`#cut=${state.currentNum}&mode=${state.mode}`, `${pad3(cut.num)}컷 링크를 복사했어요!`);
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

  const stride = isSpreadActive() ? 2 : 1;
  let nextNum = state.currentNum + delta * stride;
  if (delta < 0 && state.currentNum > 1 && nextNum < 1) {
    nextNum = 1;
  }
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
    const rightmost = state.spreadRightCutNum || state.currentNum;
    el.arrowPrev.disabled = state.currentNum <= 1;
    el.btnPrev.disabled = state.currentNum <= 1;
    el.arrowNext.disabled = rightmost >= TOTAL_CUTS;
    el.btnNext.disabled = rightmost >= TOTAL_CUTS;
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
  const visibleEnd = state.spreadRightCutNum || cut.num;
  const isEnd = (cut.num === ep.end || visibleEnd === ep.end) && state.mode === "slide" && !state.drawActive;
  el.epEndChip.classList.toggle("show", isEnd);
  if (isEnd) {
    const isFinal = visibleEnd === TOTAL_CUTS;
    el.epEndChipLabel.textContent = isFinal
      ? `🎉 ${TOTAL_CUTS}컷 완결!`
      : `${ep.label} 마지막 컷!`;
    el.btnEndChipQuiz.textContent = isFinal ? "종합 퀴즈" : "정화 퀴즈";
  }
}

function goToCut(num, opts = {}) {
  const prevCutNum = state.currentNum;
  const prevSpread = Boolean(state.spreadRightCutNum);
  const prevKey = getAnnotationKey(prevCutNum, prevSpread);
  const rawClamped = Math.max(1, Math.min(TOTAL_CUTS, parseInt(num, 10) || 1));
  if (state.homeOpen && !opts.keepHome && window.otaHooks && window.otaHooks.setHomeOpen) {
    window.otaHooks.setHomeOpen(false, { silent: true });
  }
  const spreadOn = isSpreadActive();
  lastSpreadActive = spreadOn;
  const pair = spreadOn ? getSpreadPair(rawClamped) : { left: rawClamped, right: null };
  const clamped = pair.left;
  const nextKey = getAnnotationKey(clamped, Boolean(pair.right));
  const changed = clamped !== state.currentNum || pair.right !== state.spreadRightCutNum;

  state.currentNum = clamped;
  state.spreadRightCutNum = pair.right;
  state.peekCutNum = null;

  if (!opts.skipReadMark && state.mode === "slide") {
    state.readSet.add(clamped);
    if (pair.right) state.readSet.add(pair.right);
    touchStudyStreak();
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
  const rightCut = pair.right ? getCutByNum(pair.right) : null;
  const ep = getEpById(cut.ep);

  el.epSelect.value = String(ep.id);
  updateMaskingUI();
  updateImmersiveHud();
  if (el.srCutStatus) {
    const titlePart = state.hideMode >= 1 ? "제목 숨김" : cut.title;
    const rangePart = rightCut ? `${pad3(cut.num)}~${pad3(rightCut.num)}컷` : `${pad3(cut.num)}컷`;
    el.srCutStatus.textContent = `${ep.label} ${rangePart}, ${titlePart}`;
  }

  const driveUrl = getDriveViewUrl(cut.id);
  el.btnOpenOriginal.href = driveUrl;
  el.btnFallbackDrive.href = driveUrl;

  el.jumpInput.value = String(clamped);
  el.scrubber.value = String(clamped);

  updateReviewBannerUI();
  updateNavButtonStates();
  updateBookmarkBtn();
  updateSpreadPaneButtons();
  updateNoteUI();
  updateProgressUI();
  renderSidebar();
  updateEpEndChip();

  if (!opts.skipHash) syncHash(false);

  if (prevKey !== nextKey || !state.drawStrokes.length) {
    if (state.drawPersistPerCut) {
      if (prevKey !== nextKey) {
        if (state.drawStrokes.length) {
          state.drawByCut[prevKey] = state.drawStrokes.slice();
        } else {
          delete state.drawByCut[prevKey];
        }
      }
      state.drawStrokes = state.drawByCut[nextKey] ? state.drawByCut[nextKey].slice() : [];
    } else if (changed) {
      state.drawStrokes = [];
    }
    if (typeof updateDrawRedoBtn === "function") updateDrawRedoBtn();
    requestAnimationFrame(() => resizeDrawCanvas(true));
  }

  if (state.mode === "slide") {
    resetZoom();
    el.imgFrame.classList.toggle("spread-mode", Boolean(rightCut));
    el.spreadBadge1.textContent = `${pad3(cut.num)}컷`;
    loadSlideImageSlot(1, cut, 0, false);

    if (rightCut) {
      el.spreadBadge2.textContent = `${pad3(rightCut.num)}컷`;
      el.btnFallbackDrive2.href = getDriveViewUrl(rightCut.id);
      loadSlideImageSlot(2, rightCut, 0, false);
    } else {
      clearLoadTimer(2);
      state.loadToken2++;
      el.loadingState2.classList.add("hidden");
      el.errorState2.classList.remove("show");
      el.comicImg2.classList.add("hidden");
    }
  } else {
    el.imgFrame.classList.remove("spread-mode");
    renderWebtoonEpisode(ep.id, clamped);
  }

  if (window.otaHooks && window.otaHooks.onCutChanged) {
    window.otaHooks.onCutChanged(clamped, changed);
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
  updateSpreadPaneButtons();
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
// Webtoon Scroll Mode (Seamless, Width, Continuous Auto-Append & Observer Sync)
// --------------------------------------------------------------------------
let currentWtEpId = null;
let loadedWtEps = new Set();
let maxLoadedWtEpId = null;
let wtObserver = null;
let wtAutoObserver = null;
let wtVisibleRatios = new Map();
let wtTargetCutForScroll = null;
let wtUserScrolled = false;

function disconnectWtObserver() {
  if (wtObserver) {
    wtObserver.disconnect();
    wtObserver = null;
  }
  if (wtAutoObserver) {
    wtAutoObserver.disconnect();
    wtAutoObserver = null;
  }
  wtVisibleRatios.clear();
}

function loadWebtoonCardImage(img, attempt = 0, bustCache = false) {
  const fileId = img.dataset.fileId;
  const wrap = img.closest(".wt-img-wrap");
  const loadingEl = wrap ? wrap.querySelector(".wt-loading") : null;
  const fallbackEl = wrap ? wrap.querySelector(".wt-fallback") : null;
  const candidates = getOrderedImageCandidates(fileId, null, bustCache);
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
    if (loadingEl) loadingEl.classList.add("hidden");
    if (wrap) wrap.classList.add("loaded");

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
  el.webtoonView.querySelectorAll("[data-wt-ep-heading]").forEach(h2 => {
    const ep = getEpById(parseInt(h2.dataset.wtEpHeading, 10));
    h2.textContent = hideTopic ? `${ep.label} · 주제 숨김` : `${ep.label} · ${ep.topic}`;
  });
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
        const activeCut = getCutByNum(bestNum);
        currentWtEpId = activeCut.ep;
        el.epSelect.value = String(activeCut.ep);
        el.jumpInput.value = String(bestNum);
        el.scrubber.value = String(bestNum);
        updateBookmarkBtn();
        updateMaskingUI();
        updateImmersiveHud();
        updateNoteUI();
        el.webtoonView.querySelectorAll(".wt-card.is-current").forEach(c => c.classList.remove("is-current"));
        const activeCard = document.getElementById(`wt-cut-${bestNum}`);
        if (activeCard) activeCard.classList.add("is-current");
        saveState();
        syncHash(false);
        renderSidebar();
        if (window.otaHooks && window.otaHooks.onCutChanged) {
          window.otaHooks.onCutChanged(bestNum, true);
        }
      }
    }

    if (readAdded) {
      touchStudyStreak();
      saveState();
      updateProgressUI();
      renderSidebar();
    }
  }, {
    root: el.webtoonView,
    threshold: [0.15, 0.35, 0.65]
  });

  el.webtoonView.querySelectorAll(".wt-card").forEach(card => wtObserver.observe(card));
  attachWebtoonAutoSentinel();
}

function attachWebtoonAutoSentinel() {
  if (wtAutoObserver) {
    wtAutoObserver.disconnect();
    wtAutoObserver = null;
  }
  const existing = el.webtoonView.querySelector(".wt-next-sentinel");
  if (existing) existing.remove();

  if (!state.wtAutoAppend || !maxLoadedWtEpId || maxLoadedWtEpId >= EPISODES.length) return;
  if (typeof IntersectionObserver === "undefined") return;

  const nextEp = getEpById(maxLoadedWtEpId + 1);
  const sentinel = document.createElement("div");
  sentinel.className = "wt-next-sentinel";
  sentinel.id = "wtNextSentinel";
  sentinel.textContent = `↓ 아래로 계속 스크롤하면 ${nextEp.label}(${nextEp.shortTopic})가 자동으로 이어져요`;
  el.webtoonView.appendChild(sentinel);

  wtAutoObserver = new IntersectionObserver(entries => {
    if (entries.some(en => en.isIntersecting)) {
      appendNextWebtoonEpisode();
    }
  }, {
    root: el.webtoonView,
    rootMargin: "260px"
  });
  wtAutoObserver.observe(sentinel);
}

function buildWebtoonEpisodeBlockHtml(ep, isAppended, scrollToCutNum = null) {
  const epCuts = CUTS.filter(c => c.ep === ep.id);
  const prevEp = ep.id > 1 ? getEpById(ep.id - 1) : null;
  const nextEp = ep.id < EPISODES.length ? getEpById(ep.id + 1) : null;
  const topicText = state.hideMode === 2 ? "주제 숨김" : ep.topic;

  const headerHtml = isAppended
    ? `<div class="wt-ep-divider" id="wt-ep-start-${ep.id}">
        <div>
          <h2 data-wt-ep-heading="${ep.id}">${ep.label} · ${escapeHtml(topicText)}</h2>
          <p>자동 이어보기 · ${ep.start}~${ep.end}컷 (${epCuts.length}컷)</p>
        </div>
        <div class="wt-header-actions">
          <button class="icon-btn compact" type="button" data-wt-tip="${ep.id}">💡 핵심 비법</button>
          <button class="icon-btn compact" type="button" data-wt-quiz="${ep.id}">✔ 정화 퀴즈</button>
        </div>
      </div>`
    : `<div class="wt-header" id="wt-ep-start-${ep.id}">
        <div>
          <h2 data-wt-ep-heading="${ep.id}">${ep.label} · ${escapeHtml(topicText)}</h2>
          <p>${ep.start}~${ep.end}컷 (${epCuts.length}컷 세로 웹툰 보기)</p>
        </div>
        <div class="wt-header-actions">
          <button class="icon-btn compact" type="button" data-wt-tip="${ep.id}">💡 핵심 비법</button>
          <button class="icon-btn compact" type="button" data-wt-quiz="${ep.id}">✔ 정화 퀴즈</button>
          ${prevEp ? `<button class="icon-btn compact" type="button" data-wt-ep="${prevEp.id}">← ${prevEp.label}</button>` : ""}
          ${nextEp ? `<button class="icon-btn compact active" type="button" data-wt-ep="${nextEp.id}">${nextEp.label} →</button>` : ""}
        </div>
      </div>
      <div class="wt-comfort-bar" aria-label="웹툰 읽기 편의 설정">
        <div class="wt-comfort-group">
          <span class="wt-comfort-label">폭</span>
          <button class="pill-btn ${state.wtWidth === "narrow" ? "active" : ""}" data-wt-quick-width="narrow" type="button">좁게</button>
          <button class="pill-btn ${state.wtWidth === "normal" ? "active" : ""}" data-wt-quick-width="normal" type="button">보통</button>
          <button class="pill-btn ${state.wtWidth === "wide" ? "active" : ""}" data-wt-quick-width="wide" type="button">넓게</button>
          <button class="pill-btn ${state.wtWidth === "full" ? "active" : ""}" data-wt-quick-width="full" type="button">최대</button>
        </div>
        <div class="wt-comfort-group">
          <button class="pill-btn ${state.wtSeamless ? "active" : ""}" id="btnWtQuickSeamless" type="button">✨ 심리스 보기</button>
          <button class="pill-btn ${state.wtAutoAppend ? "active" : ""}" id="btnWtQuickAuto" type="button">∞ 다음 화 자동</button>
          <button class="pill-btn" id="btnWtQuickImmersive" type="button">몰입(I)</button>
        </div>
      </div>`;

  const cardsHtml = epCuts.map(c => {
    const bmOn = state.bookmarks.has(c.num);
    const note = state.notes[c.num] || "";
    const driveUrl = getDriveViewUrl(c.id);
    const isCurrent = c.num === (scrollToCutNum || state.currentNum);
    const eager = !isAppended && (scrollToCutNum ? c.num <= scrollToCutNum + 1 : c.num <= ep.start + 2);
    const hideT = state.hideMode >= 1;
    return `<article class="wt-card ${isCurrent ? "is-current" : ""}" id="wt-cut-${c.num}" data-cut-num="${c.num}">
      <div class="wt-card-bar">
        <div class="wt-card-left">
          <span class="cut-pill">${pad3(c.num)}</span>
          <span class="wt-card-title ${hideT ? "masked" : ""}" data-title-cut="${c.num}" data-revealed="0">${hideT ? "🔒 제목 숨김 (클릭해 확인)" : escapeHtml(c.title)}</span>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0;">
          <button class="icon-btn compact" type="button" data-wt-link="${c.num}" title="${pad3(c.num)}컷 링크 복사" aria-label="${pad3(c.num)}컷 링크 복사">🔗</button>
          <button class="icon-btn compact ${note ? "active" : ""}" type="button" data-wt-note="${c.num}" aria-label="${pad3(c.num)}컷 메모">✎ 메모</button>
          <button class="icon-btn compact ${bmOn ? "accent-active" : ""}" type="button" data-wt-bm="${c.num}">${bmOn ? "★ 저장됨" : "☆ 즐겨찾기"}</button>
          <a class="icon-btn compact" href="${driveUrl}" target="_blank" rel="noopener noreferrer">원본 ↗</a>
        </div>
      </div>
      <div class="wt-note-row ${note ? "show" : ""}" id="wt-note-row-${c.num}">
        <span style="font-size:12px;font-weight:800;color:var(--primary);white-space:nowrap;">✎ 메모</span>
        <input type="text" class="wt-note-input" data-wt-note-input="${c.num}" maxlength="140" value="${escapeHtml(note)}" placeholder="이 컷에 대한 한 줄 메모 (자동 저장)">
        <button class="icon-btn compact" type="button" data-wt-note-clear="${c.num}">지우기</button>
      </div>
      <div class="wt-img-wrap" data-wt-tap-immersive="1">
        <span class="wt-seamless-badge">${pad3(c.num)}컷</span>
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
  }).join("");

  const footerHtml = `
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
    <div class="wt-nav-footer" data-wt-ep-footer="${ep.id}">
      ${!isAppended && prevEp ? `<button class="nav-btn-mobile secondary" type="button" data-wt-ep="${prevEp.id}">← 이전화 (${prevEp.label})</button>` : `<span></span>`}
      ${nextEp
        ? `<button class="nav-btn-mobile" type="button" data-wt-ep="${nextEp.id}">다음화 (${nextEp.label}) →</button>`
        : `<button class="nav-btn-mobile mint" type="button" id="wtCertBtn">🏆 말끝 수호대 임명장 받기</button>`}
    </div>
  `;

  return headerHtml + cardsHtml + footerHtml;
}

function appendNextWebtoonEpisode() {
  if (!maxLoadedWtEpId || maxLoadedWtEpId >= EPISODES.length) return;
  const nextEpId = maxLoadedWtEpId + 1;
  if (loadedWtEps.has(nextEpId)) return;

  const sentinel = el.webtoonView.querySelector(".wt-next-sentinel");
  if (sentinel) sentinel.remove();

  // Hide redundant next-episode button on the previous episode footer once appended
  const prevFooter = el.webtoonView.querySelector(`[data-wt-ep-footer="${maxLoadedWtEpId}"]`);
  if (prevFooter) prevFooter.style.display = "none";

  const nextEp = getEpById(nextEpId);
  loadedWtEps.add(nextEpId);
  maxLoadedWtEpId = nextEpId;

  const wrapper = document.createElement("div");
  wrapper.style.display = "contents";
  wrapper.innerHTML = buildWebtoonEpisodeBlockHtml(nextEp, true, null);
  const newImgs = Array.from(wrapper.querySelectorAll("img[data-file-id]"));
  const newCards = Array.from(wrapper.querySelectorAll(".wt-card"));
  el.webtoonView.appendChild(wrapper);

  newImgs.forEach(img => loadWebtoonCardImage(img, 0, false));
  if (wtObserver) newCards.forEach(card => wtObserver.observe(card));
  attachWebtoonAutoSentinel();
}

function invalidateWebtoonView() {
  disconnectWtObserver();
  loadedWtEps.clear();
  currentWtEpId = null;
  maxLoadedWtEpId = null;
}

function renderWebtoonEpisode(epId, scrollToCutNum = null) {
  const ep = getEpById(epId);
  const alreadyLoaded = loadedWtEps.has(ep.id);

  if (!alreadyLoaded) {
    loadedWtEps = new Set([ep.id]);
    currentWtEpId = ep.id;
    maxLoadedWtEpId = ep.id;

    el.webtoonView.innerHTML = buildWebtoonEpisodeBlockHtml(ep, false, scrollToCutNum);
    applyWebtoonComfortUI();

    el.webtoonView.querySelectorAll("img[data-file-id]").forEach(img => {
      loadWebtoonCardImage(img, 0, false);
    });

    setupWebtoonObserver();
  }

  if (alreadyLoaded && scrollToCutNum) {
    el.webtoonView.querySelectorAll(".wt-card.is-current").forEach(c => c.classList.remove("is-current"));
    const activeCard = document.getElementById(`wt-cut-${scrollToCutNum}`);
    if (activeCard) activeCard.classList.add("is-current");
  }

  wtUserScrolled = false;
  if (scrollToCutNum && (alreadyLoaded || scrollToCutNum !== ep.start)) {
    wtTargetCutForScroll = scrollToCutNum;
    const target = document.getElementById(`wt-cut-${scrollToCutNum}`);
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: alreadyLoaded ? "smooth" : "auto", block: "start" });
      });
    }
  } else {
    wtTargetCutForScroll = null;
    el.webtoonView.scrollTop = 0;
  }
}

function setMode(mode, opts = {}) {
  if (state.homeOpen && window.otaHooks && window.otaHooks.setHomeOpen) {
    window.otaHooks.setHomeOpen(false, { silent: true });
  }
  if (mode === state.mode && !opts.force) return;
  if (mode === "webtoon") {
    stopAutoplay();
    if (state.drawActive) setDrawMode(false);
    if (state.loupeActive && window.otaHooks && window.otaHooks.setLoupeMode) {
      window.otaHooks.setLoupeMode(false, true);
    }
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
    loadedWtEps.clear();
    if (!opts.skipGoTo) goToCut(state.currentNum);
  } else {
    const cut = getCutByNum(state.currentNum);
    currentWtEpId = null;
    loadedWtEps.clear();
    renderWebtoonEpisode(cut.ep, cut.num);
    syncHash(false);
  }

  if (window.otaHooks && window.otaHooks.onModeChanged) {
    window.otaHooks.onModeChanged(mode);
  }
  if (typeof updateFullscreenUI === "function") updateFullscreenUI();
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

function hasActiveGridFilters() {
  return Boolean(
    state.gridSearch.trim()
    || state.gridEpFilter !== "all"
    || state.gridStatusFilter !== "all"
    || state.gridSort !== "num-asc"
  );
}

function resetGridFilters() {
  state.gridSearch = "";
  state.gridEpFilter = "all";
  state.gridStatusFilter = "all";
  state.gridSort = "num-asc";
  if (el.gridSearchInput) el.gridSearchInput.value = "";
  if (el.gridSortSelect) el.gridSortSelect.value = "num-asc";
  if (el.gridStatusFilters) {
    el.gridStatusFilters.querySelectorAll(".pill-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.status === "all");
    });
  }
  renderGridEpFilterPills();
  renderGridModalBody();
}

function renderGridCardHtml(c, rawQ) {
  const active = c.num === state.currentNum ? "active" : "";
  const bm = state.bookmarks.has(c.num) ? `<span class="grid-card-bm" title="즐겨찾기">★</span>` : "";
  const memo = state.notes[c.num] ? `<span class="grid-card-memo" title="메모 있음">✎</span>` : "";
  const isRead = state.readSet.has(c.num);
  const thumbCands = state.gridShowThumbs ? getOrderedImageCandidates(c.id, 320, false) : null;
  const thumbHtml = thumbCands
    ? `<div class="grid-thumb-box"><img src="${thumbCands[0].url}" alt="${pad3(c.num)}컷" loading="lazy" onerror="this.onerror=function(){this.style.display='none'};this.src='${thumbCands[1] ? thumbCands[1].url : ""}'"></div>`
    : "";
  return `<button class="grid-card ${active}" type="button" data-grid-cut="${c.num}">
    ${thumbHtml}
    <div class="grid-card-top">
      <span class="grid-card-num">${pad3(c.num)}컷</span>
      <span class="grid-card-icons">${memo}${bm}</span>
    </div>
    <div class="grid-card-title">${highlightMatch(c.title, rawQ)}</div>
    <div class="grid-card-foot">
      <span class="${isRead ? "grid-card-read" : "grid-card-unread"}">${isRead ? "✓ 읽음" : "안 읽음"}</span>
    </div>
  </button>`;
}

function renderGridModalBody() {
  const rawQ = state.gridSearch.trim();
  const matchedCuts = filterAndSortCuts(CUTS, {
    query: rawQ,
    epFilter: state.gridEpFilter,
    statusFilter: state.gridStatusFilter,
    sort: state.gridSort
  });

  if (el.gridResultCount) {
    el.gridResultCount.textContent = `표시 중 ${matchedCuts.length} / ${TOTAL_CUTS}컷`;
  }
  if (el.btnGridResetFilters) {
    el.btnGridResetFilters.style.display = hasActiveGridFilters() ? "inline-flex" : "none";
  }

  if (!matchedCuts.length) {
    el.gridBody.innerHTML = `<div class="sidebar-empty">
      <div>조건에 맞는 컷이 없어요. 필터나 검색어를 바꿔 보세요!</div>
      <button class="icon-btn compact active sidebar-empty-btn" id="btnGridEmptyReset" type="button">↺ 필터 · 검색 조건 초기화</button>
    </div>`;
    return;
  }

  if (state.gridSort === "unread-first") {
    const unreadCnt = matchedCuts.filter(c => !state.readSet.has(c.num)).length;
    el.gridBody.innerHTML = `<section class="grid-ep-section">
      <div class="grid-ep-heading">
        <h4>안 읽은 컷 우선 보기</h4>
        <span class="grid-ep-stats">안 읽음 ${unreadCnt}컷 · 총 ${matchedCuts.length}컷</span>
      </div>
      <div class="grid-cards">${matchedCuts.map(c => renderGridCardHtml(c, rawQ)).join("")}</div>
    </section>`;
    return;
  }

  const cutsByEp = new Map();
  matchedCuts.forEach(c => {
    if (!cutsByEp.has(c.ep)) cutsByEp.set(c.ep, []);
    cutsByEp.get(c.ep).push(c);
  });

  const targetEps = (state.gridEpFilter === "all"
    ? (state.gridSort === "num-desc" ? [...EPISODES].reverse() : EPISODES)
    : EPISODES.filter(ep => String(ep.id) === String(state.gridEpFilter)));

  const sectionsHtml = targetEps.map(ep => {
    const epCuts = cutsByEp.get(ep.id);
    if (!epCuts || !epCuts.length) return "";

    const totalInEp = ep.end - ep.start + 1;
    let readInEp = 0;
    for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
    const qRec = state.quizPassed[ep.id];
    const quizClear = qRec && qRec.best >= qRec.total;

    return `<section class="grid-ep-section">
      <div class="grid-ep-heading">
        <h4>${ep.label} · ${highlightMatch(ep.topic, rawQ)} ${quizClear ? `<span class="ep-quiz-badge">★ 정화 완료</span>` : ""}</h4>
        <span class="grid-ep-stats">${readInEp}/${totalInEp} 읽음</span>
      </div>
      <div class="grid-cards">${epCuts.map(c => renderGridCardHtml(c, rawQ)).join("")}</div>
    </section>`;
  }).filter(Boolean).join("");

  el.gridBody.innerHTML = sectionsHtml;
}

function openGridModal() {
  if (el.gridSortSelect) el.gridSortSelect.value = state.gridSort;
  renderGridEpFilterPills();
  renderGridModalBody();
  openModal(el.gridModal);
  requestAnimationFrame(() => {
    const activeCard = el.gridBody.querySelector(".grid-card.active");
    if (activeCard) activeCard.scrollIntoView({ behavior: "auto", block: "center" });
  });
}

// --------------------------------------------------------------------------
// Study Tip Modal (Episode Spelling Rules & Examples + Korean TTS)
// --------------------------------------------------------------------------
function renderStudyTip(epId) {
  const ep = getEpById(epId);
  el.tipEpSelect.value = String(ep.id);
  const tipCutObj = getCutByNum(ep.tipCut);
  if (window.otaHooks && window.otaHooks.stopSpeech) window.otaHooks.stopSpeech();

  el.tipBody.innerHTML = `
    <div class="tip-rule-banner">
      <div class="tip-rule-kicker">${ep.label} · ${escapeHtml(ep.monster)} 격파 비법</div>
      <div class="tip-rule-main">${escapeHtml(ep.ruleBadge)}</div>
    </div>
    <p class="tip-summary">${escapeHtml(ep.summary)}</p>
    <div class="tip-compare-grid">
      ${ep.comparisons.map((item, idx) => `
        <div class="tip-compare-card">
          <div class="tip-ex-row">
            <div class="tip-word-title">${escapeHtml(item.word)}</div>
            <button class="tts-btn" type="button" data-tip-tts="${idx}" title="바른 예문 음성으로 듣기">🔊 듣기</button>
          </div>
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
      <button class="nav-btn-mobile secondary" type="button" id="btnTipOpenSheet">
        📄 ${ep.label} 1장 학습지
      </button>
      <button class="nav-btn-mobile mint" type="button" id="btnTipStartQuiz">
        ⚡ ${ep.label} 오타 몬스터 정화 퀴즈
      </button>
    </div>
  `;

  el.tipBody.querySelectorAll("[data-tip-tts]").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = ep.comparisons[parseInt(btn.dataset.tipTts, 10)];
      if (item && window.otaHooks && window.otaHooks.speakKorean) {
        const cleanGood = item.good.replace(/\([^)]*\)/g, "").trim();
        window.otaHooks.speakKorean(cleanGood, null, btn);
      }
    });
  });

  document.getElementById("btnTipJumpCut").addEventListener("click", () => {
    closeModal(el.tipModal);
    goToCut(ep.tipCut);
  });
  document.getElementById("btnTipOpenSheet").addEventListener("click", () => {
    if (window.otaHooks && window.otaHooks.openStudySheet) {
      window.otaHooks.openStudySheet(`ep-${ep.id}`);
    }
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
// Purification Quiz Modal (Per Episode, Comprehensive & Wrong-Answer Focus Queue)
// --------------------------------------------------------------------------
function recordQuizWrongState(type, wrongId, isCorrect) {
  const streakChanged = touchStudyStreak();
  if (!wrongId) {
    if (streakChanged) saveState({ preserveLastCut: state.resumePending });
    return;
  }
  if (!state.wrongQuizzes || typeof state.wrongQuizzes !== "object") {
    state.wrongQuizzes = { choice: [], dictation: [] };
  }
  const arr = type === "dictation" ? state.wrongQuizzes.dictation : state.wrongQuizzes.choice;
  const idx = arr.indexOf(wrongId);
  let changed = false;
  if (isCorrect && idx !== -1) {
    arr.splice(idx, 1);
    changed = true;
  } else if (!isCorrect && idx === -1) {
    arr.push(wrongId);
    changed = true;
  }
  if (changed || streakChanged) {
    saveState({ preserveLastCut: state.resumePending });
    if (changed) updateQuizModeOptions();
  }
}

function shuffleQuizQuestion(q) {
  if (!q || !Array.isArray(q.choices) || q.choices.length < 2) return q;
  const order = q.choices.map((text, idx) => ({ text, isAnswer: idx === q.answer }));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const newAnswer = order.findIndex(item => item.isAnswer);
  return {
    ...q,
    choices: order.map(item => item.text),
    answer: newAnswer >= 0 ? newAnswer : 0
  };
}

function startQuizSession(modeKey) {
  updateQuizModeOptions();
  el.quizModeSelect.value = modeKey;
  if (window.otaHooks && window.otaHooks.stopSpeech) window.otaHooks.stopSpeech();
  if (state.quizType === "dictation" && window.otaHooks && window.otaHooks.startDictationSession) {
    window.otaHooks.startDictationSession(modeKey);
    return;
  }

  let questions = [];
  let title = "";
  let recordKey = modeKey;

  if (modeKey === "daily") {
    const todayKey = getLocalDateKey(0);
    title = "⚡ 오늘의 3문제 워밍업";
    recordKey = "daily";
    const seeded = getDailySeededIndices(todayKey, EPISODES.length, 3);
    questions = seeded.indices.map(epIdx => {
      const ep = EPISODES[epIdx];
      const pickIdx = (seeded.seed + ep.id) % Math.max(1, ep.quizzes.length);
      const pick = ep.quizzes[pickIdx] || ep.quizzes[0];
      return { ...pick, epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id, wrongId: `${ep.id}:${pickIdx}` };
    });
  } else if (modeKey === "wrong") {
    title = "🎯 객관식 오답 집중 복습";
    recordKey = "wrong";
    questions = (state.wrongQuizzes.choice || []).map(wid => {
      const [epStr, idxStr] = wid.split(":");
      const ep = EP_MAP.get(parseInt(epStr, 10));
      const qIdx = parseInt(idxStr, 10);
      if (!ep || !ep.quizzes[qIdx]) return null;
      return { ...ep.quizzes[qIdx], epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id, wrongId: wid };
    }).filter(Boolean);
  } else if (modeKey === "all") {
    title = "🏆 전체 11화 종합 정화 테스트";
    questions = EPISODES.map(ep => {
      const pickIdx = Math.floor(Math.random() * ep.quizzes.length);
      const pick = ep.quizzes[pickIdx];
      return { ...pick, epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id, wrongId: `${ep.id}:${pickIdx}` };
    });
  } else {
    const epId = parseInt(modeKey.replace("ep-", ""), 10) || 1;
    const ep = getEpById(epId);
    recordKey = ep.id;
    title = `${ep.label} · ${ep.monster} 정화 퀴즈`;
    questions = ep.quizzes.map((q, idx) => ({ ...q, epLabel: `${ep.label} · ${ep.topic}`, epId: ep.id, wrongId: `${ep.id}:${idx}` }));
  }

  questions = questions.map(shuffleQuizQuestion);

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
  const tabsHtml = (window.otaHooks && window.otaHooks.getQuizTypeTabsHtml)
    ? window.otaHooks.getQuizTypeTabsHtml()
    : "";

  if (s.modeKey === "wrong" && s.questions.length === 0) {
    el.quizBody.innerHTML = `${tabsHtml}
      <div class="quiz-result-box">
        <div style="font-size:44px;margin-bottom:4px;">🎉✨</div>
        <div class="quiz-result-msg">틀린 객관식 문제가 하나도 없어요!</div>
        <p style="margin:0 0 16px;font-size:13px;color:var(--ink-muted);font-weight:600;">
          전체 11화 종합 테스트나 마법 연필 받아쓰기에 도전해 볼까요?
        </p>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <button class="nav-btn-mobile" type="button" id="btnEmptyWrongAll">🏆 전체 종합 테스트</button>
          <button class="nav-btn-mobile secondary" type="button" id="btnEmptyWrongDict">✏️ 받아쓰기 오답 보기</button>
        </div>
      </div>
    `;
    if (window.otaHooks && window.otaHooks.bindQuizTypeTabs) window.otaHooks.bindQuizTypeTabs(s.modeKey);
    document.getElementById("btnEmptyWrongAll").addEventListener("click", () => startQuizSession("all"));
    document.getElementById("btnEmptyWrongDict").addEventListener("click", () => {
      state.quizType = "dictation";
      startQuizSession("wrong");
    });
    return;
  }

  if (s.index >= s.questions.length) {
    if (s.recordKey === "daily") {
      touchStudyStreak();
      state.studyStreak.dailyDoneDate = getLocalDateKey(0);
      saveState({ preserveLastCut: state.resumePending });
      updateQuizModeOptions();
      if (state.homeOpen && window.otaHooks && window.otaHooks.renderHomeView) {
        window.otaHooks.renderHomeView();
      }
    } else if (s.recordKey !== "wrong") {
      const prev = state.quizPassed[s.recordKey];
      const best = Math.max(prev ? prev.best : 0, s.score);
      state.quizPassed[s.recordKey] = { best, total: s.questions.length };
      saveState({ preserveLastCut: state.resumePending });
      updateProgressUI();
      renderSidebar();
      if (state.homeOpen && window.otaHooks && window.otaHooks.renderHomeView) {
        window.otaHooks.renderHomeView();
      }
    }

    const perfect = s.score === s.questions.length;
    if (window.otaHooks && window.otaHooks.playSfx) {
      window.otaHooks.playSfx(perfect ? "fanfare" : "correct");
    }
    const nextEpId = typeof s.recordKey === "number" && s.recordKey < EPISODES.length ? s.recordKey + 1 : null;
    const remainWrong = (state.wrongQuizzes.choice || []).length;

    el.quizBody.innerHTML = `${tabsHtml}
      <div class="quiz-result-box">
        <div style="font-size:44px;margin-bottom:4px;">${perfect ? "✨🎉✨" : "💪"}</div>
        <div style="font-size:13px;font-weight:800;color:var(--ink-muted);">${escapeHtml(s.title)}</div>
        <div class="quiz-result-score">${s.score} / ${s.questions.length}</div>
        <div class="quiz-result-msg">
          ${s.recordKey === "daily"
            ? `오늘의 3문제 워밍업 완료! 🔥 연속 ${state.studyStreak.count || 1}일 학습을 이어가고 있어요!`
            : s.recordKey === "wrong"
            ? (perfect ? "오답을 모두 완벽하게 정복했어요! 🎓" : `맞힌 문제는 오답함에서 졸업했어요! 남은 오답 ${remainWrong}문항을 다시 도전해 볼까요?`)
            : (perfect
              ? "완벽해요! 오타 몬스터를 완전히 정화했어요! ★"
              : "아쉽지만 잘했어요! 틀린 문제는 오답 복습함에 자동 저장되었어요.")}
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <button class="nav-btn-mobile secondary" type="button" id="btnQuizRetry">다시 풀기</button>
          ${remainWrong > 0 && s.recordKey !== "wrong" ? `<button class="nav-btn-mobile" type="button" id="btnQuizGoWrong">🎯 오답 ${remainWrong}문항 복습</button>` : ""}
          ${typeof s.recordKey === "number" ? `<button class="nav-btn-mobile secondary" type="button" id="btnQuizViewTip">핵심 비법 보기</button>` : ""}
          ${nextEpId ? `<button class="nav-btn-mobile" type="button" id="btnQuizNextEp">${nextEpId}화 퀴즈 도전 →</button>` : `<button class="nav-btn-mobile mint" type="button" id="btnQuizOpenCert">🏅 수호대 임명장 보기</button>`}
        </div>
      </div>
    `;

    if (window.otaHooks && window.otaHooks.bindQuizTypeTabs) {
      window.otaHooks.bindQuizTypeTabs(s.modeKey);
    }
    document.getElementById("btnQuizRetry").addEventListener("click", () => startQuizSession(s.modeKey));
    const wrongBtn = document.getElementById("btnQuizGoWrong");
    if (wrongBtn) wrongBtn.addEventListener("click", () => startQuizSession("wrong"));
    const tipBtn = document.getElementById("btnQuizViewTip");
    if (tipBtn) tipBtn.addEventListener("click", () => openStudyTipModal(s.recordKey));
    const nextBtn = document.getElementById("btnQuizNextEp");
    if (nextBtn) nextBtn.addEventListener("click", () => startQuizSession(`ep-${nextEpId}`));
    const certBtn = document.getElementById("btnQuizOpenCert");
    if (certBtn) certBtn.addEventListener("click", () => openCertModal());
    return;
  }

  const q = s.questions[s.index];
  const epHint = getEpById(q.epId);
  const pct = Math.round((s.index / s.questions.length) * 100);
  const wrongCnt = (state.wrongQuizzes.choice || []).length;
  const wrongBannerHtml = s.modeKey !== "wrong" && wrongCnt > 0
    ? `<div class="wrong-review-banner">
        <span>🎯 틀린 객관식 ${wrongCnt}문항이 오답 복습함에 있어요</span>
        <button class="icon-btn compact active" type="button" id="btnQuizQuickWrong">오답만 다시 풀기</button>
      </div>`
    : "";

  el.quizBody.innerHTML = `${tabsHtml}${wrongBannerHtml}
    <div class="quiz-progress-row">
      <span>${escapeHtml(s.title)}</span>
      <span>문제 ${s.index + 1} / ${s.questions.length} · 현재 ${s.score}점</span>
    </div>
    <div class="quiz-bar"><div class="quiz-bar-fill" style="width:${pct}%"></div></div>
    <div class="quiz-question-card">
      <span class="quiz-ep-chip">${escapeHtml(q.epLabel)}</span>
      <p class="quiz-q-text">${escapeHtml(q.q)}</p>
      <div class="quiz-hint-bar">
        <span style="font-size:12px;color:var(--ink-muted);font-weight:700;">헷갈리면 만화 속 비법 힌트를 먼저 볼 수 있어요.</span>
        <button class="icon-btn compact" id="btnQuizHint" type="button" aria-expanded="false">💡 비법 힌트 보기</button>
      </div>
      <div class="quiz-hint-box" id="quizHintBox" role="note">
        <strong>💡 ${epHint.label} 핵심 비법:</strong> ${escapeHtml(epHint.ruleBadge)}<br>
        <span style="font-weight:600;">${escapeHtml(epHint.summary)}</span>
      </div>
    </div>
    <div class="quiz-choices" id="quizChoices">
      ${q.choices.map((ch, idx) => `<button class="quiz-choice-btn" type="button" data-choice="${idx}"><span class="quiz-key-badge">${idx + 1}</span>${escapeHtml(ch)}</button>`).join("")}
    </div>
    <div class="quiz-feedback" id="quizFeedback"></div>
    <div class="quiz-post-actions">
      <button class="nav-btn-mobile secondary quiz-tip-jump-btn" id="btnQuizTipJump" type="button">
        📖 비법 만화 ${pad3(epHint.tipCut)}컷 보기
      </button>
      <button class="nav-btn-mobile" id="btnQuizNext" type="button" style="display:none;margin-left:auto;">
        ${s.index + 1 === s.questions.length ? "결과 보기 →" : "다음 문제 →"}
      </button>
    </div>
  `;

  if (window.otaHooks && window.otaHooks.bindQuizTypeTabs) {
    window.otaHooks.bindQuizTypeTabs(s.modeKey);
  }
  const quickWrong = document.getElementById("btnQuizQuickWrong");
  if (quickWrong) quickWrong.addEventListener("click", () => startQuizSession("wrong"));

  const hintBtn = document.getElementById("btnQuizHint");
  const hintBox = document.getElementById("quizHintBox");
  if (hintBtn && hintBox) {
    hintBtn.addEventListener("click", () => {
      suppressModalBackdropClose(480);
      const open = !hintBox.classList.contains("show");
      hintBox.classList.toggle("show", open);
      hintBtn.setAttribute("aria-expanded", String(open));
      hintBtn.textContent = open ? "💡 비법 힌트 숨기기" : "💡 비법 힌트 보기";
    });
  }

  const choicesWrap = document.getElementById("quizChoices");
  const feedbackEl = document.getElementById("quizFeedback");
  const tipJumpBtn = document.getElementById("btnQuizTipJump");
  const nextBtn = document.getElementById("btnQuizNext");
  s.advancing = false;

  if (tipJumpBtn) {
    tipJumpBtn.addEventListener("click", () => {
      closeModal(el.quizModal);
      goToCut(epHint.tipCut);
      showToast(`${epHint.label} 비법 만화 ${pad3(epHint.tipCut)}컷으로 이동했어요 📖`);
    });
  }

  choicesWrap.addEventListener("click", e => {
    const btn = e.target.closest("[data-choice]");
    if (!btn || s.answered) return;
    s.answered = true;
    const picked = parseInt(btn.dataset.choice, 10);
    const isCorrect = picked === q.answer;
    if (isCorrect) s.score++;
    recordQuizWrongState("choice", q.wrongId, isCorrect);
    if (window.otaHooks && window.otaHooks.playSfx) {
      window.otaHooks.playSfx(isCorrect ? "correct" : "wrong");
    }

    choicesWrap.querySelectorAll(".quiz-choice-btn").forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.classList.add("correct");
      else if (i === picked && !isCorrect) b.classList.add("wrong");
    });

    feedbackEl.className = `quiz-feedback show ${isCorrect ? "is-good" : "is-bad"}`;
    feedbackEl.textContent = (isCorrect ? "⭕ 정답! " : "❌ 아쉬워요! ") + q.explain;
    if (tipJumpBtn) tipJumpBtn.style.display = "inline-flex";
    nextBtn.style.display = "inline-flex";
    nextBtn.focus();
  });

  nextBtn.addEventListener("click", () => {
    if (s.advancing) return;
    s.advancing = true;
    nextBtn.disabled = true;
    suppressModalBackdropClose(480);
    s.index++;
    s.answered = false;
    renderQuizStep();
  });

  if (el.quizModal.classList.contains("show")) {
    const firstChoice = choicesWrap.querySelector(".quiz-choice-btn");
    if (firstChoice) setTimeout(() => firstChoice.focus(), 20);
  }
}

function openQuizModal(modeKey = `ep-${getCutByNum(state.currentNum).ep}`) {
  syncQuizBigFontUI();
  startQuizSession(modeKey);
  openModal(el.quizModal);
  if (state.quizType !== "dictation") {
    setTimeout(() => {
      const firstChoice = el.quizBody.querySelector(".quiz-choice-btn");
      if (firstChoice) firstChoice.focus();
      else if (el.btnQuizClose) el.btnQuizClose.focus();
    }, 30);
  }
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
      <div class="cert-stamp-seal" aria-hidden="true"><span>말끝</span><span>수호대장</span><span>印</span></div>
    </div>

    <div class="cert-controls">
      <input type="text" class="cert-name-input" id="certNameInput" aria-label="임명장에 넣을 학생 이름" maxlength="24" placeholder="임명장에 넣을 이름 입력 (예: 김하늘)" value="${escapeHtml(state.studentName)}">
      <button class="nav-btn-mobile secondary" type="button" id="btnCertCopyReport">📋 학습 요약 복사</button>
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
    state.studentName = nameInput.value.slice(0, 24);
    namePreview.textContent = state.studentName.trim() || "우리말 지킴이";
    saveState({ preserveLastCut: state.resumePending });
  });
  nameInput.addEventListener("blur", () => {
    const cleaned = nameInput.value.replace(/\s+/g, " ").trim().slice(0, 24);
    nameInput.value = cleaned;
    state.studentName = cleaned;
    namePreview.textContent = cleaned || "우리말 지킴이";
    saveState({ preserveLastCut: state.resumePending });
  });

  const copyReportBtn = document.getElementById("btnCertCopyReport");
  if (copyReportBtn) copyReportBtn.addEventListener("click", copyLearningSummaryReport);
  document.getElementById("btnCertPrint").addEventListener("click", () => window.print());
  document.getElementById("btnCertDownload").addEventListener("click", () => downloadCertificatePng(readCount, clearedEps, todayStr));
}

async function downloadCertificatePng(readCount, clearedEps, todayStr) {
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch (e) {}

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
  ctx.font = "800 20px 'SUITE', 'Noto Sans KR', sans-serif";
  ctx.fillText("OTA MONSTER KOREAN GUARDIAN", 600, 218);

  ctx.fillStyle = "#1E3A8A";
  ctx.font = "700 56px 'Maplestory', 'Jua', 'SUITE', 'Noto Sans KR', sans-serif";
  ctx.fillText("말끝 수호대 공식 임명장", 600, 290);

  // Recipient Name
  const name = state.studentName.trim() || "우리말 지킴이";
  ctx.fillStyle = "#111827";
  ctx.font = "800 38px 'SUITE', 'Noto Sans KR', sans-serif";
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
  ctx.font = "600 26px 'SUITE', 'Noto Sans KR', sans-serif";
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
  ctx.font = "800 24px 'SUITE', 'Noto Sans KR', sans-serif";
  ctx.fillText(`만화 읽음 ${readCount}/${TOTAL_CUTS}컷   ·   몬스터 정화 ${clearedEps}/${EPISODES.length}화`, 600, 651);

  // Footer seal text
  ctx.fillStyle = "#6B7280";
  ctx.font = "700 22px 'SUITE', 'Noto Sans KR', sans-serif";
  ctx.fillText(`${todayStr} · 말끝 수호대 본부 (말끄미 대장)`, 600, 738);

  // Official Red Seal Stamp (말끝 수호대장 印)
  ctx.save();
  ctx.translate(1035, 695);
  ctx.rotate(-0.11);
  ctx.fillStyle = "rgba(220, 38, 38, 0.08)";
  ctx.fillRect(-52, -52, 104, 104);
  ctx.strokeStyle = "#DC2626";
  ctx.lineWidth = 5;
  ctx.strokeRect(-52, -52, 104, 104);
  ctx.lineWidth = 2;
  ctx.strokeRect(-44, -44, 88, 88);
  ctx.fillStyle = "#DC2626";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 21px 'Maplestory', 'Jua', 'SUITE', 'Noto Sans KR', sans-serif";
  ctx.fillText("말끝", 0, -25);
  ctx.fillText("수호대장", 0, 1);
  ctx.font = "900 24px 'SUITE', 'Noto Sans KR', serif";
  ctx.fillText("印", 0, 29);
  ctx.restore();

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
const DRAW_WIDTH_PRESETS = [
  { scale: 0.68, label: "가늘게" },
  { scale: 1, label: "보통" },
  { scale: 1.5, label: "굵게" }
];
const drawUndoByCut = {};
const drawRedoByCut = {};
let drawingNow = false;
let currentStroke = null;

function cloneDrawStrokes(strokes) {
  return (strokes || []).map(s => ({
    pen: s.pen,
    scale: typeof s.scale === "number" ? s.scale : 1,
    points: (s.points || []).map(p => ({ x: p.x, y: p.y }))
  }));
}

function pushDrawUndoSnapshot(key, snapshot) {
  if (!drawUndoByCut[key]) drawUndoByCut[key] = [];
  drawUndoByCut[key].push(snapshot);
  if (drawUndoByCut[key].length > 30) drawUndoByCut[key].shift();
}

function distancePointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitTestStroke(stroke, pt, width, height) {
  if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 1) return false;
  const w = Math.max(1, width || 1);
  const h = Math.max(1, height || 1);
  const style = PEN_STYLES[stroke.pen] || PEN_STYLES.red;
  const hitRadius = Math.max(14, (style.width * (stroke.scale || 1)) / 2 + 8);
  const px = pt.x * w;
  const py = pt.y * h;
  if (stroke.points.length === 1) {
    return Math.hypot(px - stroke.points[0].x * w, py - stroke.points[0].y * h) <= hitRadius;
  }
  for (let i = 1; i < stroke.points.length; i++) {
    const a = stroke.points[i - 1];
    const b = stroke.points[i];
    if (distancePointToSegment(px, py, a.x * w, a.y * h, b.x * w, b.y * h) <= hitRadius) {
      return true;
    }
  }
  return false;
}

function eraseStrokesAtPoint(strokes, pt, width, height) {
  const list = Array.isArray(strokes) ? strokes : [];
  const remaining = [];
  let removedCount = 0;
  for (const s of list) {
    if (hitTestStroke(s, pt, width, height)) {
      removedCount++;
    } else {
      remaining.push(s);
    }
  }
  return { remaining, removedCount };
}

function drawStrokesToCtx(ctx, strokes, width, height) {
  const w = Math.max(1, width || 1);
  const h = Math.max(1, height || 1);
  (strokes || []).forEach(s => {
    if (!s || !Array.isArray(s.points) || s.points.length < 2) return;
    const style = PEN_STYLES[s.pen] || PEN_STYLES.red;
    ctx.save();
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width * (s.scale || 1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
    for (let i = 1; i < s.points.length; i++) {
      ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
    }
    ctx.stroke();
    ctx.restore();
  });
}

function updateDrawWidthBtn() {
  if (!el.btnDrawWidth) return;
  const preset = DRAW_WIDTH_PRESETS.find(p => Math.abs(p.scale - state.drawWidthScale) < 0.05) || DRAW_WIDTH_PRESETS[1];
  el.btnDrawWidth.textContent = `굵기: ${preset.label}`;
}

function updateDrawRedoBtn() {
  if (!el.btnDrawRedo) return;
  const stack = drawRedoByCut[getAnnotationKey()];
  el.btnDrawRedo.disabled = !(Array.isArray(stack) && stack.length > 0);
}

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
  drawStrokesToCtx(ctx, state.drawStrokes, rect.width, rect.height);
}

function syncCurrentCutStrokes() {
  if (!state.drawPersistPerCut) return;
  const key = getAnnotationKey();
  if (state.drawStrokes.length) {
    state.drawByCut[key] = state.drawStrokes.slice();
  } else {
    delete state.drawByCut[key];
  }
  saveState({ preserveLastCut: state.resumePending });
}

function clearDrawCanvas(includeMasks = false) {
  const key = getAnnotationKey();
  state.drawStrokes = [];
  delete state.drawByCut[key];
  delete drawUndoByCut[key];
  delete drawRedoByCut[key];
  updateDrawRedoBtn();
  redrawStrokes();
  if (includeMasks && window.otaHooks && window.otaHooks.clearMasksForCurrentCut) {
    window.otaHooks.clearMasksForCurrentCut();
  }
  saveState({ preserveLastCut: state.resumePending });
}

function setDrawMode(on) {
  if (on && state.mode !== "slide") {
    showToast("판서 도구는 슬라이드 모드에서 사용할 수 있어요!");
    return;
  }
  state.drawActive = Boolean(on);
  if (state.drawActive && state.loupeActive && window.otaHooks && window.otaHooks.setLoupeMode) {
    window.otaHooks.setLoupeMode(false, true);
  }
  if (!state.drawActive) {
    state.drawTool = "pen";
  }
  el.drawCanvas.classList.toggle("active", state.drawActive);
  el.drawToolbar.classList.toggle("show", state.drawActive);
  document.body.classList.toggle("draw-open", state.drawActive);
  el.btnDrawToggle.classList.toggle("active", state.drawActive);
  el.btnDrawToggle.setAttribute("aria-pressed", String(state.drawActive));
  updateDrawWidthBtn();
  updateDrawRedoBtn();
  if (window.otaHooks && window.otaHooks.syncDrawToolUI) {
    window.otaHooks.syncDrawToolUI();
  }
  updateEpEndChip();
  if (state.drawActive) {
    resizeDrawCanvas(true);
    showToast("판서·가림막 모드를 켰어요. 형광펜·직선·지우개·■ 가림막을 사용해 보세요!");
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
  syncWakeLock();
}

function startAutoplay() {
  if (state.mode !== "slide") {
    setMode("slide");
  }
  state.autoplayIntervalSec = parseInt(el.autoplaySpeed.value, 10) || 5;
  state.autoplayRemaining = state.autoplayIntervalSec;
  state.autoplayActive = true;
  updateAutoplayUI();
  syncWakeLock();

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
// Cross-Browser Fullscreen Mode (Native Fullscreen API + Full-Viewport Fallback)
// --------------------------------------------------------------------------
let enteredNativeFullscreen = false;
let nativeFullscreenEnteredAt = 0;

function getNativeFullscreenEl() {
  return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null;
}

function requestNativeFullscreen(target) {
  try {
    if (target.requestFullscreen) return target.requestFullscreen();
    if (target.webkitRequestFullscreen) return Promise.resolve(target.webkitRequestFullscreen());
    if (target.msRequestFullscreen) return Promise.resolve(target.msRequestFullscreen());
  } catch (e) {}
  return null;
}

function exitNativeFullscreen() {
  try {
    if (document.exitFullscreen) return document.exitFullscreen();
    if (document.webkitExitFullscreen) return Promise.resolve(document.webkitExitFullscreen());
    if (document.msExitFullscreen) return Promise.resolve(document.msExitFullscreen());
  } catch (e) {}
  return null;
}

function updateFullscreenUI() {
  const isFs = Boolean(state.isFullscreen);
  document.body.classList.toggle("app-fullscreen", isFs);
  if (el.btnFullscreen) {
    el.btnFullscreen.classList.toggle("active", isFs);
    el.btnFullscreen.setAttribute("aria-pressed", String(isFs));
  }
  if (el.fsBtnLabel) {
    el.fsBtnLabel.textContent = isFs ? "축소" : "전체화면";
  }
  if (el.btnSlideFullscreen) {
    el.btnSlideFullscreen.classList.toggle("active", isFs);
    el.btnSlideFullscreen.setAttribute("aria-pressed", String(isFs));
  }
  if (el.chkFullscreenMode) {
    el.chkFullscreenMode.checked = isFs;
  }
  if (el.menuFullscreen) {
    el.menuFullscreen.classList.toggle("active-item", isFs);
  }
  if (el.menuFullscreenText) {
    el.menuFullscreenText.textContent = isFs ? "전체화면 종료" : "전체화면 보기";
  }
  if (el.btnIntroToggleFs) {
    el.btnIntroToggleFs.classList.toggle("active", isFs);
    el.btnIntroToggleFs.setAttribute("aria-pressed", String(isFs));
    el.btnIntroToggleFs.textContent = isFs ? "⛶ 전체화면 종료" : "⛶ 전체화면";
  }
  if (el.fsIcon) {
    el.fsIcon.innerHTML = isFs
      ? '<path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>'
      : '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>';
  }
  const cut = getCutByNum(state.currentNum);
  const rightCut = (isSpreadActive() && state.spreadRightCutNum) ? getCutByNum(state.spreadRightCutNum) : null;
  const ep = getEpById(cut.ep);
  const hideTopic = state.hideMode === 2;
  const hideCutTitle = state.hideMode >= 1;

  if (el.fsEpBadge && el.fsEpTitle) {
    if (state.homeOpen) {
      el.fsEpBadge.textContent = "홈";
      el.fsEpTitle.textContent = "표지 · 11화 책장";
      if (el.fsCutTitle) {
        el.fsCutTitle.textContent = "";
        el.fsCutTitle.style.display = "none";
      }
      if (el.fsTitlePill) el.fsTitlePill.title = "표지 · 11화 책장";
    } else {
      el.fsEpBadge.textContent = ep.label;
      const topicText = hideTopic ? "🔒 주제 숨김" : ep.topic;
      el.fsEpTitle.textContent = topicText;
      const cutTitleStr = hideCutTitle
        ? ""
        : (rightCut ? `· ${cut.title} / ${rightCut.title}` : `· ${cut.title}`);
      if (el.fsCutTitle) {
        el.fsCutTitle.textContent = cutTitleStr;
        el.fsCutTitle.style.display = cutTitleStr ? "" : "none";
      }
      if (el.fsTitlePill) {
        el.fsTitlePill.title = `${ep.label} · ${topicText}${cutTitleStr ? ` ${cutTitleStr}` : ""}`;
      }
    }
  }

  if (el.fsHudLabel) {
    if (state.homeOpen) {
      el.fsHudLabel.textContent = `${state.readSet.size} / ${TOTAL_CUTS}컷`;
    } else if (state.mode === "webtoon") {
      el.fsHudLabel.textContent = `웹툰 · ${pad3(state.currentNum)} / ${TOTAL_CUTS}`;
    } else if (rightCut) {
      el.fsHudLabel.textContent = `${pad3(state.currentNum)}~${pad3(rightCut.num)} / ${TOTAL_CUTS}`;
    } else {
      el.fsHudLabel.textContent = `${pad3(state.currentNum)} / ${TOTAL_CUTS}`;
    }
  }
  const showSlideCtrls = state.mode === "slide" && !state.homeOpen;
  if (el.btnFsPrev) el.btnFsPrev.style.display = showSlideCtrls ? "inline-flex" : "none";
  if (el.btnFsNext) el.btnFsNext.style.display = showSlideCtrls ? "inline-flex" : "none";
  if (el.btnFsSpread) {
    el.btnFsSpread.style.display = showSlideCtrls ? "inline-flex" : "none";
    el.btnFsSpread.classList.toggle("active", Boolean(state.spreadMode));
    el.btnFsSpread.setAttribute("aria-pressed", String(Boolean(state.spreadMode)));
  }
}

function setFullscreen(on, opts = {}) {
  const next = Boolean(on);
  state.isFullscreen = next;
  if (next) {
    closeMoreMenu();
    closeReadSettings();
    if (isMobile() && !el.sidebar.classList.contains("collapsed")) setSidebarOpen(false);
    updateFullscreenUI();
    syncWakeLock();
    if (!getNativeFullscreenEl()) {
      const req = requestNativeFullscreen(document.documentElement);
      if (req && typeof req.then === "function") {
        req.then(() => {
          if (getNativeFullscreenEl()) {
            enteredNativeFullscreen = true;
            nativeFullscreenEnteredAt = Date.now();
          }
        }).catch(() => {
          // Graceful full-viewport fallback when browser/iOS Safari blocks native fullscreen
          enteredNativeFullscreen = false;
        });
      }
    }
    if (!opts.silent) showToast("⛶ 전체화면 모드를 켰어요 (Esc 또는 F로 종료)");
  } else {
    enteredNativeFullscreen = false;
    nativeFullscreenEnteredAt = 0;
    updateFullscreenUI();
    syncWakeLock();
    if (getNativeFullscreenEl()) {
      const ex = exitNativeFullscreen();
      if (ex && typeof ex.catch === "function") ex.catch(() => {});
    }
    if (!opts.silent) showToast("전체화면 모드를 종료했어요");
  }
  requestAnimationFrame(() => {
    clampPan();
    applyTransform();
    resizeDrawCanvas(true);
  });
}

function toggleFullscreen() {
  setFullscreen(!state.isFullscreen);
}

function handleNativeFullscreenChange() {
  const nativeEl = getNativeFullscreenEl();
  if (nativeEl) {
    enteredNativeFullscreen = true;
    nativeFullscreenEnteredAt = Date.now();
    if (!state.isFullscreen) {
      state.isFullscreen = true;
      updateFullscreenUI();
      syncWakeLock();
      requestAnimationFrame(() => {
        clampPan();
        applyTransform();
        resizeDrawCanvas(true);
      });
    }
  } else if (enteredNativeFullscreen) {
    const heldMs = Date.now() - nativeFullscreenEnteredAt;
    enteredNativeFullscreen = false;
    nativeFullscreenEnteredAt = 0;
    // Only sync-exit app fullscreen if native fullscreen actually held (avoid immediate bounce in webviews/headless browsers)
    if (heldMs >= 650 && state.isFullscreen) {
      setFullscreen(false, { silent: true });
    }
  }
}

// --------------------------------------------------------------------------
// First-Launch App Introduction / Welcome Screen (#appIntroScreen)
// --------------------------------------------------------------------------
let lastFocusedBeforeIntro = null;

function openIntroScreen() {
  if (!el.appIntroScreen) return;
  closeMoreMenu();
  closeReadSettings();
  if (!state.introOpen && document.activeElement && document.activeElement !== document.body && !el.appIntroScreen.contains(document.activeElement)) {
    lastFocusedBeforeIntro = document.activeElement;
  }

  const targetCut = state.savedLastCut > 1 ? state.savedLastCut : state.currentNum;
  const cutObj = getCutByNum(targetCut);
  const epObj = getEpById(cutObj.ep);
  const readCount = state.readSet.size;
  const clearedEps = EPISODES.filter(ep => {
    const rec = state.quizPassed[ep.id];
    return rec && rec.best >= rec.total;
  }).length;
  const hasProgress = readCount > 0 || state.savedLastCut > 1 || clearedEps > 0;
  const hasAnyStudentData = hasProgress
    || state.bookmarks.size > 0
    || Object.keys(state.notes || {}).length > 0
    || Boolean(String(state.studentName || "").trim())
    || (state.flashMastered && state.flashMastered.length > 0)
    || Object.keys(state.drawByCut || {}).length > 0
    || Object.keys(state.masksByCut || {}).length > 0;

  if (el.introCoverImg) {
    const cands = getOrderedImageCandidates(CUTS[0].id, 600, false);
    const fb = cands[1] ? cands[1].url : "og-image.jpg";
    el.introCoverImg.onerror = () => {
      el.introCoverImg.onerror = null;
      el.introCoverImg.src = fb;
    };
    el.introCoverImg.src = cands[0].url;
  }

  if (el.btnIntroStart) {
    el.btnIntroStart.textContent = hasProgress
      ? `▶ 이어서 읽기 (${epObj.label} ${pad3(targetCut)}컷)`
      : "▶ 만화 읽기 시작하기";
  }

  if (el.introProgressRow) {
    if (hasProgress) {
      const today = getLocalDateKey(0);
      const yesterday = getLocalDateKey(-1);
      const st = state.studyStreak || {};
      const streakDays = (st.lastDate === today || st.lastDate === yesterday) ? Math.max(0, st.count || 0) : 0;
      el.introProgressRow.innerHTML = [
        streakDays > 0 ? `<span class="home-stat-pill streak-pill">🔥 연속 ${streakDays}일</span>` : "",
        `<span class="home-stat-pill">📖 읽음 ${readCount} / ${TOTAL_CUTS}컷</span>`,
        `<span class="home-stat-pill">✨ 정화 ${clearedEps} / ${EPISODES.length}화</span>`
      ].filter(Boolean).join("");
      el.introProgressRow.classList.add("show");
    } else {
      el.introProgressRow.innerHTML = "";
      el.introProgressRow.classList.remove("show");
    }
  }

  if (el.btnIntroSwitchStudent) {
    el.btnIntroSwitchStudent.style.display = hasAnyStudentData ? "inline-flex" : "none";
    disarmResetButton(el.btnIntroSwitchStudent);
  }

  if (el.chkIntroSkip) {
    el.chkIntroSkip.checked = Boolean(state.skipIntro);
  }

  state.introOpen = true;
  document.body.classList.add("intro-open");
  el.appIntroScreen.classList.add("show");
  el.appIntroScreen.scrollTop = 0;
  updateFullscreenUI();
  setTimeout(() => {
    if (el.btnIntroStart) el.btnIntroStart.focus();
  }, 30);
}

function closeIntroScreen(opts = {}) {
  if (!el.appIntroScreen) return;
  const wasPending = state.introPendingFirstCut;
  state.introOpen = false;
  state.introPendingFirstCut = false;
  document.body.classList.remove("intro-open");
  el.appIntroScreen.classList.remove("show");
  if (el.btnIntroSwitchStudent) disarmResetButton(el.btnIntroSwitchStudent);

  if (!opts.skipStartCut && (wasPending || typeof opts.targetCut === "number")) {
    const target = typeof opts.targetCut === "number"
      ? opts.targetCut
      : (state.savedLastCut > 1 ? state.savedLastCut : state.currentNum);
    goToCut(target);
  }
  if (lastFocusedBeforeIntro && typeof lastFocusedBeforeIntro.focus === "function" && document.contains(lastFocusedBeforeIntro)) {
    lastFocusedBeforeIntro.focus();
  }
  lastFocusedBeforeIntro = null;
}

// --------------------------------------------------------------------------
// Safe 2-Step Reset Confirmation, Undo Snapshot & Shared-Tablet Student Switch
// --------------------------------------------------------------------------
const armedResetTimers = new WeakMap();

function disarmResetButton(btn) {
  if (!btn) return;
  const timer = armedResetTimers.get(btn);
  if (timer) {
    clearTimeout(timer);
    armedResetTimers.delete(btn);
  }
  if (btn.dataset.armed === "true") {
    btn.dataset.armed = "";
    btn.classList.remove("armed");
    const titleEl = btn.querySelector(".reset-card-title");
    if (titleEl && btn.dataset.origTitle) {
      titleEl.textContent = btn.dataset.origTitle;
    } else if (!titleEl && btn.dataset.origLabel) {
      btn.textContent = btn.dataset.origLabel;
    }
  }
}

function disarmAllResetButtons() {
  [
    el.btnSwitchStudentReset,
    el.btnResetReadOnly,
    el.btnResetQuizzesOnly,
    el.btnResetClassroomOnly,
    el.btnResetEverything,
    el.btnIntroSwitchStudent,
    el.btnOfflineCacheClear
  ].forEach(disarmResetButton);
}

function handleTwoStepConfirm(btn, confirmLabel, onConfirmed) {
  if (!btn) return;
  if (btn.dataset.armed === "true") {
    disarmResetButton(btn);
    onConfirmed();
    return;
  }
  disarmAllResetButtons();
  btn.dataset.armed = "true";
  btn.classList.add("armed");
  const titleEl = btn.querySelector(".reset-card-title");
  if (titleEl) {
    if (!btn.dataset.origTitle) btn.dataset.origTitle = titleEl.textContent;
    titleEl.textContent = confirmLabel;
  } else {
    if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
    btn.textContent = confirmLabel;
  }
  showToast("실수 방지를 위해 같은 버튼을 한 번 더 눌러 확인해 주세요", { duration: 3200 });
  const timer = setTimeout(() => disarmResetButton(btn), 5000);
  armedResetTimers.set(btn, timer);
}

function captureResetSnapshot() {
  return {
    currentNum: state.currentNum,
    savedLastCut: state.savedLastCut,
    read: Array.from(state.readSet),
    bookmarks: Array.from(state.bookmarks),
    notes: JSON.parse(JSON.stringify(state.notes || {})),
    quizPassed: JSON.parse(JSON.stringify(state.quizPassed || {})),
    wrongQuizzes: JSON.parse(JSON.stringify(state.wrongQuizzes || { choice: [], dictation: [] })),
    studyStreak: JSON.parse(JSON.stringify(state.studyStreak || { count: 0, lastDate: "", dailyDoneDate: "" })),
    flashMastered: Array.isArray(state.flashMastered) ? state.flashMastered.slice() : [],
    drawByCut: JSON.parse(JSON.stringify(state.drawByCut || {})),
    masksByCut: JSON.parse(JSON.stringify(state.masksByCut || {})),
    classGame: JSON.parse(JSON.stringify(state.classGame || {})),
    studentName: state.studentName || "",
    celebratedAllRead: Boolean(state.celebratedAllRead),
    reviewMode: Boolean(state.reviewMode),
    skipIntro: Boolean(state.skipIntro)
  };
}

function restoreResetSnapshot(snap) {
  if (!snap) return;
  state.readSet = new Set(snap.read || []);
  state.bookmarks = new Set(snap.bookmarks || []);
  state.notes = snap.notes || {};
  state.quizPassed = snap.quizPassed || {};
  state.wrongQuizzes = snap.wrongQuizzes || { choice: [], dictation: [] };
  state.studyStreak = snap.studyStreak || { count: 0, lastDate: "", dailyDoneDate: "" };
  state.flashMastered = Array.isArray(snap.flashMastered) ? snap.flashMastered.slice() : [];
  state.drawByCut = snap.drawByCut || {};
  state.masksByCut = snap.masksByCut || {};
  state.classGame = snap.classGame || { teamAName: "청팀", teamBName: "백팀", scoreA: 0, scoreB: 0, timerPreset: 15, bigTimer: true, pickerMax: 28 };
  state.studentName = snap.studentName || "";
  state.savedLastCut = snap.savedLastCut || 1;
  state.celebratedAllRead = Boolean(snap.celebratedAllRead);
  state.reviewMode = Boolean(snap.reviewMode);
  state.skipIntro = Boolean(snap.skipIntro);

  const annKey = getAnnotationKey(snap.currentNum || 1, Boolean(state.spreadRightCutNum));
  state.drawStrokes = (state.drawByCut[annKey] || []).slice();
  redrawStrokes();
  updateDrawRedoBtn();
  if (window.otaHooks && window.otaHooks.onStateRestored) {
    window.otaHooks.onStateRestored();
  }
  updateQuizModeOptions();
  updateProgressUI();
  goToCut(snap.currentNum || 1);
  if (state.homeOpen && window.otaHooks && window.otaHooks.renderHomeView) window.otaHooks.renderHomeView();
  showToast("초기화하기 전 학습 기록을 안전하게 되돌렸어요 ↩");
}

function switchToNextStudent() {
  disarmAllResetButtons();
  closeMoreMenu();
  closeReadSettings();
  ALL_MODALS.forEach(m => m.classList.remove("show"));
  lastFocusedBeforeModal = null;

  if (state.autoplayActive) stopAutoplay();
  if (state.drawActive) setDrawMode(false);
  if (state.isFullscreen) setFullscreen(false, { silent: true });
  if (state.immersive) setImmersive(false);
  if (state.homeOpen && window.otaHooks && window.otaHooks.setHomeOpen) {
    window.otaHooks.setHomeOpen(false, { silent: true });
  }
  if (window.otaHooks && window.otaHooks.stopSpeech) window.otaHooks.stopSpeech();

  // Clear all personal / student learning state completely
  state.readSet.clear();
  state.bookmarks.clear();
  state.notes = {};
  state.quizPassed = {};
  state.wrongQuizzes = { choice: [], dictation: [] };
  state.studyStreak = { count: 0, lastDate: "", dailyDoneDate: "" };
  state.flashMastered = [];
  state.drawByCut = {};
  state.masksByCut = {};
  state.drawStrokes = [];
  Object.keys(drawUndoByCut).forEach(k => delete drawUndoByCut[k]);
  Object.keys(drawRedoByCut).forEach(k => delete drawRedoByCut[k]);
  state.classGame = { teamAName: "청팀", teamBName: "백팀", scoreA: 0, scoreB: 0, timerPreset: 15, bigTimer: true, pickerMax: 28 };
  state.studentName = "";
  state.savedLastCut = 1;
  state.currentNum = 1;
  state.celebratedAllRead = false;
  state.resumePending = false;
  state.reviewMode = false;
  state.skipIntro = false;
  state.searchQuery = "";
  state.gridSearch = "";
  state.gridEpFilter = "all";
  state.gridStatusFilter = "all";
  state.gridSort = "num-asc";
  state.theme = "light";
  state.uiFontSize = "normal";
  state.ttsRate = 0.96;
  state.brightness = 100;
  state.blueLight = false;
  state.sfxEnabled = false;
  state.spreadMode = false;
  state.wtSeamless = false;
  state.wtWidth = "normal";
  state.wtAutoAppend = true;
  state.drawStraight = false;

  // Clear persisted browser storage so reload / back-navigation never leaks previous student data
  try {
    localStorage.removeItem(STORAGE_KEY_V2);
    localStorage.removeItem(STORAGE_KEY_V1);
  } catch (e) {}
  try {
    sessionStorage.clear();
  } catch (e) {}

  // Clear URL hash so reload/back-navigation doesn't restore previous student's cut or quiz
  try {
    if (window.location.hash && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  } catch (e) {}

  // Clear visible inputs & note drawer
  if (el.searchInput) el.searchInput.value = "";
  if (el.noteInput) el.noteInput.value = "";
  if (el.noteDrawer) el.noteDrawer.classList.remove("show");
  if (el.btnNoteToggle) {
    el.btnNoteToggle.classList.remove("active", "has-dot");
    el.btnNoteToggle.setAttribute("aria-pressed", "false");
  }
  if (el.gridSearchInput) el.gridSearchInput.value = "";
  if (el.gridSortSelect) el.gridSortSelect.value = "num-asc";
  if (el.syncCodeArea) el.syncCodeArea.value = "";
  if (el.resumeBanner) el.resumeBanner.classList.remove("show");
  if (el.reviewBanner) el.reviewBanner.classList.remove("show");

  if (state.mode === "webtoon") {
    if (typeof invalidateWebtoonView === "function") invalidateWebtoonView();
    setMode("slide", { skipGoTo: true });
  }

  syncReadingSettingControls();
  redrawStrokes();
  updateDrawRedoBtn();
  if (window.otaHooks && window.otaHooks.onClassroomReset) window.otaHooks.onClassroomReset();
  updateQuizModeOptions();
  updateProgressUI();

  // Preload Cut 1 cleanly behind the intro screen without auto-marking Cut 1 as read or saving state
  state.introPendingFirstCut = true;
  goToCut(1, { preserveLastCut: true, skipReadMark: true, skipSave: true, skipHash: true });
  openIntroScreen();
  showToast("👤 다음 학생을 위해 이전 기록과 화면 설정을 모두 비웠어요! 새로 시작할 수 있어요.", { duration: 3600 });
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
    if (state.autoplayActive) stopAutoplay();
    if (window.otaHooks && window.otaHooks.stopSpeech) window.otaHooks.stopSpeech();
    if (isMobile() && !el.sidebar.classList.contains("collapsed")) setSidebarOpen(false);
    openIntroScreen();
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
  if (el.btnSlideFullscreen) {
    el.btnSlideFullscreen.addEventListener("click", e => { blurIfMouseClick(e); toggleFullscreen(); });
  }
  if (el.btnFsPrev) el.btnFsPrev.addEventListener("click", () => stepCut(-1));
  if (el.btnFsNext) el.btnFsNext.addEventListener("click", () => stepCut(1));
  if (el.btnFsSpread) el.btnFsSpread.addEventListener("click", () => setSpreadMode(!state.spreadMode));
  if (el.btnFsExit) el.btnFsExit.addEventListener("click", () => setFullscreen(false));
  document.addEventListener("fullscreenchange", handleNativeFullscreenChange);
  document.addEventListener("webkitfullscreenchange", handleNativeFullscreenChange);

  // First-Launch App Introduction Screen controls
  if (el.btnIntroStart) {
    el.btnIntroStart.addEventListener("click", () => {
      const target = state.savedLastCut > 1 ? state.savedLastCut : 1;
      closeIntroScreen({ targetCut: target });
    });
  }
  if (el.btnIntroFullscreen) {
    el.btnIntroFullscreen.addEventListener("click", () => {
      const target = state.savedLastCut > 1 ? state.savedLastCut : 1;
      closeIntroScreen({ targetCut: target });
      setFullscreen(true);
    });
  }
  if (el.btnIntroBookcase) {
    el.btnIntroBookcase.addEventListener("click", () => {
      closeIntroScreen({ skipStartCut: true });
      if (window.otaHooks && window.otaHooks.setHomeOpen) {
        window.otaHooks.setHomeOpen(true, { silent: true });
      }
    });
  }
  if (el.btnIntroToggleFs) {
    el.btnIntroToggleFs.addEventListener("click", e => {
      blurIfMouseClick(e);
      toggleFullscreen();
    });
  }
  if (el.btnIntroClose) {
    el.btnIntroClose.addEventListener("click", () => {
      const target = state.savedLastCut > 1 ? state.savedLastCut : 1;
      closeIntroScreen({ targetCut: target });
    });
  }
  if (el.btnIntroSwitchStudent) {
    el.btnIntroSwitchStudent.addEventListener("click", () => {
      handleTwoStepConfirm(
        el.btnIntroSwitchStudent,
        "⚠️ 한 번 더 눌러 기록 비우고 전환",
        () => switchToNextStudent()
      );
    });
  }
  if (el.chkIntroSkip) {
    el.chkIntroSkip.addEventListener("change", () => {
      state.skipIntro = el.chkIntroSkip.checked;
      saveState({ preserveLastCut: state.resumePending || state.introPendingFirstCut });
      showToast(state.skipIntro ? "다음 실행부터 바로 만화 화면을 열어요" : "다음 실행에도 앱 소개 화면을 보여드려요");
    });
  }

  // Immersive HUD exit
  el.btnImmersiveExit.addEventListener("click", () => setImmersive(false));

  // Reading Comfort Settings Popover
  el.btnReadSettings.addEventListener("click", e => {
    e.stopPropagation();
    setReadSettingsOpen(!el.readSettingsPopover.classList.contains("show"));
  });
  el.btnCloseReadSettings.addEventListener("click", () => closeReadSettings({ restoreFocus: true }));
  el.readSettingsPopover.addEventListener("click", e => e.stopPropagation());

  el.rsThemeGroup.addEventListener("click", e => {
    const btn = e.target.closest("[data-theme-pick]");
    if (!btn) return;
    setTheme(btn.dataset.themePick);
  });
  if (el.rsFontSizeGroup) {
    el.rsFontSizeGroup.addEventListener("click", e => {
      const btn = e.target.closest("[data-font-size]");
      if (!btn) return;
      state.uiFontSize = btn.dataset.fontSize === "large" ? "large" : "normal";
      applyUiFontSize();
      saveState({ preserveLastCut: state.resumePending });
      showToast(state.uiFontSize === "large" ? "🔍 전체 화면 글자를 크게 키웠어요" : "기본 글자 크기로 돌아왔어요");
    });
  }
  if (el.rsTtsRateGroup) {
    el.rsTtsRateGroup.addEventListener("click", e => {
      const btn = e.target.closest("[data-tts-rate]");
      if (!btn) return;
      const val = parseFloat(btn.dataset.ttsRate);
      if (!Number.isFinite(val)) return;
      state.ttsRate = Math.max(0.6, Math.min(1.4, val));
      applyTtsRate();
      saveState({ preserveLastCut: state.resumePending });
      const label = state.ttsRate <= 0.85 ? "느리게 (0.8×)" : (state.ttsRate >= 1.1 ? "빠르게 (1.2×)" : "보통 (1.0×)");
      showToast(`🔊 음성 읽기 속도: ${label}`);
    });
  }
  el.rsBrightnessSlider.addEventListener("input", () => {
    state.brightness = parseInt(el.rsBrightnessSlider.value, 10) || 100;
    applyBrightness();
    saveState({ preserveLastCut: state.resumePending });
  });
  el.chkBlueLight.addEventListener("change", () => {
    state.blueLight = el.chkBlueLight.checked;
    applyBlueLight();
    saveState({ preserveLastCut: state.resumePending });
    showToast(state.blueLight ? "블루라이트 차단 필터를 켰어요 🌙" : "블루라이트 차단 필터를 껐어요");
  });
  el.chkSpreadMode.addEventListener("change", () => setSpreadMode(el.chkSpreadMode.checked));
  el.chkTapNav.addEventListener("change", () => {
    state.tapNav = el.chkTapNav.checked;
    saveState({ preserveLastCut: state.resumePending });
    showToast(state.tapNav ? "화면 탭 한 손 넘김을 켰어요" : "화면 탭 넘김을 껐어요");
  });
  el.chkWheelNav.addEventListener("change", () => {
    state.wheelNav = el.chkWheelNav.checked;
    saveState({ preserveLastCut: state.resumePending });
    showToast(state.wheelNav ? "마우스 휠 컷 넘김을 켰어요" : "마우스 휠 컷 넘김을 껐어요");
  });
  el.chkImmersiveMode.addEventListener("change", () => setImmersive(el.chkImmersiveMode.checked));
  if (el.chkFullscreenMode) {
    el.chkFullscreenMode.addEventListener("change", () => setFullscreen(el.chkFullscreenMode.checked));
  }

  el.rsWtWidthGroup.addEventListener("click", e => {
    const btn = e.target.closest("[data-wt-width]");
    if (!btn) return;
    state.wtWidth = btn.dataset.wtWidth;
    applyWebtoonComfortUI();
    saveState({ preserveLastCut: state.resumePending });
    showToast(`웹툰 보기 폭: ${(WT_WIDTH_MAP[state.wtWidth] || WT_WIDTH_MAP.normal).label}`);
  });
  el.chkWtSeamless.addEventListener("change", () => {
    state.wtSeamless = el.chkWtSeamless.checked;
    applyWebtoonComfortUI();
    saveState({ preserveLastCut: state.resumePending });
    showToast(state.wtSeamless ? "심리스 보기를 켰어요 (컷 제목 바 숨김)" : "일반 카드 보기로 전환했어요");
  });
  el.chkWtAutoAppend.addEventListener("change", () => {
    state.wtAutoAppend = el.chkWtAutoAppend.checked;
    applyWebtoonComfortUI();
    if (state.mode === "webtoon") attachWebtoonAutoSentinel();
    saveState({ preserveLastCut: state.resumePending });
    showToast(state.wtAutoAppend ? "다음 화 자동 이어보기를 켰어요" : "다음 화 자동 이어보기를 껐어요");
  });

  el.btnPreloadEpisode.addEventListener("click", () => {
    preloadCurrentEpisode();
  });

  el.chkSfxEnabled.addEventListener("change", () => {
    state.sfxEnabled = el.chkSfxEnabled.checked;
    saveState({ preserveLastCut: state.resumePending });
    if (state.sfxEnabled && window.otaHooks && window.otaHooks.playSfx) {
      window.otaHooks.playSfx("correct");
    }
    showToast(state.sfxEnabled ? "퀴즈·타이머 효과음을 켰어요 🔔" : "효과음을 껐어요");
  });

  // More Popover Menu
  el.btnMoreMenu.addEventListener("click", e => {
    e.stopPropagation();
    setMoreMenuOpen(!el.morePopover.classList.contains("show"));
  });
  el.morePopover.addEventListener("keydown", e => {
    const items = Array.from(el.morePopover.querySelectorAll('[role="menuitem"]:not(:disabled)'))
      .filter(node => node.offsetParent !== null);
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length].focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length].focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === "Tab") {
      closeMoreMenu();
    }
  });
  document.addEventListener("click", e => {
    if (e.target && e.target.closest && e.target.closest("[data-qr], [data-ys-install]")) {
      closeMoreMenu();
      closeReadSettings();
      return;
    }
    if (!el.morePopover.contains(e.target) && e.target !== el.btnMoreMenu && !el.btnMoreMenu.contains(e.target)) {
      closeMoreMenu();
    }
    if (!el.readSettingsPopover.contains(e.target) && e.target !== el.btnReadSettings && !el.btnReadSettings.contains(e.target)) {
      closeReadSettings();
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
  el.menuImmersive.addEventListener("click", () => { closeMoreMenu(); setImmersive(!state.immersive); });
  el.menuSpreadMode.addEventListener("click", () => { closeMoreMenu(); setSpreadMode(!state.spreadMode); });
  if (el.menuAppIntro) {
    el.menuAppIntro.addEventListener("click", () => { closeMoreMenu(); openIntroScreen(); });
  }
  el.menuCertOpen.addEventListener("click", () => { closeMoreMenu(); openCertModal(); });
  el.menuAutoplay.addEventListener("click", () => { closeMoreMenu(); toggleAutoplay(); });
  el.menuCopyLink.addEventListener("click", () => { closeMoreMenu(); copyCurrentCutLink(); });
  el.menuShortcuts.addEventListener("click", () => { closeMoreMenu(); openModal(el.shortcutsModal); });
  if (el.menuSwitchStudent) {
    el.menuSwitchStudent.addEventListener("click", () => {
      closeMoreMenu();
      openModal(el.resetModal);
      if (el.btnSwitchStudentReset) setTimeout(() => el.btnSwitchStudentReset.focus(), 30);
    });
  }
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
    state.drawTool = "pen";
    el.drawToolbar.querySelectorAll(".pen-swatch").forEach(s => s.classList.toggle("active", s === swatch));
    if (window.otaHooks && window.otaHooks.syncDrawToolUI) window.otaHooks.syncDrawToolUI();
  });
  if (el.btnDrawWidth) {
    el.btnDrawWidth.addEventListener("click", () => {
      const idx = DRAW_WIDTH_PRESETS.findIndex(p => Math.abs(p.scale - state.drawWidthScale) < 0.05);
      const next = DRAW_WIDTH_PRESETS[((idx >= 0 ? idx : 1) + 1) % DRAW_WIDTH_PRESETS.length];
      state.drawWidthScale = next.scale;
      state.drawTool = "pen";
      updateDrawWidthBtn();
      if (window.otaHooks && window.otaHooks.syncDrawToolUI) window.otaHooks.syncDrawToolUI();
      showToast(`펜 굵기: ${next.label}`);
    });
  }
  if (el.btnDrawLineMode) {
    el.btnDrawLineMode.addEventListener("click", () => {
      state.drawStraight = !state.drawStraight;
      state.drawTool = "pen";
      if (window.otaHooks && window.otaHooks.syncDrawToolUI) window.otaHooks.syncDrawToolUI();
      showToast(state.drawStraight ? "직선·밑줄 모드를 켰어요 (드래그해 반듯하게 긋기) ━" : "자유 곡선 펜으로 전환했어요");
    });
  }
  if (el.btnDrawEraser) {
    el.btnDrawEraser.addEventListener("click", () => {
      state.drawTool = state.drawTool === "eraser" ? "pen" : "eraser";
      if (window.otaHooks && window.otaHooks.syncDrawToolUI) window.otaHooks.syncDrawToolUI();
      showToast(state.drawTool === "eraser" ? "획 지우개를 켰어요. 지울 판서 선을 문질러 보세요 🧹" : "펜 도구로 돌아왔어요");
    });
  }
  el.btnDrawPersist.addEventListener("click", () => {
    state.drawPersistPerCut = !state.drawPersistPerCut;
    el.btnDrawPersist.classList.toggle("active", state.drawPersistPerCut);
    el.btnDrawPersist.setAttribute("aria-pressed", String(state.drawPersistPerCut));
    if (state.drawPersistPerCut) syncCurrentCutStrokes();
    showToast(state.drawPersistPerCut ? "컷별 판서·가림막 유지를 켰어요" : "컷 이동 시 판서를 새로 비웁니다");
  });
  function performDrawUndo() {
    if (state.drawTool === "mask" && window.otaHooks && window.otaHooks.undoMask && window.otaHooks.undoMask()) {
      return true;
    }
    const key = getAnnotationKey();
    const undoStack = drawUndoByCut[key];
    if (Array.isArray(undoStack) && undoStack.length > 0) {
      if (!drawRedoByCut[key]) drawRedoByCut[key] = [];
      drawRedoByCut[key].push(cloneDrawStrokes(state.drawStrokes));
      if (drawRedoByCut[key].length > 30) drawRedoByCut[key].shift();
      state.drawStrokes = undoStack.pop();
      if (!undoStack.length) delete drawUndoByCut[key];
      syncCurrentCutStrokes();
      redrawStrokes();
      updateDrawRedoBtn();
      return true;
    }
    if (state.drawStrokes.length > 0) {
      if (!drawRedoByCut[key]) drawRedoByCut[key] = [];
      drawRedoByCut[key].push(cloneDrawStrokes(state.drawStrokes));
      if (drawRedoByCut[key].length > 30) drawRedoByCut[key].shift();
      state.drawStrokes.pop();
      syncCurrentCutStrokes();
      redrawStrokes();
      updateDrawRedoBtn();
      return true;
    }
    if (window.otaHooks && window.otaHooks.undoMask && window.otaHooks.undoMask()) {
      return true;
    }
    return false;
  }

  function performDrawRedo() {
    const key = getAnnotationKey();
    const stack = drawRedoByCut[key];
    if (!Array.isArray(stack) || !stack.length) return false;
    pushDrawUndoSnapshot(key, cloneDrawStrokes(state.drawStrokes));
    const restored = stack.pop();
    if (!stack.length) delete drawRedoByCut[key];
    state.drawStrokes = Array.isArray(restored) ? restored : state.drawStrokes.concat([restored]);
    syncCurrentCutStrokes();
    redrawStrokes();
    updateDrawRedoBtn();
    return true;
  }

  el.btnDrawUndo.addEventListener("click", () => {
    performDrawUndo();
  });
  if (el.btnDrawRedo) {
    el.btnDrawRedo.addEventListener("click", () => {
      if (performDrawRedo()) showToast("취소한 판서를 다시 실행했어요 ↪");
    });
  }
  el.btnDrawClear.addEventListener("click", () => {
    const key = getAnnotationKey();
    const prevStrokes = state.drawStrokes.map(s => ({
      pen: s.pen,
      scale: typeof s.scale === "number" ? s.scale : 1,
      points: (s.points || []).map(p => ({ ...p }))
    }));
    const prevMasks = (state.masksByCut[key] || []).map(m => ({ ...m }));
    if (!prevStrokes.length && !prevMasks.length) {
      showToast("지울 판서나 가림막이 없어요");
      return;
    }
    clearDrawCanvas(true);
    showToast("이 컷의 판서와 가림막을 지웠어요", {
      actionLabel: "되돌리기",
      duration: 4500,
      onAction: () => {
        if (prevStrokes.length) {
          state.drawByCut[key] = prevStrokes;
          if (getAnnotationKey() === key) {
            state.drawStrokes = prevStrokes.slice();
            redrawStrokes();
          }
        }
        if (prevMasks.length) {
          state.masksByCut[key] = prevMasks;
          if (window.otaHooks && window.otaHooks.renderMasksForCurrentCut) {
            window.otaHooks.renderMasksForCurrentCut();
          }
        }
        updateDrawRedoBtn();
        saveState({ preserveLastCut: state.resumePending });
        showToast("방금 지운 판서·가림막을 되돌렸어요 ↩");
      }
    });
  });
  el.btnDrawDone.addEventListener("click", () => setDrawMode(false));

  el.btnBookmark.addEventListener("click", e => { blurIfMouseClick(e); toggleBookmark(state.currentNum); });
  el.btnSpreadBm1.addEventListener("click", e => {
    e.stopPropagation();
    toggleBookmark(state.currentNum);
  });
  el.btnSpreadBm2.addEventListener("click", e => {
    e.stopPropagation();
    if (state.spreadRightCutNum) toggleBookmark(state.spreadRightCutNum);
  });
  el.btnShareCut.addEventListener("click", e => { blurIfMouseClick(e); copyCurrentCutLink(); });
  el.btnRetryImg.addEventListener("click", () => loadSlideImageSlot(1, getCutByNum(state.currentNum), 0, true));
  el.btnRetryImg2.addEventListener("click", () => {
    if (state.spreadRightCutNum) loadSlideImageSlot(2, getCutByNum(state.spreadRightCutNum), 0, true);
  });

  // Episode end floating CTA
  el.btnEndChipTip.addEventListener("click", () => openStudyTipModal());
  el.btnEndChipQuiz.addEventListener("click", () => {
    const visibleEnd = state.spreadRightCutNum || state.currentNum;
    if (visibleEnd === TOTAL_CUTS) openQuizModal("all");
    else openQuizModal(`ep-${getCutByNum(state.currentNum).ep}`);
  });

  // Slide navigation & scrubber (with live cut preview popover)
  el.arrowPrev.addEventListener("click", e => { blurIfMouseClick(e); stepCut(-1); });
  el.arrowNext.addEventListener("click", e => { blurIfMouseClick(e); stepCut(1); });
  el.btnPrev.addEventListener("click", e => { blurIfMouseClick(e); stepCut(-1); });
  el.btnNext.addEventListener("click", e => { blurIfMouseClick(e); stepCut(1); });

  function handleJumpInput() {
    const raw = String(el.jumpInput.value || "").trim();
    const parsed = parseInt(raw, 10);
    if (!raw || Number.isNaN(parsed)) {
      el.jumpInput.value = String(state.currentNum);
      showToast(`1~${TOTAL_CUTS} 사이의 컷 번호를 입력해 주세요`);
      return;
    }
    if (parsed < 1 || parsed > TOTAL_CUTS) {
      const clamped = Math.max(1, Math.min(TOTAL_CUTS, parsed));
      goToCut(clamped);
      showToast(`컷 번호는 1~${TOTAL_CUTS}까지 있어요. ${pad3(clamped)}컷으로 이동했어요`);
      return;
    }
    goToCut(parsed);
  }

  el.jumpInput.addEventListener("change", handleJumpInput);
  el.jumpInput.addEventListener("keydown", e => {
    if (e.key === "Enter") { handleJumpInput(); el.jumpInput.blur(); }
  });

  let scrubberDragging = false;
  let lastPreviewCutNum = 0;

  function showScrubberPreview(cutNum) {
    if (!el.scrubberPreview || !el.scrubberWrap) return;
    const clamped = Math.max(1, Math.min(TOTAL_CUTS, parseInt(cutNum, 10) || 1));
    const cut = getCutByNum(clamped);
    const ep = getEpById(cut.ep);
    el.scrubberPreviewTop.textContent = `${ep.label} · ${pad3(cut.num)}컷`;
    el.scrubberPreviewTitle.textContent = state.hideMode >= 1 ? "🔒 제목 숨김" : cut.title;

    if (lastPreviewCutNum !== cut.num && el.scrubberPreviewImg) {
      lastPreviewCutNum = cut.num;
      const cands = getOrderedImageCandidates(cut.id, 320, false);
      el.scrubberPreviewImg.onerror = () => {
        el.scrubberPreviewImg.onerror = null;
        if (cands[1]) el.scrubberPreviewImg.src = cands[1].url;
      };
      el.scrubberPreviewImg.src = cands[0].url;
    }
    el.scrubberPreview.classList.add("show");

    const ratio = (clamped - 1) / Math.max(1, TOTAL_CUTS - 1);
    const wrapW = el.scrubberWrap.clientWidth || 200;
    const halfW = Math.ceil((el.scrubberPreview.offsetWidth || 210) / 2) + 6;
    const minX = Math.min(wrapW / 2, halfW);
    const maxX = Math.max(wrapW / 2, wrapW - halfW);
    const posX = Math.max(minX, Math.min(maxX, ratio * wrapW));
    el.scrubberPreview.style.left = `${posX.toFixed(1)}px`;
  }

  function hideScrubberPreview() {
    if (el.scrubberPreview) el.scrubberPreview.classList.remove("show");
  }

  el.scrubber.addEventListener("pointerdown", () => {
    scrubberDragging = true;
    showScrubberPreview(el.scrubber.value);
  });
  el.scrubber.addEventListener("pointermove", e => {
    if (scrubberDragging) {
      showScrubberPreview(el.scrubber.value);
      return;
    }
    if (e.pointerType === "mouse") {
      const rect = el.scrubber.getBoundingClientRect();
      if (rect.width > 10) {
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const hoverCut = Math.round(1 + ratio * (TOTAL_CUTS - 1));
        showScrubberPreview(hoverCut);
      }
    }
  });
  el.scrubber.addEventListener("pointerleave", () => {
    if (!scrubberDragging) hideScrubberPreview();
  });
  el.scrubber.addEventListener("pointerup", () => {
    scrubberDragging = false;
    hideScrubberPreview();
  });
  el.scrubber.addEventListener("input", () => {
    el.jumpInput.value = el.scrubber.value;
    showScrubberPreview(el.scrubber.value);
  });
  el.scrubber.addEventListener("change", () => {
    scrubberDragging = false;
    hideScrubberPreview();
    goToCut(el.scrubber.value);
    el.scrubber.blur();
  });
  el.scrubber.addEventListener("blur", () => {
    scrubberDragging = false;
    hideScrubberPreview();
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

  // Sidebar search & tabs (Episodes / Bookmarks / Notes)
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

  function setSideTab(tab) {
    state.sideTab = tab;
    [
      [el.tabEpisodes, tab === "episodes"],
      [el.tabBookmarks, tab === "bookmarks"],
      [el.tabNotes, tab === "notes"]
    ].forEach(([node, on]) => {
      if (!node) return;
      node.classList.toggle("active", on);
      node.setAttribute("aria-selected", String(on));
    });
    renderSidebar();
  }

  el.tabEpisodes.addEventListener("click", () => setSideTab("episodes"));
  el.tabBookmarks.addEventListener("click", () => setSideTab("bookmarks"));
  if (el.tabNotes) el.tabNotes.addEventListener("click", () => setSideTab("notes"));

  el.sidebarList.addEventListener("click", e => {
    if (e.target.closest("#btnSidebarClearSearch")) {
      state.searchQuery = "";
      if (el.searchInput) {
        el.searchInput.value = "";
        el.searchInput.focus();
      }
      renderSidebar();
      return;
    }
    if (e.target.closest("#btnToggleBmReview")) {
      setReviewMode(!state.reviewMode);
      return;
    }
    if (e.target.closest("#btnCopyAllNotes")) {
      copyAllNotes();
      return;
    }
    if (e.target.closest("#btnExportNotesTxt")) {
      exportNotesTxt();
      return;
    }
    const rmBtn = e.target.closest("[data-bm-remove]");
    if (rmBtn) {
      e.stopPropagation();
      toggleBookmark(parseInt(rmBtn.dataset.bmRemove, 10));
      return;
    }
    const rmNoteBtn = e.target.closest("[data-note-remove]");
    if (rmNoteBtn) {
      e.stopPropagation();
      const cutNum = parseInt(rmNoteBtn.dataset.noteRemove, 10);
      delete state.notes[cutNum];
      if (cutNum === state.currentNum) {
        el.noteInput.value = "";
        updateNoteUI();
      }
      if (state.mode === "webtoon") {
        const row = document.getElementById(`wt-note-row-${cutNum}`);
        const inp = row ? row.querySelector(`[data-wt-note-input="${cutNum}"]`) : null;
        if (inp) inp.value = "";
        if (row) row.classList.remove("show");
        const toggleBtn = el.webtoonView.querySelector(`[data-wt-note="${cutNum}"]`);
        if (toggleBtn) toggleBtn.classList.remove("active");
      }
      saveState({ preserveLastCut: state.resumePending });
      renderSidebar();
      showToast(`${pad3(cutNum)}컷 메모를 삭제했어요`);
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
    const qWidth = e.target.closest("[data-wt-quick-width]");
    if (qWidth) {
      state.wtWidth = qWidth.dataset.wtQuickWidth;
      applyWebtoonComfortUI();
      saveState({ preserveLastCut: state.resumePending });
      return;
    }

    if (e.target.closest("#btnWtQuickSeamless")) {
      state.wtSeamless = !state.wtSeamless;
      applyWebtoonComfortUI();
      saveState({ preserveLastCut: state.resumePending });
      showToast(state.wtSeamless ? "심리스 보기를 켰어요" : "일반 카드 보기로 전환했어요");
      return;
    }

    if (e.target.closest("#btnWtQuickAuto")) {
      state.wtAutoAppend = !state.wtAutoAppend;
      applyWebtoonComfortUI();
      attachWebtoonAutoSentinel();
      saveState({ preserveLastCut: state.resumePending });
      showToast(state.wtAutoAppend ? "다음 화 자동 이어보기를 켰어요" : "다음 화 자동 이어보기를 껐어요");
      return;
    }

    if (e.target.closest("#btnWtQuickImmersive")) {
      setImmersive(!state.immersive);
      return;
    }

    const linkBtn = e.target.closest("[data-wt-link]");
    if (linkBtn) {
      const cutNum = parseInt(linkBtn.dataset.wtLink, 10);
      if (cutNum >= 1 && cutNum <= TOTAL_CUTS) {
        copyUrlWithHash(`#cut=${cutNum}&mode=webtoon`, `${pad3(cutNum)}컷 웹툰 링크를 복사했어요! 🔗`);
      }
      return;
    }

    const bmBtn = e.target.closest("[data-wt-bm]");
    if (bmBtn) { toggleBookmark(parseInt(bmBtn.dataset.wtBm, 10)); return; }

    const noteBtn = e.target.closest("[data-wt-note]");
    if (noteBtn) {
      const cutNum = parseInt(noteBtn.dataset.wtNote, 10);
      const row = document.getElementById(`wt-note-row-${cutNum}`);
      if (row) {
        const opening = !row.classList.contains("show");
        row.classList.toggle("show", opening);
        if (opening) {
          const inp = row.querySelector(`[data-wt-note-input="${cutNum}"]`);
          if (inp) inp.focus();
        }
      }
      return;
    }

    const noteClearBtn = e.target.closest("[data-wt-note-clear]");
    if (noteClearBtn) {
      const cutNum = parseInt(noteClearBtn.dataset.wtNoteClear, 10);
      delete state.notes[cutNum];
      const row = document.getElementById(`wt-note-row-${cutNum}`);
      const inp = row ? row.querySelector(`[data-wt-note-input="${cutNum}"]`) : null;
      if (inp) inp.value = "";
      if (row) row.classList.remove("show");
      const toggleBtn = el.webtoonView.querySelector(`[data-wt-note="${cutNum}"]`);
      if (toggleBtn) toggleBtn.classList.remove("active");
      if (cutNum === state.currentNum) {
        el.noteInput.value = "";
        updateNoteUI();
      }
      saveState({ preserveLastCut: state.resumePending });
      renderSidebar();
      showToast(`${pad3(cutNum)}컷 메모를 지웠어요`);
      return;
    }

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
      return;
    }

    // Tapping a comic image area in Webtoon mode toggles Immersive UI cleanly (respects state.tapNav)
    const imgWrap = e.target.closest("[data-wt-tap-immersive]");
    if (imgWrap && state.tapNav && !e.target.closest("button, a, input, .wt-note-row")) {
      setImmersive(!state.immersive, true);
    }
  });

  el.webtoonView.addEventListener("input", e => {
    const inp = e.target.closest("[data-wt-note-input]");
    if (!inp) return;
    const cutNum = parseInt(inp.dataset.wtNoteInput, 10);
    const val = inp.value.trim();
    if (val) state.notes[cutNum] = val;
    else delete state.notes[cutNum];
    const toggleBtn = el.webtoonView.querySelector(`[data-wt-note="${cutNum}"]`);
    if (toggleBtn) toggleBtn.classList.toggle("active", Boolean(val));
    if (cutNum === state.currentNum) {
      el.noteInput.value = val;
      updateNoteUI();
    }
    saveState({ preserveLastCut: state.resumePending });
    renderSidebar();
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

  // Modals close & interactions (guard against drag-out & rapid double-click layout-shift click-through)
  ALL_MODALS.forEach(modal => {
    let downOnBackdrop = false;
    modal.addEventListener("pointerdown", e => {
      downOnBackdrop = e.target === modal;
    });
    modal.addEventListener("click", e => {
      const ok = downOnBackdrop && e.target === modal && Date.now() >= suppressModalBackdropUntil;
      downOnBackdrop = false;
      if (ok) closeModal(modal);
    });
  });

  el.btnGridClose.addEventListener("click", () => closeModal(el.gridModal));
  el.btnTipClose.addEventListener("click", () => closeModal(el.tipModal));
  el.btnQuizClose.addEventListener("click", () => closeModal(el.quizModal));
  if (el.btnQuizShareLink) {
    el.btnQuizShareLink.addEventListener("click", () => {
      const modeVal = (el.quizModeSelect && el.quizModeSelect.value) || "all";
      const typeSuffix = state.quizType === "dictation" ? "&type=dictation" : "";
      const typeLabel = state.quizType === "dictation" ? "받아쓰기" : "정화 퀴즈";
      if (modeVal === "daily") {
        copyUrlWithHash(`#action=daily${typeSuffix}`, `🔗 오늘의 3문제 ${typeLabel} 과제 링크를 복사했어요!`);
      } else if (modeVal.startsWith("ep-")) {
        const epId = parseInt(modeVal.replace("ep-", ""), 10) || 1;
        copyUrlWithHash(`#ep=${epId}&action=quiz${typeSuffix}`, `🔗 ${epId}화 ${typeLabel} 과제 링크를 복사했어요!`);
      } else {
        copyUrlWithHash(`#action=quiz&scope=all${typeSuffix}`, `🔗 전체 11화 ${typeLabel} 과제 링크를 복사했어요!`);
      }
    });
  }
  if (el.btnQuizBigFont) {
    el.btnQuizBigFont.addEventListener("click", () => {
      state.quizBigFont = !state.quizBigFont;
      syncQuizBigFontUI();
      showToast(state.quizBigFont ? "📺 교실 큰 글씨 퀴즈 모드를 켰어요" : "기본 글씨 크기로 돌아왔어요");
    });
  }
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
  if (el.gridSortSelect) {
    el.gridSortSelect.addEventListener("change", () => {
      state.gridSort = el.gridSortSelect.value || "num-asc";
      renderGridModalBody();
    });
  }
  if (el.btnGridResetFilters) {
    el.btnGridResetFilters.addEventListener("click", () => {
      resetGridFilters();
      showToast("100컷 목록 검색·필터 조건을 초기화했어요");
    });
  }
  el.gridBody.addEventListener("click", e => {
    if (e.target.closest("#btnGridEmptyReset")) {
      resetGridFilters();
      return;
    }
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

  // Shared-Tablet Student Switch & 2-Step Safe Reset Progress options (with Undo recovery)
  if (el.btnSwitchStudentReset) {
    el.btnSwitchStudentReset.addEventListener("click", () => {
      handleTwoStepConfirm(
        el.btnSwitchStudentReset,
        "⚠️ 한 번 더 눌러 기록 비우고 다음 학생으로 전환",
        () => switchToNextStudent()
      );
    });
  }

  el.btnResetReadOnly.addEventListener("click", () => {
    handleTwoStepConfirm(el.btnResetReadOnly, "⚠️ 한 번 더 눌러 읽음 기록 초기화 확인", () => {
      const snap = captureResetSnapshot();
      state.readSet.clear();
      state.savedLastCut = 1;
      state.celebratedAllRead = false;
      closeModal(el.resetModal);
      goToCut(1);
      showToast("읽음 기록과 이어보기 위치를 초기화했어요", {
        actionLabel: "되돌리기",
        duration: 6000,
        onAction: () => restoreResetSnapshot(snap)
      });
    });
  });

  el.btnResetQuizzesOnly.addEventListener("click", () => {
    handleTwoStepConfirm(el.btnResetQuizzesOnly, "⚠️ 한 번 더 눌러 퀴즈·오답 기록 초기화 확인", () => {
      const snap = captureResetSnapshot();
      state.quizPassed = {};
      state.wrongQuizzes = { choice: [], dictation: [] };
      if (state.studyStreak) state.studyStreak.dailyDoneDate = "";
      saveState({ preserveLastCut: state.resumePending });
      updateQuizModeOptions();
      updateProgressUI();
      renderSidebar();
      if (state.homeOpen && window.otaHooks && window.otaHooks.renderHomeView) window.otaHooks.renderHomeView();
      closeModal(el.resetModal);
      showToast("퀴즈 정화 및 오답 복습 기록을 초기화했어요", {
        actionLabel: "되돌리기",
        duration: 6000,
        onAction: () => restoreResetSnapshot(snap)
      });
    });
  });

  el.btnResetClassroomOnly.addEventListener("click", () => {
    handleTwoStepConfirm(el.btnResetClassroomOnly, "⚠️ 한 번 더 눌러 수업 도구 초기화 확인", () => {
      const snap = captureResetSnapshot();
      state.drawByCut = {};
      state.masksByCut = {};
      state.drawStrokes = [];
      Object.keys(drawUndoByCut).forEach(k => delete drawUndoByCut[k]);
      Object.keys(drawRedoByCut).forEach(k => delete drawRedoByCut[k]);
      state.classGame = { teamAName: "청팀", teamBName: "백팀", scoreA: 0, scoreB: 0, timerPreset: 15, bigTimer: true, pickerMax: 28 };
      redrawStrokes();
      updateDrawRedoBtn();
      if (window.otaHooks && window.otaHooks.onClassroomReset) window.otaHooks.onClassroomReset();
      saveState({ preserveLastCut: state.resumePending });
      closeModal(el.resetModal);
      showToast("수업용 가림막·판서·점수판을 모두 초기화했어요", {
        actionLabel: "되돌리기",
        duration: 6000,
        onAction: () => restoreResetSnapshot(snap)
      });
    });
  });

  el.btnResetEverything.addEventListener("click", () => {
    handleTwoStepConfirm(el.btnResetEverything, "⚠️ 정말 전체 기록을 지울까요? 한 번 더 클릭", () => {
      const snap = captureResetSnapshot();
      state.readSet.clear();
      state.bookmarks.clear();
      state.notes = {};
      state.quizPassed = {};
      state.wrongQuizzes = { choice: [], dictation: [] };
      state.studyStreak = { count: 0, lastDate: "", dailyDoneDate: "" };
      state.flashMastered = [];
      state.drawByCut = {};
      state.masksByCut = {};
      state.drawStrokes = [];
      Object.keys(drawUndoByCut).forEach(k => delete drawUndoByCut[k]);
      Object.keys(drawRedoByCut).forEach(k => delete drawRedoByCut[k]);
      state.classGame = { teamAName: "청팀", teamBName: "백팀", scoreA: 0, scoreB: 0, timerPreset: 15, bigTimer: true, pickerMax: 28 };
      state.studentName = "";
      state.savedLastCut = 1;
      state.celebratedAllRead = false;
      state.reviewMode = false;
      state.skipIntro = false;
      redrawStrokes();
      updateDrawRedoBtn();
      if (window.otaHooks && window.otaHooks.onClassroomReset) window.otaHooks.onClassroomReset();
      updateQuizModeOptions();
      if (state.homeOpen && window.otaHooks && window.otaHooks.renderHomeView) window.otaHooks.renderHomeView();
      closeModal(el.resetModal);
      goToCut(1);
      showToast("모든 학습 및 수업 기록을 깨끗하게 초기화했어요", {
        actionLabel: "되돌리기",
        duration: 6500,
        onAction: () => restoreResetSnapshot(snap)
      });
    });
  });

  function trapFocusInContainer(containerEl, e) {
    if (!containerEl) return;
    const focusables = Array.from(containerEl.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'))
      .filter(node => node.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!containerEl.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // Keyboard Shortcuts (Respects modifier keys, inputs, focused buttons, modal focus trap & layered Esc)
  document.addEventListener("keydown", e => {
    // 앱 설치·QR 창이 떠 있으면 만화 단축키를 쓰지 않는다
    if (document.querySelector(".yq-back, .ysi-back")) return;

    // First-Launch Full-Screen App Introduction keyboard handling (Escape + Tab Focus Trap + F Fullscreen)
    if (state.introOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeIntroScreen({ targetCut: state.savedLastCut > 1 ? state.savedLastCut : 1 });
      } else if (e.key === "Tab") {
        trapFocusInContainer(el.appIntroScreen, e);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "f") {
        const t = e.target && e.target.tagName;
        if (t !== "INPUT" && t !== "TEXTAREA" && t !== "SELECT") {
          e.preventDefault();
          toggleFullscreen();
        }
      }
      return;
    }

    // Modal Focus Trap on Tab
    const openM = getOpenModal();
    if (openM && e.key === "Tab") {
      trapFocusInContainer(openM, e);
      return;
    }

    // Read Settings Popover Focus Trap on Tab
    if (!openM && el.readSettingsPopover.classList.contains("show") && e.key === "Tab") {
      trapFocusInContainer(el.readSettingsPopover, e);
      return;
    }

    // Layered Escape closing (1 layer per press!)
    if (e.key === "Escape") {
      if (el.readSettingsPopover.classList.contains("show")) { closeReadSettings({ restoreFocus: true }); return; }
      if (el.morePopover.classList.contains("show")) { closeMoreMenu({ restoreFocus: true }); return; }
      if (openM) { closeModal(openM); return; }
      if (state.loupeActive && window.otaHooks && window.otaHooks.setLoupeMode) { window.otaHooks.setLoupeMode(false); return; }
      if (state.drawActive) { setDrawMode(false); return; }
      if (state.homeOpen && window.otaHooks && window.otaHooks.setHomeOpen) { window.otaHooks.setHomeOpen(false); return; }
      if (isMobile() && !el.sidebar.classList.contains("collapsed")) { setSidebarOpen(false); return; }
      if (state.isFullscreen) { setFullscreen(false); return; }
      if (state.immersive) { setImmersive(false); return; }
      if (state.autoplayActive) { stopAutoplay(); showToast("자동 넘김을 중지했어요"); return; }
      if (state.presenter) { setPresenter(false); showToast("수업 모드를 종료했어요"); return; }
      return;
    }

    // Dictation TTS replay shortcut (Alt+R) inside open quiz modal (works even while focus is in/out of input)
    if (openM === el.quizModal && state.quizType === "dictation" && e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "r") {
      const speakBtn = document.getElementById("btnDictSpeak");
      if (speakBtn) {
        e.preventDefault();
        speakBtn.click();
      }
      return;
    }

    // Draw mode Undo/Redo shortcuts (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z) when not typing in an input
    const tag = e.target.tagName;
    const isEditingField = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.target.isContentEditable;
    if (state.drawActive && !openM && !isEditingField && (e.ctrlKey || e.metaKey) && !e.altKey) {
      const modKey = e.key.toLowerCase();
      if (!e.shiftKey && modKey === "z") {
        e.preventDefault();
        if (performDrawUndo()) showToast("직전 판서·가림막을 되돌렸어요 ↩");
        return;
      }
      if (modKey === "y" || (e.shiftKey && modKey === "z")) {
        e.preventDefault();
        if (performDrawRedo()) showToast("취소한 판서를 다시 실행했어요 ↪");
        return;
      }
    }

    // Do NOT hijack other browser shortcuts (Ctrl+F, Ctrl+P, Alt+Left, etc.)
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Do NOT trigger shortcuts while typing in inputs/selects/textareas
    if (isEditingField) return;

    // Pause shortcuts while a modal is open (except ? toggling shortcuts modal & quiz shortcuts)
    if (openM) {
      if (e.key === "?" && openM === el.shortcutsModal) {
        e.preventDefault();
        closeModal(el.shortcutsModal);
        return;
      }
      if (openM === el.quizModal) {
        const qKey = e.key.toLowerCase();
        if (state.quizType !== "dictation" && state.quizSession) {
          const s = state.quizSession;
          if (!s.answered && /^[1-4]$/.test(e.key)) {
            const btn = el.quizBody.querySelector(`.quiz-choice-btn[data-choice="${parseInt(e.key, 10) - 1}"]:not(:disabled)`);
            if (btn) {
              e.preventDefault();
              btn.click();
            }
            return;
          }
          if (!s.answered && qKey === "h") {
            const hintBtn = document.getElementById("btnQuizHint");
            if (hintBtn && !hintBtn.disabled) {
              e.preventDefault();
              hintBtn.click();
            }
            return;
          }
          if (s.answered && qKey === "v") {
            const jumpBtn = document.getElementById("btnQuizTipJump");
            if (jumpBtn && jumpBtn.style.display !== "none") {
              e.preventDefault();
              jumpBtn.click();
            }
            return;
          }
          if (s.answered && (e.key === "Enter" || e.key === " ")) {
            const nextBtn = document.getElementById("btnQuizNext");
            if (nextBtn && nextBtn.style.display !== "none") {
              e.preventDefault();
              nextBtn.click();
            }
            return;
          }
        } else if (state.quizType === "dictation") {
          if (qKey === "v") {
            const jumpBtn = document.getElementById("btnDictTipJump");
            if (jumpBtn && jumpBtn.style.display !== "none") {
              e.preventDefault();
              jumpBtn.click();
            }
            return;
          }
          if (qKey === "r") {
            const speakBtn = document.getElementById("btnDictSpeak");
            if (speakBtn) {
              e.preventDefault();
              speakBtn.click();
            }
            return;
          }
        }
      }
      if (openM === el.flashModal && window.otaHooks && window.otaHooks.handleFlashKey) {
        if (window.otaHooks.handleFlashKey(e)) return;
      }
      return;
    }

    // Let focused buttons/links handle Space naturally without double-triggering slide navigation
    if (e.key === " " && e.target.closest("button, a")) return;

    const k = e.key.toLowerCase();
    if (state.mode === "slide" && !state.homeOpen) {
      if (e.key === "ArrowLeft") { e.preventDefault(); stepCut(-1); return; }
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); stepCut(1); return; }
      if (e.key === "Home") { e.preventDefault(); goToCut(1); return; }
      if (e.key === "End") { e.preventDefault(); goToCut(TOTAL_CUTS); return; }
      if (k === "z") { resetZoom(); return; }
      if (e.key === "+" || e.key === "=") { setZoom(state.zoom + 0.25); return; }
      if (e.key === "-") { setZoom(state.zoom - 0.25); return; }
      if (k === "d") { setDrawMode(!state.drawActive); return; }
      if (k === "s") { setSpreadMode(!state.spreadMode); return; }
      if (k === "l" && window.otaHooks && window.otaHooks.setLoupeMode) { window.otaHooks.setLoupeMode(!state.loupeActive); return; }
    } else if (state.mode === "webtoon" && !state.homeOpen) {
      if (e.key === "Home") {
        e.preventDefault();
        el.webtoonView.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        el.webtoonView.scrollTo({ top: el.webtoonView.scrollHeight, behavior: "smooth" });
        return;
      }
    }

    if (e.key === "[") {
      const curEp = getCutByNum(state.currentNum).ep;
      if (curEp > 1) goToCut(getEpById(curEp - 1).start);
    } else if (e.key === "]") {
      const curEp = getCutByNum(state.currentNum).ep;
      if (curEp < EPISODES.length) goToCut(getEpById(curEp + 1).start);
    } else if (k === "i") {
      setImmersive(!state.immersive);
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
    } else if (k === "k") {
      if (window.otaHooks && window.otaHooks.openFlashcards) window.otaHooks.openFlashcards();
    } else if (k === "c") {
      if (window.otaHooks && window.otaHooks.openBestiary) window.otaHooks.openBestiary();
    } else if (k === "m") {
      setMode(state.mode === "slide" ? "webtoon" : "slide");
    } else if (e.key === "?") {
      e.preventDefault();
      openModal(el.shortcutsModal);
    }
  });

  // Classroom Drawing Pointer Events (Pen, Straight Line / Shift+Drag, Stroke Eraser)
  function getNormPoint(e) {
    const rect = el.drawCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height)
    };
  }

  let erasingNow = false;
  let eraserGestureSnapshot = null;
  let eraserDidRemove = false;
  let currentStrokeStraight = false;
  let currentStrokeStartPt = null;

  function applyEraserAtEvent(e) {
    const rect = el.drawCanvas.getBoundingClientRect();
    const pt = getNormPoint(e);
    const { remaining, removedCount } = eraseStrokesAtPoint(state.drawStrokes, pt, rect.width, rect.height);
    if (removedCount > 0) {
      if (!eraserDidRemove && eraserGestureSnapshot) {
        pushDrawUndoSnapshot(getAnnotationKey(), eraserGestureSnapshot);
        delete drawRedoByCut[getAnnotationKey()];
        updateDrawRedoBtn();
      }
      eraserDidRemove = true;
      state.drawStrokes = remaining;
      redrawStrokes();
    }
  }

  el.drawCanvas.addEventListener("pointerdown", e => {
    if (!state.drawActive) return;
    if (state.drawTool === "eraser") {
      e.preventDefault();
      el.drawCanvas.setPointerCapture(e.pointerId);
      erasingNow = true;
      eraserDidRemove = false;
      eraserGestureSnapshot = cloneDrawStrokes(state.drawStrokes);
      applyEraserAtEvent(e);
      return;
    }
    if (state.drawTool !== "pen") return;
    e.preventDefault();
    el.drawCanvas.setPointerCapture(e.pointerId);
    const key = getAnnotationKey();
    pushDrawUndoSnapshot(key, cloneDrawStrokes(state.drawStrokes));
    delete drawRedoByCut[key];
    updateDrawRedoBtn();
    drawingNow = true;
    currentStrokeStartPt = getNormPoint(e);
    currentStrokeStraight = Boolean(state.drawStraight || e.shiftKey);
    currentStroke = { pen: state.drawPen, scale: state.drawWidthScale, points: [currentStrokeStartPt] };
    state.drawStrokes.push(currentStroke);
  });

  el.drawCanvas.addEventListener("pointermove", e => {
    if (erasingNow) {
      e.preventDefault();
      applyEraserAtEvent(e);
      return;
    }
    if (!drawingNow || !currentStroke) return;
    e.preventDefault();
    const pt = getNormPoint(e);
    if (currentStrokeStraight || e.shiftKey) {
      currentStroke.points = [currentStrokeStartPt || currentStroke.points[0], pt];
    } else {
      currentStroke.points.push(pt);
    }
    redrawStrokes();
  });

  const finishStroke = () => {
    if (erasingNow) {
      erasingNow = false;
      eraserGestureSnapshot = null;
      if (eraserDidRemove) {
        syncCurrentCutStrokes();
      }
      eraserDidRemove = false;
      return;
    }
    if (!drawingNow) return;
    drawingNow = false;
    currentStroke = null;
    currentStrokeStraight = false;
    currentStrokeStartPt = null;
    syncCurrentCutStrokes();
  };
  el.drawCanvas.addEventListener("pointerup", finishStroke);
  el.drawCanvas.addEventListener("pointercancel", finishStroke);

  // One-Handed Tap Zones (Left 28% = Prev, Center 44% = Immersive Toggle, Right 28% = Next)
  let singleTapTimer = null;
  let lastTouchEndTs = 0;

  function isInteractiveFrameTarget(target) {
    return Boolean(target && target.closest("button, a, input, select, .draw-toolbar, .ep-end-chip, .zoom-float-pill, .autoplay-pill, .error-actions, .spread-pane-bar, .mask-box, .mask-box-del"));
  }

  function handleTapZone(clientX) {
    if (!state.tapNav || state.drawActive || state.loupeActive || state.zoom > 1.05 || state.mode !== "slide") return;
    const rect = el.imgFrame.getBoundingClientRect();
    const ratio = (clientX - rect.left) / Math.max(1, rect.width);
    if (ratio < 0.28) {
      stepCut(-1);
      showTapZoneFlash("left", "←");
    } else if (ratio > 0.72) {
      stepCut(1);
      showTapZoneFlash("right", "→");
    } else {
      setImmersive(!state.immersive, true);
      showTapZoneFlash("center", state.immersive ? "몰입 모드" : "메뉴 표시");
    }
  }

  function scheduleTapZoneOrDoubleZoom(clientX, isDouble) {
    clearTimeout(singleTapTimer);
    if (isDouble) {
      if (state.zoom > 1.05) resetZoom();
      else setZoom(1.75);
      return;
    }
    singleTapTimer = setTimeout(() => {
      handleTapZone(clientX);
    }, 220);
  }

  // Touch Swipe + Pinch-to-Zoom + Zoomed Pan + One-Handed Tap Zones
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
    if (state.drawActive || state.loupeActive) return;
    if (e.touches.length === 2) {
      wasPinching = true;
      touchDragging = false;
      clearTimeout(singleTapTimer);
      pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
      pinchStartZoom = state.zoom;
      setStageDragging(true);
      return;
    }
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchOriginPanX = state.panX;
      touchOriginPanY = state.panY;
      touchDragging = true;
      if (state.zoom > 1.05) setStageDragging(true);
    }
  }, { passive: true });

  el.imgFrame.addEventListener("touchmove", e => {
    if (state.drawActive || state.loupeActive) return;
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
    if (state.drawActive || state.loupeActive) return;
    if (window.otaHooks && window.otaHooks.wasLongPressLoupe && window.otaHooks.wasLongPressLoupe()) {
      touchDragging = false;
      clearTimeout(singleTapTimer);
      return;
    }
    setStageDragging(false);
    lastTouchEndTs = Date.now();

    if (wasPinching) {
      if (e.touches.length === 0) wasPinching = false;
      touchDragging = false;
      return;
    }
    if (!touchDragging) return;
    touchDragging = false;

    if (e.touches.length === 0 && e.changedTouches.length === 1) {
      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const dx = endX - touchStartX;
      const dy = endY - touchStartY;

      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        if (isInteractiveFrameTarget(e.target)) return;
        const now = Date.now();
        if (now - lastTapTime < 260) {
          lastTapTime = 0;
          scheduleTapZoneOrDoubleZoom(endX, true);
          return;
        }
        lastTapTime = now;
        scheduleTapZoneOrDoubleZoom(endX, false);
        return;
      }

      // Single-finger swipe when not zoomed
      if (state.zoom <= 1.05 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        clearTimeout(singleTapTimer);
        if (dx < 0) stepCut(1);
        else stepCut(-1);
      }
    }
  }, { passive: true });

  // Mouse Drag Pan (when zoomed) + Mouse Click Tap Zones + Double-click Zoom
  let mouseDragging = false;
  let mouseDidDrag = false;
  let mouseStartX = 0, mouseStartY = 0;
  let mouseOriginPanX = 0, mouseOriginPanY = 0;

  el.spreadStage.addEventListener("mousedown", e => {
    if (state.drawActive || state.loupeActive || state.zoom <= 1.05 || e.button !== 0) return;
    if (isInteractiveFrameTarget(e.target)) return;
    mouseDragging = true;
    mouseDidDrag = false;
    mouseStartX = e.clientX;
    mouseStartY = e.clientY;
    mouseOriginPanX = state.panX;
    mouseOriginPanY = state.panY;
    setStageDragging(true);
    e.preventDefault();
  });

  window.addEventListener("mousemove", e => {
    if (!mouseDragging || state.zoom <= 1.05) return;
    const dx = e.clientX - mouseStartX;
    const dy = e.clientY - mouseStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) mouseDidDrag = true;
    state.panX = mouseOriginPanX + dx;
    state.panY = mouseOriginPanY + dy;
    clampPan();
    applyTransform();
  });

  window.addEventListener("mouseup", () => {
    if (!mouseDragging) return;
    mouseDragging = false;
    setStageDragging(false);
  });

  el.imgFrame.addEventListener("click", e => {
    if (Date.now() - lastTouchEndTs < 500) return;
    if (mouseDidDrag) { mouseDidDrag = false; return; }
    if (state.drawActive || state.loupeActive || state.zoom > 1.05 || isInteractiveFrameTarget(e.target)) return;
    if (e.detail >= 2) {
      scheduleTapZoneOrDoubleZoom(e.clientX, true);
      return;
    }
    scheduleTapZoneOrDoubleZoom(e.clientX, false);
  });

  el.imgFrame.addEventListener("dblclick", e => {
    if (state.drawActive || state.loupeActive || isInteractiveFrameTarget(e.target)) return;
    scheduleTapZoneOrDoubleZoom(e.clientX, true);
  });

  // Wheel: Ctrl/Meta + Wheel = Zoom, Plain Wheel = Cut Navigation (throttled smoothly)
  let lastWheelNavTs = 0;
  el.imgFrame.addEventListener("wheel", e => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(state.zoom + (e.deltaY < 0 ? 0.18 : -0.18));
      return;
    }
    if (!state.wheelNav || state.mode !== "slide" || state.drawActive || state.loupeActive || state.zoom > 1.05) return;
    if (Math.abs(e.deltaY) < 18) return;
    e.preventDefault();
    const now = Date.now();
    if (now - lastWheelNavTs < 260) return;
    lastWheelNavTs = now;
    if (e.deltaY > 0) stepCut(1);
    else stepCut(-1);
  }, { passive: false });

  // Window resize, tablet orientationchange & Hashchange
  let resizeRaf = null;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(handleResize);
  });

  let orientationTimer = null;
  window.addEventListener("orientationchange", () => {
    clearTimeout(orientationTimer);
    orientationTimer = setTimeout(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(handleResize);
    }, 120);
  });

  window.addEventListener("hashchange", () => {
    const parsed = parseHash();
    if (!parsed) return;
    if (state.introOpen) closeIntroScreen({ skipStartCut: true });
    if (parsed.mode && parsed.mode !== state.mode) {
      setMode(parsed.mode, { skipGoTo: true });
    }
    if (parsed.cut && parsed.cut !== state.currentNum) {
      goToCut(parsed.cut, { skipHash: true });
    }
    if (parsed.action) dispatchHashAction(parsed);
  });

  // Network offline / online feedback & background tab autoplay protection + Wake Lock sync
  window.addEventListener("offline", () => {
    showToast("📴 오프라인 모드로 전환됐어요. 저장된 컷은 인터넷 없이도 볼 수 있어요.", { duration: 3600 });
  });
  window.addEventListener("online", () => {
    showToast("🌐 인터넷에 다시 연결되었어요!");
  });

  let autoplayPausedByHidden = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (state.autoplayActive) {
        stopAutoplay();
        autoplayPausedByHidden = true;
      }
      syncWakeLock();
    } else {
      syncWakeLock();
      if (autoplayPausedByHidden) {
        autoplayPausedByHidden = false;
        showToast("다른 화면으로 전환되어 자동 넘김을 안전하게 일시 중지했어요");
      }
    }
  });
}

function dispatchHashAction(parsed) {
  if (!parsed || !parsed.action) return;
  const action = parsed.action;
  if (action === "quiz") {
    if (parsed.quizType === "dictation" || parsed.quizType === "choice") {
      state.quizType = parsed.quizType;
    }
    const targetMode = parsed.scope === "all"
      ? "all"
      : (parsed.ep ? `ep-${parsed.ep}` : `ep-${getCutByNum(state.currentNum).ep}`);
    openQuizModal(targetMode);
  } else if (action === "daily") {
    if (parsed.quizType === "dictation" || parsed.quizType === "choice") {
      state.quizType = parsed.quizType;
    }
    openQuizModal("daily");
  } else if (action === "bestiary" && window.otaHooks && window.otaHooks.openBestiary) {
    window.otaHooks.openBestiary();
  } else if (action === "flashcards" && window.otaHooks && window.otaHooks.openFlashcards) {
    window.otaHooks.openFlashcards(parsed.ep ? `ep-${parsed.ep}` : "all");
  } else if (action === "sheet" && window.otaHooks && window.otaHooks.openStudySheet) {
    window.otaHooks.openStudySheet(parsed.ep ? `ep-${parsed.ep}` : "all");
  }
}

// --------------------------------------------------------------------------
// PWA Service Worker Registration & Update Notification (HTTP/HTTPS only — silent skip on file://)
// --------------------------------------------------------------------------
let swUpdateNotified = false;
function notifySwUpdateAvailable() {
  if (swUpdateNotified) return;
  swUpdateNotified = true;
  showToast("✨ 새 버전이 준비됐어요! 새로고침하면 바로 적용돼요.", {
    actionLabel: "새로고침",
    duration: 9000,
    onAction: () => window.location.reload()
  });
}

function registerServiceWorker() {
  try {
    if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController) notifySwUpdateAvailable();
      });
      navigator.serviceWorker.register("./sw.js").then(reg => {
        if (!reg) return;
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              notifySwUpdateAvailable();
            }
          });
        });
      }).catch(() => {});
    }
  } catch (e) {}
}

// --------------------------------------------------------------------------
// Initialization
// --------------------------------------------------------------------------
function init() {
  loadState();
  syncReadingSettingControls();
  initStaticBindings();
  bindEvents();
  updateFullscreenUI();
  registerServiceWorker();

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
    goToCut(hashInit.cut || state.savedLastCut || 1, { skipHash: true });
    if (hashInit.action) {
      setTimeout(() => dispatchHashAction(hashInit), 0);
    }
  } else if (!state.skipIntro) {
    // Show First-Launch App Introduction Screen while silently preloading target cut behind it
    const initialCut = state.savedLastCut > 1 ? state.savedLastCut : 1;
    state.introPendingFirstCut = true;
    goToCut(initialCut, { preserveLastCut: true, skipReadMark: true, skipSave: true, skipHash: true });
    openIntroScreen();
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
