import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type ApiErrorCode, type Block, type Profile, type Program, type YearLevel } from '../../../api/client';
import { Alert } from '../../../components/ui/Alert';
import { InlineError } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { Button } from '../../../components/ui/Button';
import { Icon } from '../../../components/ui/Icon';
import { BrandPanel } from '../../../components/auth/BrandPanel';
import { OtpField } from '../../../components/auth/OtpField';
import { StepProgress } from '../../../components/auth/StepProgress';
import { BrandMark } from '../../../components/shell/BrandMark';
import { PasswordField } from '../../../components/ui/PasswordField';
import { PasswordRules } from '../../../components/auth/PasswordRules';
import { StudentIdField } from '../../../components/auth/StudentIdField';
import { SelectField } from '../../../components/ui/SelectField';
import { TextField } from '../../../components/ui/TextField';
import { BLOCKS, PROGRAMS, YEAR_LEVELS, programLabel, yearLevelLabel, blockLabel } from '../../../data/academic';
import { getAcademicPeriod } from '../../seminars/academicPeriod';
import { useNow } from '../../../hooks/useNow';
import { useOnlineStatus } from '../../../hooks/useOnlineStatus';
import { useSession } from '../../../session/useSession';
import { sanitizeMiddleInitial, validateNewPassword, validateRequiredName, validateSelection, validateStudentId } from '../validation';

type Step = 1 | 2 | 3;
type Values = { studentId: string; firstName: string; lastName: string; middleInitial: string; program: string; yearLevel: string; block: string; password: string; organization: string; role: string };
type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

const INITIAL: Values = { studentId: '', firstName: '', lastName: '', middleInitial: '', program: '', yearLevel: '', block: '', password: '', organization: '', role: '' };
const ROLES = [
  'President', 'Vice President', 'Secretary / Documentation Officer', 'Treasurer', 'Auditor',
  'Committee Head / Event Director', 'Public Relations Officer',
].map((label) => ({ value: label, label }));

function validate(field: Field, values: Values): string | undefined {
  switch (field) {
    case 'studentId': return validateStudentId(values.studentId);
    case 'firstName': return validateRequiredName(values.firstName, 'First name');
    case 'lastName': return validateRequiredName(values.lastName, 'Last name');
    case 'program': return validateSelection(values.program, 'Program');
    case 'yearLevel': return validateSelection(values.yearLevel, 'Year level');
    case 'block': return validateSelection(values.block, 'Block');
    case 'password': return validateNewPassword(values.password);
    case 'organization': return validateSelection(values.organization, 'Organization');
    case 'role': return validateSelection(values.role, 'Role');
    default: return undefined;
  }
}

