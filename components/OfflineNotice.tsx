"use client";
// 電波がないときの表示（設計書 7章）：「電波なしでも表示中」と、最後に電波があった日時を出す
import { useEffect, useState } from "react";

const KEY = "safelink-last-online";

export default function OfflineNotice() {
  const [online, setOnline] = useState(true);
  const [lastOnline, setLastOnline] = useState<string | null>(null);

  useEffect(() => {
    function sync() {
      const isOnline = navigator.onLine;
      setOnline(isOnline);
      try {
        if (isOnline) window.localStorage.setItem(KEY, new Date().toISOString());
        setLastOnline(window.localStorage.getItem(KEY));
      } catch {}
    }
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (online) return null;
  return (
    <p role="status" className="mb-3 rounded-lg bg-yellow-100 p-3 text-lg font-bold text-black">
      電波なしでも表示中です。
      {lastOnline && `（${new Date(lastOnline).toLocaleString("ja-JP")} 時点の情報）`}
      地図の背景は、前に見た場所だけ出ます。
    </p>
  );
}
