-- Full-stack audit Wave 1: database security, anonymity, concurrency, integrity, and index hardening.

-- ============================================================================
-- 1. Drop orphaned 3-arg record_org_challenge_scan overload (bypasses position
--    permissions, explicit scan mode validation, and QR lifecycle).
-- ============================================================================
drop function if exists public.record_org_challenge_scan(uuid, text, uuid);

-- ============================================================================
-- 2. Prevent evaluation comment timing correlation in private.evaluation_question_aggregates
--    by ordering paragraph comments by opaque response id instead of submitted_at desc.
-- ============================================================================
create or replace function private.evaluation_question_aggregates(
  p_version_id uuid,
  p_definition jsonb
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with questions as (
    select
      section.ord as section_ord,
      question.ord as question_ord,
      question.value as def,
      question.value ->> 'id' as question_id,
      question.value ->> 'prompt' as prompt,
      question.value ->> 'type' as qtype
    from pg_catalog.jsonb_array_elements(p_definition -> 'sections') with ordinality as section(value, ord)
    cross join lateral pg_catalog.jsonb_array_elements(section.value -> 'questions') with ordinality as question(value, ord)
  ),
  version_responses as (
    select response.id, response.answers
    from public.evaluation_responses as response
    where response.survey_version_id = p_version_id
  ),
  question_answers as (
    select
      q.question_id,
      q.qtype,
      r.id as response_id,
      nullif(r.answers ->> q.question_id, '') as answer_text
    from questions as q
    join version_responses as r
      on nullif(r.answers ->> q.question_id, '') is not null
  ),
  response_stats as (
    select
      question_id,
      count(*)::integer as response_count,
      pg_catalog.round(
        pg_catalog.avg(case when qtype in ('scale', 'rating') then answer_text::numeric end),
        2
      ) as mean_val
    from question_answers
    group by question_id
  ),
  answer_values as (
    select question_id, answer_text as val
    from question_answers
    where qtype in ('scale', 'rating', 'choice')
    union all
    select qa.question_id, elem.val
    from question_answers as qa
    cross join lateral pg_catalog.jsonb_array_elements_text(qa.answer_text::jsonb) as elem(val)
    where qa.qtype = 'checkbox'
  ),
  value_counts as (
    select question_id, val, count(*)::integer as cnt
    from answer_values
    group by question_id, val
  ),
  option_slots as (
    select
      q.question_id,
      slot.ord as opt_ord,
      (case when q.qtype = 'scale' then slot.ord + (q.def ->> 'min')::integer - 1 else slot.ord end)::text as opt_value,
      case
        when q.qtype = 'scale' then
          case
            when (slot.ord + (q.def ->> 'min')::integer - 1) = (q.def ->> 'min')::integer then q.def ->> 'startLabel'
            when (slot.ord + (q.def ->> 'min')::integer - 1) = (q.def ->> 'max')::integer then q.def ->> 'endLabel'
            else (slot.ord + (q.def ->> 'min')::integer - 1)::text
          end
        else
          coalesce(q.def -> 'descriptors' ->> (slot.ord - 1), slot.ord::text)
      end as opt_label
    from questions as q
    cross join lateral pg_catalog.generate_series(
      1,
      case
        when q.qtype = 'scale' then (q.def ->> 'max')::integer - (q.def ->> 'min')::integer + 1
        else (q.def ->> 'max')::integer
      end
    ) as slot(ord)
    where q.qtype in ('scale', 'rating')
    union all
    select
      q.question_id,
      opt.ord::integer as opt_ord,
      opt.value ->> 'value' as opt_value,
      opt.value ->> 'label' as opt_label
    from questions as q
    cross join lateral pg_catalog.jsonb_array_elements(q.def -> 'options') with ordinality as opt(value, ord)
    where q.qtype in ('choice', 'checkbox')
  ),
  distributions as (
    select
      os.question_id,
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'value', os.opt_value,
          'label', os.opt_label,
          'count', coalesce(vc.cnt, 0),
          'percent', case
            when coalesce(rs.response_count, 0) = 0 then 0
            else pg_catalog.round(coalesce(vc.cnt, 0) * 100.0 / rs.response_count)::integer
          end
        )
        order by os.opt_ord
      ) as distribution
    from option_slots as os
    left join response_stats as rs on rs.question_id = os.question_id
    left join value_counts as vc on vc.question_id = os.question_id and vc.val = os.opt_value
    group by os.question_id
  ),
  ranked_comments as (
    select
      question_id,
      answer_text,
      response_id,
      pg_catalog.row_number() over (partition by question_id order by response_id) as rn
    from question_answers
    where qtype = 'paragraph'
  ),
  comments as (
    select
      question_id,
      pg_catalog.jsonb_agg(answer_text order by response_id) as comment_list
    from ranked_comments
    where rn <= 3
    group by question_id
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'questionId', q.question_id,
        'prompt', q.prompt,
        'type', q.qtype,
        'responseCount', coalesce(rs.response_count, 0)
      )
      || case when q.qtype in ('scale', 'rating') then pg_catalog.jsonb_build_object('mean', rs.mean_val) else '{}'::jsonb end
      || case when q.qtype in ('scale', 'rating', 'choice', 'checkbox') then pg_catalog.jsonb_build_object('distribution', coalesce(d.distribution, '[]'::jsonb)) else '{}'::jsonb end
      || case when q.qtype = 'paragraph' then pg_catalog.jsonb_build_object('comments', coalesce(c.comment_list, '[]'::jsonb)) else '{}'::jsonb end
      order by q.section_ord, q.question_ord
    ),
    '[]'::jsonb
  )
  from questions as q
  left join response_stats as rs on rs.question_id = q.question_id
  left join distributions as d on d.question_id = q.question_id
  left join comments as c on c.question_id = q.question_id;
