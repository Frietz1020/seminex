import { buildCorsHeaders } from './cors.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test('echoes exact allowed origin from default allowlist and sets Vary: Origin', () => {
  for (const origin of ['https://seminex.vercel.app', 'http://localhost:5173', 'http://127.0.0.1:5173']) {
    const request = new Request('https://example.supabase.co/functions/v1/test', {
      headers: { Origin: origin },
    });
    const headers = buildCorsHeaders(request, null);
    assert(headers['Access-Control-Allow-Origin'] === origin, `Expected origin ${origin} to be echoed`);
    assert(headers['Vary'] === 'Origin', 'Expected Vary: Origin header');
  }
});

Deno.test('omits Access-Control-Allow-Origin for disallowed or missing origins and never emits wildcard', () => {
  const disallowed = new Request('https://example.supabase.co/functions/v1/test', {
    headers: { Origin: 'https://evil.example' },
  });
  const disallowedHeaders = buildCorsHeaders(disallowed, null);
  assert(!('Access-Control-Allow-Origin' in disallowedHeaders), 'Expected disallowed origin to omit ACAO');
  assert(disallowedHeaders['Vary'] === 'Origin', 'Expected Vary: Origin for disallowed origin');

  const missing = new Request('https://example.supabase.co/functions/v1/test');
  const missingHeaders = buildCorsHeaders(missing, null);
  assert(!('Access-Control-Allow-Origin' in missingHeaders), 'Expected missing origin to omit ACAO');
  assert(missingHeaders['Vary'] === 'Origin', 'Expected Vary: Origin for missing origin');
});

Deno.test('respects custom ALLOWED_ORIGINS and ignores wildcard entries', () => {
  const allowed = new Request('https://example.supabase.co/functions/v1/test', {
    headers: { Origin: 'https://staging.seminex.app' },
  });
  const headers = buildCorsHeaders(allowed, ' https://staging.seminex.app , * ');
  assert(headers['Access-Control-Allow-Origin'] === 'https://staging.seminex.app', 'Expected custom origin to be echoed');

  const wildcardCheck = new Request('https://example.supabase.co/functions/v1/test', {
    headers: { Origin: 'https://other.example' },
  });
  const wildcardHeaders = buildCorsHeaders(wildcardCheck, '*');
  assert(!('Access-Control-Allow-Origin' in wildcardHeaders), 'Expected wildcard in ALLOWED_ORIGINS to be ignored');
});
