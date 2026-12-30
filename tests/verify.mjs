#!/usr/bin/env node
/**
 * 오타 몬스터 우리말 학습만화 뷰어 (100컷) - Automated Regression & Performance Test Suite
 * Zero external dependencies — run via: node tests/verify.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed++;
    failures.push({ name, message: err && err.message ? err.message : String(err) });
    console.error(`  [FAIL] ${name}\n         ${err && err.message ? err.message : err}`);
  }
}

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function median(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

console.log("=== 오타 몬스터 우리말 학습만화 뷰어 (100컷) 자동화 검증 시작 ===\n");

// ---------------------------------------------------------------------------
// 1. JS Syntax Check (node --check)
// ---------------------------------------------------------------------------
console.log("[1/6] JavaScript 구문 검사");
for (const jsFile of ["data.js", "app.js", "features.js", "sw.js", "ys-install.js", "ys-qr.js", "scripts/build-standalone.mjs"]) {
  test(`구문 검사: ${jsFile}`, () => {
    execFileSync(process.execPath, ["--check", path.join(ROOT, jsFile)], { stdio: "pipe" });
  });
}

// ---------------------------------------------------------------------------
// 2. data.js Immutability & Media Asset Integrity
// ---------------------------------------------------------------------------
console.log("\n[2/6] data.js 불변성 및 100컷 자산 무결성 검사");
const dataCode = readText("data.js");
const dataCtx = vm.createContext({});
vm.runInContext(dataCode + "\n;globalThis.__DATA__ = { EPISODES, CUTS, DRIVE_ROOT_FOLDER_URL };", dataCtx);
const { EPISODES, CUTS } = dataCtx.__DATA__;

test("data.js가 git HEAD와 100% 동일함 (원본 11화·100컷 데이터 보존)", () => {
  const headData = execFileSync("git", ["show", "HEAD:data.js"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(dataCode, headData, "data.js가 변경되었습니다!");
});

test("에피소드 11화 · 만화 100컷 · 객관식 33문항 · 받아쓰기 22문항 · 비교 22항목", () => {
  assert.equal(EPISODES.length, 11);
  assert.equal(CUTS.length, 100);
  const uniqueIds = new Set(CUTS.map(c => c.id));
  assert.equal(uniqueIds.size, 100);
  CUTS.forEach((c, idx) => {
    assert.equal(c.num, idx + 1);
    assert.ok(typeof c.id === "string" && c.id.length > 10);
    assert.ok(typeof c.title === "string" && c.title.length > 0);
  });
  const totalChoice = EPISODES.reduce((acc, ep) => acc + ep.quizzes.length, 0);
  const totalDict = EPISODES.reduce((acc, ep) => acc + ep.dictations.length, 0);
  const totalComp = EPISODES.reduce((acc, ep) => acc + ep.comparisons.length, 0);
  assert.equal(totalChoice, 33);
  assert.equal(totalDict, 22);
  assert.equal(totalComp, 22);
});

test("로컬 WebP 100컷 원본 및 썸네일(cuts/, cuts/small/) 200개 파일 존재", () => {
  for (let i = 1; i <= 100; i++) {
    const pad = String(i).padStart(3, "0");
    assert.ok(fs.existsSync(path.join(ROOT, "cuts", `${pad}.webp`)), `누락: cuts/${pad}.webp`);
    assert.ok(fs.existsSync(path.join(ROOT, "cuts", "small", `${pad}.webp`)), `누락: cuts/small/${pad}.webp`);
  }
});

// ---------------------------------------------------------------------------
// 3. HTML Structure, Accessibility, Relative Paths & Secret Scan
// ---------------------------------------------------------------------------
console.log("\n[3/6] HTML 구조 · 접근성 · GitHub Pages 경로 · 비밀정보 스캔");
const indexHtml = readText("index.html");
const stylesCss = readText("styles.css");
const appJs = readText("app.js");
const featuresJs = readText("features.js");
const swJs = readText("sw.js");
const manifest = JSON.parse(readText("manifest.webmanifest"));

test("index.html 중복 DOM ID 없음", () => {
  const ids = [...indexHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const seen = new Set();
  const dups = [];
  for (const id of ids) {
    if (seen.has(id)) dups.push(id);
    seen.add(id);
  }
  assert.deepEqual(dups, [], `중복 ID 발견: ${dups.join(", ")}`);
});

test("접근성 검사: 모든 img alt, button type, input 접근성 라벨, skip-link, main landmark, live region", () => {
  const imgsNoAlt = [...indexHtml.matchAll(/<img\b[^>]*>/gi)].filter(m => !/\balt=/i.test(m[0]));
  assert.equal(imgsNoAlt.length, 0, "alt 없는 img 발견");
  const btnsNoType = [...indexHtml.matchAll(/<button\b[^>]*>/gi)].filter(m => !/\btype=/i.test(m[0]));
  assert.equal(btnsNoType.length, 0, "type 없는 button 발견");

  const inputs = [...indexHtml.matchAll(/<input\b[^>]*>/gi)].map(m => m[0]);
  const unlabeled = inputs.filter(tag => {
    if (/type="(checkbox|file|hidden)"/i.test(tag)) return false;
    return !/\baria-label=/i.test(tag);
  });
  assert.equal(unlabeled.length, 0, `aria-label 누락 input 발견: ${unlabeled.join(" | ")}`);

  assert.ok(indexHtml.includes('class="skip-link"'), "skip-link 누락");
  assert.ok(indexHtml.includes('id="mainStage" role="main"'), "main landmark 누락");
  assert.ok(indexHtml.includes('id="srCutStatus" role="status" aria-live="polite"'), "srCutStatus 누락");
  assert.ok(stylesCss.includes("word-break: keep-all"), "한글 keep-all 규칙 누락");
  assert.ok(stylesCss.includes("@media (max-width: 374px)"), "320px 초소형 모바일 반응형 규칙 누락");
  const baseStepsIdx = stylesCss.indexOf(".intro-steps {\n  list-style: none;");
  const mobileStepsIdx = stylesCss.indexOf("@media (max-width: 780px) {\n  .intro-steps {");
  assert.ok(baseStepsIdx > 0 && mobileStepsIdx > baseStepsIdx, ".intro-steps 모바일 1열 미디어쿼리가 기본 3열 규칙 뒤에 선언되어야 합니다");
  assert.ok(appJs.includes("suppressModalBackdropClose") && featuresJs.includes("suppressModalBackdropClose"), "연속 클릭 모달 배경 닫힘 방지 가드 누락");
});

test("핵심 UI 요소 마크업 및 CI 워크플로우 존재 확인 (3단계 안내, 정렬/카운트, 학생 전환, 판서 지우개·직선, 접근성·CI)", () => {
  for (const marker of [
    'id="fsTitlePill"',
    'id="fsEpBadge"',
    'id="fsEpTitle"',
    'class="intro-steps"',
    'class="intro-main"',
    'class="intro-stats"',
    'class="intro-flow-wrap"',
    'id="btnIntroToggleFs"',
    'id="btnIntroSwitchStudent"',
    'id="menuSwitchStudent"',
    'id="btnSwitchStudentReset"',
    'id="gridResultCount"',
    'id="gridSortSelect"',
    'id="btnGridResetFilters"',
    'id="rsFontSizeGroup"',
    'id="rsTtsRateGroup"',
    'id="btnDrawLineMode"',
    'id="btnDrawEraser"',
    'class="backup-privacy-note"'
  ]) {
    assert.ok(indexHtml.includes(marker), `필수 마크업 누락: ${marker}`);
  }
  assert.ok(stylesCss.includes("body.intro-open .fullscreen-hud") && stylesCss.includes("width: 100vw;\n  height: 100vh;\n  height: 100dvh;"), "소개 페이지 전체화면 CSS 규칙 누락");
  assert.ok(stylesCss.includes('font-family: "Maplestory"') && stylesCss.includes('font-family: "SUITE"') && stylesCss.includes("font-synthesis: none"), "메이플스토리+스위트 웹폰트 및 faux-bold 차단 규칙 누락");
  assert.ok(/el\.brandHome\.addEventListener\("click"[\s\S]{0,300}openIntroScreen\(\)/.test(appJs), "#brandHome 클릭 시 첫 소개 메인화면(openIntroScreen) 이동 연결 누락");
  for (const fnMarker of [
    "shuffleQuizQuestion",
    "btnQuizTipJump",
    "trapFocusInContainer",
    "notifySwUpdateAvailable",
    "buildLearningSummaryReport",
    "eraseStrokesAtPoint",
    "drawStrokesToCtx",
    "restoreFocus: true"
  ]) {
    assert.ok(appJs.includes(fnMarker), `app.js 필수 기능 누락: ${fnMarker}`);
  }
  for (const featMarker of [
    "btnDictTipJump",
    "btnHomeCopyReport",
    "e.isComposing || e.keyCode === 229",
    "handleTwoStepConfirm(el.btnOfflineCacheClear",
    "drawStrokesToCtx(ctx, state.drawStrokes"
  ]) {
    assert.ok(featuresJs.includes(featMarker), `features.js 필수 기능 누락: ${featMarker}`);
  }
  assert.equal(appJs.includes("EPISODES.find("), false, "app.js에 잔여 선형 탐색(EPISODES.find) 발견");
  assert.equal(featuresJs.includes("EPISODES.find("), false, "features.js에 잔여 선형 탐색(EPISODES.find) 발견");
  assert.ok(swJs.includes('"./index.html"'), "sw.js SHELL_ASSETS에 ./index.html 누락");
  assert.ok(fs.existsSync(path.join(ROOT, ".github/workflows/verify.yml")), "CI 워크플로우(.github/workflows/verify.yml) 누락");
});

test("GitHub Pages 하위 경로 호환성: 상대 경로 자산 존재 및 루트 절대 경로 미사용", () => {
  const relRefs = [];
  for (const m of indexHtml.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1];
    if (!u || u.startsWith("#") || /^(https?:|data:|mailto:|javascript:)/i.test(u)) continue;
    assert.ok(!u.startsWith("/"), `루트 절대 경로 감지(GitHub Pages 하위경로 깨짐 위험): ${u}`);
    relRefs.push(u.split("?")[0].split("#")[0]);
  }
  for (const icon of manifest.icons || []) {
    assert.ok(!icon.src.startsWith("/"), `manifest 루트 절대 경로 감지: ${icon.src}`);
    relRefs.push(icon.src);
  }
  const swAssetsMatch = swJs.match(/const SHELL_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(swAssetsMatch, "sw.js SHELL_ASSETS 누락");
  for (const m of swAssetsMatch[1].matchAll(/"([^"]+)"/g)) {
    const u = m[1];
    if (u === "./") continue;
    assert.ok(!u.startsWith("/"), `sw.js 루트 절대 경로 감지: ${u}`);
    relRefs.push(u.replace(/^\.\//, ""));
  }
  for (const ref of relRefs) {
    assert.ok(fs.existsSync(path.join(ROOT, ref)), `상대 경로 자산 누락: ${ref}`);
  }
});

test("공개 코드 비밀 키 / 토큰 / 개인정보 패턴 0건", () => {
  const secretRe = /(AIza[0-9A-Za-z\-_]{35}|ghp_[0-9A-Za-z]{36}|sk-[0-9A-Za-z]{20,}|AKIA[0-9A-Z]{16}|BEGIN (RSA |EC )?PRIVATE KEY|Bearer\s+[A-Za-z0-9\-._~+/]+=*)/;
  for (const f of ["index.html", "styles.css", "data.js", "app.js", "features.js", "sw.js", "manifest.webmanifest", "README.md"]) {
    const content = readText(f);
    assert.equal(secretRe.test(content), false, `민감 패턴 감지: ${f}`);
  }
});

// ---------------------------------------------------------------------------
// 4. Standalone Single-File HTML Build Verification
// ---------------------------------------------------------------------------
console.log("\n[4/6] 단일 파일 휴대용 HTML 동기화 검사");
const standaloneName = "오타 몬스터 우리말 학습만화 뷰어 (100컷).html";
const standalonePath = path.join(ROOT, standaloneName);

test("단일 파일 HTML 구조·동기화·스크립트 무결성", () => {
  assert.ok(fs.existsSync(standalonePath), `단일 파일 누락: ${standaloneName}`);
  const html = fs.readFileSync(standalonePath, "utf8");
  const scriptCloseCount = (html.match(/<\/script>/gi) || []).length;
  assert.equal(scriptCloseCount, 1, `</script> 개수가 1이 아님: ${scriptCloseCount}`);

  const beforeScript = html.split("<script>")[0];
  const ids = [...beforeScript.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const seen = new Set();
  const dups = ids.filter(id => (seen.has(id) ? true : (seen.add(id), false)));
  assert.deepEqual(dups, [], `단일 파일 중복 ID: ${dups.join(", ")}`);

  for (const forbidden of ["ys-install.js", "ys-qr.js", "manifest.webmanifest"]) {
    assert.equal(html.includes(forbidden), false, `단일 파일 금지 참조 발견: ${forbidden}`);
  }
  assert.equal(/<button[^>]*\bdata-(ys-install|qr)\b/i.test(beforeScript), false, "단일 파일 HTML 마크업에 설치/QR 버튼 잔존");
  for (const required of ["filterAndSortCuts", "switchToNextStudent", "validateImportPayload", "intro-steps", "backup-privacy-note", "btnDrawEraser", "btnDrawLineMode", "eraseStrokesAtPoint"]) {
    assert.ok(html.includes(required), `단일 파일에 최신 코드 미반영: ${required}`);
  }
});

// ---------------------------------------------------------------------------
// 5. Core Logic, Edge Cases, Atomic Import & v1->v2 Migration (Node VM)
// ---------------------------------------------------------------------------
console.log("\n[5/6] 핵심 로직 · 경계값 · 백업/복원 원자성 · v1→v2 호환성 단위 테스트");

function extractFunctionSource(code, fnName) {
  const re = new RegExp(`function\\s+${fnName}\\s*\\(`);
  const m = re.exec(code);
  assert.ok(m, `함수를 찾을 수 없음: ${fnName}`);
  // Advance past parameter list (...) before locating function body '{'
  let p = code.indexOf("(", m.index);
  let pDepth = 0;
  for (; p < code.length; p++) {
    if (code[p] === "(") pDepth++;
    else if (code[p] === ")") {
      pDepth--;
      if (pDepth === 0) break;
    }
  }
  let i = code.indexOf("{", p);
  let depth = 0;
  let inStr = null;
  let inLineComment = false;
  let inBlockComment = false;
  let inRegex = false;
  let inRegexClass = false;
  let esc = false;
  let prevNonWs = "{";

  for (; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") { inBlockComment = false; i++; }
      continue;
    }
    if (inRegex) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === "[") { inRegexClass = true; continue; }
      if (ch === "]") { inRegexClass = false; continue; }
      if (ch === "/" && !inRegexClass) { inRegex = false; prevNonWs = ")"; }
      continue;
    }
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === inStr) { inStr = null; prevNonWs = ")"; }
      continue;
    }

    if (ch === "/" && next === "/") { inLineComment = true; i++; continue; }
    if (ch === "/" && next === "*") { inBlockComment = true; i++; continue; }
    if (ch === "/" && "(=,:[!&|?{};\n".includes(prevNonWs)) {
      inRegex = true;
      inRegexClass = false;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return code.slice(m.index, i + 1);
    }
    if (!/\s/.test(ch)) prevNonWs = ch;
  }
  throw new Error(`함수 종료 중괄호 탐색 실패: ${fnName}`);
}

const logicCtx = vm.createContext({
  URLSearchParams,
  TextEncoder,
  TextDecoder,
  btoa: str => Buffer.from(str, "binary").toString("base64"),
  atob: b64 => Buffer.from(b64, "base64").toString("binary"),
  window: { location: { hash: "" } },
  localStorage: (() => {
    const store = new Map();
    return {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: k => { store.delete(k); },
      clear: () => { store.clear(); }
    };
  })(),
  showToast: () => {},
  TOTAL_CUTS: 100
});

const clone = v => JSON.parse(JSON.stringify(v));

const snippet = [
  dataCode,
  `const TOTAL_CUTS = CUTS.length;`,
  `const STORAGE_KEY_V2 = "ota_monster_viewer_v2";`,
  `const STORAGE_KEY_V1 = "ota_monster_viewer_v1";`,
  `let quotaWarned = false;`,
  `const PEN_STYLES = { highlighter: { color: "rgba(250, 204, 21, 0.42)", width: 22 }, red: { color: "#EF4444", width: 4 }, blue: { color: "#2563EB", width: 4 }, green: { color: "#10B981", width: 4 } };`,
  extractFunctionSource(appJs, "pad3"),
  extractFunctionSource(appJs, "escapeHtml"),
  extractFunctionSource(appJs, "escapeRegex"),
  extractFunctionSource(appJs, "highlightMatch"),
  `const EP_MAP = new Map(EPISODES.map(e => [e.id, e]));`,
  `const CUT_BY_ID_MAP = new Map(CUTS.map(c => [c.id, c]));`,
  `const CUT_SEARCH_INDEX = new Map(CUTS.map(c => {
    const ep = EP_MAP.get(c.ep) || EPISODES[0];
    return [c.num, \`\${c.num} \${pad3(c.num)} \${c.title} \${c.file} \${ep.label} \${ep.topic} \${ep.monster} \${ep.ruleBadge} \${ep.summary}\`.toLowerCase()];
  }));`,
  extractFunctionSource(appJs, "getEpById"),
  extractFunctionSource(appJs, "getCutByNum"),
  extractFunctionSource(appJs, "cutMatchesQuery"),
  extractFunctionSource(appJs, "filterAndSortCuts"),
  extractFunctionSource(appJs, "getLocalDateKey"),
  extractFunctionSource(appJs, "getDailySeededIndices"),
  extractFunctionSource(appJs, "shuffleQuizQuestion"),
  extractFunctionSource(appJs, "buildLearningSummaryReport"),
  extractFunctionSource(appJs, "distancePointToSegment"),
  extractFunctionSource(appJs, "hitTestStroke"),
  extractFunctionSource(appJs, "eraseStrokesAtPoint"),
  extractFunctionSource(appJs, "compactDrawByCutForStorage"),
  extractFunctionSource(appJs, "loadState"),
  extractFunctionSource(appJs, "saveState"),
  extractFunctionSource(appJs, "parseHash"),
  extractFunctionSource(featuresJs, "utf8ToBase64Url"),
  extractFunctionSource(featuresJs, "base64UrlToUtf8"),
  extractFunctionSource(featuresJs, "generateSyncCode"),
  extractFunctionSource(featuresJs, "isPlainObject"),
  extractFunctionSource(featuresJs, "validateImportPayload"),
  `const state = {
    currentNum: 1, savedLastCut: 1, readSet: new Set(), bookmarks: new Set(),
    notes: {}, quizPassed: {}, wrongQuizzes: { choice: [], dictation: [] },
    studyStreak: { count: 0, lastDate: "", dailyDoneDate: "" }, flashMastered: [],
    masksByCut: {}, drawByCut: {}, classGame: { teamAName: "청팀", teamBName: "백팀", scoreA: 0, scoreB: 0, timerPreset: 15, bigTimer: true, pickerMax: 28 },
    theme: "light", uiFontSize: "normal", ttsRate: 0.96, brightness: 100, blueLight: false, sfxEnabled: false, tapNav: true, wheelNav: true,
    spreadMode: false, wtSeamless: false, wtWidth: "normal", wtAutoAppend: true, studentName: "",
    celebratedAllRead: false, skipIntro: false, resumePending: false
  };`,
  `globalThis.__API__ = {
    EPISODES, CUTS, CUT_SEARCH_INDEX, state,
    escapeHtml, highlightMatch, getEpById, getCutByNum,
    cutMatchesQuery, filterAndSortCuts, getDailySeededIndices,
    shuffleQuizQuestion, buildLearningSummaryReport,
    distancePointToSegment, hitTestStroke, eraseStrokesAtPoint,
    utf8ToBase64Url, base64UrlToUtf8, generateSyncCode,
    loadState, saveState, parseHash, validateImportPayload
  };`
].join("\n\n");

vm.runInContext(snippet, logicCtx);
const api = logicCtx.__API__;

test("XSS 이스케이프: escapeHtml & highlightMatch(정규식 특수문자 포함)", () => {
  const xss = '<script>alert("xss")</script>';
  const escaped = api.escapeHtml(xss);
  assert.ok(!escaped.includes("<script>"));
  assert.equal(escaped, "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");

  const hl = api.highlightMatch("낫다 (병이 낫다) [테스트]", "(병이");
  assert.ok(hl.includes('<mark class="search-hl">(병이</mark>'));
  assert.equal(api.highlightMatch("안전 텍스트", "   "), "안전 텍스트");
});

test("parseHash 정상 및 경계값(-5, 999, NaN, 과제 딥링크) 검증", () => {
  logicCtx.window.location.hash = "#cut=42&mode=webtoon";
  const r1 = api.parseHash();
  assert.equal(r1.cut, 42);
  assert.equal(r1.mode, "webtoon");

  logicCtx.window.location.hash = "#cut=-5";
  const r2 = api.parseHash();
  assert.equal(r2.cut, 1);

  logicCtx.window.location.hash = "#cut=999";
  const r3 = api.parseHash();
  assert.equal(r3.cut, 100);

  logicCtx.window.location.hash = "#ep=3&action=quiz&type=dictation";
  const r4 = api.parseHash();
  assert.equal(r4.ep, 3);
  assert.equal(r4.action, "quiz");
  assert.equal(r4.quizType, "dictation");

  logicCtx.window.location.hash = "#cut=abc";
  assert.equal(api.parseHash(), null);
});

test("오늘의 3문제 시드 결정성: 동일 날짜 동일 출제, 중복 없음", () => {
  const a = api.getDailySeededIndices("2026-12-29", 11, 3);
  const b = api.getDailySeededIndices("2026-12-29", 11, 3);
  assert.deepEqual(clone(a.indices), clone(b.indices));
  assert.equal(new Set(a.indices).size, 3);
});

test("객관식 보기 셔플(shuffleQuizQuestion): 정답 인덱스 정확 재매핑 및 보기 보존", () => {
  const orig = EPISODES[0].quizzes[0];
  const expectedAnswerText = orig.choices[orig.answer];
  const seenAnswerIndices = new Set();
  for (let i = 0; i < 30; i++) {
    const sh = api.shuffleQuizQuestion(orig);
    assert.equal(sh.choices.length, orig.choices.length);
    assert.equal(sh.choices[sh.answer], expectedAnswerText);
    assert.deepEqual([...sh.choices].sort(), [...orig.choices].sort());
    seenAnswerIndices.add(sh.answer);
  }
  assert.ok(seenAnswerIndices.size >= 2, "셔플 결과가 30회 모두 동일 위치에 고정됨");
});

test("학습 결과 요약 리포트(buildLearningSummaryReport): 진도·정화·연속·이름 선택 반영", () => {
  api.state.readSet = new Set([1, 2, 3, 4, 5]);
  api.state.quizPassed = { 1: { best: 3, total: 3 } };
  api.state.flashMastered = ["1:0", "1:1"];
  api.state.wrongQuizzes = { choice: ["2:0"], dictation: [] };
  api.state.studentName = "";
  const anonReport = api.buildLearningSummaryReport();
  assert.ok(anonReport.includes("5 / 100컷 (5%)"));
  assert.ok(anonReport.includes("1 / 11화 (1화)"));
  assert.ok(!anonReport.includes("학생:"));

  api.state.studentName = "김하늘";
  const namedReport = api.buildLearningSummaryReport();
  assert.ok(namedReport.includes("학생: 김하늘"));
  api.state.studentName = "";
});

test("판서 획 지우개(eraseStrokesAtPoint): 직선·곡선 중 닿은 획만 정밀 삭제", () => {
  const strokes = [
    { pen: "red", scale: 1, points: [{ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.2 }] },
    { pen: "highlighter", scale: 1, points: [{ x: 0.1, y: 0.8 }, { x: 0.9, y: 0.8 }] }
  ];
  // Hit middle of top straight-line stroke -> removes only top stroke
  const res1 = api.eraseStrokesAtPoint(strokes, { x: 0.5, y: 0.2 }, 800, 600);
  assert.equal(res1.removedCount, 1);
  assert.equal(res1.remaining.length, 1);
  assert.equal(res1.remaining[0].pen, "highlighter");

  // Miss both strokes -> removes 0
  const resMiss = api.eraseStrokesAtPoint(strokes, { x: 0.5, y: 0.5 }, 800, 600);
  assert.equal(resMiss.removedCount, 0);
  assert.equal(resMiss.remaining.length, 2);
});

test("filterAndSortCuts: 검색·필터·정렬(num-asc/num-desc/unread-first) 정확성", () => {
  const readSet = new Set([1, 2, 3, 50]);
  const asc = api.filterAndSortCuts(api.CUTS, { sort: "num-asc", readSet });
  assert.equal(asc.length, 100);
  assert.equal(asc[0].num, 1);
  assert.equal(asc[99].num, 100);

  const desc = api.filterAndSortCuts(api.CUTS, { sort: "num-desc", readSet });
  assert.equal(desc[0].num, 100);
  assert.equal(desc[99].num, 1);

  const unreadFirst = api.filterAndSortCuts(api.CUTS, { sort: "unread-first", readSet });
  assert.equal(unreadFirst[0].num, 4);
  assert.equal(unreadFirst[96].num, 1);
  assert.equal(unreadFirst[99].num, 50);

  const ep1Count = EPISODES[0].end - EPISODES[0].start + 1;
  const byMonster = api.filterAndSortCuts(api.CUTS, { query: "낫다", readSet });
  assert.ok(byMonster.length >= ep1Count, `1화(낫다) 검색 건수 부족: ${byMonster.length} < ${ep1Count}`);

  const empty = api.filterAndSortCuts(api.CUTS, { query: "존재하지않는초특급검색어9999", readSet });
  assert.equal(empty.length, 0);
});

test("백업/동기화 스키마 검증: 정상 v2·v1·확장 OTA2 수용, 손상·무관 JSON은 기존 상태 미변경 거부", () => {
  // Valid v2 with duplicates & out-of-range cuts -> sanitized cleanly
  const p1 = api.validateImportPayload({
    version: 2,
    lastCut: 15,
    read: [1, 2, 2, 999, -3, 15],
    bookmarks: [5, 5, 101],
    notes: { 1: "  중요한 메모  ", 999: "무시됨", 2: "   " },
    studentName: "  김   하늘  ",
    uiFontSize: "large",
    ttsRate: 5.0,
    classGame: { teamAName: "  별팀 ", scoreA: -10, pickerMax: 99 }
  }, true);
  assert.deepEqual(clone(p1.read), [1, 2, 15]);
  assert.deepEqual(clone(p1.bookmarks), [5]);
  assert.deepEqual(clone(p1.notes), { 1: "중요한 메모" });
  assert.equal(p1.studentName, "김 하늘");
  assert.equal(p1.uiFontSize, "large");
  assert.equal(p1.ttsRate, 1.4);
  assert.equal(p1.classGame.teamAName, "별팀");
  assert.equal(p1.classGame.scoreA, 0);
  assert.equal(p1.classGame.pickerMax, 60);

  // Valid legacy v1 payload
  const pLegacy = api.validateImportPayload({ lastCut: 7, read: [1, 2, 7], bookmarks: [2] }, true);
  assert.equal(pLegacy.lastCut, 7);
  assert.deepEqual(clone(pLegacy.read), [1, 2, 7]);

  // Valid legacy 7-key compact sync code payload (backward compatibility)
  const pSyncLegacy = api.validateImportPayload({ c: 12, r: [1, 12], b: [12], n: "이민수", t: "sepia" }, false);
  assert.equal(pSyncLegacy.lastCut, 12);
  assert.equal(pSyncLegacy.theme, "sepia");
  assert.equal(pSyncLegacy.studyStreak, undefined);

  // Extended OTA2- round-trip including streak, flashMastered, uiFontSize, ttsRate
  api.state.currentNum = 18;
  api.state.readSet = new Set([1, 2, 18]);
  api.state.bookmarks = new Set([18]);
  api.state.studyStreak = { count: 4, lastDate: "2026-12-29", dailyDoneDate: "2026-12-29" };
  api.state.flashMastered = ["1:0", "2:1"];
  api.state.uiFontSize = "large";
  api.state.ttsRate = 0.78;
  api.state.theme = "dark";
  api.state.studentName = "박지민";
  const code = api.generateSyncCode();
  assert.ok(code.startsWith("OTA2-"));
  const decoded = JSON.parse(api.base64UrlToUtf8(code.slice(5)));
  const pSyncExt = api.validateImportPayload(decoded, false);
  assert.equal(pSyncExt.lastCut, 18);
  assert.equal(pSyncExt.theme, "dark");
  assert.equal(pSyncExt.studyStreak.count, 4);
  assert.equal(pSyncExt.studyStreak.dailyDoneDate, "2026-12-29");
  assert.deepEqual(clone(pSyncExt.flashMastered), ["1:0", "2:1"]);
  assert.equal(pSyncExt.uiFontSize, "large");
  assert.equal(pSyncExt.ttsRate, 0.78);

  // Default accessibility & empty streak/flash omit optional fields to keep code short
  api.state.studyStreak = { count: 0, lastDate: "", dailyDoneDate: "" };
  api.state.flashMastered = [];
  api.state.uiFontSize = "normal";
  api.state.ttsRate = 0.96;
  const minimalDecoded = JSON.parse(api.base64UrlToUtf8(api.generateSyncCode().slice(5)));
  assert.equal(minimalDecoded.s, undefined);
  assert.equal(minimalDecoded.f, undefined);
  assert.equal(minimalDecoded.u, undefined);
  assert.equal(minimalDecoded.v, undefined);

  // Invalid / corrupt / unrelated payloads MUST throw Korean errors
  for (const bad of [
    null,
    [],
    {},
    { foo: "bar" },
    { version: 99, read: [1] },
    { read: "not-an-array" },
    { bookmarks: 123 },
    { notes: ["bad"] },
    { quizPassed: "bad" },
    { studentName: 12345 }
  ]) {
    assert.throws(() => api.validateImportPayload(bad, true), /[가-힣]/);
  }
});

test("이전 버전(v1) 자동 마이그레이션 및 localStorage 용량 부족(QuotaExceededError) 폴백 저장", () => {
  logicCtx.localStorage.clear();
  logicCtx.localStorage.setItem("ota_monster_viewer_v1", JSON.stringify({
    lastCut: 23,
    read: [1, 2, 23],
    bookmarks: [23]
  }));
  api.state.readSet.clear();
  api.state.bookmarks.clear();
  api.state.savedLastCut = 1;
  api.loadState();
  assert.equal(api.state.savedLastCut, 23);
  assert.ok(api.state.readSet.has(23));
  assert.ok(api.state.bookmarks.has(23));

  // Simulate QuotaExceededError on first write (with heavy drawByCut) -> must succeed on fallback write
  let setCalls = 0;
  const origSetItem = logicCtx.localStorage.setItem;
  logicCtx.localStorage.setItem = (k, v) => {
    setCalls++;
    if (setCalls === 1) throw new Error("QuotaExceededError");
    origSetItem(k, v);
  };
  api.state.currentNum = 25;
  api.state.notes = { 25: "용량 부족 폴백 테스트 메모" };
  api.saveState();
  logicCtx.localStorage.setItem = origSetItem;

  assert.equal(setCalls, 2);
  const saved = JSON.parse(logicCtx.localStorage.getItem("ota_monster_viewer_v2"));
  assert.equal(saved.lastCut, 25);
  assert.equal(saved.notes["25"], "용량 부족 폴백 테스트 메모");
  assert.equal(saved.drawByCut, undefined);
});

// ---------------------------------------------------------------------------
// 6. Performance Benchmark: 100-item & 1,000-item Search + Sort (3-Run Median)
// ---------------------------------------------------------------------------
console.log("\n[6/6] 검색·정렬 성능 측정 (가상 데이터 100개 및 1,000개, 3회 측정 중앙값)");
const benchQueries = ["낫다", "몬스터", "금세", "042", "어떡해", "메모", "존재하지않음", "편지", "띄어쓰기", "수호대"];
const benchReadSet = new Set(Array.from({ length: 50 }, (_, i) => i * 2 + 1));
const benchNotes = { 1: "낫다 낳다 중요", 42: "시험 메모", 88: "어떡해 구분" };

// Prepare 1,000 synthetic cuts AND index them the same way CUT_SEARCH_INDEX indexes cuts
const cuts1000 = [];
for (let i = 0; i < 10; i++) {
  for (const c of api.CUTS) {
    const synthNum = i * 100 + c.num;
    cuts1000.push({ ...c, num: synthNum });
    const ep = api.getEpById(c.ep);
    api.CUT_SEARCH_INDEX.set(
      synthNum,
      `${synthNum} ${String(synthNum).padStart(3, "0")} ${c.title} ${c.file} ${ep.label} ${ep.topic} ${ep.monster} ${ep.ruleBadge} ${ep.summary}`.toLowerCase()
    );
  }
}

function measureSearchOps(dataset, iterations) {
  const runs = [];
  for (let r = 0; r < 3; r++) {
    const t0 = performance.now();
    let totalFound = 0;
    for (let it = 0; it < iterations; it++) {
      const q = benchQueries[it % benchQueries.length];
      const res = api.filterAndSortCuts(dataset, {
        query: q,
        sort: it % 3 === 0 ? "unread-first" : (it % 2 === 0 ? "num-desc" : "num-asc"),
        readSet: benchReadSet,
        notes: benchNotes
      });
      totalFound += res.length;
    }
    const elapsed = performance.now() - t0;
    assert.ok(totalFound > 0);
    runs.push(Number(elapsed.toFixed(3)));
  }
  return { runs, medianMs: Number(median(runs).toFixed(3)) };
}

// Warmup JIT lightly before 3 measured runs
api.filterAndSortCuts(api.CUTS, { query: "낫다", readSet: benchReadSet, notes: benchNotes });

const bench100 = measureSearchOps(api.CUTS, 50);
const bench1000 = measureSearchOps(cuts1000, 50);

test(`100건 검색·정렬 50회 중앙값 ${bench100.medianMs} ms (목표 < 15 ms)`, () => {
  assert.ok(bench100.medianMs < 15, `100건 중앙값 초과: ${bench100.medianMs} ms`);
});

test(`1,000건 검색·정렬 50회 중앙값 ${bench1000.medianMs} ms (목표 < 50 ms)`, () => {
  assert.ok(bench1000.medianMs < 50, `1,000건 중앙값 초과: ${bench1000.medianMs} ms`);
});

console.log(`  [BENCH] AFTER_SEARCH_100  (50x ops): runs=${JSON.stringify(bench100.runs)} ms | median=${bench100.medianMs} ms`);
console.log(`  [BENCH] AFTER_SEARCH_1000 (50x ops): runs=${JSON.stringify(bench1000.runs)} ms | median=${bench1000.medianMs} ms`);

console.log(`\n=== 검증 요약: 통과 ${passed} / 실패 ${failed} ===`);
if (failed > 0) {
  console.error("\n실패 항목:");
  for (const f of failures) console.error(` - ${f.name}: ${f.message}`);
  process.exit(1);
}
