import { isValidCertificateObjectPath, normalizeRegistrationId } from './pathValidation.ts';

function assert(condition: unknown, message = 'Assertion failed'): asserts condition {
  if (!condition) throw new Error(message);
}

const SEMINAR_ID = '00000000-0000-4000-8000-00000000093a';
const REGISTRATION_ID = '00000000-0000-4000-8000-00000000095b';
const REQUEST_ID_1 = '11111111-1111-4111-8111-abcdef111111';
const REQUEST_ID_2 = '22222222-2222-4222-8222-abcdef222222';
const REQUEST_ID_3 = '33333333-3333-4333-8333-abcdef333333';
const OTHER_SEMINAR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_REGISTRATION_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

Deno.test('(a) accepts initial issued certificate objectPath', () => {
  const path = `${SEMINAR_ID}/${REGISTRATION_ID}.pdf`;
  assert(isValidCertificateObjectPath(path, SEMINAR_ID, REGISTRATION_ID));
});

Deno.test('(b) accepts regenerated versioned certificate objectPath', () => {
  const path = `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1}.pdf`;
  assert(isValidCertificateObjectPath(path, SEMINAR_ID, REGISTRATION_ID));
});

Deno.test('(c) supports 1st, 2nd, and 3rd consecutive regenerations', () => {
  const paths = [
    `${SEMINAR_ID}/${REGISTRATION_ID}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_2}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_3}.pdf`,
  ];

  for (const path of paths) {
    assert(
      isValidCertificateObjectPath(path, SEMINAR_ID, REGISTRATION_ID),
      `Expected path to be valid for regeneration: ${path}`,
    );
  }
});

Deno.test('(d) normalizes uppercase registrationId and supports 3rd consecutive regeneration with uppercase UUID', () => {
  const upperRegistrationId = 'ABCDEF12-3456-4789-ABCD-EF1234567890';
  const normalizedRegistrationId = normalizeRegistrationId(upperRegistrationId);
  assert(normalizedRegistrationId === 'abcdef12-3456-4789-abcd-ef1234567890');

  const upperSeminarId = SEMINAR_ID.toUpperCase();
  const thirdRegenObjectPath = `${SEMINAR_ID}/${normalizedRegistrationId}/${REQUEST_ID_2}.pdf`;

  assert(isValidCertificateObjectPath(thirdRegenObjectPath, SEMINAR_ID, upperRegistrationId));
  assert(isValidCertificateObjectPath(thirdRegenObjectPath, upperSeminarId, upperRegistrationId));
  assert(isValidCertificateObjectPath(`${SEMINAR_ID}/${normalizedRegistrationId}.pdf`, upperSeminarId, upperRegistrationId));
});

Deno.test('(e) rejects path traversal, extra segments, mismatched IDs, and non-UUID filenames', () => {
  const invalidPaths = [
    '',
    `../${SEMINAR_ID}/${REGISTRATION_ID}.pdf`,
    `${SEMINAR_ID}/../${REGISTRATION_ID}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/../${REQUEST_ID_1}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/extra/${REQUEST_ID_1}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1}/extra.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1}/${REQUEST_ID_2}.pdf`,
    `${OTHER_SEMINAR_ID}/${REGISTRATION_ID}.pdf`,
    `${OTHER_SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1}.pdf`,
    `${SEMINAR_ID}/${OTHER_REGISTRATION_ID}.pdf`,
    `${SEMINAR_ID}/${OTHER_REGISTRATION_ID}/${REQUEST_ID_1}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/not-a-uuid.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/------------------------------------.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1.toUpperCase()}.pdf`,
    `${SEMINAR_ID.toUpperCase()}/${REGISTRATION_ID}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID.toUpperCase()}.pdf`,
    `${SEMINAR_ID}/${REGISTRATION_ID}`,
    `${SEMINAR_ID}/${REGISTRATION_ID}.PDF`,
    `${SEMINAR_ID}/${REGISTRATION_ID}/${REQUEST_ID_1}.pdf.exe`,
    `${SEMINAR_ID}\\${REGISTRATION_ID}.pdf`,
  ];

  for (const invalidPath of invalidPaths) {
    assert(
      !isValidCertificateObjectPath(invalidPath, SEMINAR_ID, REGISTRATION_ID),
      `Expected path to be rejected: ${invalidPath}`,
    );
  }

  assert(!isValidCertificateObjectPath(`${SEMINAR_ID}/${REGISTRATION_ID}.pdf`, '../evil', REGISTRATION_ID));
  assert(!isValidCertificateObjectPath(`${SEMINAR_ID}/${REGISTRATION_ID}.pdf`, SEMINAR_ID, '../evil'));
});
