-- Task 12: Eliminate DB N+1 loops, add missing indexes, paginate unbounded RPCs,
-- and add batched adviser summary RPCs.

-- ============================================================================
-- 1. Missing indexes
-- ============================================================================
create index if not exists evaluation_responses_seminar_id_id_idx
  on public.evaluation_responses (seminar_id, id);

create index if not exists attendance_ledger_seminar_event_at_id_desc_idx
  on public.attendance_ledger (seminar_id, event_at desc, id desc);

create index if not exists webinar_proofs_student_seminar_submitted_idx
  on public.webinar_proofs (student_user_id, seminar_id, submitted_at);

create index if not exists certificate_regeneration_audit_issuance_id_idx
  on public.certificate_regeneration_audit (issuance_id);

create index if not exists certificate_regeneration_audit_registration_id_idx
  on public.certificate_regeneration_audit (registration_id);

create index if not exists seminar_drafts_editing_seminar_id_idx
  on public.seminar_drafts (editing_seminar_id);

-- ============================================================================
-- 2. Set-based private.evaluation_question_aggregates & optimized
--    public.get_org_seminar_evaluation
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
    select response.id, response.answers, response.submitted_at
    from public.evaluation_responses as response
    where response.survey_version_id = p_version_id
  ),
  question_answers as (
    select
      q.question_id,
      q.qtype,
      r.submitted_at,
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
      submitted_at,
      pg_catalog.row_number() over (partition by question_id order by submitted_at desc) as rn
    from question_answers
    where qtype = 'paragraph'
  ),
  comments as (
    select
      question_id,
      pg_catalog.jsonb_agg(answer_text order by submitted_at desc) as comment_list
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

create or replace function public.get_org_seminar_evaluation(
  p_seminar_id uuid,
  p_cursor jsonb default null,
  p_page_size integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cursor_id uuid;
  v_latest jsonb;
  v_versions jsonb;
  v_eligible_count integer;
  v_aggregates jsonb;
  v_responses jsonb;
  v_next_cursor jsonb;
begin
  if v_uid is null then raise exception using errcode = 'P0001', message = 'forbidden'; end if;
  if not exists (
    select 1 from public.seminars seminar
    join public.organization_memberships membership on membership.organization_id = seminar.organization_id
    where seminar.id = p_seminar_id and membership.user_id = v_uid and membership.status = 'active'
  ) then raise exception using errcode = 'P0001', message = 'not_found'; end if;
  if p_page_size is null or p_page_size < 1 or p_page_size > 100 then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;
  if p_cursor is not null then
    if pg_catalog.jsonb_typeof(p_cursor) <> 'object'
      or pg_catalog.jsonb_typeof(p_cursor -> 'id') <> 'string' then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end if;
    begin
      v_cursor_id := (p_cursor ->> 'id')::uuid;
    exception when others then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end;
  end if;

  select version_row.definition into v_latest
  from public.seminar_survey_versions version_row
  where version_row.seminar_id = p_seminar_id order by version_row.version desc limit 1;

  select coalesce(pg_catalog.jsonb_agg(version_row.definition order by version_row.version), '[]'::jsonb)
  into v_versions
  from public.seminar_survey_versions version_row
  where version_row.seminar_id = p_seminar_id;

  select count(*)::integer into v_eligible_count
  from public.registrations as registration
  where registration.seminar_id = p_seminar_id
    and private.is_evaluation_eligible(registration.id, pg_catalog.clock_timestamp());

  select coalesce(pg_catalog.jsonb_agg(aggregate_row.value order by (aggregate_row.value ->> 'surveyVersion')::integer), '[]'::jsonb)
  into v_aggregates
  from (
    select pg_catalog.jsonb_build_object(
      'seminarId', p_seminar_id,
      'surveyId', version_row.source_survey_id,
      'surveyVersion', version_row.version,
      'responseCount', count(response.id),
      'eligibleCount', v_eligible_count,
      'completionRate', case
        when v_eligible_count = 0 then 0
        else pg_catalog.round(count(response.id) * 100.0 / v_eligible_count)::integer
      end,
      'questions', private.evaluation_question_aggregates(version_row.id, version_row.definition)
    ) as value
    from public.seminar_survey_versions version_row
    left join public.evaluation_responses response on response.survey_version_id = version_row.id
    where version_row.seminar_id = p_seminar_id
    group by version_row.id
  ) aggregate_row;

  with slice as (
    select
      response.id,
      response.answers,
      version_row.source_survey_id,
      version_row.version,
      pg_catalog.row_number() over (order by response.id) as rn
    from public.evaluation_responses as response
    join public.seminar_survey_versions as version_row on version_row.id = response.survey_version_id
    where response.seminar_id = p_seminar_id
      and (v_cursor_id is null or response.id > v_cursor_id)
    order by response.id
    limit p_page_size + 1
  )
  select
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', slice.id,
          'seminarId', p_seminar_id,
          'surveyId', slice.source_survey_id,
          'surveyVersion', slice.version,
          'answers', slice.answers
        )
        order by slice.id
      ) filter (where slice.rn <= p_page_size),
      '[]'::jsonb
    ),
    case
      when count(*) > p_page_size then
        pg_catalog.jsonb_build_object('id', max(slice.id::text) filter (where slice.rn = p_page_size))
      else null
    end
  into v_responses, v_next_cursor
  from slice;

  return pg_catalog.jsonb_build_object(
    'survey', v_latest,
    'surveyVersions', v_versions,
    'aggregates', v_aggregates,
    'responses', pg_catalog.jsonb_build_object('items', v_responses, 'nextCursor', v_next_cursor)
  );
