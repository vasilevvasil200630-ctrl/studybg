-- StudyBG: пълно изтриване на собствения акаунт (чл. 17 GDPR).
-- Маха и записа за вход (име, имейл, Google идентичност) от auth.users — браузърът няма право да го
-- направи сам. Каскадно се изтриват user_profiles, exam_attempts и ai_usage (ON DELETE CASCADE).
-- Функцията не приема параметри: всеки може да изтрие единствено себе си.
-- Идемпотентна: пуска се в Supabase → SQL Editor.

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = '28000';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
