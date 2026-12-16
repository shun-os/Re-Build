"use client";
// 避難所と現在地を地図に出す部品。Leaflet は画面（ブラウザ）でしか動かないので、
// "use client" をつけ、読み込み側（ShelterMapLoader）でサーバー側の描画を止めている
import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import { KIND_STYLE } from "./kindStyle";
import EmergencyView from "./EmergencyView";
import OfflineNotice from "./OfflineNotice";
import ShelterPanel from "./ShelterPanel";
import { formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import { loadStore, saveStore, type StoreData, type StoredReport } from "@/lib/localStore";
import { rankShelters, type Condition } from "@/lib/emergency";
import { nearestShelters } from "@/lib/nearest";
import { parseReport, type ReportItems } from "@/lib/parseReport";
import { SAMPLE_REPORTS } from "@/lib/sampleReports";
import { summarize } from "@/lib/summary";
import type { Shelter } from "@/lib/shelters";

// 現在地。state（画面の中の記憶）にだけ持つ。サーバーへの送信や、端末への保存はしない
type Position = LatLng & { accuracy?: number; source: "gps" | "demo"; label?: string };

// 仮の現在地（デモ用）。新宿駅
const SHINJUKU_STATION: LatLng = { lat: 35.689592, lng: 139.700413 };

const ERROR_MESSAGES: Record<number, string> = {
  1: "位置情報の利用が許可されていません。ブラウザの設定で許可してください。",
  2: "現在地がわかりませんでした。電波のよい場所で、もう一度ためしてください。",
  3: "現在地の取得に時間がかかっています。もう一度ためしてください。",
};

// 指定した場所へ地図を動かす（現在地が決まったとき、リストで避難所を選んだとき）
function FlyTo({ position }: { position: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.flyTo([position.lat, position.lng], Math.max(map.getZoom(), 15));
  }, [position, map]);
  return null;
}

