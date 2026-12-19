-- Supabase が自動で作った関数を、外（API）から呼べないようにする（セキュリティ点検の警告への対応）
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
