-- ほかの人の報告の「文」を読めなくする（いたずらの悪口・個人情報が、みんなに見えるのを防ぐ）
-- 読めるのは、整理した項目（items）などだけ。自分の文は、自分の端末に残っている
-- 送る（insert）権限は変えない
revoke select (body) on public.reports from anon, authenticated;
