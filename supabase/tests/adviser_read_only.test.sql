begin;

select plan(10);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('00000000-0000-4000-8000-000000000a11', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209000a11@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000a12', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209000a12@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000a13', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '209000a13@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now());

update public.profiles
set first_name = 'Student', last_name = 'Recipient', display_name = 'Student Recipient'
where id = '00000000-0000-4000-8000-000000000a13';

insert into public.organizations (id, slug, name)
values ('00000000-0000-4000-8000-000000000a21', 'adviser-ro-org', 'Adviser Read-Only Org');

insert into public.organization_memberships (organization_id, user_id, role, status, position, appointed_at)
values
  ('00000000-0000-4000-8000-000000000a21', '00000000-0000-4000-8000-000000000a11', 'org_member', 'active', 'Member', now()),
  ('00000000-0000-4000-8000-000000000a21', '00000000-0000-4000-8000-000000000a12', 'adviser', 'active', null, null);

insert into public.seminars (
  id, organization_id, reference, title, description, seminar_type, speaker_name, venue,
  department, starts_at, ends_at, capacity, publication_status, published_at, created_by
)
values (
  '00000000-0000-4000-8000-000000000a31', '00000000-0000-4000-8000-000000000a21', 'ADV-RO-CERT',
  'Adviser Read-Only Seminar', 'Description', 'seminar', 'Speaker', 'Hall',
  'CCS', now() - interval '1 day', now() - interval '23 hours', 10, 'published', now(),
  '00000000-0000-4000-8000-000000000a11'
);

insert into public.seminar_drafts (
  id, organization_id, published_seminar_id, created_by, details, certificate_template, deletion_requested_at, updated_at
)
values
  (
    '00000000-0000-4000-8000-000000000a41', '00000000-0000-4000-8000-000000000a21', null,
    '00000000-0000-4000-8000-000000000a11', '{"title":"Pending delete draft"}', null, now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000a42', '00000000-0000-4000-8000-000000000a21', '00000000-0000-4000-8000-000000000a31',
    '00000000-0000-4000-8000-000000000a11', '{"title":"Published draft"}',
    '{"backgroundUrl":"data:image/png;base64,AA==","nameBox":{"x":1}}', null, now()
  );

insert into public.registrations (id, seminar_id, student_user_id, status, confirmed_at)
values (
  '00000000-0000-4000-8000-000000000a51', '00000000-0000-4000-8000-000000000a31',
  '00000000-0000-4000-8000-000000000a13', 'confirmed', now()
);

insert into public.certificate_issuances (
  id, seminar_id, registration_id, student_user_id, serial, template_snapshot, status, object_path, issued_at
)
values (
  '00000000-0000-4000-8000-000000000a61', '00000000-0000-4000-8000-000000000a31',
  '00000000-0000-4000-8000-000000000a51', '00000000-0000-4000-8000-000000000a13',
  'SNX-ADV-001', '{}', 'issued',
  '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51.pdf', now()
);

insert into storage.objects (bucket_id, name)
values (
  'certificates',
  '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51/00000000-0000-4000-8000-000000000a71.pdf'
);

-- 1. Active adviser cannot delete a seminar draft even when deletion_requested_at is set.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000a12","role":"authenticated"}', true);
set local role authenticated;
with deleted as (
  delete from public.seminar_drafts
  where id = '00000000-0000-4000-8000-000000000a41'
  returning id
)
select is(
  (select count(*)::integer from deleted),
  0,
  'an active adviser deletes 0 rows from seminar_drafts even when deletion_requested_at is set'
);
reset role;

select is(
  (select count(*)::integer from public.seminar_drafts where id = '00000000-0000-4000-8000-000000000a41'),
  1,
  'seminar draft remains intact after adviser delete attempt'
);

-- Active org_member can still delete a draft with deletion_requested_at set.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000a11","role":"authenticated"}', true);
set local role authenticated;
with deleted as (
  delete from public.seminar_drafts
  where id = '00000000-0000-4000-8000-000000000a41'
  returning id
)
select is(
  (select count(*)::integer from deleted),
  1,
  'an active org_member can still delete a draft with deletion_requested_at set'
);
reset role;

-- 2. Active adviser cannot call get_certificate_regeneration_input.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000a12","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.get_certificate_regeneration_input('00000000-0000-4000-8000-000000000a51')$$,
  'P0001', 'not_found',
  'an active adviser cannot read certificate regeneration inputs'
);
reset role;

-- Active org_member can still call get_certificate_regeneration_input.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000a11","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.get_certificate_regeneration_input('00000000-0000-4000-8000-000000000a51')->>'serial',
  'SNX-ADV-001',
  'an active org_member can still read certificate regeneration inputs'
);
reset role;

-- 3. Active adviser cannot finalize certificate regeneration.
set local role service_role;
select throws_ok(
  $$select public.finalize_certificate_regeneration(
    '00000000-0000-4000-8000-000000000a51',
    '00000000-0000-4000-8000-000000000a12',
    '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51.pdf',
    '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51/00000000-0000-4000-8000-000000000a71.pdf',
    '00000000-0000-4000-8000-000000000a71'
  )$$,
  'P0001', 'forbidden',
  'an active adviser cannot finalize certificate regeneration'
);
reset role;

select is(
  (select object_path from public.certificate_issuances where id = '00000000-0000-4000-8000-000000000a61'),
  '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51.pdf',
  'certificate object_path remains unchanged after adviser finalization attempt'
);

select is(
  (select count(*)::integer from public.certificate_regeneration_audit where request_id = '00000000-0000-4000-8000-000000000a71'),
  0,
  'adviser finalization attempt writes no audit row'
);

-- Active org_member can still finalize certificate regeneration.
set local role service_role;
select lives_ok(
  $$select public.finalize_certificate_regeneration(
    '00000000-0000-4000-8000-000000000a51',
    '00000000-0000-4000-8000-000000000a11',
    '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51.pdf',
    '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51/00000000-0000-4000-8000-000000000a71.pdf',
    '00000000-0000-4000-8000-000000000a71'
  )$$,
  'an active org_member can still finalize certificate regeneration'
);
reset role;

select is(
  (select object_path from public.certificate_issuances where id = '00000000-0000-4000-8000-000000000a61'),
  '00000000-0000-4000-8000-000000000a31/00000000-0000-4000-8000-000000000a51/00000000-0000-4000-8000-000000000a71.pdf',
  'org_member finalization updates certificate object_path'
);

select * from finish();

rollback;
