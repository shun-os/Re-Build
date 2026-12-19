"use client";
// 避難所と現在地を地図に出す部品。Leaflet は画面（ブラウザ）でしか動かないので、
// "use client" をつけ、読み込み側（ShelterMapLoader）でサーバー側の描画を止めている
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
  ZoomControl,
} from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import EmergencyView from "./EmergencyView";
import { CoinSheet, NearSheet, SettingsSheet } from "./HomeSheets";
import OfflineNotice from "./OfflineNotice";
import SpotSheet from "./SpotSheet";
import TitleScreen from "./TitleScreen";
import WalkSheet from "./WalkSheet";
import { checkinStatus } from "@/lib/checkin";
import { rankShelters, type Condition } from "@/lib/emergency";
import { directionLabel, distanceMeters, formatDistance, type LatLng } from "@/lib/geo";
import { loadStore, saveStore, type StoreData, type StoredReport } from "@/lib/localStore";
import { nearestShelters } from "@/lib/nearest";
import { parseReport, type ReportItems } from "@/lib/parseReport";
import { requestParse } from "@/lib/requestParse";
import { assignRegions, isCoinSpot, regionCenter } from "@/lib/regions";
import { SAMPLE_REPORTS } from "@/lib/sampleReports";
import {
  fetchSharedReports,
  loadPending,
  loadSharedCache,
  logSharingSetup,
  savePending,
  sendReport,
  SHARING_ENABLED,
  switchToNewAccount,
  TEST_TOOLS_ENABLED,
  type SharedReport,
} from "@/lib/sharedReports";
import type { Shelter } from "@/lib/shelters";
import { summarize } from "@/lib/summary";
import { countThisWeek, loadRoutes, saveRoutes } from "@/lib/walk";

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

// 避難所のピン。画像ファイルを使わず、HTMLで描く（緑＝指定避難所、青＝広域避難場所、金の星＝刻印ずみ）
function pinIcon(shelter: Shelter, minted: boolean, goal: boolean) {
  const color = minted ? "#d99b00" : shelter.kind === "wide" ? "#2580e6" : "#0ea567";
  const size = goal ? 48 : 36;
  return L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;border:${goal ? 5 : 3}px solid #fff;background:${color};color:#fff;font-weight:900;box-shadow:0 4px 10px rgba(15,31,23,.3)">${minted ? "★" : shelter.kind === "wide" ? "広" : "避"}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

// 備え（車いす・ペット・高齢者）は、この端末にだけ保存する
const PREPARE_KEY = "safelink-prepare";
function loadConditions(): Condition[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(PREPARE_KEY) ?? "[]");
    return Array.isArray(v)
      ? v.filter((c): c is Condition => ["wheelchair", "pet", "elderly"].includes(c))
      : [];
  } catch {
    return [];
  }
}

// タイトル画面を見たかどうか
const STARTED_KEY = "safelink-started";
function loadStarted(): boolean {
  try {
    return window.localStorage.getItem(STARTED_KEY) === "1";
  } catch {
    return false;
  }
}

type Tab = "walk" | "coin" | "near" | "settings";
const TABS: { id: Tab; label: string }[] = [
  { id: "walk", label: "まち歩き" },
  { id: "coin", label: "コイン帳" },
  { id: "near", label: "ちかく" },
  { id: "settings", label: "せってい" },
];
const FILTERS = [
  { id: "near", label: "近く5件" },
  { id: "rest", label: "未刻印" },
  { id: "all", label: "すべて" },
] as const;

