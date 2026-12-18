-- 報告をみんなで共有するための表（2026-12-18 にSupabaseのSafeLinkプロジェクトへ適用済み）
-- 設計書 4.1（テーブル）と 4.3（アクセスの決まり）に合わせている
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  shelter_id  text not null check (char_length(shelter_id) between 1 and 200),
  body        text not null check (char_length(body) between 1 and 200),
  items       jsonb not null default '{}'::jsonb
              check (jsonb_typeof(items) = 'object' and pg_column_size(items) < 2000),
  parser      text not null check (parser in ('adaption', 'hosted', 'rule')),
  on_site     boolean not null default false,
  is_sample   boolean not null default false,
  created_at  timestamptz not null default now(),
  report_date date generated always as ((created_at at time zone 'Asia/Tokyo')::date) stored,
  voter       text generated always as (md5(user_id::text || ':' || shelter_id)) stored
);

comment on column public.reports.on_site is '現地で刻印した印（アプリの申告）';
comment on column public.reports.is_sample is 'デモ用のサンプルか';
comment on column public.reports.report_date is '日本時間の日付。1日1回の判定に使う';
comment on column public.reports.voter is '1人1票を数えるための番号。user_id は見せない';

-- 1つの端末から、1つの避難所へは1日1回まで
create unique index reports_one_per_day
  on public.reports (user_id, shelter_id, report_date);

create index reports_shelter_recent on public.reports (shelter_id, created_at desc);

-- RLS：だれでも読める。ログイン中の人が自分の報告だけ追加できる。編集・削除のポリシーはない（＝だれもできない）
alter table public.reports enable row level security;

create policy "だれでも読める" on public.reports
  for select to anon, authenticated using (true);

create policy "ログイン中の人が自分の報告だけ追加できる" on public.reports
  for insert to authenticated
  with check (user_id = (select auth.uid()) and is_sample = false);

-- 列ごとの権限：user_id は読ませない。user_id と日時は送らせない（サーバーが入れる）
revoke all on public.reports from anon, authenticated;
grant select (id, shelter_id, body, items, parser, on_site, created_at, voter)
  on public.reports to anon, authenticated;
grant insert (shelter_id, body, items, parser, on_site)
  on public.reports to authenticated;
