"use client";
// 災害ナビの地図：現在地と、第1・第2候補だけを出す
import L from "leaflet";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import type { Candidate } from "@/lib/emergency";
import type { LatLng } from "@/lib/geo";
import { FLOOD_ATTRIBUTION, FLOOD_TILE_URL } from "./floodLayer";

const RANK_COLORS = [
  { bg: "#34d399", ink: "#0b291e" },
  { bg: "#60a5fa", ink: "#0c2340" },
];

// 番号つきのピン。画像ファイルを使わず、HTMLで描く
function rankIcon(rank: number) {
  const c = RANK_COLORS[rank];
  return L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;border:3px solid #fff;background:${c.bg};color:${c.ink};font-size:20px;font-weight:900">${rank + 1}</span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

// 現在地と候補が全部入る範囲にあわせる。「地図で見る」を押したら、その場所へ動く
function Fit({ points, focus }: { points: [number, number][]; focus: LatLng | null }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    const p = JSON.parse(key) as [number, number][];
    if (p.length > 1) map.fitBounds(p, { padding: [28, 28], maxZoom: 16 });
    else if (p.length === 1) map.setView(p[0], 16);
  }, [key, map]);
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], 17);
  }, [focus, map]);
  return null;
}

type Props = {
  position: LatLng | null;
  candidates: Candidate[];
  focus: LatLng | null;
  showFlood: boolean;
};

export default function EmergencyMap({ position, candidates, focus, showFlood }: Props) {
  const top = candidates.slice(0, 2);
  const me: [number, number] | null = position ? [position.lat, position.lng] : null;
  const points: [number, number][] = [
    ...(me ? [me] : []),
    ...top.map((c): [number, number] => [c.shelter.lat, c.shelter.lng]),
  ];

  return (
    <MapContainer
      center={me ?? [35.689592, 139.700413]}
      zoom={15}
      className="h-full w-full"
      aria-label="避難先の地図"
    >
      <TileLayer
        className="base-tiles"
        url="https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"
        attribution='<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>（淡色地図・色調加工）'
        maxZoom={18}
      />
      {showFlood && (
        // 下の地図が読めるように、半透明で重ねる
        <TileLayer
          url={FLOOD_TILE_URL}
          attribution={FLOOD_ATTRIBUTION}
          opacity={0.6}
          maxNativeZoom={17}
          maxZoom={18}
        />
      )}
      {me &&
        top.map((c, i) => (
          // 点線は方角の目安（道順ではない）
          <Polyline
            key={`line-${c.shelter.id}`}
            positions={[me, [c.shelter.lat, c.shelter.lng]]}
            pathOptions={{ color: RANK_COLORS[i].bg, weight: 4, dashArray: "8 10" }}
          />
        ))}
      {top.map((c, i) => (
        <Marker
          key={c.shelter.id}
          position={[c.shelter.lat, c.shelter.lng]}
          icon={rankIcon(i)}
          title={`第${i + 1}候補 ${c.shelter.name}`}
        />
      ))}
      {me && (
        <CircleMarker
          center={me}
          radius={10}
          pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#38bdf8", fillOpacity: 1 }}
        />
      )}
      <Fit points={points} focus={focus} />
    </MapContainer>
  );
}
