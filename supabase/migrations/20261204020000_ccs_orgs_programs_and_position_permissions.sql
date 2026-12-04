-- 1. CCS Organizations: add is_active, keep CCS-SC, upsert SPECS/ELITES/IMAGES,
--    and delete or deactivate legacy non-CCS organizations safely.

alter table public.organizations
  add column if not exists is_active boolean not null default true;

do $$
declare
  v_ccssc_id uuid;
begin
  select org.id into v_ccssc_id
  from public.organizations as org
  where pg_catalog.lower(org.slug) in ('ccs-sc', 'ccssc')
     or org.name ilike '%Student Council%'
  order by
    case
      when pg_catalog.lower(org.slug) = 'ccs-sc' then 0
      when pg_catalog.lower(org.slug) = 'ccssc' then 1
      else 2
    end,
    org.created_at asc,
    org.id asc
  limit 1;

  if v_ccssc_id is not null then
    update public.organizations
    set department = 'CCS',
        is_active = true
    where id = v_ccssc_id;
  else
    insert into public.organizations (slug, name, department, is_active)
    values ('ccs-sc', 'CCS-SC - College of Computer Studies Student Council', 'CCS', true)
    returning id into v_ccssc_id;
  end if;

  insert into public.organizations (slug, name, department, is_active)
  values
    ('specs', 'SPECS - Society of Programming Enthusiasts in Computer Science', 'CCS', true),
    ('elites', 'ELITES - Empowered League of Information Technology Education Students', 'CCS', true),
    ('images', 'IMAGES - Innovative Multimedia Artist Guild of Empowered Students', 'CCS', true)
  on conflict (slug) do update
  set name = excluded.name,
      department = 'CCS',
      is_active = true;

  delete from public.organizations as org
  where org.id <> v_ccssc_id
    and pg_catalog.lower(org.slug) not in ('specs', 'elites', 'images')
    and not exists (
      select 1 from public.seminars as s where s.organization_id = org.id
    )
    and not exists (
      select 1 from public.seminar_drafts as d where d.organization_id = org.id
    );

  update public.organizations as org
  set is_active = false
  where org.id <> v_ccssc_id
    and pg_catalog.lower(org.slug) not in ('specs', 'elites', 'images');
end;
$$;

-- 2. Split BSEMC into BSEMC - DAT (EMC-DAT) and BSEMC - GD (EMC-GD),
--    keeping legacy 'EMC' read-compatible for existing rows.

alter table public.profiles
  drop constraint if exists profiles_program_check;

alter table public.profiles
  add constraint profiles_program_check
  check (program is null or program in ('CS', 'IT', 'EMC-DAT', 'EMC-GD', 'EMC'));

-- 3. Officer and faculty position permission helpers.

