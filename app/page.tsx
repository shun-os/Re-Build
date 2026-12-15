import ShelterMap from "@/components/ShelterMapLoader";
import { KIND_STYLE } from "@/components/kindStyle";
import { loadShelters } from "@/lib/loadShelters";

export default async function Home() {
  const shelters = await loadShelters();
  const wide = shelters.filter((s) => s.kind === "wide").length;

  return (
    <main className="mx-auto max-w-3xl p-6 text-lg">
      <h1 className="text-3xl font-bold">SafeLink</h1>
      <p className="mt-2">
        避難所をめぐってスタンプを集め、集めた情報が災害時の道しるべになるアプリ。開発中です。
      </p>
      <p className="mt-4">
        読み込んだ避難先：{shelters.length}件（指定避難所 {shelters.length - wide}件、広域避難場所{" "}
        {wide}件）
      </p>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-base" aria-label="地図の凡例">
        {(Object.keys(KIND_STYLE) as (keyof typeof KIND_STYLE)[]).map((kind) => (
          <li key={kind} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block rounded-full"
              style={{
                backgroundColor: KIND_STYLE[kind].color,
                width: KIND_STYLE[kind].radius * 2,
                height: KIND_STYLE[kind].radius * 2,
              }}
            />
            {KIND_STYLE[kind].label}
          </li>
        ))}
      </ul>
      <div className="mt-2">
        <ShelterMap shelters={shelters} />
      </div>
      <p className="mt-4 text-base">
        出典：国土地理院「指定緊急避難場所・指定避難所データ」をもとに作成。地図は国土地理院「地理院タイル」（淡色地図）。今は新宿区周辺の試作用の抜粋で、位置がずれている可能性があります。
      </p>
    </main>
  );
}
