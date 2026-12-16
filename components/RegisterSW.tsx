"use client";
// Service Worker を登録する。開発中（npm run dev）は、保存が残って紛らわしいので、登録しない
import { useEffect } from "react";

export default function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    async function register() {
      try {
        await navigator.serviceWorker.register("/sw.js");
        const reg = await navigator.serviceWorker.ready;
        // 最初に読み込んだ部品（JS・CSS）の一覧を渡して、保存してもらう
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => new URL(u).pathname.startsWith("/_next/static/"));
        reg.active?.postMessage({ type: "CACHE_URLS", urls });
      } catch {
        // 登録できなくても、アプリは普通に動く（オフラインで開けないだけ）
      }
    }
    // ページの読み込みを邪魔しないよう、読み込みが終わってから登録する
    if (document.readyState === "complete") void register();
    else window.addEventListener("load", () => void register(), { once: true });
  }, []);

  return null;
}
