begin;
select no_plan();

-- 1. Verify all 6 new indexes exist
select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'evaluation_responses'
      and indexdef ilike '%(seminar_id, id)%'
  ),
  'index on evaluation_responses(seminar_id, id) exists'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'attendance_ledger'
      and indexdef ilike '%(seminar_id, event_at DESC, id DESC)%'
  ),
  'index on attendance_ledger(seminar_id, event_at desc, id desc) exists'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'webinar_proofs'
      and indexdef ilike '%(student_user_id, seminar_id, submitted_at)%'
  ),
  'index on webinar_proofs(student_user_id, seminar_id, submitted_at) exists'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'certificate_regeneration_audit'
      and indexdef ilike '%(issuance_id)%'
  ),
  'index on certificate_regeneration_audit(issuance_id) exists'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'certificate_regeneration_audit'
      and indexdef ilike '%(registration_id)%'
  ),
  'index on certificate_regeneration_audit(registration_id) exists'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'seminar_drafts'
      and indexdef ilike '%(editing_seminar_id)%'
  ),
  'index on seminar_drafts(editing_seminar_id) exists'
);

-- 2. Verify new/overloaded function privileges (authenticated yes, anon no)
select ok(
  coalesce(has_function_privilege('authenticated', to_regprocedure('public.get_adviser_seminar_dashboard(text,integer)'), 'EXECUTE'), false),
  'authenticated can execute get_adviser_seminar_dashboard'
);
select ok(
  not coalesce(has_function_privilege('anon', to_regprocedure('public.get_adviser_seminar_dashboard(text,integer)'), 'EXECUTE'), false),
  'anon cannot execute get_adviser_seminar_dashboard'
);
select ok(
  coalesce(has_function_privilege('authenticated', to_regprocedure('public.list_adviser_audit_events(text,integer,text,timestamp with time zone,timestamp with time zone)'), 'EXECUTE'), false),
  'authenticated can execute list_adviser_audit_events'
);
select ok(
  not coalesce(has_function_privilege('anon', to_regprocedure('public.list_adviser_audit_events(text,integer,text,timestamp with time zone,timestamp with time zone)'), 'EXECUTE'), false),
  'anon cannot execute list_adviser_audit_events'
);
select ok(
  coalesce(has_function_privilege('authenticated', to_regprocedure('public.get_org_seminar_certificates(uuid,text,integer)'), 'EXECUTE'), false),
  'authenticated can execute paginated get_org_seminar_certificates'
);
select ok(
  not coalesce(has_function_privilege('anon', to_regprocedure('public.get_org_seminar_certificates(uuid,text,integer)'), 'EXECUTE'), false),
  'anon cannot execute paginated get_org_seminar_certificates'
);
select ok(
  coalesce(has_function_privilege('authenticated', to_regprocedure('public.list_adviser_org_requests(text,integer)'), 'EXECUTE'), false),
  'authenticated can execute paginated list_adviser_org_requests'
);
select ok(
  not coalesce(has_function_privilege('anon', to_regprocedure('public.list_adviser_org_requests(text,integer)'), 'EXECUTE'), false),
  'anon cannot execute paginated list_adviser_org_requests'
);
select ok(
  coalesce(has_function_privilege('authenticated', to_regprocedure('public.list_adviser_org_members(text,integer)'), 'EXECUTE'), false),
  'authenticated can execute paginated list_adviser_org_members'
);
select ok(
  not coalesce(has_function_privilege('anon', to_regprocedure('public.list_adviser_org_members(text,integer)'), 'EXECUTE'), false),
  'anon cannot execute paginated list_adviser_org_members'
);

-- Seed test fixtures using distinct UUID range (00000000-0000-4000-8000-000000009xxx)
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('00000000-0000-4000-8000-000000009001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adv9001@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'off9002@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209900001@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209900002@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209900003@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209900004@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209900005@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'off9008@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'off9009@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009010', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'off9010@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000009011', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'other9011@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now());

