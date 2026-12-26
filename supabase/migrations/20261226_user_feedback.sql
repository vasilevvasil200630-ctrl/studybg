-- StudyBG: мнения от бутона „Обратна връзка“ и GDPR заявления от сайта.
-- Браузърът може САМО да добавя. Четенето е единствено през Supabase Dashboard → Table Editor.

create table if not exists public.user_feedback (
  id bigint generated always as identity primary key,
  rating smallint not null check (rating between 1 and 5),
  category text not null check (length(category) <= 60),
  message text not null check (length(message) between 1 and 8000),
  email text check (length(email) <= 254),
  section text check (length(section) <= 120),
  lesson_id text check (length(lesson_id) <= 200),
  lesson_title text check (length(lesson_title) <= 400),
  dwell_seconds integer,
  created_at timestamptz not null default now()
);

alter table public.user_feedback enable row level security;

drop policy if exists "feedback: insert" on public.user_feedback;
create policy "feedback: insert" on public.user_feedback
  for insert to anon, authenticated with check (true);

revoke all on public.user_feedback from anon, authenticated;
grant insert on public.user_feedback to anon, authenticated;
