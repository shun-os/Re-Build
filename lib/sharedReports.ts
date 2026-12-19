// 報告を、Supabase の reports 表でみんなと共有する（いたずら対策の段階1。設計書 4.1・4.3）。
// スイッチ（NEXT_PUBLIC_SHARED_REPORTS=on）が入っていないときは、何もしない。
// そのときアプリは、今までどおり端末の中（lib/localStore.ts）だけで動く。
//
// 守っていること
// - 見るだけの人にはログインさせない。読むのはログインなし（anon）でできる
// - 送るときだけ、匿名ログインで端末ごとのアカウントを自動で作る（入力はなし）
// - 位置情報は送らない。送るのは、避難所のID・報告の文・整理した項目・「現地で刻印した」印だけ
// - 1日1回の制限と、書きかえ・削除の禁止は、データベース側で決めてある（アプリを書きかえても破れない）
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { StoredReport } from "./localStore";
import type { ReportItems } from "./parseReport";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const SHARING_ENABLED =
  process.env.NEXT_PUBLIC_SHARED_REPORTS === "on" && !!SUPABASE_URL && !!KEY;

// テスト用の道具（別の人として送る）を出すか。NEXT_PUBLIC_TEST_TOOLS=on のときだけ。
// デモの本番の前に、必ず off に戻す（ふつうの利用者には見せない）
export const TEST_TOOLS_ENABLED = SHARING_ENABLED && process.env.NEXT_PUBLIC_TEST_TOOLS === "on";

// コンソールに記録を残す（開発者ツールの「Console」で見る）。キーの中身は出さない
function log(message: string, detail?: unknown) {
  if (detail === undefined) console.info(`[SafeLink共有] ${message}`);
  else console.info(`[SafeLink共有] ${message}`, detail);
}

// 共有が動くかどうかと、その理由を1回だけ記録する。値が入っているかだけを出し、中身は出さない
export function logSharingSetup() {
  log(SHARING_ENABLED ? "共有：オン" : "共有：オフ（端末の中だけで動きます）", {
    NEXT_PUBLIC_SHARED_REPORTS: process.env.NEXT_PUBLIC_SHARED_REPORTS ?? "(なし)",
    NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL ? "入っている" : "(なし)",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: KEY ? "入っている" : "(なし)",
  });
}

const TIMEOUT_MS = 5000; // 電波が弱いときに、画面を待たせすぎない
const CACHE_KEY = "safelink-shared-cache-v1"; // 電波がないときに見せる、前回読んだ分
const PENDING_KEY = "safelink-pending-v1"; // まだ送れていない自分の報告のID

let client: SupabaseClient | null = null;
function getClient(): SupabaseClient | null {
  if (!SHARING_ENABLED) return null;
  client ??= createClient(SUPABASE_URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return client;
}

// ほかの人の報告。voter は「1人1票」を数えるための番号（だれかは分からない）
export type SharedReport = StoredReport & { voter: string; remote: true };

type Row = {
  id: string;
  shelter_id: string;
  items: ReportItems;
  parser: StoredReport["parser"];
  created_at: string;
  voter: string;
};

function toReport(row: Row): SharedReport {
  return {
    id: `remote-${row.id}`,
    remoteId: row.id,
    shelterId: row.shelter_id,
    body: "", // ほかの人の報告の文は、サーバーが読ませない（読むのは整理した項目だけ）
    items: row.items ?? {},
    parser: row.parser,
    isSample: false,
    createdAt: row.created_at,
    voter: row.voter,
    remote: true,
  };
}

// みんなの報告を読む。新しい順に最大500件（新宿区とまわりの区なら足りる。増えたら避難所ごとに読む）
export async function fetchSharedReports(): Promise<SharedReport[] | null> {
  const supabase = getClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("reports")
      .select("id, shelter_id, items, parser, created_at, voter")
      .order("created_at", { ascending: false })
      .limit(500)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error || !data) {
      log("みんなの報告を読めませんでした", error);
      return null;
    }
    const reports = (data as Row[]).map(toReport);
    saveCache(reports);
    log(`みんなの報告を読みました：${reports.length}件`);
    return reports;
  } catch (e) {
    log("みんなの報告を読めませんでした（つながらない）", e);
    return null;
  }
}

export function loadSharedCache(): SharedReport[] {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    const data = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(data) ? (data as SharedReport[]) : [];
  } catch {
    return [];
  }
}

function saveCache(reports: SharedReport[]) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(reports));
  } catch {}
}

// 送れたとき：shared（remoteId と voter を返す）
// 今日はもう送った：duplicate（データベースの「1日1回」で止まった）
// 電波がない・つながらない：pending（あとで送り直す）
export type SendResult =
  | { status: "shared"; remoteId: string; voter: string }
  | { status: "duplicate" }
  | { status: "pending" };

export async function sendReport(report: StoredReport, onSite: boolean): Promise<SendResult> {
  const supabase = getClient();
  if (!supabase || report.isSample) return { status: "pending" };
  try {
    // 送るときにだけ、匿名ログインする（まだなら）。見るだけの人のアカウントは作らない
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        log("匿名ログインに失敗しました", error);
        return { status: "pending" };
      }
      log("匿名ログインしました");
    }
    const { data, error } = await supabase
      .from("reports")
      .insert({
        shelter_id: report.shelterId,
        body: report.body,
        items: report.items,
        parser: report.parser,
        on_site: onSite,
      })
      .select("id, voter")
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      .single();
    if (error) {
      // 23505 = 同じ人・同じ避難所・同じ日の2回目（データベースの決まりで止まった）
      if (error.code === "23505") {
        log("今日はこの避難所に共有済みなので、送りませんでした（1日1回）");
        return { status: "duplicate" };
      }
      log("報告を送れませんでした", error);
      return { status: "pending" };
    }
    log(`報告を共有しました：${report.shelterId}`);
    return { status: "shared", remoteId: data.id as string, voter: data.voter as string };
  } catch (e) {
    log("報告を送れませんでした（つながらない）", e);
    return { status: "pending" };
  }
}

// まだ送れていない報告を覚えておき、電波が戻ったら送り直す（「現地で刻印した」印も一緒に覚える）
export type Pending = { id: string; onSite: boolean };

export function loadPending(): Pending[] {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    const data = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(data)
      ? data.filter(
          (x): x is Pending =>
            typeof x === "object" && x !== null && typeof (x as Pending).id === "string",
        )
      : [];
  } catch {
    return [];
  }
}

export function savePending(list: Pending[]) {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  } catch {}
}

// テスト用：いまの匿名アカウントからログアウトし、次に送るときに新しい匿名アカウントを作らせる。
// 古いアカウントの報告はサーバーに残り、「ほかの人の報告」として数えられる（多数決を1台で試すため）。
// データベースの決まり（1日1回・文は読めない）は変えない
export async function switchToNewAccount(): Promise<boolean> {
  const supabase = getClient();
  if (!supabase || !TEST_TOOLS_ENABLED) return false;
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      log("アカウントの切りかえに失敗しました", error);
      return false;
    }
    savePending([]);
    log("新しい匿名アカウントに切りかえました（次に送るときに作られます）");
    return true;
  } catch (e) {
    log("アカウントの切りかえに失敗しました", e);
    return false;
  }
}
