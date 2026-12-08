-- A clean-up recorded on a sample spot is sample data too, whoever records it.
-- Without this, a staff member trying the demo on a sample spot would leave a "real"
-- clean-up attached to sample data, and `seed:demo --remove` would refuse to run.
-- Additive and safe under the code that is live now: inserts keep working unchanged.

create or replace function public.cleanups_inherit_demo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.is_demo then
    select s.is_demo into new.is_demo from public.spots s where s.id = new.spot_id;
    new.is_demo := coalesce(new.is_demo, false);
  end if;
  return new;
end;
$$;

revoke execute on function public.cleanups_inherit_demo() from public, anon, authenticated;

drop trigger if exists cleanups_inherit_demo on public.cleanups;
create trigger cleanups_inherit_demo
  before insert on public.cleanups
  for each row execute function public.cleanups_inherit_demo();

-- Clean-ups already recorded on sample spots become sample data as well.
update public.cleanups c
   set is_demo = true
  from public.spots s
 where s.id = c.spot_id
   and s.is_demo
   and not c.is_demo;