$$;
revoke all on function private.evaluation_question_aggregates(uuid, jsonb) from public, anon, authenticated;

-- ============================================================================
-- 3. Invalidate stale QR challenges on cancel/re-register, and prevent
--    cancelling registrations after a seminar ends or is archived/cancelled.
-- ============================================================================
create or replace function public.cancel_registration(p_seminar_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seminar public.seminars;
  v_registration public.registrations;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and student_id is not null) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select seminar.* into v_seminar
  from public.seminars as seminar
  where seminar.id = p_seminar_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_seminar.publication_status <> 'published'
    or v_seminar.ends_at is null
    or v_seminar.ends_at <= pg_catalog.clock_timestamp() then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  perform private.release_expired_registrations(p_seminar_id);

  select registration.* into v_registration
  from public.registrations as registration
  where registration.seminar_id = p_seminar_id
    and registration.student_user_id = v_uid
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_registration.status not in ('registered', 'confirmed')
    or v_registration.time_in_at is not null
    or v_registration.time_out_at is not null then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  delete from private.registration_scan_challenges
  where registration_id = v_registration.id;

  update public.registrations as registration
  set status = 'cancelled',
      scan_token_hash = extensions.digest(extensions.gen_random_bytes(32), 'sha256')
  where registration.id = v_registration.id;
end;
$$;
revoke all on function public.cancel_registration(uuid) from public, anon, authenticated;
grant execute on function public.cancel_registration(uuid) to authenticated;

