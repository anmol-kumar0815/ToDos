-- Let any member delete a space they're in. Deleting a space removes its memberships, every task
-- in it (both people's) and their reactions, through the existing on-delete-cascade foreign keys.
-- "Done for the day" belongs to the person, not the space, so it stays. Safe to run more than once.

create or replace function public.delete_couple(p_couple_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_links uuid[];
begin
  if v_user is null then
    raise exception 'Sign in required';
  end if;

  -- Checked here, on the server: hiding the button is not what protects other people's spaces.
  if not exists (
    select 1 from public.couple_members
    where couple_id = p_couple_id and user_id = v_user
  ) then
    raise exception 'You are not a member of this space' using errcode = '42501';
  end if;

  -- Copies of a task added to several spaces live on in the other spaces; note their links so
  -- a copy left on its own stops showing as synced.
  select coalesce(array_agg(distinct link_id), '{}') into v_links
  from public.tasks
  where couple_id = p_couple_id and link_id is not null;

  delete from public.couples where id = p_couple_id;

  update public.tasks t
  set link_id = null
  where t.link_id = any(v_links)
    and (select count(*) from public.tasks o where o.link_id = t.link_id) = 1;
end;
$$;

revoke all on function public.delete_couple(uuid) from public, anon;
grant execute on function public.delete_couple(uuid) to authenticated;
