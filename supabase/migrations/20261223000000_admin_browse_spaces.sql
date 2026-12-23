-- Let the admin open any space, read-only, in the normal Today / Statistics / Streaks views.
--
-- Admins (public.app_admins, see 20261029050000_admin.sql) can read every task and every
-- "done for the day" status. Read only: the insert, update and delete policies are untouched,
-- so an admin still can't add, change or delete anyone else's tasks. Realtime applies these
-- same policies, so a space the admin has open updates live. Safe to run more than once.

drop policy if exists "Admins read all tasks" on public.tasks;
create policy "Admins read all tasks"
on public.tasks for select
to authenticated
-- Wrapped in a select so it's evaluated once per query, not once per row.
using ((select public.is_app_admin()));

drop policy if exists "Admins read all day status" on public.day_done;
create policy "Admins read all day status"
on public.day_done for select
to authenticated
using ((select public.is_app_admin()));

-- Spaces the admin isn't a member of (their own already appear in the switcher), with each
-- member's id and email in the order they joined. Spaces with nobody in them have no tasks, so
-- they're left out. Invite codes are deliberately left out too.
create or replace function public.admin_other_spaces()
returns table (
  id uuid,
  name text,
  timezone text,
  members jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_app_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  return query
    select
      c.id,
      c.name,
      c.timezone,
      jsonb_agg(
        jsonb_build_object('user_id', m.user_id, 'email', u.email)
        order by m.joined_at
      )
    from public.couples c
    join public.couple_members m on m.couple_id = c.id
    join auth.users u on u.id = m.user_id
    where not public.is_couple_member(c.id)
    group by c.id
    order by c.created_at;
end;
$$;

revoke all on function public.admin_other_spaces() from public, anon;
grant execute on function public.admin_other_spaces() to authenticated;
