import { loadShelters } from "@/lib/loadShelters";

export default async function Home() {
  const shelters = await loadShelters();
  const wide = shelters.filter((s) => s.kind === "wide").length;

  return (
    <main className="mx-auto max-w-xl p-6 text-lg">
      <h1 className="text-3xl font-bold">SafeLink</h1>
      <p className="mt-2">
        避難所をめぐってスタンプを集め、集めた情報が災害時の道しるべになるアプリ。開発中です。
      </p>
      <p className="mt-4">
        読み込んだ避難先：{shelters.length}件（指定避難所 {shelters.length - wide}件、広域避難場所{" "}
        {wide}件）
      </p>
      <p className="mt-4 text-base">
        出典：国土地理院「指定緊急避難場所・指定避難所データ」をもとに作成。今は新宿区周辺の試作用の抜粋で、位置がずれている可能性があります。
      </p>
    </main>
  );
}
