import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CursorPageRequest } from './types';

const mocked = vi.hoisted(() => ({ getSupabaseClient: vi.fn(), getServerTime: vi.fn() }));
vi.mock('./supabaseClient', () => mocked);
vi.mock('./serverTime', () => ({ getServerTime: mocked.getServerTime }));

import {
  createOrgEditDraft,
  decodeCursor,
  deleteOrgDraft,
  archiveOrgSeminar,
  getOrgSeminarDraft,
  getTicket,
  listAvailableSeminars,
  listHistory,
  listMySeminars,
  listOrgSeminars,
  registerForSeminar,
  sanitizePostgrestSearch,
  uploadOrgSeminarCover,
  removeOrgSeminarCover,
} from './seminars';

type Result = { data: unknown; error: null | { code?: string; message: string } };

function query(result: Result) {
  const calls: Record<string, unknown[][]> = {};
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'neq', 'in', 'is', 'not', 'ilike', 'or', 'order', 'limit', 'range', 'insert', 'update', 'delete', 'lte']) {
    calls[method] = [];
    builder[method] = vi.fn((...args: unknown[]) => {
      calls[method]?.push(args);
      return builder;
    });
  }
  builder.single = vi.fn(async () => result);
  builder.maybeSingle = vi.fn(async () => result);
  builder.then = (resolve: (value: Result) => unknown) => Promise.resolve(resolve(result));
  return { builder, calls };
}

function seminarRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'seminar-1',
    organization_id: 'org-1',
    reference: 'SEM-0001',
    title: 'Systems Seminar',
    description: 'A systems session',
    overview: null,
    objectives: [],
    seminar_type: 'seminar',
    speaker_name: 'Alex Speaker',
    speaker_role: 'Engineer',
    venue: 'CCS Hall',
    venue_guidelines: null,
    department: 'CCS',
    topics: ['systems'],
    starts_at: '2027-01-02T02:00:00.000Z',
    ends_at: '2027-01-02T04:00:00.000Z',
    capacity: 40,
    registered_count: 12,
    required_attendance_percent: 60,
    confirmation_opens_minutes_before: 1440,
    confirmation_closes_minutes_before: 60,
    image_url: null,
    curriculum_credit: null,
    organizing_body: null,
    certificate_eligibility: null,
    publication_status: 'published',
    published_at: '2026-10-01T00:00:00.000Z',
    join_url: 'https://meet.example.test/private',
    ...overrides,
  };
}

function makeClient(tables: Record<string, ReturnType<typeof query>>, rpcResult: Result = { data: null, error: null }) {
  return {
    from: vi.fn((table: string) => tables[table]?.builder),
    rpc: vi.fn(async () => rpcResult),
    functions: { invoke: vi.fn() },
    storage: { from: vi.fn() },
    auth: { getUser: vi.fn(async (): Promise<{ data: { user: { id: string } | null }; error: { message: string } | null }> => ({ data: { user: { id: 'user-1' } }, error: null })) },
  };
}