create or replace function private.can_org_member_write(p_position text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_position is null or pg_catalog.btrim(p_position) = '' then true
    when pg_catalog.lower(pg_catalog.btrim(p_position)) ~ '(^|[^a-z])(asst\.?|assistant)([^a-z]|$)' then false
    when pg_catalog.lower(pg_catalog.btrim(p_position)) in (
      'treasurer',
      'treasurer - main',
      'auditor',
      'auditor - main',
      'public information officer',
      'public information officer - main',
      'pio',
      'pio - main'
    ) then false
    else true
  end;
$$;

grant usage on schema private to authenticated;
revoke all on function private.can_org_member_write(text) from public, anon, authenticated;
grant execute on function private.can_org_member_write(text) to authenticated;

create or replace function private.can_faculty_manage(p_position text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_position is null or pg_catalog.btrim(p_position) = '' then true
    when pg_catalog.lower(pg_catalog.btrim(p_position)) in (
      'college dean',
      'asst. college dean',
      'assistant college dean',
      'org. adviser',
      'org adviser',
      'organization adviser',
      'org. co-adviser',
      'org co-adviser',
      'organization co-adviser',
      'faculty adviser'
    ) then true
    else false
  end;
$$;

revoke all on function private.can_faculty_manage(text) from public, anon, authenticated;

-- 4. Enforce private.can_org_member_write(membership.position) on seminar_drafts RLS policies.

drop policy if exists "Organization officers create their seminar drafts" on public.seminar_drafts;
create policy "Organization officers create their seminar drafts"
  on public.seminar_drafts for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and published_seminar_id is null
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

drop policy if exists "Organization officers update their seminar drafts" on public.seminar_drafts;
create policy "Organization officers update their seminar drafts"
  on public.seminar_drafts for update to authenticated
  using (
    published_seminar_id is null
    and deletion_requested_at is null
    and exists (
      select 1 from public.organization_memberships as membership
      where membership.organization_id = seminar_drafts.organization_id
        and membership.user_id = (select auth.uid())
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
  )
  with check (
    published_seminar_id is null
    and deletion_requested_at is null
    and exists (
      select 1 from public.organization_memberships as membership
      where membership.organization_id = seminar_drafts.organization_id
        and membership.user_id = (select auth.uid())
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
  );

drop policy if exists "Organization officers delete their seminar drafts" on public.seminar_drafts;
create policy "Organization officers delete their seminar drafts"
  on public.seminar_drafts for delete to authenticated
  using (
    published_seminar_id is null
    and deletion_requested_at is not null
    and exists (
      select 1 from public.organization_memberships as membership
      where membership.organization_id = seminar_drafts.organization_id
        and membership.user_id = (select auth.uid())
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
  );

-- Enforce private.can_org_member_write on seminar cover upload/delete storage policies.

drop policy if exists "Organization officers upload seminar covers" on storage.objects;
create policy "Organization officers upload seminar covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'seminar-covers'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
    and exists (
      select 1
      from public.organization_memberships as membership
      where membership.organization_id::text = (storage.foldername(name))[1]
        and membership.user_id = (select auth.uid())
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
    and exists (
      select 1
      from public.seminar_drafts as draft
      where draft.id::text = (storage.foldername(name))[2]
        and draft.organization_id::text = (storage.foldername(name))[1]
        and draft.published_seminar_id is null
    )
  );

drop policy if exists "Organization officers delete seminar covers" on storage.objects;
create policy "Organization officers delete seminar covers"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'seminar-covers'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
    and exists (
      select 1
      from public.organization_memberships as membership
      where membership.organization_id::text = (storage.foldername(name))[1]
        and membership.user_id = (select auth.uid())
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
    and exists (
      select 1
      from public.seminar_drafts as draft
      where draft.id::text = (storage.foldername(name))[2]
        and draft.organization_id::text = (storage.foldername(name))[1]
        and draft.published_seminar_id is null
    )
  );

-- 5. Enforce private.can_org_member_write on seminar authoring RPCs.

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
  where draft.id = p_draft_id and draft.published_seminar_id is null;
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
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  return private.publish_seminar_unchecked(p_draft_id);
end;
$$;
revoke all on function public.publish_seminar(uuid) from public, anon, authenticated;
grant execute on function public.publish_seminar(uuid) to authenticated;

create or replace function public.create_org_edit_draft(p_seminar_id uuid)
returns public.seminar_drafts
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

  select seminar.organization_id into v_organization_id
  from public.seminars as seminar
  where seminar.id = p_seminar_id and seminar.publication_status = 'published';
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
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  return private.create_org_edit_draft_unchecked(p_seminar_id);
end;
$$;
revoke all on function public.create_org_edit_draft(uuid) from public, anon, authenticated;
grant execute on function public.create_org_edit_draft(uuid) to authenticated;

create or replace function public.begin_org_draft_deletion(p_draft_id uuid)
returns uuid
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

  update public.seminar_drafts as draft
  set deletion_requested_at = coalesce(draft.deletion_requested_at, pg_catalog.clock_timestamp())
  where draft.id = p_draft_id
    and draft.published_seminar_id is null
    and exists (
      select 1 from public.organization_memberships as membership
      where membership.organization_id = draft.organization_id
        and membership.user_id = v_uid
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    )
  returning draft.organization_id into v_organization_id;

  if v_organization_id is null then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  return v_organization_id;
end;
$$;
revoke all on function public.begin_org_draft_deletion(uuid) from public, anon, authenticated;
grant execute on function public.begin_org_draft_deletion(uuid) to authenticated;

create or replace function public.archive_org_seminar(p_seminar_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  update public.seminars as seminar
  set publication_status = 'archived', updated_at = pg_catalog.clock_timestamp()
  where seminar.id = p_seminar_id
    and seminar.publication_status = 'published'
    and exists (
      select 1 from public.organization_memberships as membership
      where membership.organization_id = seminar.organization_id
        and membership.user_id = v_uid
        and membership.status = 'active'
        and membership.role = 'org_member'
        and private.can_org_member_write(membership.position)
    );

  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
end;
$$;
revoke all on function public.archive_org_seminar(uuid) from public, anon, authenticated;
grant execute on function public.archive_org_seminar(uuid) to authenticated;

-- 6. Enforce private.can_org_member_write on attendance and webinar proof write RPCs.

create or replace function public.record_org_challenge_scan(
  p_seminar_id uuid,
  p_challenge text,
  p_idempotency_key uuid,
  p_kind text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_officer uuid := auth.uid();
  v_started_at timestamptz := pg_catalog.clock_timestamp();
  v_now timestamptz;
  v_request_id text := nullif(current_setting('request.id', true), '');
  v_mode text := case when p_kind in ('time_in', 'time_out') then p_kind else 'invalid' end;
  v_outcome text;
  v_constraint_name text;
  v_challenge private.registration_scan_challenges;
  v_registration public.registrations;
  v_seminar public.seminars;
  v_student public.profiles;
  v_entry public.attendance_ledger;
  v_response jsonb;
begin
  begin
    if v_officer is null then
      raise exception using errcode = 'P0001', message = 'session_expired';
    end if;
    if p_idempotency_key is null or p_challenge is null or p_challenge !~ '^[a-f0-9]{64}$'
      or p_kind is null or p_kind not in ('time_in', 'time_out') then
      raise exception using errcode = 'P0001', message = 'validation_failed';
    end if;

    select seminar.* into v_seminar
    from public.seminars as seminar
    join public.organization_memberships as membership
      on membership.organization_id = seminar.organization_id
    where seminar.id = p_seminar_id
      and membership.user_id = v_officer
      and membership.status = 'active'
      and membership.role = 'org_member'
      and private.can_org_member_write(membership.position)
    for share of membership;
    if not found then
      raise exception using errcode = 'P0001', message = 'forbidden';
    end if;

    select challenge.* into v_challenge
    from private.registration_scan_challenges as challenge
    where challenge.challenge_hash = extensions.digest(p_challenge, 'sha256')
    for update;
    if not found or v_challenge.seminar_id <> p_seminar_id then
      raise exception using errcode = 'P0001', message = 'not_found';
    end if;

    select registration.* into v_registration
    from public.registrations as registration
    where registration.id = v_challenge.registration_id
    for update;
    if not found or v_challenge.binding_hash <> extensions.digest(
      p_challenge || pg_catalog.encode(v_registration.scan_token_hash, 'hex'), 'sha256'
    ) then
      raise exception using errcode = 'P0001', message = 'not_found';
    end if;

    select entry.* into v_entry
    from public.attendance_ledger as entry
    where entry.officer_user_id = v_officer
      and entry.idempotency_key = p_idempotency_key;
    if found then
      if v_entry.seminar_id <> p_seminar_id
        or v_entry.registration_id <> v_registration.id
        or v_entry.kind <> p_kind
        or v_entry.method <> 'qr' then
        raise exception using errcode = 'P0001', message = 'idempotency_conflict';
      end if;

      select profile.* into v_student
      from public.profiles as profile
      where profile.id = v_registration.student_user_id;
      v_response := pg_catalog.jsonb_build_object(
        'entry', pg_catalog.to_jsonb(v_entry) || pg_catalog.jsonb_build_object(
          'officer_name', coalesce((select profile.display_name from public.profiles as profile where profile.id = v_officer), '')
        ),
        'student', pg_catalog.jsonb_build_object(
          'studentId', v_student.student_id,
          'firstName', coalesce(v_student.first_name, ''),
          'lastName', coalesce(v_student.last_name, ''),
          'middleInitial', coalesce(v_student.middle_initial, ''),
          'fullName', concat_ws(' ', nullif(v_student.first_name, ''), nullif(v_student.last_name, '')),
          'program', coalesce(v_student.program, ''),
          'yearLevel', v_student.year_level,
          'block', coalesce(v_student.block, ''),
          'avatarUrl', v_student.avatar_url
        )
      );
      v_outcome := 'idempotent_retry';
      raise log 'attendance_scan outcome=% mode=% duration_ms=% request_id=%',
        v_outcome, v_mode, round(extract(epoch from (pg_catalog.clock_timestamp() - v_started_at)) * 1000, 2), v_request_id;
      return v_response;
    end if;

    if v_registration.seminar_id <> p_seminar_id
      or v_registration.status not in ('registered', 'confirmed') then
      raise exception using errcode = 'P0001', message = 'registration_inactive';
    end if;
    if v_seminar.seminar_type <> 'seminar' or v_seminar.publication_status <> 'published' then
      raise exception using errcode = 'P0001', message = 'not_available';
    end if;

    v_now := pg_catalog.clock_timestamp();
    if private.attendance_challenge_is_expired(v_now, v_challenge.expires_at) then
      raise exception using errcode = 'P0001', message = 'challenge_expired';
    end if;

    if exists (
      select 1
      from public.attendance_ledger as entry
      where entry.registration_id = v_registration.id
        and entry.kind = p_kind
    ) then
      raise exception using errcode = 'P0001', message = 'attendance_already_recorded';
    end if;

    if not private.attendance_scan_window(v_now, v_seminar.starts_at, v_seminar.ends_at, p_kind) then
      raise exception using errcode = 'P0001', message = 'outside_scan_window';
    end if;

    if v_registration.time_in_at is null then
      if p_kind <> 'time_in' then
        raise exception using errcode = 'P0001', message = 'wrong_attendance_step';
      end if;
    elsif v_registration.time_out_at is null then
      if p_kind <> 'time_out' then
        raise exception using errcode = 'P0001', message = 'wrong_attendance_step';
      end if;
    else
      raise exception using errcode = 'P0001', message = 'attendance_already_complete';
    end if;

    if exists (
      select 1
      from public.attendance_ledger as entry
      where entry.officer_user_id = v_officer
        and entry.idempotency_key = p_idempotency_key
    ) then
      raise exception using errcode = 'P0001', message = 'idempotency_conflict';
    end if;

    select profile.* into v_student
    from public.profiles as profile
    where profile.id = v_registration.student_user_id;
    insert into public.attendance_ledger (
      seminar_id, registration_id, student_user_id, kind, event_at,
      method, officer_user_id, idempotency_key
    ) values (
      p_seminar_id, v_registration.id, v_student.id, p_kind, v_now,
      'qr', v_officer, p_idempotency_key
    ) returning * into v_entry;

    update public.registrations as registration
    set time_in_at = case when p_kind = 'time_in' then v_now else registration.time_in_at end,
        time_out_at = case when p_kind = 'time_out' then v_now else registration.time_out_at end
    where registration.id = v_registration.id;

    v_response := pg_catalog.jsonb_build_object(
      'entry', pg_catalog.to_jsonb(v_entry) || pg_catalog.jsonb_build_object(
        'officer_name', coalesce((select profile.display_name from public.profiles as profile where profile.id = v_officer), '')
      ),
      'student', pg_catalog.jsonb_build_object(
        'studentId', v_student.student_id,
        'firstName', coalesce(v_student.first_name, ''),
        'lastName', coalesce(v_student.last_name, ''),
        'middleInitial', coalesce(v_student.middle_initial, ''),
        'fullName', concat_ws(' ', nullif(v_student.first_name, ''), nullif(v_student.last_name, '')),
        'program', coalesce(v_student.program, ''),
        'yearLevel', v_student.year_level,
        'block', coalesce(v_student.block, ''),
        'avatarUrl', v_student.avatar_url
      )
    );
    v_outcome := 'success';
    raise log 'attendance_scan outcome=% mode=% duration_ms=% request_id=%',
      v_outcome, v_mode, round(extract(epoch from (pg_catalog.clock_timestamp() - v_started_at)) * 1000, 2), v_request_id;
    return v_response;
  exception when others then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'attendance_ledger_registration_mode_uidx' then
      v_outcome := 'attendance_already_recorded';
    elsif v_constraint_name = 'attendance_ledger_officer_user_id_idempotency_key_key' then
      v_outcome := 'idempotency_conflict';
    else
      v_outcome := case sqlerrm
        when 'session_expired' then 'session_expired'
        when 'validation_failed' then 'validation_failed'
        when 'forbidden' then 'forbidden'
        when 'not_found' then 'not_found'
        when 'registration_inactive' then 'registration_inactive'
        when 'challenge_expired' then 'challenge_expired'
        when 'outside_scan_window' then 'outside_scan_window'
        when 'wrong_attendance_step' then 'wrong_attendance_step'
        when 'attendance_already_recorded' then 'attendance_already_recorded'
        when 'attendance_already_complete' then 'attendance_already_complete'
        when 'challenge_replayed' then 'challenge_replayed'
        when 'idempotency_conflict' then 'idempotency_conflict'
        when 'not_available' then 'not_available'
        else 'server_error'
      end;
    end if;
    raise log 'attendance_scan outcome=% mode=% duration_ms=% request_id=%',
      v_outcome, v_mode, round(extract(epoch from (pg_catalog.clock_timestamp() - v_started_at)) * 1000, 2), v_request_id;

    if v_constraint_name = 'attendance_ledger_registration_mode_uidx' then
      raise exception using errcode = 'P0001', message = 'attendance_already_recorded';
    elsif v_constraint_name = 'attendance_ledger_officer_user_id_idempotency_key_key' then
      raise exception using errcode = 'P0001', message = 'idempotency_conflict';
    end if;
    raise;
  end;
end;
$$;
revoke all on function public.record_org_challenge_scan(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_org_challenge_scan(uuid, text, uuid, text) to authenticated;

create or replace function public.record_org_scan(
  p_seminar_id uuid,
  p_student_id text,
  p_method text,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_organization_id uuid;
  v_constraint_name text;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'session_expired';
  end if;

  select seminar.organization_id into v_organization_id
  from public.seminars as seminar
  where seminar.id = p_seminar_id
    and seminar.publication_status = 'published'
    and seminar.seminar_type = 'seminar';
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

  if p_method <> 'manual' then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;

  begin
    return private.record_org_scan_unchecked(
      p_seminar_id, p_student_id, p_method, p_reason, p_idempotency_key
    );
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
revoke all on function public.record_org_scan(uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_org_scan(uuid, text, text, text, uuid) to authenticated;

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

-- 7. Enforce private.can_org_member_write on certificate regeneration RPCs.

create or replace function public.get_certificate_regeneration_input(p_registration_id uuid)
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
    'seminarId', issuance.seminar_id,
    'serial', issuance.serial,
    'status', issuance.status,
    'objectPath', issuance.object_path,
    'template', draft.certificate_template,
    'seminarTitle', seminar.title,
    'studentName', coalesce(
      nullif(pg_catalog.btrim(pg_catalog.concat_ws(
        ' ',
        nullif(pg_catalog.btrim(profile.first_name), ''),
        nullif(pg_catalog.btrim(profile.middle_initial), ''),
        nullif(pg_catalog.btrim(profile.last_name), '')
      )), ''),
      profile.display_name,
      profile.student_id
    )
  ) into v_input
  from public.certificate_issuances as issuance
  join public.seminars as seminar on seminar.id = issuance.seminar_id
  join public.profiles as profile on profile.id = issuance.student_user_id
  join public.organization_memberships as membership
    on membership.organization_id = seminar.organization_id
   and membership.user_id = v_uid
   and membership.status = 'active'
   and membership.role = 'org_member'
   and private.can_org_member_write(membership.position)
  join lateral (
    select candidate.certificate_template
    from public.seminar_drafts as candidate
    where candidate.published_seminar_id = seminar.id
      and candidate.certificate_template is not null
    order by candidate.updated_at desc, candidate.id
    limit 1
  ) as draft on true
  where issuance.registration_id = p_registration_id
    and issuance.status = 'issued';

  if v_input is null then raise exception using errcode = 'P0001', message = 'not_found'; end if;
  return v_input;
end;
$$;
revoke all on function public.get_certificate_regeneration_input(uuid) from public, anon;
grant execute on function public.get_certificate_regeneration_input(uuid) to authenticated;

create or replace function public.finalize_certificate_regeneration(
  p_registration_id uuid,
  p_actor_user_id uuid,
  p_expected_object_path text,
  p_new_object_path text,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_issuance public.certificate_issuances;
begin
  if p_registration_id is null or p_actor_user_id is null or p_request_id is null
    or p_expected_object_path is null or p_new_object_path is null
    or p_new_object_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$' then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;

  select issuance.* into v_issuance
  from public.certificate_issuances as issuance
  where issuance.registration_id = p_registration_id
  for update;
  if not found or v_issuance.status <> 'issued' then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_issuance.object_path <> p_expected_object_path then
    raise exception using errcode = 'P0001', message = 'conflict';
  end if;
  if p_new_object_path <> v_issuance.seminar_id::text || '/' || v_issuance.registration_id::text || '/' || p_request_id::text || '.pdf' then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;
  if not exists (
    select 1 from public.organization_memberships membership
    join public.seminars seminar on seminar.organization_id = membership.organization_id
    where seminar.id = v_issuance.seminar_id
      and membership.user_id = p_actor_user_id
      and membership.status = 'active'
      and membership.role = 'org_member'
      and private.can_org_member_write(membership.position)
  ) then raise exception using errcode = 'P0001', message = 'forbidden'; end if;
  if not exists (
    select 1 from storage.objects object
    where object.bucket_id = 'certificates' and object.name = p_new_object_path
  ) then raise exception using errcode = 'P0001', message = 'not_available'; end if;

  update public.certificate_issuances as issuance
  set object_path = p_new_object_path, updated_at = pg_catalog.clock_timestamp()
  where issuance.id = v_issuance.id
  returning * into v_issuance;

  insert into public.certificate_regeneration_audit (
    issuance_id, registration_id, actor_user_id, request_id, previous_object_path, new_object_path
  ) values (
    v_issuance.id, v_issuance.registration_id, p_actor_user_id, p_request_id,
    p_expected_object_path, p_new_object_path
  );

  return pg_catalog.jsonb_build_object('serial', v_issuance.serial, 'objectPath', v_issuance.object_path);
end;
$$;
revoke all on function public.finalize_certificate_regeneration(uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.finalize_certificate_regeneration(uuid, uuid, text, text, uuid) to service_role;

-- 8. Enforce private.can_faculty_manage on adviser management mutation RPCs,
--    and surface actual adviser position when present in list_adviser_org_members.

create or replace function public.list_adviser_org_members()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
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

  return coalesce((
    select pg_catalog.jsonb_agg(directory.member order by directory.full_name, directory.membership_id)
    from (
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
          'position', case
            when membership.role = 'adviser' then coalesce(nullif(pg_catalog.btrim(membership.position), ''), 'Faculty adviser')
            else membership.position
          end,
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
    ) as directory
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.list_adviser_org_members() from public, anon, authenticated;
grant execute on function public.list_adviser_org_members() to authenticated;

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
        'position', case
          when membership.role = 'adviser' then coalesce(nullif(pg_catalog.btrim(membership.position), ''), 'Faculty adviser')
          else membership.position
        end,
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

create or replace function public.decide_adviser_org_request(
  p_request_id uuid,
  p_decision text,
  p_decision_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_request public.organization_access_requests;
  v_membership public.organization_memberships;
  v_profile public.profiles;
begin
  if v_uid is null or not exists (
    select 1
    from public.organization_memberships as adviser
    where adviser.user_id = v_uid
      and adviser.role = 'adviser'
      and adviser.status = 'active'
      and private.can_faculty_manage(adviser.position)
  ) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select access_request.* into v_request
  from public.organization_access_requests as access_request
  where access_request.id = p_request_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  perform 1
  from public.organization_memberships as adviser
  where adviser.organization_id = v_request.organization_id
    and adviser.user_id = v_uid
    and adviser.role = 'adviser'
    and adviser.status = 'active'
    and private.can_faculty_manage(adviser.position)
  for share;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;
  if v_request.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'conflict';
  end if;

  if p_decision = 'approved' then
    select membership.* into v_membership
    from public.organization_memberships as membership
    where membership.organization_id = v_request.organization_id
      and membership.user_id = v_request.user_id
    for update;

    if found then
      if v_membership.role = 'adviser' or v_membership.status = 'active' then
        raise exception using errcode = 'P0001', message = 'conflict';
      end if;

      update public.organization_memberships as membership
      set status = 'active',
          position = pg_catalog.btrim(v_request.position),
          appointed_at = pg_catalog.clock_timestamp(),
          endorsed_by = v_uid
      where membership.organization_id = v_request.organization_id
        and membership.user_id = v_request.user_id;
    else
      insert into public.organization_memberships (
        organization_id, user_id, role, status, position, appointed_at, endorsed_by
      ) values (
        v_request.organization_id, v_request.user_id, 'org_member', 'active',
        pg_catalog.btrim(v_request.position), pg_catalog.clock_timestamp(), v_uid
      );
    end if;
  end if;

  update public.organization_access_requests as access_request
  set status = p_decision::public.organization_request_status,
      decided_at = pg_catalog.clock_timestamp(),
      decided_by = v_uid,
      decision_note = nullif(pg_catalog.btrim(p_decision_note), '')
  where access_request.id = v_request.id
  returning access_request.* into v_request;

  select profile.* into v_profile
  from public.profiles as profile
  where profile.id = v_request.user_id;

  return pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'id', v_request.id,
    'studentId', coalesce(v_profile.student_id, pg_catalog.split_part(v_profile.email, '@', 1)),
    'fullName', coalesce(
      nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      nullif(pg_catalog.btrim(v_profile.display_name), ''),
      pg_catalog.split_part(v_profile.email, '@', 1)
    ),
    'organizationId', v_request.organization_id,
    'position', v_request.position,
    'statement', v_request.statement,
    'requestedAt', v_request.requested_at,
    'status', v_request.status::text,
    'decidedAt', v_request.decided_at,
    'decidedByAdviserId', v_request.decided_by,
    'decisionNote', v_request.decision_note
  ));
end;
$$;
revoke all on function public.decide_adviser_org_request(uuid, text, text) from public, anon, authenticated;
grant execute on function public.decide_adviser_org_request(uuid, text, text) to authenticated;

create or replace function public.update_adviser_member_position(p_membership_id uuid, p_position text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_organization_id uuid;
  v_membership public.organization_memberships;
  v_profile public.profiles;
  v_position text := pg_catalog.btrim(coalesce(p_position, ''));
begin
  if v_uid is null or not exists (
    select 1
    from public.organization_memberships as adviser
    where adviser.user_id = v_uid
      and adviser.role = 'adviser'
      and adviser.status = 'active'
      and private.can_faculty_manage(adviser.position)
  ) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select membership.organization_id into v_organization_id
  from public.organization_memberships as membership
  where membership.id = p_membership_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  perform 1
  from public.organization_memberships as adviser
  where adviser.organization_id = v_organization_id
    and adviser.user_id = v_uid
    and adviser.role = 'adviser'
    and adviser.status = 'active'
    and private.can_faculty_manage(adviser.position)
  for share;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  select membership.* into v_membership
  from public.organization_memberships as membership
  where membership.id = p_membership_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_membership.role <> 'org_member' or v_membership.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'conflict';
  end if;
  if v_position = '' or pg_catalog.char_length(v_position) > 100 then
    raise exception using errcode = 'P0001', message = 'validation_failed';
  end if;

  update public.organization_memberships as membership
  set position = v_position
  where membership.id = p_membership_id
  returning membership.* into v_membership;

  select profile.* into v_profile
  from public.profiles as profile
  where profile.id = v_membership.user_id;

  return pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'id', v_membership.id,
    'organizationId', v_membership.organization_id,
    'fullName', coalesce(
      nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      nullif(pg_catalog.btrim(v_profile.display_name), ''),
      pg_catalog.split_part(v_profile.email, '@', 1)
    ),
    'email', v_profile.email,
    'studentId', v_profile.student_id,
    'position', v_membership.position,
    'status', v_membership.status::text,
    'appointedAt', v_membership.appointed_at,
    'category', 'member'
  ));
end;
$$;
revoke all on function public.update_adviser_member_position(uuid, text) from public, anon, authenticated;
grant execute on function public.update_adviser_member_position(uuid, text) to authenticated;

create or replace function public.remove_adviser_member(p_membership_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_organization_id uuid;
  v_membership public.organization_memberships;
  v_profile public.profiles;
begin
  if v_uid is null or not exists (
    select 1
    from public.organization_memberships as adviser
    where adviser.user_id = v_uid
      and adviser.role = 'adviser'
      and adviser.status = 'active'
      and private.can_faculty_manage(adviser.position)
  ) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;

  select membership.organization_id into v_organization_id
  from public.organization_memberships as membership
  where membership.id = p_membership_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  perform 1
  from public.organization_memberships as adviser
  where adviser.organization_id = v_organization_id
    and adviser.user_id = v_uid
    and adviser.role = 'adviser'
    and adviser.status = 'active'
    and private.can_faculty_manage(adviser.position)
  for share;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;

  select membership.* into v_membership
  from public.organization_memberships as membership
  where membership.id = p_membership_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_membership.role <> 'org_member' or v_membership.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'conflict';
  end if;

  update public.organization_memberships as membership
  set status = 'removed'
  where membership.id = p_membership_id
  returning membership.* into v_membership;

  select profile.* into v_profile
  from public.profiles as profile
  where profile.id = v_membership.user_id;

  return pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'id', v_membership.id,
    'organizationId', v_membership.organization_id,
    'fullName', coalesce(
      nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      nullif(pg_catalog.btrim(v_profile.display_name), ''),
      pg_catalog.split_part(v_profile.email, '@', 1)
    ),
    'email', v_profile.email,
    'studentId', v_profile.student_id,
    'position', v_membership.position,
    'status', v_membership.status::text,
    'appointedAt', v_membership.appointed_at,
    'category', 'member'
  ));
end;
$$;
revoke all on function public.remove_adviser_member(uuid) from public, anon, authenticated;
grant execute on function public.remove_adviser_member(uuid) to authenticated;