create or replace function public.register_for_seminar(p_seminar_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seminar public.seminars;
  v_registration public.registrations;
  v_active_count integer;
  v_has_registration boolean;
  v_now timestamptz;
  v_opens_at timestamptz;
  v_auto_confirm boolean;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and student_id is not null) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select seminar.* into v_seminar
  from public.seminars as seminar
  where seminar.id = p_seminar_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  v_now := pg_catalog.clock_timestamp();
  if v_seminar.publication_status <> 'published' or v_seminar.starts_at is null or v_seminar.ends_at <= v_now then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  perform private.release_expired_registrations(p_seminar_id);

  select registration.* into v_registration
  from public.registrations as registration
  where registration.seminar_id = p_seminar_id
    and registration.student_user_id = v_uid
  for update;
  v_has_registration := found;

  if v_has_registration and v_registration.status in ('registered', 'confirmed') then
    return v_registration;
  end if;

  select count(*)::integer into v_active_count
  from public.registrations as registration
  where registration.seminar_id = p_seminar_id
    and registration.status in ('registered', 'confirmed');

  if v_active_count >= v_seminar.capacity then
    raise exception using errcode = 'P0001', message = 'seminar_full';
  end if;

  v_now := pg_catalog.clock_timestamp();
  if v_seminar.ends_at <= v_now then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  v_opens_at := v_seminar.starts_at - pg_catalog.make_interval(mins => v_seminar.confirmation_opens_minutes_before);
  v_auto_confirm := v_now >= v_opens_at and v_now < v_seminar.ends_at;

  if v_has_registration then
    delete from private.registration_scan_challenges
    where registration_id = v_registration.id;

    update public.registrations as registration
    set status = case when v_auto_confirm then 'confirmed' else 'registered' end,
        registered_at = v_now,
        confirmed_at = case when v_auto_confirm then v_now else null end,
        attendance_ack_at = null,
        time_in_at = null,
        time_out_at = null,
        scan_token_hash = extensions.digest(extensions.gen_random_bytes(32), 'sha256')
    where registration.id = v_registration.id
    returning registration.* into v_registration;
  else
    insert into public.registrations (
      seminar_id, student_user_id, status, registered_at, confirmed_at
    )
    values (
      p_seminar_id,
      v_uid,
      case when v_auto_confirm then 'confirmed' else 'registered' end,
      v_now,
      case when v_auto_confirm then v_now else null end
    )
    returning * into v_registration;
  end if;

  perform private.release_expired_registrations(p_seminar_id);

  select registration.* into v_registration
  from public.registrations as registration
  where registration.seminar_id = p_seminar_id
    and registration.student_user_id = v_uid;
  return v_registration;
end;
$$;
revoke all on function public.register_for_seminar(uuid) from public, anon, authenticated;
grant execute on function public.register_for_seminar(uuid) to authenticated;

-- ============================================================================
-- 4. Lock draft FOR UPDATE in publish_seminar to prevent concurrent double-publish.
-- ============================================================================
create or replace function public.publish_seminar(p_draft_id uuid)
returns public.seminars
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_organization_id uuid;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select draft.organization_id into v_organization_id
  from public.seminar_drafts as draft
  where draft.id = p_draft_id
    and draft.published_seminar_id is null
    and draft.deletion_requested_at is null
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  perform 1
  from public.organization_memberships as membership
  join public.organizations as org on org.id = membership.organization_id
  where membership.organization_id = v_organization_id
    and membership.user_id = v_uid
    and membership.status = 'active'
    and membership.role = 'org_member'
    and org.is_active
    and private.can_org_member_write(membership.position)
  for share of membership;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  return private.publish_seminar_unchecked(p_draft_id);
end;
$$;
revoke all on function public.publish_seminar(uuid) from public, anon, authenticated;
grant execute on function public.publish_seminar(uuid) to authenticated;

-- ============================================================================
-- 5. Bound rating question max <= 10 to prevent generate_series SQL DoS, and
--    reject empty "[]" array for required checkbox questions.
-- ============================================================================
do $$
declare
  definition text := pg_catalog.pg_get_functiondef('private.valid_survey_definition(jsonb)'::regprocedure);
begin
  if pg_catalog.strpos(definition, '(v_question ->> ''max'')::integer > 10') = 0
    or pg_catalog.strpos(definition, 'or (v_question ->> ''max'')::integer < 1 or (v_question ->> ''max'')::integer > 10') = 0 then
    definition := replace(
      definition,
      'or (v_question ->> ''max'')::integer < 1',
      'or (v_question ->> ''max'')::integer < 1 or (v_question ->> ''max'')::integer > 10'
    );
    execute definition;
  end if;
end;
$$;

do $$
declare
  definition text := pg_catalog.pg_get_functiondef('private.valid_evaluation_answers(jsonb, jsonb)'::regprocedure);
begin
  if pg_catalog.strpos(definition, 'jsonb_array_length(v_checkbox) = 0') = 0 then
    definition := replace(
      definition,
      'if pg_catalog.jsonb_typeof(v_checkbox) <> ''array'' then return false; end if;',
      'if pg_catalog.jsonb_typeof(v_checkbox) <> ''array'' then return false; end if;
      if coalesce((v_question ->> ''required'')::boolean, false) and pg_catalog.jsonb_array_length(v_checkbox) = 0 then return false; end if;'
    );
    execute definition;
  end if;
end;
$$;

