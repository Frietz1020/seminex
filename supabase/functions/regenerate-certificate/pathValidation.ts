const LOWERCASE_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Normalizes a registration UUID to lowercase for Postgres uuid::text comparison and storage paths. */
export function normalizeRegistrationId(registrationId: string): string {
  return registrationId.toLowerCase();
}

/** Validates that an issuance object_path matches either the initial PDF or a versioned regeneration PDF. */
export function isValidCertificateObjectPath(objectPath: string, seminarId: string, registrationId: string): boolean {
  const normalizedSeminarId = seminarId.toLowerCase();
  const normalizedRegistrationId = normalizeRegistrationId(registrationId);
  if (!LOWERCASE_UUID_REGEX.test(normalizedSeminarId) || !LOWERCASE_UUID_REGEX.test(normalizedRegistrationId)) {
    return false;
  }

  const basePath = `${normalizedSeminarId}/${normalizedRegistrationId}`;
  if (objectPath === `${basePath}.pdf`) {
    return true;
  }

  const prefix = `${basePath}/`;
  const suffix = '.pdf';
  if (!objectPath.startsWith(prefix) || !objectPath.endsWith(suffix)) {
    return false;
  }

  const requestIdPart = objectPath.slice(prefix.length, -suffix.length);
  return LOWERCASE_UUID_REGEX.test(requestIdPart);
}
