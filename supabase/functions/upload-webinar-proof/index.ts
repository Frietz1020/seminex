import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildCorsHeaders } from '../_shared/cors.ts';
import { isCertificateRasterWithinLimits } from '../_shared/certificateImage.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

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
  if (Number.isFinite(contentLength) && contentLength > MAX_PROOF_BYTES + 512 * 1024) {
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
  const seminarIdRaw = form.get('seminarId');
  const kind = form.get('kind');
  const idempotencyKeyRaw = form.get('idempotencyKey');
  const file = form.get('file');
  if (typeof seminarIdRaw !== 'string' || !UUID_REGEX.test(seminarIdRaw)
    || (kind !== 'time_in' && kind !== 'time_out')
    || typeof idempotencyKeyRaw !== 'string' || !UUID_REGEX.test(idempotencyKeyRaw)
    || !(file instanceof File) || file.size < 1 || file.size > MAX_PROOF_BYTES) {
    return respond({ code: 'validation_failed' }, 400);
  }
  const seminarId = seminarIdRaw.toLowerCase();
  const idempotencyKey = idempotencyKeyRaw.toLowerCase();

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPng = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e
    && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isPng && !isJpeg) return respond({ code: 'validation_failed' }, 400);
  const detectedMime = isPng ? 'image/png' : 'image/jpeg';
  if (!isCertificateRasterWithinLimits(detectedMime, bytes)) {
    return respond({ code: 'validation_failed' }, 400);
  }

  const adminClient = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Pre-check idempotency and eligibility before uploading up to 5 MB to storage.
  const { data: existingProof, error: existingProofError } = await adminClient
    .from('webinar_proofs')
    .select('*')
    .eq('student_user_id', user.id)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();
  if (existingProofError) return respond({ code: 'network' }, 502);
  if (existingProof) return respond({ proof: existingProof }, 201);

  const { data: seminar, error: seminarError } = await adminClient
    .from('seminars')
    .select('starts_at, ends_at')
    .eq('id', seminarId)
    .eq('seminar_type', 'webinar')
    .eq('publication_status', 'published')
    .maybeSingle();
  if (seminarError) return respond({ code: 'network' }, 502);
  if (!seminar) return respond({ code: 'not_available' }, 409);

  const { data: registration, error: registrationError } = await adminClient
    .from('registrations')
    .select('id, time_in_at, time_out_at')
    .eq('seminar_id', seminarId)
    .eq('student_user_id', user.id)
    .eq('status', 'confirmed')
    .maybeSingle();
  if (registrationError) return respond({ code: 'network' }, 502);
  if (!registration) return respond({ code: 'forbidden' }, 403);

  const nowMs = Date.now();
  const startsAtMs = Date.parse(seminar.starts_at);
  const endsAtMs = Date.parse(seminar.ends_at);
  if (kind === 'time_in') {
    if (nowMs < startsAtMs || nowMs > endsAtMs || registration.time_in_at !== null) {
      return respond({ code: 'not_available' }, 409);
    }
  } else if (
    nowMs < endsAtMs - 15 * 60 * 1000
    || nowMs > endsAtMs + 60 * 60 * 1000
    || registration.time_out_at !== null
  ) {
    return respond({ code: 'not_available' }, 409);
  }

  const { data: activeProof, error: activeProofError } = await adminClient
    .from('webinar_proofs')
    .select('id')
    .eq('registration_id', registration.id)
    .eq('kind', kind)
    .in('status', ['pending', 'approved'])
    .limit(1)
    .maybeSingle();
  if (activeProofError) return respond({ code: 'network' }, 502);
  if (activeProof) return respond({ code: 'conflict' }, 409);

  const contentType = isPng ? 'image/png' : 'image/jpeg';
  const extension = isPng ? 'png' : 'jpg';
  const objectPath = `${user.id}/${seminarId}/${crypto.randomUUID()}.${extension}`;

  const { error: uploadError } = await adminClient.storage.from('webinar-proofs').upload(objectPath, bytes, {
    contentType,
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) return respond({ code: 'network' }, 502);

  let proof: unknown;
  let proofError: { message: string } | null = null;
  try {
    const result = await adminClient.rpc('register_webinar_proof', {
      p_student_user_id: user.id,
      p_seminar_id: seminarId,
      p_kind: kind,
      p_object_path: objectPath,
      p_content_type: contentType,
      p_byte_size: bytes.byteLength,
      p_idempotency_key: idempotencyKey,
    });
    proof = result.data;
    proofError = result.error;
  } catch {
    const { error: removeError } = await adminClient.storage.from('webinar-proofs').remove([objectPath]);
    if (removeError) console.error('Failed to remove orphaned webinar proof object:', objectPath, removeError);
    return respond({ code: 'network' }, 502);
  }
  if (proofError) {
    const { error: removeError } = await adminClient.storage.from('webinar-proofs').remove([objectPath]);
    if (removeError) console.error('Failed to remove orphaned webinar proof object:', objectPath, removeError);
    const lowerMessage = proofError.message.toLowerCase();
    const code = ['forbidden', 'not_available', 'conflict', 'validation_failed'].find((candidate) => lowerMessage.includes(candidate)) ?? 'network';
    const status = code === 'forbidden' ? 403 : code === 'not_available' || code === 'conflict' ? 409 : code === 'validation_failed' ? 400 : 502;
    return respond({ code }, status);
  }

  if (proof && typeof proof === 'object' && 'object_path' in proof && proof.object_path !== objectPath) {
    const { error: removeError } = await adminClient.storage.from('webinar-proofs').remove([objectPath]);
    if (removeError) console.error('Failed to remove duplicate webinar proof object:', objectPath, removeError);
  }

  return respond({ proof }, 201);
  } catch {
    return respond({ code: 'network' }, 502);
  }
});
