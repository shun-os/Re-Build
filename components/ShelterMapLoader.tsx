"use client";
// サーバー側の描画を止めて、ブラウザでだけ地図を読み込む
// （Next.js 15 では、ssr:false は "use client" のファイルでしか使えない）
import dynamic from "next/dynamic";

const ShelterMap = dynamic(() => import("./ShelterMap"), {
  ssr: false,
  loading: () => <p className="py-8 text-center">地図を読み込んでいます…</p>,
});

export default ShelterMap;
