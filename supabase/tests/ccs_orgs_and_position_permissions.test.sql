begin;
select no_plan();

-- 1. CCS Organizations: all 4 active orgs exist with no '(Under ...)' suffix.
select has_column('public', 'organizations', 'is_active', 'organizations has is_active column');

select is(
  (select count(*)::integer from public.organizations where is_active = true and department = 'CCS'),
  4,
  'exactly 4 active CCS organizations exist'
);

select ok(
  exists (
    select 1 from public.organizations
    where is_active = true
      and department = 'CCS'
      and (lower(slug) in ('ccs-sc', 'ccssc') or name ilike '%Student Council%')
  ),
  'active CCS-SC organization exists'
);

select is(
  (select name from public.organizations where slug = 'specs' and is_active = true),
  'SPECS - Society of Programming Enthusiasts in Computer Science',
  'active SPECS organization has clean name'
);

select is(
  (select name from public.organizations where slug = 'elites' and is_active = true),
  'ELITES - Empowered League of Information Technology Education Students',
  'active ELITES organization has clean name'
);

select is(
  (select name from public.organizations where slug = 'images' and is_active = true),
  'IMAGES - Innovative Multimedia Artist Guild of Empowered Students',
  'active IMAGES organization has clean name'
);

select is(
  (select count(*)::integer from public.organizations where is_active = true and name ilike '%(Under%'),
  0,
  'no active organization name contains (Under ...)'
);

