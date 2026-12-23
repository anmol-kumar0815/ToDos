-- Cheers: reactions on each other's finished tasks, and a per-day completion history the app
-- uses for streak, milestone and "perfect week" messages. Safe to run more than once.

-- One reaction per person per task. The app only offers it on the other person's tasks.
create table if not exists public.task_reactions (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Null after the reaction is taken back. Rows are updated rather than deleted because
  -- Realtime can't apply RLS to delete events, while inserts and updates are only sent to
  -- people allowed to see them.
  emoji text check (emoji in ('high_five', 'heart', 'fire', 'clap')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

drop trigger if exists task_reactions_touch_updated_at on public.task_reactions;
create trigger task_reactions_touch_updated_at
before update on public.task_reactions
for each row execute function public.touch_updated_at();

alter table public.task_reactions enable row level security;

-- Anyone who can see the task can see its reactions. The subquery runs under the reader's own
-- RLS on tasks, so that means members of the task's space (and admins, read-only).
drop policy if exists "See reactions on visible tasks" on public.task_reactions;
create policy "See reactions on visible tasks"
on public.task_reactions for select
to authenticated
using (exists (select 1 from public.tasks t where t.id = task_id));

-- You can react, as yourself, to someone else's task in a space you're a member of.
drop policy if exists "React to partner's tasks" on public.task_reactions;
create policy "React to partner's tasks"
on public.task_reactions for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.tasks t
    where t.id = task_id
      and t.user_id <> (select auth.uid())
      and public.is_couple_member(t.couple_id)
  )
);

drop policy if exists "Change own reactions" on public.task_reactions;
create policy "Change own reactions"
on public.task_reactions for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.tasks t
    where t.id = task_id
      and t.user_id <> (select auth.uid())
      and public.is_couple_member(t.couple_id)
  )
);

revoke all on public.task_reactions from public, anon, authenticated;
grant select, insert, update on public.task_reactions to authenticated;

-- Live updates, so the other person sees a reaction arrive.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'task_reactions'
  ) then
    alter publication supabase_realtime add table public.task_reactions;
  end if;
end;
$$;

-- Tasks planned and completed per person per day in a space, counted the same way as the app's
-- statistics: a carried-over task counts as unfinished on each day it slipped from, and as
-- completed (if it is) only on the day it's on now. One row per person per day, so it stays
-- small however many tasks there are. Runs as the caller, so tasks RLS decides what's counted.
create or replace function public.completion_history(p_couple_id uuid)
returns table (user_id uuid, day date, total integer, completed integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    t.user_id,
    d.day::date,
    count(*)::integer,
    (count(*) filter (where t.completed_at is not null and d.day::date = t.task_date))::integer
  from public.tasks t
  cross join lateral generate_series(
    least(t.original_date, t.task_date),
    t.task_date,
    interval '1 day'
  ) as d(day)
  where t.couple_id = p_couple_id
  group by t.user_id, d.day
  order by d.day;
$$;

revoke all on function public.completion_history(uuid) from public, anon;
grant execute on function public.completion_history(uuid) to authenticated;
