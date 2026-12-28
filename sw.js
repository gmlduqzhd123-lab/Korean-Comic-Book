/* 오타 몬스터 우리말 학습만화 뷰어 - 서비스 워커
 * 인터넷이 있으면 항상 새 파일을 쓰고, 없을 때만 저장해 둔 파일을 쓴다.
 * 만화 그림은 모두 14MB라 미리 받지 않고, 한 번 본 컷만 저장한다.
 * 같은 주소(github.io)의 다른 앱과 캐시 저장소를 함께 쓰므로 반드시 이 앱의 캐시만 지운다. */
const CACHE_PREFIX = "ota-monster-shell-v";
const CACHE_NAME = CACHE_PREFIX + "5";
const SHELL_ASSETS = [
  "./",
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
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  // 이 앱 폴더의 파일만 다룬다 (구글 글꼴과 드라이브 예비 그림은 그대로 통과)
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.status === 200) {
          const copy = res.clone();
          const key = req.url.split("?")[0];
          event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(key, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(req, { ignoreSearch: true }))
          || (req.mode === "navigate" && await cache.match("./"))
          || Response.error();
      })
  );
});