export default function ShelterMap({ shelters }: { shelters: Shelter[] }) {
  const [position, setPosition] = useState<Position | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demo, setDemo] = useState(false);
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 災害モード（デモはボタンで切りかえる）。条件は、画面の中だけに持つ（議題：条件の入れ方は、案A）
  const [emergency, setEmergency] = useState(false);
  const [conditions, setConditions] = useState<Condition[]>(loadConditions);
  const [tab, setTab] = useState<Tab | null>(null);
  const [showTitle, setShowTitle] = useState(() => !loadStarted());
  const [routes, setRoutes] = useState<Record<string, string>>(loadRoutes);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("near");
  const [goalId, setGoalId] = useState<string | null>(null);
  // コインの対象と、そのエリア分け。対象外の避難所は regions に入らない
  const coinShelters = useMemo(() => shelters.filter(isCoinSpot), [shelters]);
  const regions = useMemo(() => assignRegions(coinShelters), [coinShelters]);
  // チェックインと報告。この部品は、ブラウザでだけ動くので、最初から localStorage を読める
  const [store, setStore] = useState<StoreData>(() => loadStore());
  // 送るときに、いちばん新しい報告（AI の答えに置きかわったあと）を読むため
  const storeRef = useRef(store);
  storeRef.current = store;

  function update(next: StoreData) {
    storeRef.current = next;
    setStore(next);
    saveStore(next);
  }
  // みんなの報告（共有のスイッチが入っているときだけ）。電波がないときは、前回読んだ分を見せる
  const [shared, setShared] = useState<SharedReport[]>(() =>
    SHARING_ENABLED ? loadSharedCache() : [],
  );

  function patchReport(id: string, patch: Partial<StoredReport>) {
    setStore((prev) => {
      const next = {
        ...prev,
        reports: prev.reports.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      };
      storeRef.current = next;
      saveStore(next);
      return next;
    });
  }

  // 報告を1件送る。電波がないときは「あとで送る」に入れる
  // 送信中の報告（電波が戻る合図が重なっても、同じ報告を2回送らない）
  const sendingRef = useRef(new Set<string>());
  const syncingRef = useRef({ running: false, again: false });
  async function share(id: string, onSite: boolean) {
    const report = storeRef.current.reports.find((r) => r.id === id);
    if (!report || report.isSample || report.remoteId) return;
    if (sendingRef.current.has(id)) return;
    sendingRef.current.add(id);
    try {
      await shareOnce(report, onSite);
    } finally {
      sendingRef.current.delete(id);
    }
  }
  async function shareOnce(report: StoredReport, onSite: boolean) {
    const id = report.id;
    patchReport(id, { shareStatus: "sending" });
    const result = await sendReport(report, onSite);
    const rest = loadPending().filter((p) => p.id !== id);
    if (result.status === "shared") {
      savePending(rest);
      patchReport(id, { shareStatus: "shared", remoteId: result.remoteId });
      const fresh = await fetchSharedReports();
      if (fresh) setShared(fresh);
    } else if (result.status === "duplicate") {
      savePending(rest);
      patchReport(id, { shareStatus: "duplicate" });
    } else {
      savePending([...rest, { id, onSite }]);
      patchReport(id, { shareStatus: "pending" });
    }
  }

  // 開いたとき・電波が戻ったとき：みんなの報告を読み直し、送れていない報告を送り直す
  useEffect(() => {
    logSharingSetup();
    if (!SHARING_ENABLED) return;
    // 同時に1つだけ動かす。動いている間に合図が来たら、終わったあとにもう1回やる（合図を取りこぼさない）
    async function sync() {
      const s = syncingRef.current;
      if (s.running) {
        s.again = true;
        return;
      }
      s.running = true;
      try {
        do {
          s.again = false;
          const fresh = await fetchSharedReports();
          if (fresh) setShared(fresh);
          for (const p of loadPending()) await share(p.id, p.onSite);
        } while (s.again);
      } finally {
        s.running = false;
      }
    }
    void sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
    // 開いたときに1回だけ登録する（share は storeRef から最新を読む）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = shelters.find((s) => s.id === selectedId) ?? null;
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
      parser: "rule", // まず簡易ルール。AI の答えが返ったら、下で置きかえる
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    update({ ...store, reports: [...store.reports, report] });
    // 「現地で刻印した」印は、GPS の現在地が避難所の近く（200m以内）のときだけ付ける。
    // デモで動かした現在地（歩いて近づく・新宿駅）では付けない
    const shelter = shelters.find((s) => s.id === shelterId);
    const onSite = position?.source === "gps" && !!shelter && checkinStatus(position, shelter).ok;
    // AI の整理を待ってから送る（簡易ルールより正確な項目を共有するため）
    void replaceWithAi(report.id, body).then(() => {
      if (SHARING_ENABLED) void share(report.id, onSite);
    });
    return report;
  }

  // 窓口を呼び、AI が整理できたときだけ、項目を置きかえる。
  // 返事を待つ間に保存内容が変わるので、一番新しい状態（prev）を使って書きかえる
  async function replaceWithAi(reportId: string, body: string) {
    const ai = await requestParse(body);
    if (!ai) return;
    setStore((prev) => {
      const next = {
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? { ...r, ...ai } : r)),
      };
      storeRef.current = next;
      saveStore(next);
      return next;
    });
  }

  // 避難所ごとの「集まった項目」。災害モードの点数に使う
  // 自分の報告（この端末）と、みんなの報告を合わせる。自分が送った分は、二重に数えない
  const mine = new Set(store.reports.map((r) => r.remoteId).filter(Boolean));
  const allReports: StoredReport[] = [
    ...store.reports,
    ...shared.filter((r) => !mine.has(r.remoteId)),
  ];
  const itemsById: Record<string, ReportItems> = {};
  for (const id of new Set(allReports.map((r) => r.shelterId))) {
    itemsById[id] = summarize(allReports.filter((r) => r.shelterId === id));
  }
  const candidates = position ? rankShelters(position, shelters, itemsById, conditions) : [];

  // デモ用のサンプル報告を入れる（is_sample = true）。もう入っているときは、何もしない
  function seedSamples() {
    if (store.reports.some((r) => r.id.startsWith("sample6-"))) return;
    const now = Date.now();
    const added: StoredReport[] = SAMPLE_REPORTS.flatMap((r, i) =>
      shelters.some((s) => s.id === r.shelterName)
        ? [
            {
              id: `sample6-${i}`,
              shelterId: r.shelterName,
              body: r.body,
              items: parseReport(r.body),
              parser: "rule" as const,
              isSample: true,
              // 「いつ書かれたか」の表示用に、1日〜約6週間前にばらす（1日単位。秒は、並びを保つために足す）
              createdAt: new Date(
                now - (1 + ((i * 5) % 45)) * 86_400_000 - (SAMPLE_REPORTS.length - i) * 1000,
              ).toISOString(),
            },
          ]
        : [],
    );
    const own = store.reports.filter((r) => !r.isSample); // 前のサンプルは入れ替える
    update({ ...store, reports: [...own, ...added] });
  }

  function toggleCondition(c: Condition) {
    const next = conditions.includes(c) ? conditions.filter((x) => x !== c) : [...conditions, c];
    setConditions(next);
    try {
      window.localStorage.setItem(PREPARE_KEY, JSON.stringify(next.filter((x) => x !== "fire")));
    } catch {}
  }

  function select(shelter: Shelter) {
    setTab(null);
    setSelectedId(shelter.id);
    setFocus({ lat: shelter.lat, lng: shelter.lng });
  }

  // 最初は新宿区が入る範囲を出す（まわりの区まで入れると、ピンが重なって地図が見えない）
  const lats = coinShelters.map((s) => s.lat);
  const lngs = coinShelters.map((s) => s.lng);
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

  if (emergency) {
    return (
      <EmergencyView
        position={position}
        positionMessage={message}
        candidates={candidates}
        conditions={conditions}
        hasSamples={store.reports.some((r) => r.id.startsWith("sample6-"))}
        onToggle={toggleCondition}
        onLocate={locate}
        onPickStation={pickShinjukuStation}
        onSeedSamples={seedSamples}
        onExit={() => setEmergency(false)}
      />
    );
  }

  const goal = shelters.find((s) => s.id === goalId) ?? null;
  const visible =
    filter === "rest"
      ? coinShelters.filter((s) => !store.checkins[s.id])
      : filter === "near" && position
        ? nearestShelters(position, shelters, 5)
        : filter === "near"
          ? coinShelters // 現在地を決める前は、新宿区だけ出す（地図が見えるように）
          : shelters;
  const nearestOne = position ? nearestShelters(position, shelters, 1)[0] : null;

  function start() {
    setShowTitle(false);
    try {
      window.localStorage.setItem(STARTED_KEY, "1");
    } catch {}
  }

  const hereRegion = nearestOne ? (regions[nearestOne.id] ?? null) : null;
  // 新宿区の外では、区の名前を出す
  const hereName = hereRegion?.full ?? nearestOne?.address.match(/^東京都(.+?区)/)?.[1];
  const mintedCount = coinShelters.filter((s) => store.checkins[s.id]).length;
  const areaRest = coinShelters.filter(
    (s) => regions[s.id].id === hereRegion?.id && !store.checkins[s.id],
  ).length;
  const weekly = [
    {
      label: "未刻印の避難所を1か所あるく",
      count: countThisWeek(coinShelters.flatMap((s) => store.checkins[s.id] ?? [])),
      goal: 1,
    },
    {
      label: "別の方角・エリアのルートを確認する",
      count: countThisWeek(Object.values(routes)),
      goal: 2,
    },
    {
      label: "夜の明るさを1か所たしかめる",
      count: countThisWeek(
        store.reports
          .filter((r) => !r.isSample && r.items["夜の明るさ"] !== undefined)
          .map((r) => r.createdAt),
      ),
      goal: 1,
    },
  ];

  function setGoal(shelter: Shelter) {
    // 今いるエリアの外を目的地にしたら、「別のルートを確認」に数える（仮の決まり）
    if (hereRegion && regions[shelter.id] && regions[shelter.id].id !== hereRegion.id) {
      const next = { ...routes, [shelter.id]: new Date().toISOString() };
      setRoutes(next);
      saveRoutes(next);
    }
    setGoalId(shelter.id);
    setSelectedId(null);
    setTab(null);
    setFocus({ lat: shelter.lat, lng: shelter.lng });
  }

  function moveTo(p: LatLng, label: string) {
    setMessage(null);
    setPosition({ ...p, source: "demo", label });
    setTab(null);
  }

  const common = {
    shelters,
    regions,
    checkins: store.checkins,
    position,
    onSelect: select,
    onClose: () => setTab(null),
  };
  const floating = "rounded-full bg-white/95 shadow-[0_10px_30px_rgba(15,31,23,0.16)]";

  return (
    <div className="peace fixed inset-0 overflow-hidden bg-(--surface-base)">
      <h1 className="sr-only">SafeLink</h1>
      {/* isolate：地図の中の重なり順が、ボタンより上に出ないようにする */}
      <div className="absolute inset-0 isolate">
        <MapContainer
          bounds={bounds}
          zoomControl={false}
          className="h-full w-full"
          aria-label="新宿区周辺の避難所の地図"
        >
          <TileLayer
            url="https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"
            attribution='<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>・避難所データ：国土地理院'
            maxZoom={18}
          />
          <ZoomControl position="bottomleft" />
          {visible.map((s) => (
            <Marker
              key={s.id}
              position={[s.lat, s.lng]}
              icon={pinIcon(s, !!store.checkins[s.id], s.id === goalId)}
              title={s.name}
              eventHandlers={{ click: () => select(s) }}
            />
          ))}
          {position && (
            <>
              {position.accuracy !== undefined && (
                <Circle
                  center={[position.lat, position.lng]}
                  radius={position.accuracy}
                  pathOptions={{ weight: 1, fillOpacity: 0.12 }}
                />
              )}
              <CircleMarker
                center={[position.lat, position.lng]}
                radius={10}
                pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }}
              />
            </>
          )}
          <FlyTo position={position} />
          <FlyTo position={focus} />
          <PickOnClick enabled={demo} onPick={(p) => moveTo(p, "タップした場所")} />
        </MapContainer>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 space-y-2 p-3 [&>*>*]:pointer-events-auto">
        <div className="flex items-start justify-between gap-2">
          <p className={`${floating} px-4 py-2 leading-tight`}>
            <span className="block text-xs font-bold text-(--ink-secondary)">
              いま歩いている地域
            </span>
            <span className="text-base font-black">
              {nearestOne && distanceMeters(position!, nearestOne) < 1500 ? hereName : "新宿区周辺"}
            </span>
          </p>
          <button
            type="button"
            onClick={() => {
              setEmergency(true);
              setSelectedId(null);
              setTab(null);
            }}
            className="min-h-12 shrink-0 rounded-full border-2 border-[#e4c992] bg-[#fffbf2] px-4 text-base font-black text-[#854d0e] shadow-lg"
          >
            災害ナビ
          </button>
        </div>
        <div>
          <div
            className={`${floating} inline-flex gap-1 p-1`}
            role="group"
            aria-label="表示する避難所"
          >
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`min-h-11 rounded-full px-4 text-base font-bold ${filter === f.id ? "bg-(--brand-primary) text-white" : ""}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <OfflineNotice />
          {goal && (
            <p
              className={`${floating} flex items-center justify-between gap-2 py-1 pr-1 pl-4 text-base font-black`}
            >
              <span>
                目的地：{goal.name}
                {position &&
                  `（${directionLabel(position, goal)}へ ${formatDistance(distanceMeters(position, goal))}）`}
              </span>
              <button
                type="button"
                onClick={() => select(goal)}
                className="min-h-11 shrink-0 rounded-full bg-(--brand-soft) px-4"
              >
                開く
              </button>
            </p>
          )}
          {message && (
            <p
              role="status"
              className="mt-2 rounded-2xl bg-white p-3 text-base font-bold shadow-lg"
            >
              {message}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={locate}
        disabled={loading}
        className={`${floating} absolute right-3 bottom-28 z-10 min-h-14 px-4 text-base font-black disabled:opacity-50`}
      >
        {loading ? "さがしています…" : "◎ 現在地"}
      </button>
      {!position && (
        <button
          type="button"
          onClick={pickShinjukuStation}
          className={`${floating} absolute right-3 bottom-44 z-10 min-h-14 px-4 text-base font-black`}
        >
          仮の現在地（新宿駅）
        </button>
      )}

      <nav className="absolute inset-x-3 bottom-6 z-20 mx-auto grid max-w-md grid-cols-4 gap-1 rounded-3xl bg-white/95 p-1.5 shadow-[0_14px_36px_rgba(15,31,23,0.2)]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSelectedId(null);
              setTab(t.id);
            }}
            className={`min-h-14 rounded-2xl text-sm font-black whitespace-nowrap ${tab === t.id ? "bg-(--brand-soft) text-(--brand-primary-depth)" : ""}`}
          >
            {t.label}
            {t.id === "coin" && (
              <span className="ml-1 rounded-full bg-[#d99b00] px-1.5 text-white">
                {mintedCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {tab === "near" && <NearSheet {...common} />}
      {tab === "coin" && <CoinSheet {...common} shelters={coinShelters} />}
      {tab === "walk" && (
        <WalkSheet
          position={position}
          shelters={coinShelters}
          regions={regions}
          checkins={store.checkins}
          itemsById={itemsById}
          areaName={hereRegion?.label ?? null}
          areaRest={areaRest}
          weekly={weekly}
          onGoal={setGoal}
          onClose={() => setTab(null)}
        />
      )}
      {tab === "settings" && (
        <SettingsSheet
          conditions={conditions}
          tapMode={demo}
          onToggle={toggleCondition}
          onTapMode={(on) => {
            setDemo(on);
            if (on) setTab(null);
          }}
          onRegion={(id) => moveTo(regionCenter(coinShelters, regions, id), id)}
          onStation={() => {
            pickShinjukuStation();
            setTab(null);
          }}
          onGps={() => {
            locate();
            setTab(null);
          }}
          onNewAccount={
            TEST_TOOLS_ENABLED
              ? async () => {
                  if (!window.confirm("別の人として送れるようにします。よいですか？")) return;
                  if (!(await switchToNewAccount())) return;
                  // 共有ずみの自分の報告は、ほかの人の報告として読み直す（二重に数えない）
                  update({
                    ...storeRef.current,
                    reports: storeRef.current.reports.filter((r) => !r.remoteId),
                  });
                  const fresh = await fetchSharedReports();
                  if (fresh) setShared(fresh);
                  setTab(null);
                }
              : undefined
          }
          onReset={() => {
            if (window.confirm("コインと報告をすべて消します。よいですか？")) {
              update({ checkins: {}, reports: [] });
              setRoutes({});
              saveRoutes({});
              setGoalId(null);
            }
          }}
          onTitle={() => {
            setTab(null);
            setShowTitle(true);
          }}
          onClose={() => setTab(null)}
        />
      )}
      {showTitle && (
        <TitleScreen
          onStart={start}
          onNavi={() => {
            start();
            setEmergency(true);
          }}
        />
      )}
      {selected && (
        <SpotSheet
          key={selected.id}
          shelter={selected}
          region={regions[selected.id]}
          position={position}
          mintedAt={store.checkins[selected.id]}
          reports={allReports.filter((r) => r.shelterId === selected.id)}
          sharing={SHARING_ENABLED}
          onMint={() => checkin(selected.id)}
          onReport={(body) => addReport(selected.id, body)}
          onSetGoal={() => setGoal(selected)}
          onMoveHere={() => moveTo({ lat: selected.lat, lng: selected.lng }, selected.name)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