update public.profiles set first_name = 'Adviser', last_name = 'Alpha', display_name = 'Adviser Alpha' where id = '00000000-0000-4000-8000-000000009001';
update public.profiles set first_name = 'Officer', last_name = 'Bravo', display_name = 'Officer Bravo' where id = '00000000-0000-4000-8000-000000009002';
update public.profiles set first_name = 'Student', last_name = 'One', student_id = '209900001' where id = '00000000-0000-4000-8000-000000009003';
update public.profiles set first_name = 'Student', last_name = 'Two', student_id = '209900002' where id = '00000000-0000-4000-8000-000000009004';
update public.profiles set first_name = 'Student', last_name = 'Three', student_id = '209900003' where id = '00000000-0000-4000-8000-000000009005';
update public.profiles set first_name = 'Student', last_name = 'Four', student_id = '209900004' where id = '00000000-0000-4000-8000-000000009006';
update public.profiles set first_name = 'Student', last_name = 'Five', student_id = '209900005' where id = '00000000-0000-4000-8000-000000009007';
update public.profiles set first_name = 'Officer', last_name = 'Charlie', display_name = 'Officer Charlie' where id = '00000000-0000-4000-8000-000000009008';
update public.profiles set first_name = 'Officer', last_name = 'Delta', display_name = 'Officer Delta' where id = '00000000-0000-4000-8000-000000009009';
update public.profiles set first_name = 'Officer', last_name = 'Echo', display_name = 'Officer Echo' where id = '00000000-0000-4000-8000-000000009010';
update public.profiles set first_name = 'Other', last_name = 'Org', display_name = 'Other Org' where id = '00000000-0000-4000-8000-000000009011';

insert into public.organizations (id, slug, name, department)
values
  ('00000000-0000-4000-8000-000000009101', 'perf-test-org-a', 'Perf Test Org A', 'CCS'),
  ('00000000-0000-4000-8000-000000009102', 'perf-test-org-b', 'Perf Test Org B', 'CCS');

