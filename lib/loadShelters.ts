// サーバー側だけで使う（ファイルを読むため）
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseShelters, type Shelter } from "./shelters";

export async function loadShelters(): Promise<Shelter[]> {
  const file = path.join(process.cwd(), "data", "shelters_shinjuku_area.csv");
  return parseShelters(await readFile(file, "utf-8"));
}
