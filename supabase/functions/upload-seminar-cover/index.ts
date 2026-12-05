import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildCorsHeaders } from '../_shared/cors.ts';
import { canOrgMemberWrite, isUuid, MAX_SEMINAR_COVER_BYTES, validateCoverBytes } from './validation.ts';

const SEMINAR_COVER_BUCKET = 'seminar-covers';

function jsonResponse(body: Record<string, unknown>, status: number, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request) => {
  const corsHeaders = buildCorsHeaders(request);
  const respond = (body: Record<string, unknown>, status: number) => jsonResponse(body, status, corsHeaders);

  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return respond({ code: 'validation_failed' }, 405);

  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_SEMINAR_COVER_BYTES + 512 * 1024) {
    return respond({ code: 'validation_failed' }, 400);
  }

  try {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return respond({ code: 'session_expired' }, 401);

  const projectUrl = Deno.env.get('SUPABASE_URL');
  const publishableKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!projectUrl || !publishableKey || !serviceRoleKey) return respond({ code: 'configuration_error' }, 500);

  const sessionClient = createClient(projectUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error: userError } = await sessionClient.auth.getUser();
  if (userError || !user) return respond({ code: 'session_expired' }, 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return respond({ code: 'validation_failed' }, 400);
  }

  const draftId = form.get('draftId');
  const organizationId = form.get('organizationId');
  const file = form.get('file');
  if (
    !isUuid(draftId)
    || (organizationId !== null && !isUuid(organizationId))
    || !(file instanceof File)
    || file.size < 1
    || file.size > MAX_SEMINAR_COVER_BYTES
  ) {
    return respond({ code: 'validation_failed' }, 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateCoverBytes(bytes);
  if (!validation.ok) return respond({ code: validation.code }, 400);

  const adminClient = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const normalizedDraftId = draftId.toLowerCase();
  const normalizedOrganizationId = organizationId !== null ? organizationId.toLowerCase() : null;

  const { data: draft, error: draftError } = await adminClient
    .from('seminar_drafts')
    .select('id, organization_id')
    .eq('id', normalizedDraftId)
    .is('published_seminar_id', null)
    .is('deletion_requested_at', null)
    .maybeSingle();
  if (draftError) return respond({ code: 'network' }, 502);
  if (!draft) return respond({ code: 'not_found' }, 404);
  if (normalizedOrganizationId !== null && draft.organization_id !== normalizedOrganizationId) {
    return respond({ code: 'not_found' }, 404);
  }

  const { data: membership, error: membershipError } = await adminClient
    .from('organization_memberships')
    .select('organization_id, position')
    .eq('organization_id', draft.organization_id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .eq('role', 'org_member')
    .maybeSingle();
  if (membershipError) return respond({ code: 'network' }, 502);
  if (!membership) return respond({ code: 'not_found' }, 404);
  if (!canOrgMemberWrite(membership.position)) return respond({ code: 'forbidden' }, 403);

  const objectPath = `${draft.organization_id}/${draft.id}/${crypto.randomUUID()}.${validation.format.extension}`;
  const storage = adminClient.storage.from(SEMINAR_COVER_BUCKET);
  const { error: uploadError } = await storage.upload(objectPath, bytes, {
    contentType: validation.format.contentType,
    upsert: false,
  });
  if (uploadError) return respond({ code: 'network' }, 502);

  const publicUrl = storage.getPublicUrl(objectPath).data.publicUrl;
  if (!publicUrl) {
    const { error: removeError } = await storage.remove([objectPath]);
    if (removeError) console.error('Failed to remove orphaned seminar cover object:', objectPath, removeError);
    return respond({ code: 'network' }, 502);
  }

  return respond({ objectPath, publicUrl }, 201);
  } catch {
    return respond({ code: 'network' }, 502);
  }
});
