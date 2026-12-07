-- Clean-up flow (spec US-6, 9.3): after photo, AI verdict, human decision.
-- Each step is one transaction so the spot, the clean-up, the audit trail and points
-- never disagree.

create index cleanups_responder_idx on public.cleanups (responder_id);

-- Records a clean-up attempt and moves the spot claimed -> pending_review.
-- Only the responder holding the claim can do this. Returns false if the spot changed.
create function public.record_cleanup(
  p_cleanup_id uuid,
  p_spot_id uuid,
  p_responder_id uuid,
  p_after_photo_path text,
  p_ai_verdict text,
  p_ai_output jsonb,
  p_kg_removed numeric,
  p_bags_filled int
)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.spots
     set status = 'pending_review'
   where id = p_spot_id
     and status = 'claimed'
     and claimed_by = p_responder_id;
  if not found then
    return false;
  end if;
  insert into public.cleanups (id, spot_id, responder_id, after_photo_path, ai_verdict, ai_output, kg_removed, bags_filled)
  values (p_cleanup_id, p_spot_id, p_responder_id, p_after_photo_path, p_ai_verdict, p_ai_output, p_kg_removed, p_bags_filled);
  insert into public.audit_events (spot_id, actor_id, from_status, to_status, evidence_path, note)
  values (p_spot_id, p_responder_id, 'claimed', 'pending_review', p_after_photo_path, 'after photo; AI ' || p_ai_verdict);
  return true;
end;
$$;

-- Applies the human decision on a clean-up. The target status is computed by the app's
-- state machine; the function re-checks the rule that closes a case and the points rules:
-- points only on a verified clean, capped, never to a responder for a spot they reported
-- themselves (no self-farming), and the reporter award never goes to the responder.
-- Returns 'ok', 'not_found', 'forbidden', 'already_decided', 'wrong_status' or 'inconsistent'.
create function public.decide_cleanup(
  p_cleanup_id uuid,
  p_actor_id uuid,
  p_is_admin boolean,
  p_decision text,
  p_note text,
  p_to_status text,
  p_responder_points int,
  p_reporter_points int
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  c public.cleanups%rowtype;
  spot_status text;
  reporter uuid;
begin
  select * into c from public.cleanups where id = p_cleanup_id for update;
  if not found then
    return 'not_found';
  end if;
  if c.responder_id <> p_actor_id and not coalesce(p_is_admin, false) then
    return 'forbidden';
  end if;
  if c.decided_at is not null then
    return 'already_decided';
  end if;
  select status into spot_status from public.spots where id = c.spot_id for update;
  if spot_status is distinct from 'pending_review' then
    return 'wrong_status';
  end if;
  -- A spot closes only when a person confirms an AI "cleaned" verdict.
  if p_to_status = 'cleaned' and not (c.ai_verdict = 'cleaned' and p_decision = 'confirmed') then
    return 'inconsistent';
  end if;
  if p_to_status not in ('cleaned', 'open') then
    return 'inconsistent';
  end if;
  if (coalesce(p_responder_points, 0) > 0 or coalesce(p_reporter_points, 0) > 0) and p_to_status <> 'cleaned' then
    return 'inconsistent';
  end if;
  if coalesce(p_responder_points, 0) not between 0 and 100 or coalesce(p_reporter_points, 0) not between 0 and 100 then
    return 'inconsistent';
  end if;

  update public.cleanups
     set human_verdict = p_decision, human_note = p_note, decided_at = now()
   where id = p_cleanup_id;

  update public.spots
     set status = p_to_status,
         claimed_by = null,
         claimed_at = null,
         cleaned_at = case when p_to_status = 'cleaned' then now() else cleaned_at end,
         kg_removed = case when p_to_status = 'cleaned' then coalesce(c.kg_removed, kg_removed) else kg_removed end,
         bags_filled = case when p_to_status = 'cleaned' then coalesce(c.bags_filled, bags_filled) else bags_filled end,
         -- A low-confidence AI "cleaned" stays closed but is queued for a second look.
         needs_review = needs_review or (p_to_status = 'cleaned' and c.ai_output ->> 'confidence' = 'low')
   where id = c.spot_id;

  insert into public.audit_events (spot_id, actor_id, from_status, to_status, evidence_path, note)
  values (c.spot_id, p_actor_id, 'pending_review', p_to_status, c.after_photo_path,
          'decision ' || p_decision || '; AI ' || coalesce(c.ai_verdict, 'none'));

  if p_responder_points > 0 and not exists (
    select 1 from public.reports r where r.spot_id = c.spot_id and r.reporter_id = c.responder_id
  ) then
    perform public.add_points(c.responder_id, p_responder_points);
  end if;
  if p_reporter_points > 0 then
    for reporter in
      select distinct r.reporter_id from public.reports r
       where r.spot_id = c.spot_id and r.reporter_id is not null and r.reporter_id <> c.responder_id
    loop
      perform public.add_points(reporter, p_reporter_points);
    end loop;
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.record_cleanup(uuid, uuid, uuid, text, text, jsonb, numeric, int) from public, anon, authenticated;
revoke execute on function public.decide_cleanup(uuid, uuid, boolean, text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.record_cleanup(uuid, uuid, uuid, text, text, jsonb, numeric, int) to service_role;
grant execute on function public.decide_cleanup(uuid, uuid, boolean, text, text, text, int, int) to service_role;