-- ============================================================================
-- 6. Enforce organizations.is_active on organization_access_requests & seminar_drafts INSERT.
-- ============================================================================
drop policy if exists "Users can create their own pending organization request" on public.organization_access_requests;
create policy "Users can create their own pending organization request"
  on public.organization_access_requests for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and exists (
      select 1
      from public.organizations org
      where org.id = organization_access_requests.organization_id
        and org.is_active
    )
    and exists (
      select 1
      from public.profiles profile
      where profile.id = (select auth.uid())
        and nullif(trim(profile.first_name), '') is not null
        and nullif(trim(profile.last_name), '') is not null
        and profile.program is not null
        and profile.year_level is not null
        and profile.block is not null
    )
  );

drop policy if exists "Organization officers create their seminar drafts" on public.seminar_drafts;
create policy "Organization officers create their seminar drafts"
  on public.seminar_drafts for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and published_seminar_id is null
    and exists (
      select 1
      from public.organizations org
      where org.id = seminar_drafts.organization_id
        and org.is_active
    )
    and exists (
      select 1
      from public.organization_memberships as membership
      where membership.organization_id = seminar_drafts.organization_id
        and membership.user_id = (select auth.uid())
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
  );

-- ============================================================================
-- 7. Prevent approving webinar proofs for cancelled registrations, and check
--    seminar_id / kind consistency on register_webinar_proof idempotency hits.
-- ============================================================================
create or replace function public.review_webinar_proof(
  p_proof_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns public.webinar_proofs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_organization_id uuid;
  v_registration_id uuid;
  v_kind text;
  v_registration public.registrations;
  v_constraint_name text;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select seminar.organization_id, proof.registration_id, proof.kind
  into v_organization_id, v_registration_id, v_kind
  from public.webinar_proofs as proof
  join public.seminars as seminar on seminar.id = proof.seminar_id
  where proof.id = p_proof_id
    and seminar.publication_status = 'published';
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  perform 1
  from public.organization_memberships as membership
  where membership.organization_id = v_organization_id
    and membership.user_id = v_uid
    and membership.status = 'active'
    and membership.role = 'org_member'
    and private.can_org_member_write(membership.position)
  for share;
  if not found then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  if p_approve then
    select registration.* into v_registration
    from public.registrations as registration
    where registration.id = v_registration_id
    for update;
    if not found then
      raise exception using errcode = 'P0001', message = 'not_found';
    end if;
    if v_registration.status not in ('registered', 'confirmed') then
      raise exception using errcode = 'P0001', message = 'not_available';
    end if;
    if exists (
      select 1
      from public.attendance_ledger as ledger
      where ledger.registration_id = v_registration_id
        and ledger.kind = v_kind
    ) then
      raise exception using errcode = 'P0001', message = 'attendance_already_recorded';
    end if;
  end if;

  begin
    return private.review_webinar_proof_unchecked(p_proof_id, p_approve, p_reason);
  exception when unique_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'attendance_ledger_registration_mode_uidx' then
      raise exception using errcode = 'P0001', message = 'attendance_already_recorded';
    elsif v_constraint_name = 'attendance_ledger_officer_user_id_idempotency_key_key' then
      raise exception using errcode = 'P0001', message = 'idempotency_conflict';
    end if;
    raise;
  end;
end;
$$;
revoke all on function public.review_webinar_proof(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.review_webinar_proof(uuid, boolean, text) to authenticated;

create or replace function public.register_webinar_proof(
  p_student_user_id uuid,
  p_seminar_id uuid,
  p_kind text,
  p_object_path text,
  p_content_type text,
  p_byte_size integer,
  p_idempotency_key uuid
)
returns public.webinar_proofs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seminar public.seminars;
  v_registration public.registrations;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_existing public.webinar_proofs;
  v_proof public.webinar_proofs;
begin
  if p_kind not in ('time_in', 'time_out') or p_idempotency_key is null
    or p_content_type not in ('image/png', 'image/jpeg') or p_byte_size not between 1 and 5242880
    or p_object_path !~ ('^' || p_student_user_id::text || '/' || p_seminar_id::text || '/[0-9a-f-]+\.(png|jpg)$') then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;
  select proof.* into v_existing from public.webinar_proofs proof
    where proof.student_user_id = p_student_user_id and proof.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.seminar_id <> p_seminar_id or v_existing.kind <> p_kind then
      raise exception using errcode = 'P0001', message = 'conflict';
    end if;
    return v_existing;
  end if;
  select seminar.* into v_seminar from public.seminars seminar
    where seminar.id = p_seminar_id and seminar.seminar_type = 'webinar' and seminar.publication_status = 'published';
  if not found then raise exception using errcode = 'P0001', message = 'not_available'; end if;
  select registration.* into v_registration from public.registrations registration
    where registration.seminar_id = p_seminar_id and registration.student_user_id = p_student_user_id and registration.status = 'confirmed'
    for update;
  if not found then raise exception using errcode = 'P0001', message = 'forbidden'; end if;
  select proof.* into v_existing from public.webinar_proofs proof
    where proof.student_user_id = p_student_user_id and proof.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.seminar_id <> p_seminar_id or v_existing.kind <> p_kind then
      raise exception using errcode = 'P0001', message = 'conflict';
    end if;
    return v_existing;
  end if;
  if p_kind = 'time_in' then
    if v_now < v_seminar.starts_at or v_now > v_seminar.ends_at or v_registration.time_in_at is not null then
      raise exception using errcode = 'P0001', message = 'not_available'; end if;
  elsif v_now < v_seminar.ends_at - interval '15 minutes' or v_now > v_seminar.ends_at + interval '1 hour'
    or v_registration.time_out_at is not null then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;
  if exists (select 1 from public.webinar_proofs proof where proof.registration_id = v_registration.id
    and proof.kind = p_kind and proof.status in ('pending', 'approved')) then
    raise exception using errcode = 'P0001', message = 'conflict'; end if;
  insert into public.webinar_proofs (seminar_id, registration_id, student_user_id, kind, object_path, content_type, byte_size, submitted_at, idempotency_key)
    values (p_seminar_id, v_registration.id, p_student_user_id, p_kind, p_object_path, p_content_type, p_byte_size, v_now, p_idempotency_key)
    returning * into v_proof;
  return v_proof;
end;
$$;
revoke all on function public.register_webinar_proof(uuid, uuid, text, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.register_webinar_proof(uuid, uuid, text, text, text, integer, uuid) to service_role;

-- ============================================================================
-- 8. Fix NULL starts_at keyset pagination in get_adviser_seminar_dashboard.
-- ============================================================================
create or replace function public.get_adviser_seminar_dashboard(
  p_cursor text default null,
  p_page_size integer default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cursor_at timestamptz;
  v_cursor_id uuid;
  v_items jsonb;
  v_next_cursor text;
begin
  if v_uid is null or not exists (
    select 1
    from public.organization_memberships as adviser
    where adviser.user_id = v_uid
      and adviser.role = 'adviser'
      and adviser.status = 'active'
  ) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  if p_page_size is not null and (p_page_size < 1 or p_page_size > 500) then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;

  if p_cursor is not null then
    begin
      if pg_catalog.strpos(p_cursor, '|') = 0 then
        raise exception using errcode = 'P0001', message = 'validation_failed';
      end if;
      v_cursor_at := pg_catalog.split_part(p_cursor, '|', 1)::timestamptz;
      v_cursor_id := pg_catalog.split_part(p_cursor, '|', 2)::uuid;
    exception when others then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end;
  end if;

  with scoped_seminars as (
    select seminar.*
    from public.seminars as seminar
    where seminar.publication_status <> 'draft'
      and exists (
        select 1
        from public.organization_memberships as adviser
        where adviser.organization_id = seminar.organization_id
          and adviser.user_id = v_uid
          and adviser.role = 'adviser'
          and adviser.status = 'active'
      )
      and (
        v_cursor_id is null
        or (coalesce(seminar.starts_at, '-infinity'::timestamptz), seminar.id) < (v_cursor_at, v_cursor_id)
      )
    order by coalesce(seminar.starts_at, '-infinity'::timestamptz) desc, seminar.id desc
    limit case when p_page_size is null then null else p_page_size + 1 end
  ),
  numbered_seminars as (
    select
      scoped_seminars.*,
      pg_catalog.row_number() over (
        order by coalesce(scoped_seminars.starts_at, '-infinity'::timestamptz) desc, scoped_seminars.id desc
      ) as rn
    from scoped_seminars
  ),
  page_seminars as (
    select *
    from numbered_seminars
    where p_page_size is null or rn <= p_page_size
  ),
  reg_stats as (
    select
      r.seminar_id,
      count(*) filter (where r.status in ('registered', 'confirmed'))::integer as registration_count,
      count(*) filter (where r.status = 'confirmed')::integer as confirmed_count,
      count(*) filter (where r.status in ('registered', 'confirmed') and r.time_in_at is not null and r.time_out_at is not null)::integer as completed_count
    from public.registrations as r
    join page_seminars as s on s.id = r.seminar_id
    group by r.seminar_id
  ),
  time_in_stats as (
    select
      l.seminar_id,
      count(distinct l.student_user_id)::integer as time_in_count
    from public.attendance_ledger as l
    join page_seminars as s on s.id = l.seminar_id
    where l.kind = 'time_in'
    group by l.seminar_id
  ),
  eval_stats as (
    select
      e.seminar_id,
      count(*)::integer as evaluation_count
    from public.evaluation_responses as e
    join page_seminars as s on s.id = e.seminar_id
    group by e.seminar_id
  ),
  cert_stats as (
    select
      c.seminar_id,
      count(*) filter (where c.status = 'issued')::integer as issued_certificate_count
    from public.certificate_issuances as c
    join page_seminars as s on s.id = c.seminar_id
    group by c.seminar_id
  )
  select
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'seminar', pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
              'id', s.id,
              'organizationId', s.organization_id,
              'reference', s.reference,
              'title', s.title,
              'description', s.description,
              'overview', s.overview,
              'objectives', s.objectives,
              'seminarType', s.seminar_type,
              'speaker', pg_catalog.jsonb_build_object('name', s.speaker_name, 'role', s.speaker_role),
              'venue', s.venue,
              'venueGuidelines', s.venue_guidelines,
              'department', s.department,
              'topics', pg_catalog.to_jsonb(s.topics),
              'startsAt', s.starts_at,
              'endsAt', s.ends_at,
              'capacity', s.capacity,
              'registeredCount', s.registered_count,
              'requiredAttendancePercent', s.required_attendance_percent,
              'confirmationOpensMinutesBefore', s.confirmation_opens_minutes_before,
              'confirmationClosesMinutesBefore', s.confirmation_closes_minutes_before,
              'imageUrl', s.image_url,
              'curriculumCredit', s.curriculum_credit,
              'organizingBody', s.organizing_body,
              'certificateEligibility', s.certificate_eligibility,
              'publicationStatus', s.publication_status,
              'publishedAt', s.published_at
            )),
            'metrics', pg_catalog.jsonb_build_object(
              'registrationCount', coalesce(rs.registration_count, 0),
              'confirmedCount', coalesce(rs.confirmed_count, 0),
              'timeInCount', coalesce(ts.time_in_count, 0),
              'completedCount', coalesce(rs.completed_count, 0),
              'evaluationCount', coalesce(es.evaluation_count, 0),
              'issuedCertificateCount', coalesce(cs.issued_certificate_count, 0),
              'attendanceRate', case
                when coalesce(rs.registration_count, 0) = 0 then null
                else least(100, pg_catalog.round(coalesce(ts.time_in_count, 0) * 100.0 / rs.registration_count)::integer)
              end
            )
          )
          order by coalesce(s.starts_at, '-infinity'::timestamptz) desc, s.id desc
        )
        from page_seminars as s
        left join reg_stats as rs on rs.seminar_id = s.id
        left join time_in_stats as ts on ts.seminar_id = s.id
        left join eval_stats as es on es.seminar_id = s.id
        left join cert_stats as cs on cs.seminar_id = s.id
      ),
      '[]'::jsonb
    ),
    (
      select case
        when p_page_size is not null and count(*) > p_page_size then
          max(coalesce(ns.starts_at, '-infinity'::timestamptz)::text || '|' || ns.id::text) filter (where ns.rn = p_page_size)
        else null
      end
      from numbered_seminars as ns
    )
  into v_items, v_next_cursor;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'nextCursor', v_next_cursor
  );
