// SafeLink の Service Worker（オフライン表示）。
// 方針：
//  ・ページ（/）は、電波があれば最新を取り、なければ前に保存したものを出す
//  ・/_next/static/ の部品（JS・CSS）は、名前に版がついているので、保存したものを先に使う
//  ・国土地理院の地図の背景は、見た場所だけ保存する（多すぎないよう300枚まで）
//  ・コインの絵（/coins/）は、最初に全部保存する。電波があれば最新を取る
//  ・/api/ は通さない（報告の整理は、電波があるときだけ）
const VERSION = "v1";
const PAGES = `safelink-pages-${VERSION}`;
const STATIC = `safelink-static-${VERSION}`;
const TILES = `safelink-tiles-${VERSION}`;
const COINS = `safelink-coins-${VERSION}`;
const MAX_TILES = 300;

// コインの絵の一覧。エリアを増やすときは、lib/regions.ts の id と一緒に直す
const COIN_URLS = ["nishi", "gyoen", "waseda", "okubo", "yotsuya", "kagurazaka", "ochiai"].flatMap(
  (id) => [`/coins/coin-${id}-before.svg`, `/coins/coin-${id}-after.svg`],
);

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // まだ画面に出ていないコインも、電波がないときに出せるように、ここで全部保存する
  event.waitUntil(
    Promise.all([
      caches.open(PAGES).then((cache) => cache.add("/")),
      caches.open(COINS).then((cache) => cache.addAll(COIN_URLS)),
    ]),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, STATIC, TILES, COINS];
      for (const key of await caches.keys()) {
        if (!keep.includes(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// 最初に開いたときの部品は、Service Worker がまだ働く前に読み込まれている。
// 画面から、その一覧を受け取って保存する（次に電波がなくても開けるようにするため）
self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_URLS") return;
  const urls = (event.data.urls || []).filter((u) => new URL(u).origin === self.location.origin);
  event.waitUntil(caches.open(STATIC).then((cache) => cache.addAll(urls)));
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw new Error("オフラインで、保存したものもありません");
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function tile(request) {
  const cache = await caches.open(TILES);
  const cached = await cache.match(request);
  const update = fetch(request)
    .then(async (response) => {
      // 画像タグから読むので、中身が見えない応答（opaque）でも保存できる
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      if (keys.length > MAX_TILES) await cache.delete(keys[0]); // 古いものから消す
      return response;
    })
    .catch(() => cached);
  return cached || update;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) return;
    if (request.mode === "navigate") {
      event.respondWith(networkFirst(request, PAGES));
    } else if (url.pathname.startsWith("/_next/static/")) {
      event.respondWith(cacheFirst(request, STATIC));
    } else if (url.pathname.startsWith("/coins/")) {
      // ファイル名に版がついていないので、絵を直したら届くように、電波を先に使う
      event.respondWith(networkFirst(request, COINS));
    }
    return;
  }

  if (url.hostname === "cyberjapandata.gsi.go.jp") {
    event.respondWith(tile(request));
  }
});
