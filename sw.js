/* 오타 몬스터 우리말 학습만화 뷰어 - 서비스 워커
 * 1) 앱 셸(HTML/CSS/JS): 인터넷이 있으면 항상 새 파일을 쓰고, 오프라인일 때 저장된 셸을 쓴다(Network-First).
 * 2) 만화 컷 이미지(/cuts/): 한 번 저장한 100컷은 앱이 업데이트되어도 지워지지 않는 전용 캐시에 보관하며,
 *    이미 저장된 컷은 즉시 캐시에서 열어 저속 교실 Wi-Fi에서도 빠르게 표시한다(Cache-First).
 * 같은 주소(github.io)의 다른 앱과 캐시 저장소를 함께 쓰므로 반드시 이 앱의 캐시만 정리한다. */
const SHELL_PREFIX = "ota-monster-shell-v";
const SHELL_CACHE = SHELL_PREFIX + "18";
const MEDIA_CACHE = "ota-monster-cuts-v1";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./app.js",
  "./features.js",
  "./ys-install.js",
  "./ys-qr.js",
  "./qr.svg",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k.startsWith(SHELL_PREFIX) && k !== SHELL_CACHE)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  // 이 앱 폴더의 GET 요청만 다룬다 (구글 글꼴과 드라이브 예비 그림은 그대로 통과)
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;

  const cleanUrl = req.url.split("?")[0];
  let isCutMedia = false;
  try {
    isCutMedia = new URL(req.url).pathname.includes("/cuts/");
  } catch (e) {}

  if (isCutMedia) {
    // 만화 컷 이미지: Cache-First (오프라인 저장·재열람 시 즉시 표시, 앱 업데이트 시에도 보존)
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async cache => {
        const cached = await cache.match(cleanUrl, { ignoreSearch: true });
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res && res.status === 200) {
            cache.put(cleanUrl, res.clone()).catch(() => {});
          }
          return res;
        } catch (err) {
          return Response.error();
        }
      })
    );
    return;
  }

  // 앱 셸: Network-First
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          event.waitUntil(caches.open(SHELL_CACHE).then(cache => cache.put(cleanUrl, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match(req, { ignoreSearch: true }))
          || (req.mode === "navigate" && await cache.match("./"))
          || Response.error();
      })
  );
});