end;
$$;
revoke all on function public.get_adviser_seminar_dashboard(text, integer) from public, anon;
grant execute on function public.get_adviser_seminar_dashboard(text, integer) to authenticated;

-- ============================================================================
-- 9. Avoid FOR UPDATE contention on seminars in acknowledge_attendance and
--    preserve the initial attendance_ack_at timestamp.
-- ============================================================================
create or replace function public.acknowledge_attendance(p_seminar_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seminar public.seminars;
  v_registration public.registrations;
  v_now timestamptz;
  v_confirmation_closes_at timestamptz;
begin
  if v_uid is null or not exists (
    select 1 from public.profiles where id = v_uid and student_id is not null
  ) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select seminar.* into v_seminar
  from public.seminars as seminar
  where seminar.id = p_seminar_id
  for share;

  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_seminar.publication_status <> 'published' then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  select registration.* into v_registration
  from public.registrations as registration
  where registration.seminar_id = p_seminar_id
    and registration.student_user_id = v_uid
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_registration.status <> 'confirmed' or v_registration.confirmed_at is null then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  v_now := pg_catalog.clock_timestamp();
  v_confirmation_closes_at := v_seminar.starts_at
    - pg_catalog.make_interval(mins => v_seminar.confirmation_closes_minutes_before);
  if v_now < v_seminar.starts_at - interval '1 hour'
    and v_registration.confirmed_at < v_confirmation_closes_at then
    raise exception using errcode = 'P0001', message = 'not_available';
  end if;

  update public.registrations as registration
  set attendance_ack_at = coalesce(registration.attendance_ack_at, v_now)
  where registration.id = v_registration.id;
end;
$$;
revoke all on function public.acknowledge_attendance(uuid) from public, anon, authenticated;
grant execute on function public.acknowledge_attendance(uuid) to authenticated;

-- ============================================================================
-- 10. Fix double spaces in get_certificate_generation_input when middle_initial = ''.
-- ============================================================================
create or replace function public.get_certificate_generation_input(p_seminar_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_input jsonb;
begin
  if v_uid is null then raise exception using errcode = 'P0001', message = 'forbidden'; end if;
  select pg_catalog.jsonb_build_object(
    'registrationId', issuance.registration_id,
    'serial', issuance.serial,
    'status', issuance.status,
    'objectPath', issuance.object_path,
    'template', issuance.template_snapshot,
    'seminarTitle', seminar.title,
    'studentName', coalesce(
      nullif(pg_catalog.btrim(pg_catalog.concat_ws(
        ' ',
        nullif(pg_catalog.btrim(coalesce(profile.first_name, '')), ''),
        nullif(pg_catalog.btrim(coalesce(profile.middle_initial, '')), ''),
        nullif(pg_catalog.btrim(coalesce(profile.last_name, '')), '')
      )), ''),
      profile.display_name,
      profile.student_id
    )
  ) into v_input
  from public.certificate_issuances as issuance
  join public.seminars as seminar on seminar.id = issuance.seminar_id
  join public.profiles as profile on profile.id = issuance.student_user_id
  where issuance.seminar_id = p_seminar_id and issuance.student_user_id = v_uid;
  if v_input is null then raise exception using errcode = 'P0001', message = 'not_found'; end if;
  return v_input;
end;
$$;
revoke all on function public.get_certificate_generation_input(uuid) from public, anon;
grant execute on function public.get_certificate_generation_input(uuid) to authenticated;

-- ============================================================================
-- 11. Length CHECK constraints on user-editable profile & request text columns,
--     and missing hot-path indexes.
-- ============================================================================
alter table public.profiles
  drop constraint if exists profiles_text_lengths_check,
  add constraint profiles_text_lengths_check check (
    pg_catalog.char_length(coalesce(display_name, '')) <= 160
    and pg_catalog.char_length(coalesce(first_name, '')) <= 120
    and pg_catalog.char_length(coalesce(last_name, '')) <= 120
    and pg_catalog.char_length(coalesce(middle_initial, '')) <= 10
  );

alter table public.organization_access_requests
  drop constraint if exists organization_access_requests_decision_note_length_check,
  add constraint organization_access_requests_decision_note_length_check check (
    decision_note is null or pg_catalog.char_length(decision_note) <= 1000
  );

create index if not exists profiles_avatar_url_idx
  on public.profiles (avatar_url)
  where avatar_url is not null;

create index if not exists registrations_seminar_registered_id_idx
  on public.registrations (seminar_id, registered_at, id);

create index if not exists org_access_requests_org_requested_id_idx
  on public.organization_access_requests (organization_id, requested_at desc, id desc);