describe('Supabase seminar API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('deletes an unpublished draft and only its own cover objects', async () => {
    const organizationId = '00000000-0000-4000-8000-000000000821';
    const draftId = '00000000-0000-4000-8000-000000000841';
    const drafts = query({ data: { id: draftId }, error: null });
    let remaining = [
      { name: '00000000-0000-4000-8000-000000000851.png' },
      { name: '00000000-0000-4000-8000-000000000852.webp' },
    ];
    const list = vi.fn(async () => ({ data: [...remaining], error: null }));
    const remove = vi.fn(async (paths: string[]) => {
      const names = new Set(paths.map((path) => path.split('/').at(-1)));
      remaining = remaining.filter((file) => !names.has(file.name));
      return { data: [], error: null };
    });
    const client = makeClient({ seminar_drafts: drafts }, { data: organizationId, error: null });
    client.storage.from = vi.fn(() => ({ list, remove })) as typeof client.storage.from;
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(deleteOrgDraft(draftId)).resolves.toEqual({ ok: true, data: undefined });

    expect(list).toHaveBeenCalledWith(`${organizationId}/${draftId}`, { limit: 100, offset: 0 });
    expect(client.rpc).toHaveBeenCalledWith('begin_org_draft_deletion', { p_draft_id: draftId });
    expect(remove).toHaveBeenCalledWith([
      `${organizationId}/${draftId}/00000000-0000-4000-8000-000000000851.png`,
      `${organizationId}/${draftId}/00000000-0000-4000-8000-000000000852.webp`,
    ]);
    expect(drafts.calls.delete).toHaveLength(1);
    expect(drafts.calls.is).toContainEqual(['published_seminar_id', null]);
    expect(drafts.calls.not).toContainEqual(['deletion_requested_at', 'is', null]);
  });

  it('archives a published seminar through the ownership-checked database function', async () => {
    const client = makeClient({}, { data: true, error: null });
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(archiveOrgSeminar('seminar-1')).resolves.toEqual({ ok: true, data: undefined });
    expect(client.rpc).toHaveBeenCalledWith('archive_org_seminar', { p_seminar_id: 'seminar-1' });
  });

  it('restarts cover pagination after removing a full page', async () => {
    const draftId = '00000000-0000-4000-8000-000000000861';
    const files = Array.from({ length: 105 }, (_, index) => ({ name: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}.png` }));
    let remaining = [...files];
    const list = vi.fn(async (_prefix: string, { offset, limit }: { offset: number; limit: number }) => ({ data: remaining.slice(offset, offset + limit), error: null }));
    const remove = vi.fn(async (paths: string[]) => {
      const names = new Set(paths.map((path) => path.split('/').at(-1)));
      remaining = remaining.filter((file) => !names.has(file.name));
      return { data: [], error: null };
    });
    const drafts = query({ data: { id: draftId }, error: null });
    const client = makeClient({ seminar_drafts: drafts }, { data: '00000000-0000-4000-8000-000000000821', error: null });
    client.storage.from = vi.fn(() => ({ list, remove })) as typeof client.storage.from;
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(deleteOrgDraft(draftId)).resolves.toMatchObject({ ok: true });
    expect(list.mock.calls.map(([, options]) => options.offset)).toEqual([0, 0, 0]);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(remaining).toHaveLength(0);
    expect(drafts.calls.delete).toHaveLength(1);
  });

  it('keeps a claimed draft for retry if cover cleanup fails', async () => {
    const draftId = '00000000-0000-4000-8000-000000000862';
    const drafts = query({ data: { id: draftId }, error: null });
    const list = vi.fn(async () => ({ data: [{ name: '00000000-0000-4000-8000-000000000863.png' }], error: null }));
    const remove = vi.fn(async () => ({ data: null, error: { message: 'storage unavailable' } }));
    const client = makeClient({ seminar_drafts: drafts }, { data: '00000000-0000-4000-8000-000000000821', error: null });
    client.storage.from = vi.fn(() => ({ list, remove })) as typeof client.storage.from;
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(deleteOrgDraft(draftId)).resolves.toMatchObject({ ok: false });
    expect(client.rpc).toHaveBeenCalledWith('begin_org_draft_deletion', { p_draft_id: draftId });
    expect(drafts.calls.delete).toHaveLength(0);
  });

  it('uploads a cover through the upload-seminar-cover Edge Function and returns publicUrl and objectPath', async () => {
    const objectPath = 'org-1/draft-1/00000000-0000-4000-8000-000000000851.png';
    const publicUrl = `https://project.test/storage/v1/object/public/seminar-covers/${objectPath}`;
    const client = makeClient({});
    client.functions.invoke.mockResolvedValue({ data: { publicUrl, objectPath }, error: null });
    mocked.getSupabaseClient.mockReturnValue(client);

    const file = new File(['cover'], 'cover.png', { type: 'image/png' });
    const result = await uploadOrgSeminarCover('draft-1', file);

    expect(client.storage.from).not.toHaveBeenCalled();
    expect(client.functions.invoke).toHaveBeenCalledOnce();
    const [functionName, options] = client.functions.invoke.mock.calls[0] as [string, { body: FormData }];
    expect(functionName).toBe('upload-seminar-cover');
    expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.get('draftId')).toBe('draft-1');
    expect(options.body.get('file')).toBeInstanceOf(File);
    expect(result).toEqual({ ok: true, data: { publicUrl, objectPath } });
  });

  it.each([
    ['image/gif', 1],
    ['image/png', 0],
    ['image/jpeg', 5 * 1024 * 1024 + 1],
  ])('rejects invalid cover files before invoking the Edge Function', async (type, size) => {
    const client = makeClient({});
    mocked.getSupabaseClient.mockReturnValue(client);
    const file = new File([new Uint8Array(size)], 'cover.bin', { type });

    await expect(uploadOrgSeminarCover('draft-1', file)).resolves.toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(client.functions.invoke).not.toHaveBeenCalled();
    expect(client.storage.from).not.toHaveBeenCalled();
  });

  it.each([
    ['not_found', 404],
    ['forbidden', 403],
    ['validation_failed', 400],
    ['session_expired', 401],
    ['network', 502],
  ] as const)('maps Edge Function %s errors from upload-seminar-cover', async (code, status) => {
    const client = makeClient({});
    client.functions.invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: new Response(JSON.stringify({ code }), { status, headers: { 'Content-Type': 'application/json' } }),
      },
    });
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(uploadOrgSeminarCover('draft-1', new File(['cover'], 'cover.png', { type: 'image/png' }))).resolves.toEqual({
      ok: false,
      error: { code },
    });
  });

  it('maps Edge Function transport failures to network without exposing a public URL', async () => {
    const client = makeClient({});
    client.functions.invoke.mockResolvedValue({
      data: null,
      error: { message: 'Failed to send a request to the Edge Function' },
    });
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(uploadOrgSeminarCover('draft-1', new File(['cover'], 'cover.png', { type: 'image/png' }))).resolves.toEqual({
      ok: false,
      error: { code: 'network' },
    });
  });

  it('removes a valid cover object only under the visible unpublished draft', async () => {
    const drafts = query({ data: { organization_id: '00000000-0000-4000-8000-000000000821' }, error: null });
    const remove = vi.fn(async () => ({ data: [], error: null }));
    const client = makeClient({ seminar_drafts: drafts });
    client.storage.from = vi.fn(() => ({ upload: vi.fn(), getPublicUrl: vi.fn(), remove })) as typeof client.storage.from;
    mocked.getSupabaseClient.mockReturnValue(client);
    const objectPath = '00000000-0000-4000-8000-000000000821/00000000-0000-4000-8000-000000000841/00000000-0000-4000-8000-000000000851.webp';

    await expect(removeOrgSeminarCover('00000000-0000-4000-8000-000000000841', objectPath)).resolves.toEqual({ ok: true, data: undefined });
    expect(client.storage.from).toHaveBeenCalledWith('seminar-covers');
    expect(remove).toHaveBeenCalledWith([objectPath]);
  });

  it('rejects removal outside the requested draft before calling Storage', async () => {
    const drafts = query({ data: { organization_id: 'org-1' }, error: null });
    const client = makeClient({ seminar_drafts: drafts });
    client.storage.from = vi.fn();
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(removeOrgSeminarCover('draft-1', 'org-2/draft-2/cover.png')).resolves.toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(client.storage.from).not.toHaveBeenCalled();
  });

  it('rejects non-versioned filenames even under the visible draft path', async () => {
    const organizationId = '00000000-0000-4000-8000-000000000821';
    const draftId = '00000000-0000-4000-8000-000000000841';
    const drafts = query({ data: { organization_id: organizationId }, error: null });
    const client = makeClient({ seminar_drafts: drafts });
    client.storage.from = vi.fn(() => ({ remove: vi.fn(async () => ({ data: [], error: null })) })) as typeof client.storage.from;
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(removeOrgSeminarCover(draftId, `${organizationId}/${draftId}/------------------------------------.png`)).resolves.toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(client.storage.from).not.toHaveBeenCalled();
  });

  it('returns the ticket only for the authenticated student active registration', async () => {
    const registrations = query({ data: {
      seminar_id: 'seminar-1', student_user_id: 'user-1', status: 'confirmed', registered_at: '2026-11-06T07:00:00Z',
    }, error: null });
    const profiles = query({ data: { student_id: '207000711' }, error: null });
    const client = makeClient({ registration_read_model: registrations, profiles });
    mocked.getSupabaseClient.mockReturnValue(client);

    const result = await getTicket('seminar-1');

    expect(registrations.calls.eq).toContainEqual(['seminar_id', 'seminar-1']);
    expect(registrations.calls.eq).toContainEqual(['student_user_id', 'user-1']);
    expect(profiles.calls.eq).toContainEqual(['id', 'user-1']);
    expect(result).toEqual({ ok: true, data: {
      seminarId: 'seminar-1', studentId: '207000711', issuedAt: '2026-11-06T07:00:00Z',
    } });
  });

  it.each(['registered', 'confirmed'])('allows an active %s registration', async (status) => {
    const registrations = query({ data: {
      seminar_id: 'seminar-1', student_user_id: 'user-1', status, registered_at: '2026-11-06T07:00:00Z',
    }, error: null });
    const profiles = query({ data: { student_id: '207000711' }, error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ registration_read_model: registrations, profiles }));

    expect(await getTicket('seminar-1')).toMatchObject({ ok: true, data: { studentId: '207000711' } });
  });

  it.each([
    null,
    { seminar_id: 'seminar-1', student_user_id: 'user-1', status: 'released', registered_at: '2026-11-06T07:00:00Z' },
    { seminar_id: 'seminar-1', student_user_id: 'user-1', status: 'cancelled', registered_at: '2026-11-06T07:00:00Z' },
  ])(
    'hides missing or released registrations', async (registration) => {
      mocked.getSupabaseClient.mockReturnValue(makeClient({
        registration_read_model: query({ data: registration, error: null }),
        profiles: query({ data: { student_id: '207000711' }, error: null }),
      }));

      expect(await getTicket('seminar-1')).toEqual({ ok: false, error: { code: 'not_found' } });
    },
  );

  it('requires a signed-in user before reading a ticket', async () => {
    const client = makeClient({});
    client.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    mocked.getSupabaseClient.mockReturnValue(client);

    expect(await getTicket('seminar-1')).toEqual({ ok: false, error: { code: 'session_expired' } });
    expect(client.from).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: '42501', message: 'permission denied' }, 'forbidden'],
    [{ code: '08006', message: 'connection failure' }, 'network'],
  ] as const)('maps ticket database errors %s', async (error, code) => {
    const registrations = query({ data: null, error });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ registration_read_model: registrations }));

    expect(await getTicket('seminar-1')).toEqual({ ok: false, error: { code } });
  });

  it('treats an unrecognized returned database error as a definite rejection', async () => {
    const registrations = query({ data: null, error: { code: 'PGRST204', message: 'unexpected database error' } });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ registration_read_model: registrations }));

    expect(await getTicket('seminar-1')).toEqual({ ok: false, error: { code: 'validation_failed' } });
  });

  it('uses the authoritative server sample for the history cutoff', async () => {
    const now = '2026-11-09T10:00:00.000Z';
    mocked.getServerTime.mockResolvedValue({ ok: true, data: { now } });
    const registrations = query({ data: [], error: null });
    const client = makeClient({ registration_read_model: registrations });
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(listHistory()).resolves.toMatchObject({ ok: true, data: { items: [] } });

    expect(mocked.getServerTime).toHaveBeenCalledOnce();
    expect(registrations.calls.lte).toContainEqual(['seminar_ends_at', '2026-11-09T09:00:00.000Z']);
  });

  it('does not use device time for history when the server clock is unavailable', async () => {
    mocked.getServerTime.mockResolvedValue({ ok: false, error: { code: 'network' } });
    const client = makeClient({});
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(listHistory()).resolves.toEqual({ ok: false, error: { code: 'network' } });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('reads only published catalog fields, maps the slot count, and returns a cursor', async () => {
    const catalog = query({ data: [seminarRow(), seminarRow({ id: 'seminar-2', reference: 'SEM-0002', starts_at: '2027-01-03T02:00:00.000Z' })], error: null });
    const registrations = query({ data: [], error: null });
    const client = makeClient({ seminars: catalog, registration_read_model: registrations });
    mocked.getSupabaseClient.mockReturnValue(client);

    const request: CursorPageRequest = { pageSize: 1, search: 'Systems' };
    const result = await listAvailableSeminars(request);

    expect(catalog.calls.eq).toContainEqual(['publication_status', 'published']);
    expect(catalog.calls.ilike).toContainEqual(['title', '%Systems%']);
    expect(String(catalog.calls.select?.[0]?.[0])).not.toContain('join_url');
    expect(result).toMatchObject({
      ok: true,
      data: {
        items: [{ seminar: { id: 'seminar-1', registeredCount: 12 }, registration: null }],
        nextCursor: expect.any(String),
      },
    });
  });

  it('returns configuration_error when Supabase is unavailable', async () => {
    mocked.getSupabaseClient.mockReturnValue(null);
    await expect(listAvailableSeminars()).resolves.toEqual({ ok: false, error: { code: 'configuration_error' } });
  });

  it('does not hide an authentication lookup failure as an anonymous catalog read', async () => {
    const catalog = query({ data: [seminarRow()], error: null });
    const registrations = query({ data: [], error: null });
    const client = makeClient({ seminars: catalog, registration_read_model: registrations });
    client.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Auth service unavailable' } });
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(listAvailableSeminars()).resolves.toEqual({ ok: false, error: { code: 'network' } });
  });

  it('maps the atomic registration capacity error', async () => {
    const client = makeClient({}, { data: null, error: { code: 'P0001', message: 'seminar_full' } });
    mocked.getSupabaseClient.mockReturnValue(client);

    await expect(registerForSeminar('seminar-1')).resolves.toEqual({ ok: false, error: { code: 'seminar_full' } });
    expect(client.rpc).toHaveBeenCalledWith('register_for_seminar', { p_seminar_id: 'seminar-1' });
  });

  it('maps a student registration with its server-derived status and seminar', async () => {
    const registrations = query({
      data: [{
        id: 'registration-1',
        seminar_id: 'seminar-1',
        student_user_id: 'user-1',
        reference: 'TKT-1',
        status: 'confirmed',
        registered_at: '2026-11-01T10:00:00.000Z',
        confirmed_at: '2026-11-01T10:05:00.000Z',
        attendance_ack_at: null,
        time_in_at: null,
        time_out_at: null,
      }],
      error: null,
    });
    const seminars = query({ data: [seminarRow()], error: null });
    const client = makeClient({ registration_read_model: registrations, seminars });
    mocked.getSupabaseClient.mockReturnValue(client);

    const result = await listMySeminars({ pageSize: 10 });

    expect(result).toMatchObject({
      ok: true,
      data: { items: [{ seminar: { id: 'seminar-1' }, registration: { reference: 'TKT-1', status: 'confirmed', confirmedAt: '2026-11-01T10:05:00.000Z' } }] },
    });
  });

  it('filters finished history in the database query before applying the cursor limit', async () => {
    mocked.getServerTime.mockResolvedValue({ ok: true, data: { now: '2026-11-09T10:00:00.000Z' } });
    const registrations = query({ data: [{
      id: 'registration-1', seminar_id: 'seminar-1', student_user_id: 'user-1', reference: 'TKT-1',
      status: 'confirmed', registered_at: '2026-11-01T10:00:00.000Z', confirmed_at: '2026-11-01T10:05:00.000Z',
      attendance_ack_at: null, time_in_at: null, time_out_at: null, seminar_ends_at: '2026-10-31T10:00:00.000Z',
    }], error: null });
    const seminars = query({ data: [seminarRow({ ends_at: '2026-10-31T10:00:00.000Z' })], error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ registration_read_model: registrations, seminars }));

    const result = await listHistory({ pageSize: 10 });

    expect(registrations.calls.lte?.[0]?.[0]).toBe('seminar_ends_at');
    expect(result).toMatchObject({ ok: true, data: { items: [{ seminar: { id: 'seminar-1' } }] } });
  });

  it('uses the same organization search fields as the listing UI and mock', async () => {
    const seminars = query({ data: [], error: null });
    const drafts = query({ data: [], error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ seminars, seminar_drafts: drafts }));

    await listOrgSeminars({
      seminars: { search: 'Speaker', pageSize: 10 },
      drafts: { search: 'Speaker', pageSize: 10 },
    });

    expect(seminars.calls.or).toContainEqual(['title.ilike."%Speaker%",speaker_name.ilike."%Speaker%",venue.ilike."%Speaker%",reference.ilike."%Speaker%",department.ilike."%Speaker%"']);
    expect(drafts.calls.is).toContainEqual(['published_seminar_id', null]);
    expect(drafts.calls.or).toContainEqual(['details->>title.ilike."%Speaker%",details->>speakerName.ilike."%Speaker%",details->>venue.ilike."%Speaker%",details->>department.ilike."%Speaker%"']);
  });

  it('returns an organization access error from row-level security', async () => {
    const seminars = query({ data: null, error: { code: '42501', message: 'permission denied' } });
    const drafts = query({ data: [], error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ seminars, seminar_drafts: drafts }));

    await expect(listOrgSeminars()).resolves.toEqual({ ok: false, error: { code: 'forbidden' } });
  });

  it('creates an edit draft through the organization-scoped RPC and preserves its private webinar URL', async () => {
    const draft = {
      id: 'draft-1',
      organization_id: 'org-1',
      editing_seminar_id: 'seminar-1',
      created_by: 'user-1',
      details: { seminarType: 'webinar', joinUrl: 'https://meet.example.test/private' },
      certificate_template: { backgroundUrl: 'private/template.png' },
      survey_definition: { sections: [] },
      created_at: '2026-11-01T10:00:00.000Z',
      updated_at: '2026-11-01T10:00:00.000Z',
    };
    const client = makeClient({}, { data: draft, error: null });
    mocked.getSupabaseClient.mockReturnValue(client);

    const result = await createOrgEditDraft('seminar-1');

    expect(client.rpc).toHaveBeenCalledWith('create_org_edit_draft', { p_seminar_id: 'seminar-1' });
    expect(result).toMatchObject({ ok: true, data: { editingSeminarId: 'seminar-1', details: { joinUrl: 'https://meet.example.test/private' }, certificate: { backgroundUrl: 'private/template.png' } } });
  });

  it.each([
    'Jan 1, 2026',
    '2026-01-01 (x)',
    '2026-01-01',
    '2026-01-01T00:00:00Z,id.eq.1',
    '2026-13-01T00:00:00Z',
  ])('rejects non-ISO-8601 cursor key %s', (key) => {
    const cursor = encodeURIComponent(JSON.stringify({
      key,
      id: '00000000-0000-4000-8000-000000000001',
    }));
    expect(decodeCursor(cursor)).toBe(false);
  });

  it.each([
    'seminar-1',
    '00000000-0000-4000-8000-000000000001,starts_at.gt.2000-01-01T00:00:00Z',
    '00000000-0000-4000-8000-00000000000',
    'not-a-uuid',
  ])('rejects non-UUID cursor id %s', (id) => {
    const cursor = encodeURIComponent(JSON.stringify({
      key: '2027-01-02T02:00:00.000Z',
      id,
    }));
    expect(decodeCursor(cursor)).toBe(false);
  });

  it.each([
    '2027-01-02T02:00:00.000Z',
    '2026-11-06T07:00:00Z',
    '2026-11-06T07:00:00.123456+00:00',
    '2026-11-06T07:00:00-08:00',
  ])('accepts valid ISO-8601 cursor key %s with UUID id', (key) => {
    const id = '00000000-0000-4000-8000-000000000001';
    const cursor = encodeURIComponent(JSON.stringify({ key, id }));
    expect(decodeCursor(cursor)).toEqual({ key, id });
  });

  it('rejects crafted cursor in listAvailableSeminars before querying Supabase', async () => {
    const client = makeClient({});
    mocked.getSupabaseClient.mockReturnValue(client);
    const badCursor = encodeURIComponent(JSON.stringify({
      key: 'Jan 1, 2026',
      id: '00000000-0000-4000-8000-000000000001',
    }));

    await expect(listAvailableSeminars({ cursor: badCursor })).resolves.toEqual({
      ok: false,
      error: { code: 'validation_failed' },
    });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('strips PostgREST .or(...) delimiters and backslashes in sanitizePostgrestSearch', () => {
    expect(sanitizePostgrestSearch('  "Speaker", (CCS)\\test  ')).toBe('Speaker CCStest');
    expect(sanitizePostgrestSearch('a",id.eq.1),title.ilike."b')).toBe('aid.eq.1title.ilike.b');
    expect(sanitizePostgrestSearch(',()\\"')).toBe('');
  });

  it('prevents PostgREST .or(...) filter injection in listOrgSeminars search', async () => {
    const seminars = query({ data: [], error: null });
    const drafts = query({ data: [], error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ seminars, seminar_drafts: drafts }));

    await listOrgSeminars({
      seminars: { search: 'foo",id.eq.00000000-0000-4000-8000-000000000001),title.ilike."bar\\', pageSize: 10 },
      drafts: { search: ',,,()\\"', pageSize: 10 },
    });

    const orClause = seminars.calls.or?.[0]?.[0] as string;
    expect(orClause).toBeDefined();
    expect(orClause).toContain('"%fooid.eq.00000000-0000-4000-8000-000000000001title.ilike.bar%"');
    expect(orClause).not.toContain('\\"');
    expect(orClause).not.toContain('(');
    expect(orClause).not.toContain(')');
    expect(drafts.calls.or).toHaveLength(0);
  });

  it('omits certificate_template and survey_definition from listOrgSeminars draft projection', async () => {
    const seminars = query({ data: [], error: null });
    const drafts = query({ data: [], error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ seminars, seminar_drafts: drafts }));

    await listOrgSeminars();

    const selectArg = drafts.calls.select?.[0]?.[0] as string;
    expect(selectArg).toBeDefined();
    expect(selectArg).not.toBe('*');
    expect(selectArg).not.toContain('certificate_template');
    expect(selectArg).not.toContain('survey_definition');
    expect(selectArg).toContain('details');
  });

  it('fetches full draft including certificate_template and survey_definition via getOrgSeminarDraft', async () => {
    const draftRow = {
      id: 'draft-1',
      organization_id: 'org-1',
      created_by: 'user-1',
      details: { title: 'Draft Title' },
      certificate_template: { backgroundUrl: 'data:image/png;base64,AAA' },
      survey_definition: { id: 's-1', version: 1, seminarId: 'draft-1', title: 'Eval', instructions: '', sections: [] },
      created_at: '2026-11-01T10:00:00.000Z',
      updated_at: '2026-11-01T10:00:00.000Z',
    };
    const drafts = query({ data: draftRow, error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ seminar_drafts: drafts }));

    const result = await getOrgSeminarDraft('draft-1');

    const selectArg = drafts.calls.select?.[0]?.[0] as string;
    expect(selectArg).toContain('certificate_template');
    expect(selectArg).toContain('survey_definition');
    expect(drafts.calls.eq).toContainEqual(['id', 'draft-1']);
    expect(drafts.calls.is).toContainEqual(['published_seminar_id', null]);
    expect(result).toMatchObject({
      ok: true,
      data: {
        id: 'draft-1',
        certificate: { backgroundUrl: 'data:image/png;base64,AAA' },
        survey: { id: 's-1' },
      },
    });
  });

  it('returns not_found from getOrgSeminarDraft when no unpublished draft matches', async () => {
    const drafts = query({ data: null, error: null });
    mocked.getSupabaseClient.mockReturnValue(makeClient({ seminar_drafts: drafts }));

    await expect(getOrgSeminarDraft('missing-draft')).resolves.toEqual({
      ok: false,
      error: { code: 'not_found' },
    });
  });
});