// デモ用：地図をタップした場所を、現在地にする
function PickOnClick({ enabled, onPick }: { enabled: boolean; onPick: (p: LatLng) => void }) {
  useMapEvents({
    click(e) {
      if (enabled) onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

// 報告のID。crypto.randomUUID は https か localhost でしか使えない（会議でスマホから http で開くと止まる）ので、
// 使えないときは、時刻と乱数で作る
function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function ShelterMap({ shelters }: { shelters: Shelter[] }) {
  const [position, setPosition] = useState<Position | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demo, setDemo] = useState(false);
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 災害モード（デモはボタンで切りかえる）。条件は、画面の中だけに持つ（議題：条件の入れ方は、案A）
  const [emergency, setEmergency] = useState(false);
  const [conditions, setConditions] = useState<Condition[]>([]);
  // チェックインと報告。この部品は、ブラウザでだけ動くので、最初から localStorage を読める
  const [store, setStore] = useState<StoreData>(() => loadStore());

  function update(next: StoreData) {
    setStore(next);
    saveStore(next);
  }

  const selected = shelters.find((s) => s.id === selectedId) ?? null;
  const stampCount = Object.keys(store.checkins).length;

  function checkin(shelterId: string) {
    if (store.checkins[shelterId]) return; // 同じ避難所は1回だけ（設計書 4.1）
    update({ ...store, checkins: { ...store.checkins, [shelterId]: new Date().toISOString() } });
  }

  function addReport(shelterId: string, body: string): StoredReport {
    const report: StoredReport = {
      id: newId(),
      shelterId,
      body,
      items: parseReport(body),
      parser: "rule", // いまは簡易ルール。AI につなぐときに変える
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    update({ ...store, reports: [...store.reports, report] });
    return report;
  }

  // 避難所ごとの「集まった項目」。災害モードの点数に使う
  const itemsById: Record<string, ReportItems> = {};
  for (const id of new Set(store.reports.map((r) => r.shelterId))) {
    itemsById[id] = summarize(store.reports.filter((r) => r.shelterId === id));
  }
  const candidates = position ? rankShelters(position, shelters, itemsById, conditions) : [];

  // デモ用のサンプル報告を入れる（is_sample = true）。もう入っているときは、何もしない
  function seedSamples() {
    if (store.reports.some((r) => r.isSample)) return;
    const now = Date.now();
    const added: StoredReport[] = SAMPLE_REPORTS.flatMap((r, i) =>
      shelters.some((s) => s.id === r.shelterName)
        ? [
            {
              id: `sample-${i}`,
              shelterId: r.shelterName,
              body: r.body,
              items: parseReport(r.body),
              parser: "rule" as const,
              isSample: true,
              createdAt: new Date(now - (SAMPLE_REPORTS.length - i) * 1000).toISOString(),
            },
          ]
        : [],
    );
    update({ ...store, reports: [...store.reports, ...added] });
  }

  function toggleCondition(c: Condition) {
    setConditions((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  function select(shelter: Shelter) {
    setSelectedId(shelter.id);
    setFocus({ lat: shelter.lat, lng: shelter.lng });
  }

  // 現在地が決まっているときだけ、近い順に5件。並べかえは端末の中で行う
  const nearest = position ? nearestShelters(position, shelters, 5) : [];

  // 全部の避難所が入る範囲にあわせる（座標がずれていても、見切れない）
  const lats = shelters.map((s) => s.lat);
  const lngs = shelters.map((s) => s.lng);
  const bounds: LatLngBoundsExpression = [
    [Math.min(...lats), Math.min(...lngs)],
    [Math.max(...lats), Math.max(...lngs)],
  ];

  function locate() {
    setMessage(null);
    if (!("geolocation" in navigator)) {
      setMessage("この端末では、現在地を使えません。");
      return;
    }
    setLoading(true);
    // 1回だけ取る（追いかけ続けない）。電池を使いすぎないため
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoading(false);
        setPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          source: "gps",
        });
      },
      (err) => {
        setLoading(false);
        setMessage(ERROR_MESSAGES[err.code] ?? "現在地を取得できませんでした。");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  function pickShinjukuStation() {
    setMessage(null);
    setPosition({ ...SHINJUKU_STATION, source: "demo", label: "新宿駅" });
  }

  const buttonClass =
    "min-h-12 rounded-lg border border-gray-400 px-4 py-2 text-lg font-bold disabled:opacity-50";

  return (
    <div>
      <OfflineNotice />
      {emergency && (
        <div role="alert" className="mb-3 rounded-lg bg-red-700 p-4 text-white">
          <p className="text-2xl font-bold">災害モード（デモ）</p>
          <p className="text-xl font-bold">混んでいても、危険なら近くの避難所へ逃げてください。</p>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center gap-3">
        {!emergency && (
          <button
            type="button"
            onClick={() => {
              setEmergency(true);
              setSelectedId(null);
            }}
            className={`${buttonClass} border-red-700! text-red-700`}
          >
            警報（デモ）：災害モードにする
          </button>
        )}
        <button type="button" onClick={locate} disabled={loading} className={buttonClass}>
          {loading ? "現在地をさがしています…" : "現在地を表示"}
        </button>
        <button type="button" onClick={pickShinjukuStation} className={buttonClass}>
          仮の現在地（新宿駅）
        </button>
        <label className="flex min-h-12 items-center gap-2 text-base">
          <input
            type="checkbox"
            checked={demo}
            onChange={(e) => setDemo(e.target.checked)}
            className="size-5"
          />
          デモ：地図をタップして現在地を決める
        </label>
      </div>
      <div className={`mb-1 flex flex-wrap items-center gap-3 ${emergency ? "hidden" : ""}`}>
        <p className="text-lg font-bold">
          スタンプ：{stampCount}個（{shelters.length}か所中）
        </p>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("このデモの、スタンプと報告をすべて消します。よいですか？")) {
              update({ checkins: {}, reports: [] });
              setSelectedId(null);
            }
          }}
          className="min-h-12 rounded-lg border border-gray-400 px-3 text-base"
        >
          デモのデータを消す
        </button>
      </div>
      <p className="mb-2 text-base" role="status">
        {message ??
          (demo
            ? "地図をタップすると、そこが現在地になります（デモ用）。"
            : position
              ? position.source === "gps"
                ? "青い点が、いまの現在地です。"
                : `青い点が、仮の現在地（${position.label ?? "デモ"}）です。`
              : "位置情報は、この端末の中だけで使い、送信も保存もしません。")}
      </p>

      <MapContainer
        bounds={bounds}
        boundsOptions={{ padding: [20, 20] }}
        className="h-[60vh] w-full rounded-lg border border-gray-300"
        aria-label="新宿区周辺の避難所の地図"
      >
        <TileLayer
          url="https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"
          attribution='<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>（淡色地図）'
          maxZoom={18}
        />
        {shelters.map((s) => {
          const style = KIND_STYLE[s.kind];
          return (
            <CircleMarker
              key={s.id}
              center={[s.lat, s.lng]}
              radius={style.radius}
              pathOptions={{
                color: "#ffffff",
                weight: 2,
                fillColor: style.color,
                fillOpacity: 0.9,
              }}
            >
              <Popup>
                <strong>{s.name}</strong>
                <br />
                {style.label}
                {s.address && (
                  <>
                    <br />
                    {s.address}
                  </>
                )}
                <br />
                <button
                  type="button"
                  onClick={() => select(s)}
                  className="mt-1 font-bold text-blue-700 underline"
                >
                  チェックイン・報告
                </button>
              </Popup>
            </CircleMarker>
          );
        })}
        {position && (
          <>
            {/* 誤差の範囲（メートル）。GPSのときだけ */}
            {position.accuracy !== undefined && (
              <Circle
                center={[position.lat, position.lng]}
                radius={position.accuracy}
                pathOptions={{
                  color: "#1d4ed8",
                  weight: 1,
                  fillColor: "#1d4ed8",
                  fillOpacity: 0.12,
                }}
              />
            )}
            <CircleMarker
              center={[position.lat, position.lng]}
              radius={9}
              pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#1d4ed8", fillOpacity: 1 }}
            >
              <Popup>
                {position.source === "gps" ? "現在地" : `仮の現在地（${position.label ?? "デモ"}）`}
              </Popup>
            </CircleMarker>
          </>
        )}
        <FlyTo position={position} />
        <FlyTo position={focus} />
        <PickOnClick
          enabled={demo}
          onPick={(p) => {
            setMessage(null);
            setPosition({ ...p, source: "demo" });
          }}
        />
      </MapContainer>

      {!emergency && selected && (
        <ShelterPanel
          key={selected.id}
          shelter={selected}
          position={position}
          checkedInAt={store.checkins[selected.id]}
          reports={store.reports.filter((r) => r.shelterId === selected.id)}
          onCheckin={() => checkin(selected.id)}
          onReport={(body) => addReport(selected.id, body)}
          onMoveHere={() => {
            setMessage(null);
            setPosition({
              lat: selected.lat,
              lng: selected.lng,
              source: "demo",
              label: selected.name,
            });
          }}
          onClose={() => setSelectedId(null)}
        />
      )}

      {emergency && (
        <EmergencyView
          position={position}
          candidates={candidates}
          conditions={conditions}
          hasSamples={store.reports.some((r) => r.isSample)}
          onToggle={toggleCondition}
          onShow={(s) => setFocus({ lat: s.lat, lng: s.lng })}
          onSeedSamples={seedSamples}
          onExit={() => setEmergency(false)}
        />
      )}

      <section className={`mt-4 ${emergency ? "hidden" : ""}`} aria-labelledby="nearest-title">
        <h2 id="nearest-title" className="text-xl font-bold">
          近い避難先
        </h2>
        {nearest.length === 0 ? (
          <p className="mt-2 text-base">現在地を決めると、近い順に5件を出します。</p>
        ) : (
          <>
            <p className="mt-1 text-base">
              距離は、まっすぐ測った長さです。実際の道のりは、もっと長くなります。
            </p>
            <ol className="mt-2 space-y-3">
              {nearest.map((s, i) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-300 p-3"
                >
                  <div>
                    <p className="text-lg font-bold">
                      {i + 1}. {s.name}
                    </p>
                    <p className="text-base">
                      {KIND_STYLE[s.kind].label}・約{formatDistance(s.meters)}（直線）・徒歩
                      {walkMinutes(s.meters)}分
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFocus({ lat: s.lat, lng: s.lng })}
                      className={buttonClass}
                    >
                      地図で見る
                    </button>
                    <button type="button" onClick={() => select(s)} className={buttonClass}>
                      チェックイン・報告
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}
