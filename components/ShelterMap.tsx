"use client";
// 避難所を地図に出す部品。Leaflet は画面（ブラウザ）でしか動かないので、
// "use client" をつけ、読み込み側（ShelterMapLoader）でサーバー側の描画を止めている
import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import { KIND_STYLE } from "./kindStyle";
import type { Shelter } from "@/lib/shelters";

export default function ShelterMap({ shelters }: { shelters: Shelter[] }) {
  // 全部の避難所が入る範囲にあわせる（座標がずれていても、見切れない）
  const lats = shelters.map((s) => s.lat);
  const lngs = shelters.map((s) => s.lng);
  const bounds: LatLngBoundsExpression = [
    [Math.min(...lats), Math.min(...lngs)],
    [Math.max(...lats), Math.max(...lngs)],
  ];

  return (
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
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: style.color, fillOpacity: 0.9 }}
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
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