-- 2. BSEMC track split on profiles.program.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('00000000-0000-4000-8000-00000000c101', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c101@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c102', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c102@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c103@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c104', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c104@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c105', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c105@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c106', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c106@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c107', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c107@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c108', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c108@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c109', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c109@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c110', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c110@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c111@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c112', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c112@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c113', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c113@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c114', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c114@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c115', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c115@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c116', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c116@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c117', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c117@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-4000-8000-00000000c118', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '20900c118@gordoncollege.edu.ph', '', now(), '{}', '{}', now(), now());

select lives_ok(
  $$update public.profiles set program = 'EMC-DAT' where id = '00000000-0000-4000-8000-00000000c101'$$,
  'profiles.program accepts EMC-DAT'
);
select lives_ok(
  $$update public.profiles set program = 'EMC-GD' where id = '00000000-0000-4000-8000-00000000c102'$$,
  'profiles.program accepts EMC-GD'
);
select lives_ok(
  $$update public.profiles set program = 'EMC' where id = '00000000-0000-4000-8000-00000000c103'$$,
  'profiles.program remains backward compatible with EMC'
);
select throws_ok(
  $$update public.profiles set program = 'BSEMC-INVALID' where id = '00000000-0000-4000-8000-00000000c101'$$,
  '23514', null,
  'profiles.program rejects unsupported program codes'
);

-- 3. Officer position permission helper and enforcement.
select ok(private.can_org_member_write('President'), 'President can write');
select ok(private.can_org_member_write('Vice President - Internal'), 'Vice President - Internal can write');
select ok(private.can_org_member_write('Vice President - External'), 'Vice President - External can write');
select ok(private.can_org_member_write('Secretary - Main Internal'), 'Secretary - Main Internal can write');
select ok(private.can_org_member_write('Secretary - Main External'), 'Secretary - Main External can write');
select ok(private.can_org_member_write('Business Manager - Main'), 'Business Manager - Main can write');
select ok(private.can_org_member_write(null), 'NULL legacy position can write');

select ok(not private.can_org_member_write('Treasurer - Main'), 'Treasurer - Main is read-only');
select ok(not private.can_org_member_write('Treasurer'), 'Treasurer is read-only');
select ok(not private.can_org_member_write('Auditor - Main'), 'Auditor - Main is read-only');
select ok(not private.can_org_member_write('Auditor'), 'Auditor is read-only');
select ok(not private.can_org_member_write('Public Information Officer - Main'), 'Public Information Officer - Main is read-only');
select ok(not private.can_org_member_write('Public Information Officer'), 'Public Information Officer is read-only');
select ok(not private.can_org_member_write('Secretary - Asst. Internal'), 'Secretary - Asst. Internal is read-only');
select ok(not private.can_org_member_write('Secretary - Asst. External'), 'Secretary - Asst. External is read-only');
select ok(not private.can_org_member_write('Business Manager - Asst.'), 'Business Manager - Asst. is read-only');
select ok(not private.can_org_member_write('Assistant Secretary'), 'Assistant Secretary is read-only');

-- 4. Faculty position permission helper.
select ok(private.can_faculty_manage('College Dean'), 'College Dean can manage');
select ok(private.can_faculty_manage('Asst. College Dean'), 'Asst. College Dean can manage');
select ok(private.can_faculty_manage('Org. Adviser'), 'Org. Adviser can manage');
select ok(private.can_faculty_manage('Org. Co-Adviser'), 'Org. Co-Adviser can manage');
select ok(private.can_faculty_manage(null), 'NULL legacy adviser position can manage');
select ok(private.can_faculty_manage('Faculty adviser'), 'Faculty adviser legacy label can manage');

select ok(not private.can_faculty_manage('Program Chair'), 'Program Chair is read-only');
select ok(not private.can_faculty_manage('Alumni Coordinator'), 'Alumni Coordinator is read-only');
select ok(not private.can_faculty_manage('DIEU Focal Person'), 'DIEU Focal Person is read-only');
select ok(not private.can_faculty_manage('TVET & ODL Coordinator'), 'TVET & ODL Coordinator is read-only');
select ok(not private.can_faculty_manage('Program Research Coordinator'), 'Program Research Coordinator is read-only');
select ok(not private.can_faculty_manage('Program Community Extension Services Coordinator'), 'Program Community Extension Services Coordinator is read-only');
select ok(not private.can_faculty_manage('Regular Faculty Member'), 'Regular Faculty Member is read-only');

-- Set up org, officers, faculty, seminar, drafts, and issued certificate for live RLS & RPC tests.
insert into public.organizations (id, slug, name, department)
values ('00000000-0000-4000-8000-00000000c201', 'perm-test-org', 'Permissions Test Org', 'CCS');

-- Officers:
-- c101: President (write)
-- c102: Vice President - Internal (write)
-- c103: Secretary - Main Internal (write)
-- c104: Business Manager - Main (write)
-- c105: Treasurer - Main (read-only)
-- c106: Auditor - Main (read-only)
-- c107: Public Information Officer - Main (read-only)
-- c108: Secretary - Asst. Internal (read-only)
-- c109: Business Manager - Asst. (read-only)
-- Faculty:
-- c110: College Dean (manage)
-- c111: Asst. College Dean (manage)
-- c112: Org. Adviser (manage)
-- c113: Org. Co-Adviser (manage)
-- c114: Program Chair (read-only)
-- c115: Regular Faculty Member (read-only)
-- c116: Alumni Coordinator (read-only)
-- Students / requestors:
-- c117: Student with issued certificate + pending request target
-- c118: Student with pending request target

insert into public.organization_memberships (id, organization_id, user_id, role, status, position, appointed_at)
values
  ('00000000-0000-4000-8000-00000000c301', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c101', 'org_member', 'active', 'President', now()),
  ('00000000-0000-4000-8000-00000000c302', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c102', 'org_member', 'active', 'Vice President - Internal', now()),
  ('00000000-0000-4000-8000-00000000c303', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c103', 'org_member', 'active', 'Secretary - Main Internal', now()),
  ('00000000-0000-4000-8000-00000000c304', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c104', 'org_member', 'active', 'Business Manager - Main', now()),
  ('00000000-0000-4000-8000-00000000c305', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c105', 'org_member', 'active', 'Treasurer - Main', now()),
  ('00000000-0000-4000-8000-00000000c306', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c106', 'org_member', 'active', 'Auditor - Main', now()),
  ('00000000-0000-4000-8000-00000000c307', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c107', 'org_member', 'active', 'Public Information Officer - Main', now()),
  ('00000000-0000-4000-8000-00000000c308', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c108', 'org_member', 'active', 'Secretary - Asst. Internal', now()),
  ('00000000-0000-4000-8000-00000000c309', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c109', 'org_member', 'active', 'Business Manager - Asst.', now()),
  ('00000000-0000-4000-8000-00000000c310', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c110', 'adviser', 'active', 'College Dean', null),
  ('00000000-0000-4000-8000-00000000c311', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c111', 'adviser', 'active', 'Asst. College Dean', null),
  ('00000000-0000-4000-8000-00000000c312', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c112', 'adviser', 'active', 'Org. Adviser', null),
  ('00000000-0000-4000-8000-00000000c313', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c113', 'adviser', 'active', 'Org. Co-Adviser', null),
  ('00000000-0000-4000-8000-00000000c314', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c114', 'adviser', 'active', 'Program Chair', null),
  ('00000000-0000-4000-8000-00000000c315', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c115', 'adviser', 'active', 'Regular Faculty Member', null),
  ('00000000-0000-4000-8000-00000000c316', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c116', 'adviser', 'active', 'Alumni Coordinator', null);

insert into public.seminars (
  id, organization_id, reference, title, description, seminar_type, speaker_name, venue,
  department, starts_at, ends_at, capacity, publication_status, published_at, created_by
)
values (
  '00000000-0000-4000-8000-00000000c401', '00000000-0000-4000-8000-00000000c201', 'PERM-SEM-01',
  'Permissions Seminar', 'Description', 'seminar', 'Speaker', 'Hall',
  'CCS', now() - interval '1 day', now() - interval '23 hours', 10, 'published', now(),
  '00000000-0000-4000-8000-00000000c101'
);

insert into public.seminar_drafts (
  id, organization_id, published_seminar_id, created_by, details, certificate_template, deletion_requested_at, updated_at
)
values
  (
    '00000000-0000-4000-8000-00000000c501', '00000000-0000-4000-8000-00000000c201', null,
    '00000000-0000-4000-8000-00000000c101', '{"title":"Editable draft"}', null, null, now()
  ),
  (
    '00000000-0000-4000-8000-00000000c502', '00000000-0000-4000-8000-00000000c201', null,
    '00000000-0000-4000-8000-00000000c101', '{"title":"Deletable draft"}', null, now(), now()
  ),
  (
    '00000000-0000-4000-8000-00000000c503', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c401',
    '00000000-0000-4000-8000-00000000c101', '{"title":"Published draft"}',
    '{"backgroundUrl":"data:image/png;base64,AA==","nameBox":{"x":1}}', null, now()
  );

insert into public.registrations (id, seminar_id, student_user_id, status, confirmed_at)
values (
  '00000000-0000-4000-8000-00000000c601', '00000000-0000-4000-8000-00000000c401',
  '00000000-0000-4000-8000-00000000c117', 'confirmed', now()
);

insert into public.certificate_issuances (
  id, seminar_id, registration_id, student_user_id, serial, template_snapshot, status, object_path, issued_at
)
values (
  '00000000-0000-4000-8000-00000000c701', '00000000-0000-4000-8000-00000000c401',
  '00000000-0000-4000-8000-00000000c601', '00000000-0000-4000-8000-00000000c117',
  'SNX-PERM-001', '{}', 'issued',
  '00000000-0000-4000-8000-00000000c401/00000000-0000-4000-8000-00000000c601.pdf', now()
);

insert into public.organization_access_requests (
  id, organization_id, user_id, position, statement, status, requested_at
)
values
  ('00000000-0000-4000-8000-00000000c801', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c117', 'President', 'Join', 'pending', now() - interval '2 minutes'),
  ('00000000-0000-4000-8000-00000000c802', '00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c118', 'Secretary - Main Internal', 'Join', 'pending', now() - interval '1 minute');

-- Test read-only officers: Treasurer - Main, Auditor - Main, Public Information Officer - Main, Secretary - Asst. Internal, Business Manager - Asst.
-- 1) Treasurer - Main (c105)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c105","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c105', '{}')$$,
  '42501', null, 'Treasurer - Main cannot insert seminar drafts'
);
with updated as (
  update public.seminar_drafts set details = '{"title":"Nope"}' where id = '00000000-0000-4000-8000-00000000c501' returning id
)
select is((select count(*)::integer from updated), 0, 'Treasurer - Main cannot update seminar drafts');
with deleted as (
  delete from public.seminar_drafts where id = '00000000-0000-4000-8000-00000000c502' returning id
)
select is((select count(*)::integer from deleted), 0, 'Treasurer - Main cannot delete seminar drafts');
select throws_ok(
  $$select public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')$$,
  'P0001', 'not_found', 'Treasurer - Main cannot call get_certificate_regeneration_input'
);
reset role;

-- 2) Auditor - Main (c106)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c106","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c106', '{}')$$,
  '42501', null, 'Auditor - Main cannot insert seminar drafts'
);
select throws_ok(
  $$select public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')$$,
  'P0001', 'not_found', 'Auditor - Main cannot call get_certificate_regeneration_input'
);
reset role;

-- 3) Public Information Officer - Main (c107)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c107","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c107', '{}')$$,
  '42501', null, 'Public Information Officer - Main cannot insert seminar drafts'
);
select throws_ok(
  $$select public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')$$,
  'P0001', 'not_found', 'Public Information Officer - Main cannot call get_certificate_regeneration_input'
);
reset role;

-- 4) Secretary - Asst. Internal (c108)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c108","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c108', '{}')$$,
  '42501', null, 'Secretary - Asst. Internal cannot insert seminar drafts'
);
select throws_ok(
  $$select public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')$$,
  'P0001', 'not_found', 'Secretary - Asst. Internal cannot call get_certificate_regeneration_input'
);
reset role;

-- 5) Business Manager - Asst. (c109)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c109","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c109', '{}')$$,
  '42501', null, 'Business Manager - Asst. cannot insert seminar drafts'
);
select throws_ok(
  $$select public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')$$,
  'P0001', 'not_found', 'Business Manager - Asst. cannot call get_certificate_regeneration_input'
);
reset role;

-- Test write-enabled officers: President (c101), VP - Internal (c102), Secretary - Main Internal (c103), Business Manager - Main (c104)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c101","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c101', '{"title":"Pres draft"}')$$,
  'President can insert seminar drafts'
);
select is(
  public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')->>'serial',
  'SNX-PERM-001',
  'President can call get_certificate_regeneration_input'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c102","role":"authenticated"}', true);
set local role authenticated;
with updated as (
  update public.seminar_drafts set details = '{"title":"VP updated"}' where id = '00000000-0000-4000-8000-00000000c501' returning id
)
select is((select count(*)::integer from updated), 1, 'Vice President - Internal can update seminar drafts');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c103","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$insert into public.seminar_drafts (organization_id, created_by, details) values ('00000000-0000-4000-8000-00000000c201', '00000000-0000-4000-8000-00000000c103', '{"title":"Sec draft"}')$$,
  'Secretary - Main Internal can insert seminar drafts'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c104","role":"authenticated"}', true);
set local role authenticated;
with deleted as (
  delete from public.seminar_drafts where id = '00000000-0000-4000-8000-00000000c502' returning id
)
select is((select count(*)::integer from deleted), 1, 'Business Manager - Main can delete seminar drafts');
select is(
  public.get_certificate_regeneration_input('00000000-0000-4000-8000-00000000c601')->>'serial',
  'SNX-PERM-001',
  'Business Manager - Main can call get_certificate_regeneration_input'
);
reset role;

-- Test read-only faculty: Program Chair (c114), Regular Faculty Member (c115), Alumni Coordinator (c116)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c114","role":"authenticated"}', true);
set local role authenticated;
select ok(
  exists (
    select 1 from jsonb_array_elements(public.list_adviser_org_members()) as item
    where item->>'id' = '00000000-0000-4000-8000-00000000c314'
      and item->>'position' = 'Program Chair'
  ),
  'list_adviser_org_members returns actual faculty position when set'
);
select throws_ok(
  $$select public.decide_adviser_org_request('00000000-0000-4000-8000-00000000c801', 'approved', null)$$,
  'P0001', 'forbidden', 'Program Chair cannot decide org access requests'
);
select throws_ok(
  $$select public.update_adviser_member_position('00000000-0000-4000-8000-00000000c305', 'Auditor - Main')$$,
  'P0001', 'forbidden', 'Program Chair cannot update member positions'
);
select throws_ok(
  $$select public.remove_adviser_member('00000000-0000-4000-8000-00000000c305')$$,
  'P0001', 'forbidden', 'Program Chair cannot remove org members'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c115","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.decide_adviser_org_request('00000000-0000-4000-8000-00000000c801', 'approved', null)$$,
  'P0001', 'forbidden', 'Regular Faculty Member cannot decide org access requests'
);
select throws_ok(
  $$select public.update_adviser_member_position('00000000-0000-4000-8000-00000000c305', 'Auditor - Main')$$,
  'P0001', 'forbidden', 'Regular Faculty Member cannot update member positions'
);
select throws_ok(
  $$select public.remove_adviser_member('00000000-0000-4000-8000-00000000c305')$$,
  'P0001', 'forbidden', 'Regular Faculty Member cannot remove org members'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c116","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.decide_adviser_org_request('00000000-0000-4000-8000-00000000c801', 'approved', null)$$,
  'P0001', 'forbidden', 'Alumni Coordinator cannot decide org access requests'
);
select throws_ok(
  $$select public.update_adviser_member_position('00000000-0000-4000-8000-00000000c305', 'Auditor - Main')$$,
  'P0001', 'forbidden', 'Alumni Coordinator cannot update member positions'
);
select throws_ok(
  $$select public.remove_adviser_member('00000000-0000-4000-8000-00000000c305')$$,
  'P0001', 'forbidden', 'Alumni Coordinator cannot remove org members'
);
reset role;

-- Test privileged faculty: College Dean (c110), Asst. College Dean (c111), Org. Adviser (c112), Org. Co-Adviser (c113)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c110","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.decide_adviser_org_request('00000000-0000-4000-8000-00000000c801', 'approved', 'Dean approved')->>'status',
  'approved', 'College Dean can decide org access requests'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c111","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.update_adviser_member_position('00000000-0000-4000-8000-00000000c305', 'Secretary - Main External')->>'position',
  'Secretary - Main External', 'Asst. College Dean can update member positions'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c112","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.decide_adviser_org_request('00000000-0000-4000-8000-00000000c802', 'rejected', 'Not verified')->>'status',
  'rejected', 'Org. Adviser can decide org access requests'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c113","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.remove_adviser_member('00000000-0000-4000-8000-00000000c306')->>'status',
  'removed', 'Org. Co-Adviser can remove org members'
);
reset role;

select * from finish();
rollback;