end;
$$;
revoke all on function public.get_org_seminar_evaluation(uuid, jsonb, integer) from public, anon;
grant execute on function public.get_org_seminar_evaluation(uuid, jsonb, integer) to authenticated;

-- ============================================================================
-- 3. Backward-compatible keyset pagination on unbounded RPCs
-- ============================================================================

-- 3a. list_org_roster(p_seminar_id uuid, p_cursor text default null, p_page_size integer default null)
drop function if exists public.list_org_roster(uuid);
create or replace function public.list_org_roster(
  p_seminar_id uuid,
  p_cursor text default null,
  p_page_size integer default null
)
returns table (
  id uuid, seminar_id uuid, student_id text, first_name text, last_name text, middle_initial text,
  program text, year_level smallint, block text, email text, avatar_url text,
  registered_at timestamptz, status text, confirmed_at timestamptz, attendance_ack_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cursor_at timestamptz;
  v_cursor_id uuid;
begin
  if not exists (
    select 1 from public.seminars seminar
    join public.organization_memberships membership on membership.organization_id = seminar.organization_id
    where seminar.id = p_seminar_id and membership.user_id = auth.uid() and membership.status = 'active'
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

  return query
  select registration.id, registration.seminar_id, profile.student_id,
    profile.first_name, profile.last_name, profile.middle_initial, profile.program,
    profile.year_level, profile.block, profile.email, profile.avatar_url,
    registration.registered_at, registration.status, registration.confirmed_at, registration.attendance_ack_at
  from public.registrations registration
  join public.profiles profile on profile.id = registration.student_user_id
  where registration.seminar_id = p_seminar_id
    and (v_cursor_id is null or (registration.registered_at, registration.id) > (v_cursor_at, v_cursor_id))
  order by registration.registered_at, registration.id
  limit p_page_size;
end;
$$;
revoke all on function public.list_org_roster(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.list_org_roster(uuid, text, integer) to authenticated;

-- 3b. list_attendance_ledger(p_seminar_id uuid, p_cursor text default null, p_page_size integer default null)
drop function if exists public.list_attendance_ledger(uuid);
create or replace function public.list_attendance_ledger(
  p_seminar_id uuid,
  p_cursor text default null,
  p_page_size integer default null
)
returns table (
  id uuid, seminar_id uuid, student_id text, kind text, event_at timestamptz, method text,
  reason text, officer_id uuid, officer_name text, corrects_entry_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cursor_at timestamptz;
  v_cursor_id uuid;
begin
  if not exists (
    select 1 from public.seminars seminar
    join public.organization_memberships membership on membership.organization_id = seminar.organization_id
    where seminar.id = p_seminar_id and membership.user_id = auth.uid() and membership.status = 'active'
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

  return query
  select ledger.id, ledger.seminar_id, student.student_id, ledger.kind, ledger.event_at,
    ledger.method, ledger.reason, officer.id, coalesce(officer.display_name, concat_ws(' ', officer.first_name, officer.last_name)),
    ledger.corrects_entry_id
  from public.attendance_ledger ledger
  join public.profiles student on student.id = ledger.student_user_id
  join public.profiles officer on officer.id = ledger.officer_user_id
  where ledger.seminar_id = p_seminar_id
    and (v_cursor_id is null or (ledger.event_at, ledger.id) < (v_cursor_at, v_cursor_id))
  order by ledger.event_at desc, ledger.id desc
  limit p_page_size;
end;
$$;
revoke all on function public.list_attendance_ledger(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.list_attendance_ledger(uuid, text, integer) to authenticated;

-- 3c. list_webinar_proofs(p_seminar_id uuid, p_cursor text default null, p_page_size integer default null)
drop function if exists public.list_webinar_proofs(uuid);
create or replace function public.list_webinar_proofs(
  p_seminar_id uuid,
  p_cursor text default null,
  p_page_size integer default null
)
returns setof public.webinar_proofs
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cursor_at timestamptz;
  v_cursor_id uuid;
begin
  if not exists (
    select 1 from public.seminars seminar
    join public.organization_memberships membership on membership.organization_id = seminar.organization_id
    where seminar.id = p_seminar_id and seminar.seminar_type = 'webinar'
      and membership.user_id = auth.uid() and membership.status = 'active'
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

  return query
  select proof.*
  from public.webinar_proofs proof
  where proof.seminar_id = p_seminar_id
    and (v_cursor_id is null or (proof.submitted_at, proof.id) > (v_cursor_at, v_cursor_id))
  order by proof.submitted_at, proof.id
  limit p_page_size;
end;
$$;
revoke all on function public.list_webinar_proofs(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.list_webinar_proofs(uuid, text, integer) to authenticated;

-- 3d. get_org_seminar_certificates (keep 1-arg for existing callers/tests; add 3-arg paginated overload)
create or replace function public.get_org_seminar_certificates(
  p_seminar_id uuid,
  p_cursor text,
  p_page_size integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cursor_key text;
  v_cursor_id uuid;
  v_template jsonb;
  v_records jsonb;
  v_next_cursor text;
begin
  if v_uid is null or not exists (
    select 1
    from public.seminars seminar
    join public.organization_memberships membership on membership.organization_id = seminar.organization_id
    where seminar.id = p_seminar_id
      and membership.user_id = v_uid
      and membership.status = 'active'
  ) then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  if p_page_size is not null and (p_page_size < 1 or p_page_size > 500) then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;

  if p_cursor is not null then
    begin
      if pg_catalog.length(p_cursor) < 38
        or pg_catalog.substr(p_cursor, pg_catalog.length(p_cursor) - 36, 1) <> '|' then
        raise exception using errcode = 'P0001', message = 'validation_failed';
      end if;
      v_cursor_key := pg_catalog.left(p_cursor, pg_catalog.length(p_cursor) - 37);
      v_cursor_id := pg_catalog.right(p_cursor, 36)::uuid;
    exception when others then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end;
  end if;

  select draft.certificate_template into v_template
  from public.seminar_drafts as draft
  where draft.published_seminar_id = p_seminar_id and draft.certificate_template is not null
  order by draft.updated_at desc, draft.id
  limit 1;

  with candidates as (
    select
      registration.id,
      registration.seminar_id,
      coalesce(profile.student_id, profile.email) as student_key,
      registration.time_in_at,
      registration.time_out_at,
      registration.evaluation_submitted_at,
      issuance.status as issuance_status,
      issuance.issued_at,
      issuance.serial,
      private.is_evaluation_eligible(registration.id, pg_catalog.clock_timestamp()) as is_eligible
    from public.registrations as registration
    join public.profiles as profile on profile.id = registration.student_user_id
    left join public.certificate_issuances as issuance on issuance.registration_id = registration.id
    where registration.seminar_id = p_seminar_id
      and registration.status in ('registered', 'confirmed')
      and (
        v_cursor_id is null
        or (coalesce(profile.student_id, profile.email), registration.id) > (v_cursor_key, v_cursor_id)
      )
    order by coalesce(profile.student_id, profile.email), registration.id
    limit case when p_page_size is null then null else p_page_size + 1 end
  ),
  numbered as (
    select
      candidates.*,
      pg_catalog.row_number() over (order by candidates.student_key, candidates.id) as rn
    from candidates
  )
  select
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', numbered.id,
          'seminarId', numbered.seminar_id,
          'studentId', numbered.student_key,
          'state', case
            when numbered.issuance_status = 'issued' then 'issued'
            when numbered.time_in_at is null then 'blocked'
            when numbered.time_out_at is null then 'blocked'
            when not numbered.is_eligible then 'blocked'
            when numbered.evaluation_submitted_at is null then 'waiting'
            else 'waiting'
          end,
          'reason', case
            when numbered.issuance_status = 'issued' then 'Certificate issued.'
            when numbered.time_in_at is null then 'No time-in was recorded.'
            when numbered.time_out_at is null then 'No time-out was recorded.'
            when not numbered.is_eligible then 'Attendance requirement not met.'
            when numbered.evaluation_submitted_at is null then 'Complete the evaluation to receive the certificate.'
            else 'Certificate PDF is being prepared.'
          end,
          'issuedAt', numbered.issued_at,
          'serial', numbered.serial
        )
        order by numbered.student_key, numbered.id
      ) filter (where p_page_size is null or numbered.rn <= p_page_size),
      '[]'::jsonb
    ),
    case
      when p_page_size is not null and count(*) > p_page_size then
        max(numbered.student_key || '|' || numbered.id::text) filter (where numbered.rn = p_page_size)
      else null
    end
  into v_records, v_next_cursor
  from numbered;

  return pg_catalog.jsonb_build_object(
    'template', v_template,
    'records', v_records,
    'overrideRequests', '[]'::jsonb,
    'nextCursor', v_next_cursor
  );
end;
$$;
revoke all on function public.get_org_seminar_certificates(uuid, text, integer) from public, anon;
grant execute on function public.get_org_seminar_certificates(uuid, text, integer) to authenticated;

create or replace function public.get_org_seminar_certificates(p_seminar_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.get_org_seminar_certificates(p_seminar_id, null::text, null::integer);
$$;
revoke all on function public.get_org_seminar_certificates(uuid) from public, anon;
grant execute on function public.get_org_seminar_certificates(uuid) to authenticated;

-- 3e. list_adviser_org_requests (keep 0-arg for existing callers/tests; add 2-arg paginated overload)
create or replace function public.list_adviser_org_requests(
  p_cursor text,
  p_page_size integer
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

  with slice as (
    select
      access_request.id,
      access_request.requested_at,
      pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
        'id', access_request.id,
        'studentId', coalesce(profile.student_id, pg_catalog.split_part(profile.email, '@', 1)),
        'fullName', coalesce(
          nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', profile.first_name, profile.last_name)), ''),
          nullif(pg_catalog.btrim(profile.display_name), ''),
          pg_catalog.split_part(profile.email, '@', 1)
        ),
        'organizationId', access_request.organization_id,
        'position', access_request.position,
        'statement', access_request.statement,
        'requestedAt', access_request.requested_at,
        'status', access_request.status::text,
        'decidedAt', access_request.decided_at,
        'decidedByAdviserId', access_request.decided_by,
        'decisionNote', access_request.decision_note
      )) as payload
    from public.organization_access_requests as access_request
    join public.profiles as profile on profile.id = access_request.user_id
    where exists (
      select 1
      from public.organization_memberships as adviser
      where adviser.organization_id = access_request.organization_id
        and adviser.user_id = v_uid
        and adviser.role = 'adviser'
        and adviser.status = 'active'
    )
      and (v_cursor_id is null or (access_request.requested_at, access_request.id) < (v_cursor_at, v_cursor_id))
    order by access_request.requested_at desc, access_request.id desc
    limit case when p_page_size is null then null else p_page_size + 1 end
  ),
  numbered as (
    select
      slice.*,
      pg_catalog.row_number() over (order by slice.requested_at desc, slice.id desc) as rn
    from slice
  )
  select
    coalesce(
      pg_catalog.jsonb_agg(numbered.payload order by numbered.requested_at desc, numbered.id desc)
        filter (where p_page_size is null or numbered.rn <= p_page_size),
      '[]'::jsonb
    ),
    case
      when p_page_size is not null and count(*) > p_page_size then
        max(numbered.requested_at::text || '|' || numbered.id::text) filter (where numbered.rn = p_page_size)
      else null
    end
  into v_items, v_next_cursor
  from numbered;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'nextCursor', v_next_cursor
  );
end;
$$;
revoke all on function public.list_adviser_org_requests(text, integer) from public, anon;
grant execute on function public.list_adviser_org_requests(text, integer) to authenticated;

-- 3f. list_adviser_org_members (keep 0-arg for existing callers/tests; add 2-arg paginated overload)
create or replace function public.list_adviser_org_members(
  p_cursor text,
  p_page_size integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cursor_name text;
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
      if pg_catalog.length(p_cursor) < 38
        or pg_catalog.substr(p_cursor, pg_catalog.length(p_cursor) - 36, 1) <> '|' then
        raise exception using errcode = 'P0001', message = 'validation_failed';
      end if;
      v_cursor_name := pg_catalog.left(p_cursor, pg_catalog.length(p_cursor) - 37);
      v_cursor_id := pg_catalog.right(p_cursor, 36)::uuid;
    exception when others then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end;
  end if;

  with directory as (
    select
      membership.id as membership_id,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', profile.first_name, profile.last_name)), ''),
        nullif(pg_catalog.btrim(profile.display_name), ''),
        pg_catalog.split_part(profile.email, '@', 1)
      ) as full_name,
      pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
        'id', membership.id,
        'organizationId', membership.organization_id,
        'fullName', coalesce(
          nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', profile.first_name, profile.last_name)), ''),
          nullif(pg_catalog.btrim(profile.display_name), ''),
          pg_catalog.split_part(profile.email, '@', 1)
        ),
        'email', profile.email,
        'studentId', profile.student_id,
        'position', case when membership.role = 'adviser' then 'Faculty adviser' else membership.position end,
        'status', membership.status::text,
        'appointedAt', case
          when membership.role = 'adviser' then ''
          else membership.appointed_at::text
        end,
        'category', case when membership.role = 'adviser' then 'adviser' else 'member' end
      )) as member
    from public.organization_memberships as membership
    join public.profiles as profile on profile.id = membership.user_id
    where (
      membership.role = 'org_member'
      or (membership.role = 'adviser' and membership.status = 'active')
    )
      and exists (
        select 1
        from public.organization_memberships as assigned_adviser
        where assigned_adviser.organization_id = membership.organization_id
          and assigned_adviser.user_id = v_uid
          and assigned_adviser.role = 'adviser'
          and assigned_adviser.status = 'active'
      )
  ),
  slice as (
    select directory.*
    from directory
    where v_cursor_id is null
      or (directory.full_name, directory.membership_id) > (v_cursor_name, v_cursor_id)
    order by directory.full_name, directory.membership_id
    limit case when p_page_size is null then null else p_page_size + 1 end
  ),
  numbered as (
    select
      slice.*,
      pg_catalog.row_number() over (order by slice.full_name, slice.membership_id) as rn
    from slice
  )
  select
    coalesce(
      pg_catalog.jsonb_agg(numbered.member order by numbered.full_name, numbered.membership_id)
        filter (where p_page_size is null or numbered.rn <= p_page_size),
      '[]'::jsonb
    ),
    case
      when p_page_size is not null and count(*) > p_page_size then
        max(numbered.full_name || '|' || numbered.membership_id::text) filter (where numbered.rn = p_page_size)
      else null
    end
  into v_items, v_next_cursor
  from numbered;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'nextCursor', v_next_cursor
  );
end;
$$;
revoke all on function public.list_adviser_org_members(text, integer) from public, anon;
grant execute on function public.list_adviser_org_members(text, integer) to authenticated;

-- ============================================================================
-- 4. Adviser Summary RPCs (replacing 3N and 2N+3 client waterfalls)
-- ============================================================================

-- 4a. public.get_adviser_seminar_dashboard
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
        or (seminar.starts_at, seminar.id) < (v_cursor_at, v_cursor_id)
      )
    order by seminar.starts_at desc nulls last, seminar.id desc
    limit case when p_page_size is null then null else p_page_size + 1 end
  ),
  numbered_seminars as (
    select
      scoped_seminars.*,
      pg_catalog.row_number() over (order by scoped_seminars.starts_at desc nulls last, scoped_seminars.id desc) as rn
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
          order by s.starts_at desc nulls last, s.id desc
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
          max(ns.starts_at::text || '|' || ns.id::text) filter (where ns.rn = p_page_size)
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

-- 4b. public.list_adviser_audit_events
create or replace function public.list_adviser_audit_events(
  p_cursor text default null,
  p_page_size integer default null,
  p_action_key text default null,
  p_from timestamptz default null,
  p_through timestamptz default null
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
  v_cursor_id text;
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
      v_cursor_id := pg_catalog.substr(p_cursor, pg_catalog.strpos(p_cursor, '|') + 1);
      if v_cursor_id = '' then
        raise exception using errcode = 'P0001', message = 'validation_failed';
      end if;
    exception when others then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end;
  end if;

  with adviser_orgs as (
    select adviser.organization_id
    from public.organization_memberships as adviser
    where adviser.user_id = v_uid
      and adviser.role = 'adviser'
      and adviser.status = 'active'
  ),
  all_events as (
    -- 1. Organization access requests submitted
    select
      access_request.id::text || ':submitted' as id,
      access_request.requested_at as at,
      'request'::text as action_key,
      'Access Request Submitted'::text as action,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', profile.first_name, profile.last_name)), ''),
        nullif(pg_catalog.btrim(profile.display_name), ''),
        pg_catalog.split_part(profile.email, '@', 1)
      ) as actor,
      'Organization applicant'::text as role,
      access_request.position as target,
      coalesce(profile.student_id, pg_catalog.split_part(profile.email, '@', 1)) as target_id,
      org.name as context,
      coalesce(access_request.statement, 'No statement provided.') as reason
    from public.organization_access_requests as access_request
    join adviser_orgs as ao on ao.organization_id = access_request.organization_id
    join public.organizations as org on org.id = access_request.organization_id
    join public.profiles as profile on profile.id = access_request.user_id

    union all

    -- 2. Organization access request decisions (approved / rejected)
    select
      access_request.id::text || ':decision' as id,
      access_request.decided_at as at,
      access_request.status::text as action_key,
      case when access_request.status = 'approved' then 'Approved Member' else 'Rejected Access' end as action,
      'Faculty adviser'::text as actor,
      'Faculty adviser'::text as role,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', profile.first_name, profile.last_name)), ''),
        nullif(pg_catalog.btrim(profile.display_name), ''),
        pg_catalog.split_part(profile.email, '@', 1)
      ) as target,
      coalesce(profile.student_id, pg_catalog.split_part(profile.email, '@', 1)) as target_id,
      access_request.position as context,
      coalesce(access_request.decision_note, 'No decision note recorded.') as reason
    from public.organization_access_requests as access_request
    join adviser_orgs as ao on ao.organization_id = access_request.organization_id
    join public.profiles as profile on profile.id = access_request.user_id
    where access_request.decided_at is not null
      and access_request.status in ('approved', 'rejected')

    union all

    -- 3. Officer appointments recorded
    select
      membership.id::text || ':appointed' as id,
      membership.appointed_at as at,
      'appointed'::text as action_key,
      'Officer Appointment Recorded'::text as action,
      'Faculty adviser'::text as actor,
      'Faculty adviser'::text as role,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', profile.first_name, profile.last_name)), ''),
        nullif(pg_catalog.btrim(profile.display_name), ''),
        pg_catalog.split_part(profile.email, '@', 1)
      ) as target,
      coalesce(profile.student_id, profile.email) as target_id,
      coalesce(membership.position, '') as context,
      'Appointment date recorded in the organization roster.'::text as reason
    from public.organization_memberships as membership
    join adviser_orgs as ao on ao.organization_id = membership.organization_id
    join public.profiles as profile on profile.id = membership.user_id
    where membership.role = 'org_member'
      and membership.appointed_at is not null

    union all

    -- 4. Unpublished seminar drafts created
    select
      draft.id::text || ':created' as id,
      draft.created_at as at,
      'draft'::text as action_key,
      'Seminar Draft Created'::text as action,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', officer.first_name, officer.last_name)), ''),
        nullif(pg_catalog.btrim(officer.display_name), ''),
        draft.created_by::text
      ) as actor,
      'Organization officer'::text as role,
      coalesce(nullif(draft.details ->> 'title', ''), 'Untitled seminar') as target,
      draft.id::text as target_id,
      'Unpublished seminar draft'::text as context,
      'Draft creation timestamp.'::text as reason
    from public.seminar_drafts as draft
    join adviser_orgs as ao on ao.organization_id = draft.organization_id
    left join public.profiles as officer on officer.id = draft.created_by
    where draft.published_seminar_id is null

    union all

    -- 5. Attendance ledger entries (scans & corrections)
    select
      ledger.id::text as id,
      ledger.event_at as at,
      case when ledger.kind = 'correction' then 'corrected' else 'request' end as action_key,
      case
        when ledger.kind = 'correction' then 'Corrected Attendance'
        else 'Attendance ' || pg_catalog.replace(ledger.kind, '_', ' ')
      end as action,
      coalesce(officer.display_name, pg_catalog.concat_ws(' ', officer.first_name, officer.last_name)) as actor,
      'Organization officer'::text as role,
      coalesce(student.student_id, student.email) as target,
      coalesce(student.student_id, student.email) as target_id,
      seminar.title as context,
      coalesce(ledger.reason, pg_catalog.upper(ledger.method) || ' scan.') as reason
    from public.attendance_ledger as ledger
    join public.seminars as seminar on seminar.id = ledger.seminar_id
    join adviser_orgs as ao on ao.organization_id = seminar.organization_id
    join public.profiles as student on student.id = ledger.student_user_id
    join public.profiles as officer on officer.id = ledger.officer_user_id
    where seminar.publication_status <> 'draft'

    union all

    -- 6. Certificate regeneration audit events
    select
      audit.id::text || ':cert_regen' as id,
      audit.created_at as at,
      'cert_regenerated'::text as action_key,
      'Regenerated Certificate'::text as action,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', actor.first_name, actor.last_name)), ''),
        nullif(pg_catalog.btrim(actor.display_name), ''),
        audit.actor_user_id::text
      ) as actor,
      'Organization officer'::text as role,
      coalesce(
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', student.first_name, student.last_name)), ''),
        coalesce(student.student_id, student.email)
      ) as target,
      coalesce(student.student_id, student.email) as target_id,
      seminar.title as context,
      'Certificate PDF regenerated.'::text as reason
    from public.certificate_regeneration_audit as audit
    join public.registrations as reg on reg.id = audit.registration_id
    join public.seminars as seminar on seminar.id = reg.seminar_id
    join adviser_orgs as ao on ao.organization_id = seminar.organization_id
    join public.profiles as student on student.id = reg.student_user_id
    join public.profiles as actor on actor.id = audit.actor_user_id

    union all

    -- 7. Cancelled seminars
    select
      seminar.id::text || ':cancelled' as id,
      seminar.updated_at as at,
      'cancelled'::text as action_key,
      'Cancelled Seminar'::text as action,
      'Organization officer'::text as actor,
      'Organization officer'::text as role,
      seminar.title as target,
      seminar.reference as target_id,
      'Seminar lifecycle'::text as context,
      'Seminar was cancelled.'::text as reason
    from public.seminars as seminar
    join adviser_orgs as ao on ao.organization_id = seminar.organization_id
    where seminar.publication_status = 'cancelled'
  ),
  filtered as (
    select e.*
    from all_events as e
    where (p_action_key is null or p_action_key = 'all' or e.action_key = p_action_key)
      and (p_from is null or e.at >= p_from)
      and (p_through is null or e.at <= p_through)
      and (v_cursor_id is null or (e.at, e.id) < (v_cursor_at, v_cursor_id))
    order by e.at desc, e.id desc
    limit case when p_page_size is null then null else p_page_size + 1 end
  ),
  numbered as (
    select
      filtered.*,
      pg_catalog.row_number() over (order by filtered.at desc, filtered.id desc) as rn
    from filtered
  )
  select
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', numbered.id,
          'at', numbered.at,
          'actionKey', numbered.action_key,
          'action', numbered.action,
          'actor', numbered.actor,
          'role', numbered.role,
          'target', numbered.target,
          'targetId', numbered.target_id,
          'context', numbered.context,
          'reason', numbered.reason
        )
        order by numbered.at desc, numbered.id desc
      ) filter (where p_page_size is null or numbered.rn <= p_page_size),
      '[]'::jsonb
    ),
    case
      when p_page_size is not null and count(*) > p_page_size then
        max(numbered.at::text || '|' || numbered.id) filter (where numbered.rn = p_page_size)
      else null
    end
  into v_items, v_next_cursor
  from numbered;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'nextCursor', v_next_cursor
  );
end;
$$;
revoke all on function public.list_adviser_audit_events(text, integer, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.list_adviser_audit_events(text, integer, text, timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
