#!/usr/bin/env node
/**
 * 단일 파일 휴대용 HTML 빌드 스크립트
 * 사용법:
 *   node scripts/build-standalone.mjs          # 단일 파일 생성/동기화
 *   node scripts/build-standalone.mjs --check  # 현재 파일이 최신 소스와 일치하는지 검증 (CI용)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const STANDALONE_FILE = "오타 몬스터 우리말 학습만화 뷰어 (100컷).html";

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function buildStandaloneHtml() {
  let html = readUtf8("index.html");
  const css = readUtf8("styles.css");
  const dataJs = readUtf8("data.js");
  const appJs = readUtf8("app.js");
  const featJs = readUtf8("features.js");

  // PWA 설치·QR 전용 링크·버튼·스크립트 제거 (단독 실행용)
  html = html.replace(/\n?<link rel="manifest"[^>]*>/g, "");
  html = html.replace(/\n?<link rel="apple-touch-icon"[^>]*>/g, "");
  html = html.replace(/\n?\s*<button[^>]*data-ys-install[^>]*>.*?<\/button>/g, "");
  html = html.replace(/\n?\s*<button[^>]*data-qr[^>]*>.*?<\/button>/g, "");
  html = html.replace(/\n?<script src="ys-install\.js"><\/script>/g, "");
  html = html.replace(/\n?<script src="ys-qr\.js"><\/script>/g, "");

  const cssLink = '<link rel="stylesheet" href="styles.css">';
  if (!html.includes(cssLink)) {
    throw new Error("styles.css 링크 태그를 찾을 수 없습니다.");
  }
  html = html.replace(cssLink, () => `<style>\n${css}\n</style>`);

  const scriptBlock = [
    '<script src="data.js"></script>',
    '<script src="app.js"></script>',
    '<script src="features.js"></script>'
  ].join("\n");
  if (!html.includes(scriptBlock)) {
    throw new Error("data.js / app.js / features.js 스크립트 블록을 찾을 수 없습니다.");
  }

  const combinedJs = [dataJs, appJs, featJs].join("\n\n");
  if (/<\/script>/i.test(combinedJs)) {
    throw new Error("인라인 JS 내부에 예기치 않은 </script> 문자열이 포함되어 있습니다.");
  }
  html = html.replace(scriptBlock, () => `<script>\n${combinedJs}\n</script>`);

  const scriptCloseCount = (html.match(/<\/script>/gi) || []).length;
  if (scriptCloseCount !== 1) {
    throw new Error(`단일 파일 </script> 개수가 1이 아닙니다: ${scriptCloseCount}`);
  }
  return html;
}

const isCheckOnly = process.argv.includes("--check");
const built = buildStandaloneHtml();
const outPath = path.join(ROOT, STANDALONE_FILE);

if (isCheckOnly) {
  if (!fs.existsSync(outPath)) {
    console.error(`[FAIL] 단일 파일이 존재하지 않습니다: ${STANDALONE_FILE}`);
    process.exit(1);
  }
  const current = fs.readFileSync(outPath, "utf8");
  if (current !== built) {
    console.error(`[FAIL] ${STANDALONE_FILE} 이(가) 최신 소스와 동기화되지 않았습니다. 'node scripts/build-standalone.mjs'를 실행해 주세요.`);
    process.exit(1);
  }
  console.log(`[PASS] ${STANDALONE_FILE} 최신 소스 동기화 확인 완료 (${Buffer.byteLength(built, "utf8").toLocaleString()} bytes)`);
} else {
  fs.writeFileSync(outPath, built, "utf8");
  console.log(`[OK] ${STANDALONE_FILE} 빌드 완료 (${Buffer.byteLength(built, "utf8").toLocaleString()} bytes, </script> = 1)`);
}