export default function OrganizationSignUpPage() {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const session = useSession();
  const verifiedIncompleteSignup = Boolean(
    session && session.role !== 'adviser' && session.onboardingComplete === false,
  );
  // Older cached identities may not include onboardingComplete; preserve their existing applicant path.
  const applicantSession = Boolean(
    session && session.role !== 'adviser' && session.onboardingComplete !== false,
  );
  const applicantProfile = useResource<Profile | null>(
    () => applicantSession ? api.getProfile() : Promise.resolve({ ok: true as const, data: null }),
    `org-signup-profile-${session?.studentId ?? 'none'}`,
  );
  const now = useNow();
  const period = now === null ? null : getAcademicPeriod(now);
  const { state: orgState, reload: reloadOrgs } = useResource(() => api.listOrganizations(), 'organizations');
  const organizations = orgState.status === 'success' ? orgState.data.map((item) => ({ value: item.id, label: item.name })) : [];
  const [step, setStep] = useState<Step>(applicantSession ? 3 : verifiedIncompleteSignup ? 2 : 1);
  const [edits, setEdits] = useState<Partial<Values>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<ApiErrorCode | null>(null);
  const [pending, setPending] = useState(false);
  const [otpVerified, setOtpVerified] = useState(verifiedIncompleteSignup);
  const [otpError, setOtpError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const consentRef = useRef<HTMLInputElement>(null);
  const offlineRef = useRef<HTMLDivElement>(null);

  useEffect(() => { document.title = 'Organization sign up - Seminex'; }, []);

  const loadedApplicantProfile =
    applicantSession && applicantProfile.state.status === 'success'
      ? applicantProfile.state.data
      : null;

  const values: Values = {
    ...INITIAL,
    ...(verifiedIncompleteSignup && session ? { studentId: session.studentId } : {}),
    ...(loadedApplicantProfile
      ? {
          studentId: loadedApplicantProfile.studentId,
          firstName: loadedApplicantProfile.firstName,
          lastName: loadedApplicantProfile.lastName,
          middleInitial: loadedApplicantProfile.middleInitial,
          program: loadedApplicantProfile.program,
          yearLevel: String(loadedApplicantProfile.yearLevel),
          block: loadedApplicantProfile.block,
        }
      : {}),
    ...edits,
  };

  function setField(field: Field, value: string) {
    const next = { ...values, [field]: value };
    setEdits((current) => ({ ...current, [field]: value }));
    if (field === 'studentId' && value !== values.studentId) {
      setOtpVerified(false);
      setOtpError('');
    }
    if (errors[field]) setErrors((current) => ({ ...current, [field]: validate(field, next) }));
  }

  function validateFields(fields: Field[]): boolean {
    const next: Errors = {};
    fields.forEach((field) => { next[field] = validate(field, values); });
    setErrors((current) => ({ ...current, ...next }));
    return fields.every((field) => !next[field]);
  }

  function continueStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 1) {
      if (!validateFields(['studentId', 'password'])) return;
      if (!otpVerified) {
        setOtpError('Send and verify an OTP to continue.');
        return;
      }
      setStep(2);
      return;
    }
    const fields: Field[] = ['firstName', 'lastName', 'program', 'yearLevel', 'block'];
    if (validateFields(fields)) setStep(3);
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateFields(['organization', 'role'])) return;
    if (!acceptedTerms) {
      setTermsError('Agree to the Terms of Use and Privacy Policy before submitting.');
      consentRef.current?.focus();
      return;
    }
    if (!applicantSession && !otpVerified) {
      setOtpError('Verify the OTP before creating your organization request.');
      setStep(1);
      return;
    }
    if (!online) { offlineRef.current?.focus(); return; }
    setFailure(null);
    setPending(true);
    const organization = { organizationId: values.organization, position: values.role };
    if (applicantSession) {
      const request = await api.submitOrgAccessRequest({
          ...organization,
          fullName: [values.firstName.trim(), values.middleInitial && `${values.middleInitial}.`, values.lastName.trim()].filter(Boolean).join(' '),
        })
      setPending(false);
      if (request.ok) navigate('/organization/request-status', { replace: true });
      else setFailure(request.error.code);
      return;
    }
    const result = await api.orgSignUp(
      {
        studentId: values.studentId,
        password: values.password,
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        middleInitial: values.middleInitial,
        program: values.program as Program,
        yearLevel: Number(values.yearLevel) as YearLevel,
        block: values.block as Block,
      },
      organization,
    );
    setPending(false);
    if (result.ok) {
      try { window.sessionStorage.setItem('seminex.auth.returnTo', '/organization/sign-in'); } catch { /* Route state remains available in this tab. */ }
      navigate('/organization/sign-in', { replace: true });
    }
    else if (result.error.code === 'student_id_taken') setErrors((current) => ({ ...current, studentId: 'An account already exists for this Student ID. Sign in, or check the number and try again.' }));
    else setFailure(result.error.code);
  }

  const organizationLabel = organizations.find((item) => item.value === values.organization)?.label;
  const identityName = [values.firstName, values.middleInitial && `${values.middleInitial}.`, values.lastName].filter(Boolean).join(' ');
  const personalFields: Field[] = ['firstName', 'lastName', 'program', 'yearLevel', 'block'];
  const stepTitle = step === 1 ? 'Create Officer Account' : step === 2 ? 'Personal Information' : 'Your Organization';

  return (
    <div className="min-h-dvh bg-cream-50 md:flex">
      <BrandPanel
        message="Create and streamline your organization's seminars with Seminex."
        supportingText="Coordinate events, manage registrations, and support student participation in one place."
      />

      <main className="flex min-h-dvh flex-1 items-center justify-center px-5 py-8 sm:px-10 md:py-12">
        <div className="w-full max-w-[560px]">
          <header className="mb-4">
            <Link to="/organization/sign-in" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-charcoal-700 hover:text-maroon"><Icon name="arrow_back" size={16} />Back to sign in</Link>
          </header>
          <div className="mb-6 flex items-center gap-3 md:hidden"><BrandMark size={40} /><span><p className="font-heading text-xl font-bold text-charcoal-900">Seminex</p><p className="font-caption text-caption text-burnt">CCS Gordon College</p></span></div>
          <h1 className="font-heading text-2xl font-bold text-charcoal-900 md:text-3xl">{stepTitle}</h1>
          <p className="mt-2 text-sm leading-relaxed text-charcoal-700">Create and streamline your organization's seminars, coordinate events, and support student participation with Seminex.</p>

          {!applicantSession && (
            <div className="mt-5">
              <StepProgress
                current={step}
                steps={[
                  { step: 1, label: 'Credentials' },
                  { step: 2, label: 'Personal' },
                  { step: 3, label: 'Organization' },
                ]}
                onSelect={(item) => {
                  if (item === 1) setStep(1);
                  else if (item === 2 && otpVerified) setStep(2);
                  else if (item === 3 && (applicantSession || (otpVerified && validateFields(personalFields)))) setStep(3);
                }}
              />
            </div>
          )}

          {!online && <div className="mb-4"><Alert ref={offlineRef} variant="neutral" role="status" icon="cloud_off" title="You are offline">Connect to the internet to create your account. Your entries are kept.</Alert></div>}
          {failure === 'network' && online && <div className="mb-4"><Alert variant="error" icon="warning" title="Connection problem">Seminex could not be reached. Check your connection and try again.</Alert></div>}

          {applicantSession && (applicantProfile.state.status === 'loading' || (applicantProfile.state.status === 'success' && !applicantProfile.state.data)) ? (
            <p role="status" className="rounded-xl border border-border-subtle bg-surface-card p-5 text-sm text-charcoal-700">Loading your applicant profile…</p>
          ) : applicantSession && applicantProfile.state.status === 'error' ? (
            <InlineError onRetry={applicantProfile.reload}>Your applicant profile could not be loaded.</InlineError>
          ) : step === 1 ? (
            <form noValidate onSubmit={continueStep} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-6">
              <section className="space-y-4">
                <div className="border-b border-border-subtle pb-3"><h2 className="font-heading text-lg font-bold text-charcoal-900">Credentials and OTP</h2></div>
                <StudentIdField id="org-signup-student-id" value={values.studentId} error={errors.studentId} onChange={(value) => setField('studentId', value)} onBlur={() => setErrors((current) => ({ ...current, studentId: validate('studentId', values) }))} />
                <OtpField key={values.studentId} id="org-signup-otp" studentId={values.studentId} password={values.password} verified={otpVerified} onVerifiedChange={(verified) => { setOtpVerified(verified); if (verified) setOtpError(''); }} />
                <div><PasswordField id="org-signup-password" label="Account password" required autoComplete="new-password" value={values.password} error={errors.password} onChange={(value) => setField('password', value)} onBlur={() => setErrors((current) => ({ ...current, password: validate('password', values) }))} /><PasswordRules password={values.password} /></div>
              </section>
              {!otpVerified && otpError && <p role="alert" className="text-sm font-medium text-danger-ink">{otpError}</p>}
              <Button type="submit" icon={<Icon name="arrow_forward" size={16} />}>Continue to personal information</Button>
            </form>
          ) : step === 2 ? (
            <form noValidate onSubmit={continueStep} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-6">
              <section className="space-y-4">
                <div className="border-b border-border-subtle pb-3"><h2 className="font-heading text-lg font-bold text-charcoal-900">Personal information</h2></div>
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-12 sm:col-span-5"><TextField id="org-signup-last-name" label="Last name" required autoComplete="family-name" value={values.lastName} error={errors.lastName} onChange={(value) => setField('lastName', value)} onBlur={() => setErrors((current) => ({ ...current, lastName: validate('lastName', values) }))} /></div>
                  <div className="col-span-8 sm:col-span-5"><TextField id="org-signup-first-name" label="First name" required autoComplete="given-name" value={values.firstName} error={errors.firstName} onChange={(value) => setField('firstName', value)} onBlur={() => setErrors((current) => ({ ...current, firstName: validate('firstName', values) }))} /></div>
                  <div className="col-span-4 sm:col-span-2"><TextField id="org-signup-mi" label="M.I." autoComplete="additional-name" value={values.middleInitial} onChange={(value) => setField('middleInitial', sanitizeMiddleInitial(value))} /></div>
                </div>
                <SelectField id="org-signup-program" label="Academic program" required placeholder="Select CCS degree program" options={PROGRAMS} value={values.program} error={errors.program} onChange={(value) => setField('program', value)} onBlur={() => setErrors((current) => ({ ...current, program: validate('program', values) }))} />
                <div className="grid grid-cols-2 gap-3"><SelectField id="org-signup-year" label="Year level" required placeholder="Select year" options={YEAR_LEVELS} value={values.yearLevel} error={errors.yearLevel} onChange={(value) => setField('yearLevel', value)} onBlur={() => setErrors((current) => ({ ...current, yearLevel: validate('yearLevel', values) }))} /><SelectField id="org-signup-block" label="Assigned block" required placeholder="Select block" options={BLOCKS} value={values.block} error={errors.block} onChange={(value) => setField('block', value)} onBlur={() => setErrors((current) => ({ ...current, block: validate('block', values) }))} /></div>
              </section>
              <Button type="submit" icon={<Icon name="arrow_forward" size={16} />}>Continue to your organization</Button>
              <Button variant="secondary" onClick={() => setStep(1)} icon={<Icon name="arrow_back" size={16} />}>Back to credentials</Button>
            </form>
          ) : (
            <form noValidate onSubmit={submitRequest} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-6">
              <div className="border-b border-border-subtle pb-3"><h2 className="font-heading text-lg font-bold text-charcoal-900">Your Organization</h2><p className="mt-1 text-sm text-charcoal-700">Choose the organization and appointed role you represent.</p></div>
              <div className="rounded-xl bg-surface-container-low p-4"><p className="font-caption text-caption font-semibold text-text-subtle">Account identity</p><p className="mt-1 font-semibold text-charcoal-900">{identityName || 'Your name'}, {values.studentId || 'Student ID'}</p><p className="mt-1 text-sm text-text-secondary">{values.program ? programLabel(values.program as Program) : 'Program'}, {values.yearLevel ? yearLevelLabel(Number(values.yearLevel) as YearLevel) : 'Year level'}, {values.block ? blockLabel(values.block as Block) : 'Block'}</p></div>
              {orgState.status === 'error' && <InlineError onRetry={reloadOrgs}>Organizations could not be loaded.</InlineError>}
              <SelectField id="org-signup-organization" label="Student organization" required placeholder={orgState.status === 'loading' ? 'Loading organizations' : 'Select your organization'} disabled={orgState.status !== 'success'} options={organizations} value={values.organization} error={errors.organization} onChange={(value) => setField('organization', value)} />
              <SelectField id="org-signup-role" label="Constitutional role" required placeholder="Select your official role" options={ROLES} value={values.role} error={errors.role} onChange={(value) => setField('role', value)} />
              <div><label className="mb-2 block text-sm font-semibold text-charcoal-900">Term / Academic Year</label><div className="rounded-control border border-charcoal-200 bg-cream-50 px-3.5 py-3 text-sm text-charcoal-700">{period ? `Academic Year ${period.academicYear}` : 'Checking academic calendar…'}</div></div>
              <div className="rounded-xl border border-charcoal-300 bg-surface-card p-4 text-sm leading-relaxed text-charcoal-900"><strong className="block">Adviser approval</strong>Your adviser reviews your request. Until it is approved, you can use the participant portal only.</div>
              <div className="rounded-xl bg-surface-container-low p-4"><p className="font-caption text-caption font-semibold text-text-subtle">Request summary</p><div className="mt-2 flex justify-between gap-3 text-sm"><span className="text-text-secondary">Selected organization</span><strong className="text-right text-charcoal-900">{organizationLabel || 'Not selected'}</strong></div><div className="mt-2 flex justify-between gap-3 text-sm"><span className="text-text-secondary">Appointed role</span><strong className="text-right text-maroon">{values.role || 'Not selected'}</strong></div></div>
              <div className="rounded-xl border border-border-subtle bg-surface-container-low p-3">
                <label
                  htmlFor="org-signup-consent"
                  className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm leading-relaxed text-charcoal-700"
                >
                  <input
                    ref={consentRef}
                    id="org-signup-consent"
                    type="checkbox"
                    checked={acceptedTerms}
                    disabled={pending}
                    aria-invalid={termsError ? true : undefined}
                    aria-describedby={termsError ? 'org-signup-consent-error' : undefined}
                    onChange={(event) => {
                      setAcceptedTerms(event.target.checked);
                      if (event.target.checked) setTermsError('');
                    }}
                    className="mt-1 h-5 w-5 shrink-0 rounded border-charcoal-300 accent-maroon"
                  />
                  <span>
                    I agree to the{' '}
                    <Link
                      to="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-maroon underline underline-offset-2 hover:text-maroon-dark"
                    >
                      Terms of Use
                    </Link>{' '}
                    and{' '}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-maroon underline underline-offset-2 hover:text-maroon-dark"
                    >
                      Privacy Policy
                    </Link>
                    , and confirm that my organization and role are correct.
                  </span>
                </label>
                {termsError && (
                  <p id="org-signup-consent-error" role="alert" className="mt-1 text-sm font-medium text-danger-ink">
                    {termsError}
                  </p>
                )}
              </div>
              <Button type="submit" loading={pending} loadingLabel="Creating request...">{applicantSession ? 'Send organization access request' : 'Create account and send request'}</Button>
              {!applicantSession && <Button variant="secondary" disabled={pending} icon={<Icon name="arrow_back" size={16} />} onClick={() => setStep(2)}>Back to personal information</Button>}
            </form>
          )}
          <p className="mt-5 text-center text-sm text-charcoal-700">Already have an account? <Link to="/organization/sign-in" className="font-semibold text-maroon hover:underline">Sign in</Link></p>
          <p className="mt-5 text-center text-xs text-charcoal-500">College of Computer Studies, Gordon College Olongapo</p>
        </div>
      </main>
    </div>
  );
}