insert into public.organization_memberships (id, organization_id, user_id, role, status, position, created_at, appointed_at)
values
  ('00000000-0000-4000-8000-000000009201', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009001', 'adviser', 'active', null, now() - interval '60 days', null),
  ('00000000-0000-4000-8000-000000009202', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009002', 'org_member', 'active', 'President', now() - interval '50 days', now() - interval '50 days'),
  ('00000000-0000-4000-8000-000000009203', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009008', 'org_member', 'active', 'Vice President', now() - interval '45 days', now() - interval '45 days'),
  ('00000000-0000-4000-8000-000000009204', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009009', 'org_member', 'active', 'Secretary', now() - interval '40 days', now() - interval '40 days'),
  ('00000000-0000-4000-8000-000000009205', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009010', 'org_member', 'removed', 'Treasurer', now() - interval '35 days', now() - interval '35 days'),
  ('00000000-0000-4000-8000-000000009206', '00000000-0000-4000-8000-000000009102', '00000000-0000-4000-8000-000000009011', 'adviser', 'active', null, now() - interval '30 days', null);

-- 5 org access requests for pagination test + audit events
insert into public.organization_access_requests (id, organization_id, user_id, position, statement, status, requested_at, decided_at, decided_by, decision_note)
values
  ('00000000-0000-4000-8000-000000009301', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009003', 'Role 1', 'Statement 1', 'approved', now() - interval '10 hours', now() - interval '9 hours', '00000000-0000-4000-8000-000000009001', 'Approved role 1'),
  ('00000000-0000-4000-8000-000000009302', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009004', 'Role 2', 'Statement 2', 'rejected', now() - interval '8 hours', now() - interval '7 hours', '00000000-0000-4000-8000-000000009001', 'Rejected role 2'),
  ('00000000-0000-4000-8000-000000009303', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009005', 'Role 3', 'Statement 3', 'pending', now() - interval '6 hours', null, null, null),
  ('00000000-0000-4000-8000-000000009304', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009006', 'Role 4', 'Statement 4', 'pending', now() - interval '4 hours', null, null, null),
  ('00000000-0000-4000-8000-000000009305', '00000000-0000-4000-8000-000000009101', '00000000-0000-4000-8000-000000009007', 'Role 5', 'Statement 5', 'pending', now() - interval '2 hours', null, null, null);

-- Published webinar seminar in org A, plus a cancelled seminar in org A, plus a seminar in org B
insert into public.seminars (
  id, organization_id, reference, title, description, seminar_type,
  speaker_name, speaker_role, venue, department, starts_at, ends_at,
  capacity, required_attendance_percent, join_url, publication_status, created_by, published_at
)
values
  (
    '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009101', 'SEM-PERF9401',
    'Perf Webinar Alpha', 'Webinar description', 'webinar',
    'Dr. Perf', 'Lead', 'Online', 'CCS',
    now() - interval '4 hours', now() - interval '2 hours',
    50, 60, 'https://example.com/perf-webinar', 'published',
    '00000000-0000-4000-8000-000000009002', now() - interval '5 days'
  ),
  (
    '00000000-0000-4000-8000-000000009402', '00000000-0000-4000-8000-000000009101', 'SEM-PERF9402',
    'Cancelled Seminar Beta', 'Cancelled description', 'seminar',
    'Dr. Beta', 'Speaker', 'Room 101', 'CCS',
    now() + interval '2 days', now() + interval '2 days 2 hours',
    30, 60, null, 'cancelled',
    '00000000-0000-4000-8000-000000009002', now() - interval '3 days'
  ),
  (
    '00000000-0000-4000-8000-000000009403', '00000000-0000-4000-8000-000000009102', 'SEM-PERF9403',
    'Other Org Seminar', 'Other org description', 'seminar',
    'Dr. Other', 'Speaker', 'Room 202', 'CCS',
    now() + interval '3 days', now() + interval '3 days 2 hours',
    40, 60, null, 'published',
    '00000000-0000-4000-8000-000000009011', now() - interval '2 days'
  );

-- Published draft with certificate template for seminar 9401 + unpublished draft in org A for audit log
insert into public.seminar_drafts (id, organization_id, published_seminar_id, created_by, details, certificate_template, created_at, updated_at)
values
  (
    '00000000-0000-4000-8000-000000009449',
    '00000000-0000-4000-8000-000000009101',
    '00000000-0000-4000-8000-000000009401',
    '00000000-0000-4000-8000-000000009002',
    '{"title":"Perf Webinar Alpha"}'::jsonb,
    '{"template":"classic"}'::jsonb,
    now() - interval '6 days',
    now() - interval '5 days'
  ),
  (
    '00000000-0000-4000-8000-000000009450',
    '00000000-0000-4000-8000-000000009101',
    null,
    '00000000-0000-4000-8000-000000009002',
    '{"title":"Upcoming Draft Gamma"}'::jsonb,
    null,
    now() - interval '1 hour',
    now() - interval '1 hour'
  );

-- 5 confirmed registrations on seminar 9401
insert into public.registrations (
  id, seminar_id, student_user_id, reference, status,
  registered_at, confirmed_at, time_in_at, time_out_at
)
values
  ('00000000-0000-4000-8000-000000009501', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009003', 'TKT-PERF9501', 'confirmed', now() - interval '3 days', now() - interval '1 day', now() - interval '3 hours 50 minutes', now() - interval '2 hours 5 minutes'),
  ('00000000-0000-4000-8000-000000009502', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009004', 'TKT-PERF9502', 'confirmed', now() - interval '3 days' + interval '1 minute', now() - interval '1 day', now() - interval '3 hours 45 minutes', now() - interval '2 hours 5 minutes'),
  ('00000000-0000-4000-8000-000000009503', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009005', 'TKT-PERF9503', 'confirmed', now() - interval '3 days' + interval '2 minutes', now() - interval '1 day', now() - interval '3 hours 40 minutes', now() - interval '2 hours 5 minutes'),
  ('00000000-0000-4000-8000-000000009504', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009006', 'TKT-PERF9504', 'confirmed', now() - interval '3 days' + interval '3 minutes', now() - interval '1 day', now() - interval '3 hours 35 minutes', null),
  ('00000000-0000-4000-8000-000000009505', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009007', 'TKT-PERF9505', 'confirmed', now() - interval '3 days' + interval '4 minutes', now() - interval '1 day', null, null);

-- 5 attendance ledger entries on seminar 9401 (4 time_ins + 1 correction)
insert into public.attendance_ledger (id, seminar_id, registration_id, student_user_id, kind, event_at, method, reason, officer_user_id, corrects_entry_id)
values
  ('00000000-0000-4000-8000-000000009601', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009501', '00000000-0000-4000-8000-000000009003', 'time_in', now() - interval '3 hours 50 minutes', 'qr', null, '00000000-0000-4000-8000-000000009002', null),
  ('00000000-0000-4000-8000-000000009602', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009502', '00000000-0000-4000-8000-000000009004', 'time_in', now() - interval '3 hours 45 minutes', 'qr', null, '00000000-0000-4000-8000-000000009002', null),
  ('00000000-0000-4000-8000-000000009603', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009503', '00000000-0000-4000-8000-000000009005', 'time_in', now() - interval '3 hours 40 minutes', 'qr', null, '00000000-0000-4000-8000-000000009002', null),
  ('00000000-0000-4000-8000-000000009604', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009504', '00000000-0000-4000-8000-000000009006', 'time_in', now() - interval '3 hours 35 minutes', 'manual', 'Late badge scan', '00000000-0000-4000-8000-000000009002', null),
  ('00000000-0000-4000-8000-000000009605', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009501', '00000000-0000-4000-8000-000000009003', 'correction', now() - interval '3 hours 30 minutes', 'correction', 'Corrected timestamp', '00000000-0000-4000-8000-000000009002', '00000000-0000-4000-8000-000000009601');

-- 5 webinar proofs on seminar 9401
insert into public.webinar_proofs (id, seminar_id, registration_id, student_user_id, kind, object_path, content_type, byte_size, submitted_at, idempotency_key)
values
  ('00000000-0000-4000-8000-000000009701', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009501', '00000000-0000-4000-8000-000000009003', 'time_in', '00000000-0000-4000-8000-000000009003/00000000-0000-4000-8000-000000009401/a1.png', 'image/png', 1024, now() - interval '3 hours 50 minutes', '00000000-0000-4000-8000-000000009711'),
  ('00000000-0000-4000-8000-000000009702', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009502', '00000000-0000-4000-8000-000000009004', 'time_in', '00000000-0000-4000-8000-000000009004/00000000-0000-4000-8000-000000009401/a2.png', 'image/png', 1024, now() - interval '3 hours 49 minutes', '00000000-0000-4000-8000-000000009712'),
  ('00000000-0000-4000-8000-000000009703', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009503', '00000000-0000-4000-8000-000000009005', 'time_in', '00000000-0000-4000-8000-000000009005/00000000-0000-4000-8000-000000009401/a3.png', 'image/png', 1024, now() - interval '3 hours 48 minutes', '00000000-0000-4000-8000-000000009713'),
  ('00000000-0000-4000-8000-000000009704', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009504', '00000000-0000-4000-8000-000000009006', 'time_in', '00000000-0000-4000-8000-000000009006/00000000-0000-4000-8000-000000009401/a4.png', 'image/png', 1024, now() - interval '3 hours 47 minutes', '00000000-0000-4000-8000-000000009714'),
  ('00000000-0000-4000-8000-000000009705', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009505', '00000000-0000-4000-8000-000000009007', 'time_in', '00000000-0000-4000-8000-000000009007/00000000-0000-4000-8000-000000009401/a5.png', 'image/png', 1024, now() - interval '3 hours 46 minutes', '00000000-0000-4000-8000-000000009715');

-- Survey version & 3 evaluation responses on seminar 9401 (covers scale, rating, choice, checkbox, paragraph)
insert into public.seminar_survey_versions (id, seminar_id, source_survey_id, version, created_by, definition)
values (
  '00000000-0000-4000-8000-000000009801',
  '00000000-0000-4000-8000-000000009401',
  'survey-perf-1',
  1,
  '00000000-0000-4000-8000-000000009002',
  '{
    "id": "survey-perf-1",
    "version": 1,
    "title": "Perf Evaluation",
    "sections": [
      {
        "id": "sec-1",
        "title": "General",
        "questions": [
          {"id": "q-scale", "type": "scale", "prompt": "Overall", "required": true, "min": 1, "max": 5, "startLabel": "Poor", "endLabel": "Great"},
          {"id": "q-rating", "type": "rating", "prompt": "Speaker", "required": true, "max": 5, "descriptors": ["One", "Two", "Three", "Four", "Five"]},
          {"id": "q-choice", "type": "choice", "prompt": "Format", "required": true, "options": [{"value": "yes", "label": "Yes"}, {"value": "no", "label": "No"}]},
          {"id": "q-check", "type": "checkbox", "prompt": "Topics", "required": false, "options": [{"value": "sql", "label": "SQL"}, {"value": "idx", "label": "Indexes"}]},
          {"id": "q-para", "type": "paragraph", "prompt": "Comments", "required": false, "maxLength": 500}
        ]
      }
    ]
  }'::jsonb
);

insert into public.evaluation_responses (id, seminar_id, registration_id, student_user_id, survey_version_id, answers, submitted_at)
values
  ('00000000-0000-4000-8000-000000009811', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009501', '00000000-0000-4000-8000-000000009003', '00000000-0000-4000-8000-000000009801', '{"q-scale":"5","q-rating":"4","q-choice":"yes","q-check":"[\"sql\",\"idx\"]","q-para":"First comment"}'::jsonb, now() - interval '90 minutes'),
  ('00000000-0000-4000-8000-000000009812', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009502', '00000000-0000-4000-8000-000000009004', '00000000-0000-4000-8000-000000009801', '{"q-scale":"3","q-rating":"5","q-choice":"yes","q-check":"[\"sql\"]","q-para":"Second comment"}'::jsonb, now() - interval '60 minutes'),
  ('00000000-0000-4000-8000-000000009813', '00000000-0000-4000-8000-000000009401', '00000000-0000-4000-8000-000000009503', '00000000-0000-4000-8000-000000009005', '00000000-0000-4000-8000-000000009801', '{"q-scale":"4","q-rating":"3","q-choice":"no","q-check":"[\"idx\"]","q-para":"Third comment"}'::jsonb, now() - interval '30 minutes');

-- Mark 2 of the auto-created certificate issuances as issued on seminar 9401
update public.certificate_issuances
set status = 'issued',
    object_path = student_user_id::text || '/' || seminar_id::text || '/cert.pdf',
    issued_at = now() - interval '15 minutes'
where registration_id in (
  '00000000-0000-4000-8000-000000009501',
  '00000000-0000-4000-8000-000000009502'
);

-- Act as Officer Bravo (active org_member of Org A)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000009002","role":"authenticated"}', true);
set local role authenticated;

-- 3. Verify set-based evaluation aggregates & pagination in get_org_seminar_evaluation
select is(
  (public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->>'responseCount')::integer,
  3,
  'evaluation aggregate responseCount is 3'
);
select is(
  (public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->>'eligibleCount')::integer,
  3,
  'evaluation aggregate eligibleCount is 3'
);
select is(
  (public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->>'completionRate')::integer,
  100,
  'evaluation aggregate completionRate is 100'
);
select is(
  public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->'questions'->0->>'mean',
  '4.00',
  'scale mean is 4.00'
);
select is(
  public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->'questions'->1->>'mean',
  '4.00',
  'rating mean is 4.00'
);
select is(
  (public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->'questions'->2->'distribution'->0->>'count')::integer,
  2,
  'choice option yes count is 2'
);
select is(
  (public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->'questions'->3->'distribution'->0->>'count')::integer,
  2,
  'checkbox option sql count is 2'
);
select is(
  (public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->'questions'->3->'distribution'->1->>'count')::integer,
  2,
  'checkbox option idx count is 2'
);
select is(
  public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'aggregates'->0->'questions'->4->'comments'->>0,
  'Third comment',
  'paragraph comments ordered newest first'
);
select is(
  jsonb_array_length(public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'responses'->'items'),
  2,
  'evaluation response page 1 has 2 items'
);
select is(
  jsonb_array_length(
    public.get_org_seminar_evaluation(
      '00000000-0000-4000-8000-000000009401',
      public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'responses'->'nextCursor',
      2
    )->'responses'->'items'
  ),
  1,
  'evaluation response page 2 has 1 remaining item'
);
select ok(
  (
    public.get_org_seminar_evaluation(
      '00000000-0000-4000-8000-000000009401',
      public.get_org_seminar_evaluation('00000000-0000-4000-8000-000000009401', null, 2)->'responses'->'nextCursor',
      2
    )->'responses'->'nextCursor'
  ) = 'null'::jsonb,
  'evaluation response page 2 has null nextCursor'
);

-- 4. Verify paginated list_org_roster across 5 rows with page_size = 2 (no duplicates, full coverage)
select is(
  (select count(*)::integer from public.list_org_roster('00000000-0000-4000-8000-000000009401')),
  5,
  'list_org_roster without pagination returns all 5 rows'
);

select is(
  (
    with p1 as (
      select id, registered_at from public.list_org_roster('00000000-0000-4000-8000-000000009401', null, 2)
    ),
    c1 as (
      select registered_at::text || '|' || id::text as cur from p1 order by registered_at desc, id desc limit 1
    ),
    p2 as (
      select id, registered_at from public.list_org_roster('00000000-0000-4000-8000-000000009401', (select cur from c1), 2)
    ),
    c2 as (
      select registered_at::text || '|' || id::text as cur from p2 order by registered_at desc, id desc limit 1
    ),
    p3 as (
      select id, registered_at from public.list_org_roster('00000000-0000-4000-8000-000000009401', (select cur from c2), 2)
    ),
    all_rows as (
      select id from p1 union all select id from p2 union all select id from p3
    )
    select count(distinct id)::integer * 100 + count(*)::integer from all_rows
  ),
  505,
  'list_org_roster cursor pagination covers all 5 rows with 0 duplicates across 3 pages'
);

-- 5. Verify paginated list_attendance_ledger across 5 rows with page_size = 2
select is(
  (
    with p1 as (
      select id, event_at from public.list_attendance_ledger('00000000-0000-4000-8000-000000009401', null, 2)
    ),
    c1 as (
      select event_at::text || '|' || id::text as cur from p1 order by event_at asc, id asc limit 1
    ),
    p2 as (
      select id, event_at from public.list_attendance_ledger('00000000-0000-4000-8000-000000009401', (select cur from c1), 2)
    ),
    c2 as (
      select event_at::text || '|' || id::text as cur from p2 order by event_at asc, id asc limit 1
    ),
    p3 as (
      select id, event_at from public.list_attendance_ledger('00000000-0000-4000-8000-000000009401', (select cur from c2), 2)
    ),
    all_rows as (
      select id from p1 union all select id from p2 union all select id from p3
    )
    select count(distinct id)::integer * 100 + count(*)::integer from all_rows
  ),
  505,
  'list_attendance_ledger cursor pagination covers all 5 rows with 0 duplicates across 3 pages'
);

-- 6. Verify paginated list_webinar_proofs across 5 rows with page_size = 2
select is(
  (
    with p1 as (
      select id, submitted_at from public.list_webinar_proofs('00000000-0000-4000-8000-000000009401', null, 2)
    ),
    c1 as (
      select submitted_at::text || '|' || id::text as cur from p1 order by submitted_at desc, id desc limit 1
    ),
    p2 as (
      select id, submitted_at from public.list_webinar_proofs('00000000-0000-4000-8000-000000009401', (select cur from c1), 2)
    ),
    c2 as (
      select submitted_at::text || '|' || id::text as cur from p2 order by submitted_at desc, id desc limit 1
    ),
    p3 as (
      select id, submitted_at from public.list_webinar_proofs('00000000-0000-4000-8000-000000009401', (select cur from c2), 2)
    ),
    all_rows as (
      select id from p1 union all select id from p2 union all select id from p3
    )
    select count(distinct id)::integer * 100 + count(*)::integer from all_rows
  ),
  505,
  'list_webinar_proofs cursor pagination covers all 5 rows with 0 duplicates across 3 pages'
);

-- 7. Verify paginated get_org_seminar_certificates across 5 rows with page_size = 2
select is(
  (
    with p1 as (
      select public.get_org_seminar_certificates('00000000-0000-4000-8000-000000009401', null, 2) as res
    ),
    p2 as (
      select public.get_org_seminar_certificates('00000000-0000-4000-8000-000000009401', (select res->>'nextCursor' from p1), 2) as res
    ),
    p3 as (
      select public.get_org_seminar_certificates('00000000-0000-4000-8000-000000009401', (select res->>'nextCursor' from p2), 2) as res
    ),
    all_ids as (
      select item->>'id' as id from p1, jsonb_array_elements(p1.res->'records') as item
      union all
      select item->>'id' as id from p2, jsonb_array_elements(p2.res->'records') as item
      union all
      select item->>'id' as id from p3, jsonb_array_elements(p3.res->'records') as item
    )
    select count(distinct id)::integer * 100 + count(*)::integer from all_ids
  ),
  505,
  'get_org_seminar_certificates cursor pagination covers all 5 rows with 0 duplicates across 3 pages'
);

-- 8. Verify non-adviser (org_member) is rejected by adviser summary RPCs
select throws_ok(
  $$select public.get_adviser_seminar_dashboard()$$,
  'P0001',
  'forbidden',
  'org_member cannot call get_adviser_seminar_dashboard'
);
select throws_ok(
  $$select public.list_adviser_audit_events()$$,
  'P0001',
  'forbidden',
  'org_member cannot call list_adviser_audit_events'
);

-- Act as Adviser Alpha (active adviser of Org A)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000009001","role":"authenticated"}', true);

-- 9. Verify paginated list_adviser_org_requests across 5 rows with page_size = 2
select is(
  (
    with p1 as (
      select public.list_adviser_org_requests(null, 2) as res
    ),
    p2 as (
      select public.list_adviser_org_requests((select res->>'nextCursor' from p1), 2) as res
    ),
    p3 as (
      select public.list_adviser_org_requests((select res->>'nextCursor' from p2), 2) as res
    ),
    all_ids as (
      select item->>'id' as id from p1, jsonb_array_elements(p1.res->'items') as item
      union all
      select item->>'id' as id from p2, jsonb_array_elements(p2.res->'items') as item
      union all
      select item->>'id' as id from p3, jsonb_array_elements(p3.res->'items') as item
    )
    select count(distinct id)::integer * 100 + count(*)::integer from all_ids
  ),
  505,
  'list_adviser_org_requests cursor pagination covers all 5 rows with 0 duplicates across 3 pages'
);

-- 10. Verify paginated list_adviser_org_members across 5 rows with page_size = 2
select is(
  (
    with p1 as (
      select public.list_adviser_org_members(null, 2) as res
    ),
    p2 as (
      select public.list_adviser_org_members((select res->>'nextCursor' from p1), 2) as res
    ),
    p3 as (
      select public.list_adviser_org_members((select res->>'nextCursor' from p2), 2) as res
    ),
    all_ids as (
      select item->>'id' as id from p1, jsonb_array_elements(p1.res->'items') as item
      union all
      select item->>'id' as id from p2, jsonb_array_elements(p2.res->'items') as item
      union all
      select item->>'id' as id from p3, jsonb_array_elements(p3.res->'items') as item
    )
    select count(distinct id)::integer * 100 + count(*)::integer from all_ids
  ),
  505,
  'list_adviser_org_members cursor pagination covers all 5 rows with 0 duplicates across 3 pages'
);

-- 11. Verify get_adviser_seminar_dashboard returns accurate aggregated metrics scoped to Org A
select is(
  jsonb_array_length(public.get_adviser_seminar_dashboard()->'items'),
  2,
  'adviser seminar dashboard returns only Org A non-draft seminars (2, excluding Org B)'
);
select is(
  (
    select (item->'metrics'->>'registrationCount')::integer
    from jsonb_array_elements(public.get_adviser_seminar_dashboard()->'items') as item
    where item->'seminar'->>'id' = '00000000-0000-4000-8000-000000009401'
  ),
  5,
  'dashboard registrationCount for seminar 9401 is 5'
);
select is(
  (
    select (item->'metrics'->>'timeInCount')::integer
    from jsonb_array_elements(public.get_adviser_seminar_dashboard()->'items') as item
    where item->'seminar'->>'id' = '00000000-0000-4000-8000-000000009401'
  ),
  4,
  'dashboard timeInCount for seminar 9401 is 4'
);
select is(
  (
    select (item->'metrics'->>'completedCount')::integer
    from jsonb_array_elements(public.get_adviser_seminar_dashboard()->'items') as item
    where item->'seminar'->>'id' = '00000000-0000-4000-8000-000000009401'
  ),
  3,
  'dashboard completedCount for seminar 9401 is 3'
);
select is(
  (
    select (item->'metrics'->>'evaluationCount')::integer
    from jsonb_array_elements(public.get_adviser_seminar_dashboard()->'items') as item
    where item->'seminar'->>'id' = '00000000-0000-4000-8000-000000009401'
  ),
  3,
  'dashboard evaluationCount for seminar 9401 is 3'
);
select is(
  (
    select (item->'metrics'->>'issuedCertificateCount')::integer
    from jsonb_array_elements(public.get_adviser_seminar_dashboard()->'items') as item
    where item->'seminar'->>'id' = '00000000-0000-4000-8000-000000009401'
  ),
  2,
  'dashboard issuedCertificateCount for seminar 9401 is 2'
);
select is(
  (
    select (item->'metrics'->>'attendanceRate')::integer
    from jsonb_array_elements(public.get_adviser_seminar_dashboard()->'items') as item
    where item->'seminar'->>'id' = '00000000-0000-4000-8000-000000009401'
  ),
  80,
  'dashboard attendanceRate for seminar 9401 is 80 (4/5)'
);

-- 12. Verify list_adviser_audit_events returns unified events, supports filters & pagination
select ok(
  jsonb_array_length(public.list_adviser_audit_events()->'items') >= 18,
  'adviser audit events aggregates requests, decisions, appointments, drafts, ledger, and cancellations'
);
select is(
  jsonb_array_length(public.list_adviser_audit_events(null, null, 'corrected', null, null)->'items'),
  1,
  'adviser audit events filters by actionKey = corrected'
);
select is(
  jsonb_array_length(public.list_adviser_audit_events(null, null, 'cancelled', null, null)->'items'),
  1,
  'adviser audit events includes cancelled seminar event'
);
select ok(
  (
    with p1 as (
      select public.list_adviser_audit_events(null, 5, null, null, null) as res
    ),
    p2 as (
      select public.list_adviser_audit_events((select res->>'nextCursor' from p1), 5, null, null, null) as res
    ),
    ids as (
      select item->>'id' as id from p1, jsonb_array_elements(p1.res->'items') as item
      union all
      select item->>'id' as id from p2, jsonb_array_elements(p2.res->'items') as item
    )
    select count(*) = 10 and count(distinct id) = 10 from ids
  ),
  'list_adviser_audit_events cursor pagination returns 10 distinct events across 2 pages of 5'
);

select * from finish();
rollback;
