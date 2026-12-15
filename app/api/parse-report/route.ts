// 報告の整理の窓口（設計書 5.2）。API キーなどは、サーバー側の環境変数に置き、画面側には出さない
import { NextResponse } from "next/server";
import { parseWithFallback } from "@/lib/reportParser";

const MAX_LENGTH = 200;

export async function POST(request: Request) {
  let text: unknown;
  try {
    text = (await request.json())?.text;
  } catch {
    return NextResponse.json({ error: "JSONの形で送ってください" }, { status: 400 });
  }
  if (typeof text !== "string" || text.trim() === "" || text.length > MAX_LENGTH) {
    return NextResponse.json(
      { error: `text は1〜${MAX_LENGTH}文字の文字列にしてください` },
      { status: 400 },
    );
  }
  return NextResponse.json(await parseWithFallback(text.trim()));
}
