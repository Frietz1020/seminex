export const DEFAULT_ALLOWED_ORIGINS = 'https://seminex.vercel.app,http://localhost:5173,http://127.0.0.1:5173';

export function parseAllowedOrigins(raw?: string | null): Set<string> {
  const source = raw && raw.trim().length > 0 ? raw : DEFAULT_ALLOWED_ORIGINS;
  return new Set(
    source
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0 && origin !== '*'),
  );
}

export function buildCorsHeaders(
  request: Request,
  allowedOriginsEnv?: string | null,
): Record<string, string> {
  const envValue = allowedOriginsEnv !== undefined
    ? allowedOriginsEnv
    : (typeof Deno !== 'undefined' ? Deno.env.get('ALLOWED_ORIGINS') : undefined);
  const allowedOrigins = parseAllowedOrigins(envValue);
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}
