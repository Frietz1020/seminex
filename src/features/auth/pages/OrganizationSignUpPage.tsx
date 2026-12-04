import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
import { OFFICER_POSITION_OPTIONS } from '../../../data/positions';
import { getAcademicPeriod } from '../../seminars/academicPeriod';
import { useNow } from '../../../hooks/useNow';
import { useOnlineStatus } from '../../../hooks/useOnlineStatus';
import { listKnownApplicants, removeKnownApplicant, type KnownApplicant } from '../../../session/knownApplicants';
import { saveCachedIdentity } from '../../../session/storage';
import { useSession } from '../../../session/useSession';
import { sanitizeMiddleInitial, validateNewPassword, validateRequiredName, validateSelection, validateStudentId } from '../validation';

type Step = 1 | 2 | 3;
type AccountChoice = 'none' | 'existing' | 'new';
type CandidateAccount = KnownApplicant & { isCurrent: boolean };
type Values = { studentId: string; firstName: string; lastName: string; middleInitial: string; program: string; yearLevel: string; block: string; password: string; organization: string; role: string };
type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

const INITIAL: Values = { studentId: '', firstName: '', lastName: '', middleInitial: '', program: '', yearLevel: '', block: '', password: '', organization: '', role: '' };

function formatProfileName(profile: Profile | null): string {
  if (!profile) return '';
  return [
    profile.firstName.trim(),
    profile.middleInitial.trim() && `${profile.middleInitial.trim()}.`,
    profile.lastName.trim(),
  ]
    .filter(Boolean)
    .join(' ');
}

function buildCandidateAccounts(
  known: KnownApplicant[],
  currentStudentId: string | null,
  currentProfile: Profile | null,
): CandidateAccount[] {
  if (!currentStudentId) {
    return known.map((item) => ({ ...item, isCurrent: false }));
  }
  const existing = known.find((item) => item.studentId === currentStudentId);
  const profileName =
    currentProfile && currentProfile.studentId === currentStudentId
      ? formatProfileName(currentProfile)
      : '';
  const currentEntry: CandidateAccount = {
    studentId: currentStudentId,
    fullName: profileName || existing?.fullName || '',
    lastUsedAt: existing?.lastUsedAt ?? 0,
    isCurrent: true,
  };
  const others: CandidateAccount[] = known
    .filter((item) => item.studentId !== currentStudentId)
    .map((item) => ({ ...item, isCurrent: false }));
  return [currentEntry, ...others];
}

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
  const activeParticipantId =
    session && session.role === 'participant' && session.onboardingComplete !== false
      ? session.studentId
      : null;

  const [knownApplicants, setKnownApplicants] = useState<KnownApplicant[]>(() => listKnownApplicants());
  const [switchedStudentId, setSwitchedStudentId] = useState<string | null>(null);
  const [accountChoice, setAccountChoice] = useState<AccountChoice>('none');
  const [chooserPinned, setChooserPinned] = useState(false);
  const [selectedRememberedId, setSelectedRememberedId] = useState<string | null>(null);
  const [rememberedPassword, setRememberedPassword] = useState('');
  const [rememberedError, setRememberedError] = useState('');
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [existingSignInMode, setExistingSignInMode] = useState(false);
  const [existingSignInError, setExistingSignInError] = useState('');
  const [existingSigningIn, setExistingSigningIn] = useState(false);

  useEffect(() => {
    if (session || typeof api.getSession !== 'function') return;
    let cancelled = false;
    void api.getSession().then((result) => {
      if (!cancelled && result.ok && result.data) {
        saveCachedIdentity(result.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session]);

  const currentSignedInParticipantId = switchedStudentId ?? activeParticipantId;
  const candidateAccountCount = useMemo(
    () => buildCandidateAccounts(knownApplicants, currentSignedInParticipantId, null).length,
    [knownApplicants, currentSignedInParticipantId],
  );
  const isShowingChooser =
    accountChoice === 'none' &&
    !verifiedIncompleteSignup &&
    (chooserPinned
      ? candidateAccountCount >= 1
      : applicantSession
        ? candidateAccountCount >= 2
        : candidateAccountCount >= 1);

  const usingExistingApplicant =
    accountChoice === 'existing' ||
    (accountChoice === 'none' && !isShowingChooser && applicantSession);
  const activeApplicantStudentId =
    switchedStudentId ?? (applicantSession ? session?.studentId ?? null : null);
  const shouldFetchApplicantProfile = Boolean(
    activeApplicantStudentId && (usingExistingApplicant || (isShowingChooser && activeParticipantId)),
  );

  const applicantProfile = useResource<Profile | null>(
    () => (shouldFetchApplicantProfile ? api.getProfile() : Promise.resolve({ ok: true as const, data: null })),
    `org-signup-profile-${shouldFetchApplicantProfile ? activeApplicantStudentId : 'none'}`,
  );
  const now = useNow();
  const period = now === null ? null : getAcademicPeriod(now);
  const { state: orgState, reload: reloadOrgs } = useResource(() => api.listOrganizations(), 'organizations');
  const organizations = orgState.status === 'success' ? orgState.data.map((item) => ({ value: item.id, label: item.name })) : [];
  const [step, setStep] = useState<Step>(usingExistingApplicant ? 3 : verifiedIncompleteSignup ? 2 : 1);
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
    applicantProfile.state.status === 'success' && applicantProfile.state.data
      ? applicantProfile.state.data
      : null;

  const candidateAccounts = useMemo(
    () => buildCandidateAccounts(knownApplicants, currentSignedInParticipantId, loadedApplicantProfile),
    [knownApplicants, currentSignedInParticipantId, loadedApplicantProfile],
  );
  const effectiveStep: Step = usingExistingApplicant ? 3 : step;

  const prefillProfile = usingExistingApplicant ? loadedApplicantProfile : null;
  const values: Values = {
    ...INITIAL,
    ...(verifiedIncompleteSignup && accountChoice !== 'new' && session ? { studentId: session.studentId } : {}),
    ...(prefillProfile
      ? {
          studentId: prefillProfile.studentId,
          firstName: prefillProfile.firstName,
          lastName: prefillProfile.lastName,
          middleInitial: prefillProfile.middleInitial,
          program: prefillProfile.program,
          yearLevel: String(prefillProfile.yearLevel),
          block: prefillProfile.block,
        }
      : {}),
    ...edits,
  };

  function chooseCurrentAccount() {
    setSelectedRememberedId(null);
    setRememberedPassword('');
    setRememberedError('');
    setFailure(null);
    setChooserPinned(false);
    setAccountChoice('existing');
    setStep(3);
  }

  function selectRememberedAccount(studentId: string) {
    if (selectedRememberedId === studentId) return;
    setSelectedRememberedId(studentId);
    setRememberedPassword('');
    setRememberedError('');
    setFailure(null);
  }

  function removeRememberedAccount(studentId: string) {
    const updated = removeKnownApplicant(studentId);
    setKnownApplicants(updated);
    if (selectedRememberedId === studentId) {
      setSelectedRememberedId(null);
      setRememberedPassword('');
      setRememberedError('');
    }
    if (buildCandidateAccounts(updated, currentSignedInParticipantId, loadedApplicantProfile).length === 0) {
      setChooserPinned(false);
      setAccountChoice('new');
      setStep(1);
    } else {
      setChooserPinned(true);
    }
  }

  function chooseNewAccount() {
    setSelectedRememberedId(null);
    setRememberedPassword('');
    setRememberedError('');
    setExistingSignInMode(false);
    setExistingSignInError('');
    setSwitchedStudentId(null);
    setChooserPinned(false);
    setAccountChoice('new');
    setEdits({});
    setErrors({});
    setFailure(null);
    setOtpVerified(false);
    setOtpError('');
    setAcceptedTerms(false);
    setTermsError('');
    setStep(1);
  }

  async function submitExistingAccountSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const studentIdError = validateStudentId(values.studentId);
    const passwordError = values.password ? undefined : 'Enter your password to continue.';
    setErrors((current) => ({ ...current, studentId: studentIdError, password: passwordError }));
    if (studentIdError || passwordError) return;
    if (!online) {
      offlineRef.current?.focus();
      return;
    }
    setExistingSignInError('');
    setFailure(null);
    setExistingSigningIn(true);
    const result = await api.signIn({
      studentId: values.studentId,
      password: values.password,
    });
    setExistingSigningIn(false);
    if (result.ok) {
      setSwitchedStudentId(result.data.studentId || values.studentId);
      setKnownApplicants(listKnownApplicants());
      setExistingSignInMode(false);
      setExistingSignInError('');
      setChooserPinned(false);
      setEdits({});
      setErrors({});
      setAcceptedTerms(false);
      setTermsError('');
      setAccountChoice('existing');
      setStep(3);
      return;
    }
    if (result.error.code === 'invalid_credentials') {
      setExistingSignInError('Incorrect Student ID or password. Check your details and try again.');
    } else if (result.error.code === 'rate_limited') {
      setExistingSignInError('Too many sign-in attempts. Wait a moment and try again.');
    } else if (result.error.code === 'network') {
      setFailure('network');
    } else {
      setExistingSignInError('Could not sign in to this account right now. Try again.');
    }
  }

  async function submitRememberedSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRememberedId) return;
    if (!rememberedPassword) {
      setRememberedError('Enter your password to continue.');
      return;
    }
    if (!online) {
      offlineRef.current?.focus();
      return;
    }
    setRememberedError('');
    setFailure(null);
    setSwitchingAccount(true);
    const result = await api.signIn({
      studentId: selectedRememberedId,
      password: rememberedPassword,
    });
    setSwitchingAccount(false);
    if (result.ok) {
      setSwitchedStudentId(result.data.studentId || selectedRememberedId);
      setKnownApplicants(listKnownApplicants());
      setSelectedRememberedId(null);
      setRememberedPassword('');
      setRememberedError('');
      setChooserPinned(false);
      setEdits({});
      setErrors({});
      setAcceptedTerms(false);
      setTermsError('');
      setAccountChoice('existing');
      setStep(3);
      return;
    }
    if (result.error.code === 'invalid_credentials') {
      setRememberedError('Incorrect password. Check your password and try again.');
    } else if (result.error.code === 'rate_limited') {
      setRememberedError('Too many sign-in attempts. Wait a moment and try again.');
    } else if (result.error.code === 'network') {
      setFailure('network');
    } else {
      setRememberedError('Could not sign in to this account right now. Try again.');
    }
  }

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
    if (effectiveStep === 1) {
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
    if (!usingExistingApplicant && !otpVerified) {
      setOtpError('Verify the OTP before creating your organization request.');
      setStep(1);
      return;
    }
    if (!online) { offlineRef.current?.focus(); return; }
    setFailure(null);
    setPending(true);
    const organization = { organizationId: values.organization, position: values.role };
    if (usingExistingApplicant) {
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
  const stepTitle = isShowingChooser
    ? 'Choose an account'
    : effectiveStep === 1
      ? existingSignInMode
        ? 'Sign in to student account'
        : 'Create officer account'
      : effectiveStep === 2
        ? 'Personal details'
        : 'Organization details';

  return (
    <div className="min-h-dvh bg-cream-50 md:flex">
      <BrandPanel
        message="Create and streamline your organization's seminars with Seminex"
        supportingText="Coordinate events, manage registrations, and support student participation in one place."
      />

      <main className="flex min-h-dvh flex-1 items-center justify-center px-5 py-8 sm:px-10 md:py-12">
        <div className="w-full max-w-[560px]">
          <header className="mb-4">
            <Link to="/organization/sign-in" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-charcoal-700 hover:text-maroon"><Icon name="arrow_back" size={16} />Back to sign in</Link>
          </header>
          <div className="mb-6 flex items-center gap-3 md:hidden"><BrandMark size={40} /><span><p className="font-heading text-xl font-bold text-charcoal-900">Seminex</p><p className="font-caption text-caption text-burnt">CCS Gordon College</p></span></div>
          <h1 className="font-heading text-2xl font-bold text-charcoal-900 md:text-3xl">{stepTitle}</h1>
          <p className="mt-2 text-sm leading-relaxed text-charcoal-700">
            {isShowingChooser
              ? 'Select which student account you want to use for your organization request, or create a new account.'
              : "Create and streamline your organization's seminars, coordinate events, and support student participation with Seminex."}
          </p>

          {!isShowingChooser && !usingExistingApplicant && (
            <div className="mt-5">
              <StepProgress
                current={effectiveStep}
                steps={[
                  { step: 1, label: 'Credentials' },
                  { step: 2, label: 'Personal' },
                  { step: 3, label: 'Organization' },
                ]}
                onSelect={(item) => {
                  if (item === 1) setStep(1);
                  else if (item === 2 && otpVerified) setStep(2);
                  else if (item === 3 && (usingExistingApplicant || (otpVerified && validateFields(personalFields)))) setStep(3);
                }}
              />
            </div>
          )}

          {!online && <div className="mb-4"><Alert ref={offlineRef} variant="neutral" role="status" icon="cloud_off" title="You are offline">Connect to the internet to create your account. Your entries are kept.</Alert></div>}
          {failure === 'network' && online && <div className="mb-4"><Alert variant="error" icon="warning" title="Connection problem">Seminex could not be reached. Check your connection and try again.</Alert></div>}

          {isShowingChooser ? (
            <section className="mt-5 space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-6">
              <div className="border-b border-border-subtle pb-3">
                <h2 className="font-heading text-lg font-bold text-charcoal-900">Remembered student accounts</h2>
                <p className="mt-1 text-sm text-charcoal-700">Pick an account on this device to skip straight to organization details.</p>
              </div>
              <ul className="space-y-3">
                {candidateAccounts.map((account) => {
                  const isSelected = !account.isCurrent && selectedRememberedId === account.studentId;
                  const displayName = account.fullName || account.studentId;
                  return (
                    <li
                      key={account.studentId}
                      className={`rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? 'border-maroon bg-surface-container-low'
                          : 'border-border-subtle bg-surface-card'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => (account.isCurrent ? chooseCurrentAccount() : selectRememberedAccount(account.studentId))}
                          className="flex min-h-11 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-container-low"
                        >
                          <Icon name="account_circle" size={24} className="text-maroon" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-charcoal-900">{displayName}</span>
                            {account.fullName && (
                              <span className="block text-sm text-text-secondary">{account.studentId}</span>
                            )}
                          </span>
                          {account.isCurrent && (
                            <span className="shrink-0 rounded-full bg-surface-container-low px-2.5 py-1 text-xs font-semibold text-maroon">
                              Signed in
                            </span>
                          )}
                        </button>
                        {!account.isCurrent && (
                          <button
                            type="button"
                            onClick={() => removeRememberedAccount(account.studentId)}
                            aria-label={`Remove ${displayName}`}
                            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-3 text-sm font-medium text-charcoal-700 transition-colors hover:bg-danger-surface/50 hover:text-danger-ink"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {isSelected && (
                        <form noValidate onSubmit={submitRememberedSignIn} className="mt-3 space-y-3 border-t border-border-subtle pt-3">
                          <PasswordField
                            id={`org-signup-switch-password-${account.studentId}`}
                            label="Account password"
                            required
                            autoComplete="current-password"
                            value={rememberedPassword}
                            error={rememberedError}
                            onChange={(value) => {
                              setRememberedPassword(value);
                              if (rememberedError) setRememberedError('');
                            }}
                          />
                          <Button
                            type="submit"
                            loading={switchingAccount}
                            loadingLabel="Signing in..."
                            icon={<Icon name="arrow_forward" size={16} />}
                          >
                            Continue to Step 3
                          </Button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="border-t border-border-subtle pt-4">
                <Button variant="secondary" icon={<Icon name="person_add" size={16} />} onClick={chooseNewAccount}>
                  Use a different or new account
                </Button>
              </div>
            </section>
          ) : usingExistingApplicant && (applicantProfile.state.status === 'loading' || (applicantProfile.state.status === 'success' && !applicantProfile.state.data)) ? (
            <p role="status" className="rounded-xl border border-border-subtle bg-surface-card p-5 text-sm text-charcoal-700">Loading your student profile…</p>
          ) : usingExistingApplicant && applicantProfile.state.status === 'error' ? (
            <InlineError onRetry={applicantProfile.reload}>Your student profile could not be loaded.</InlineError>
          ) : effectiveStep === 1 ? (
            existingSignInMode ? (
              <form noValidate onSubmit={submitExistingAccountSignIn} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-6">
                <section className="space-y-4">
                  <div className="border-b border-border-subtle pb-3">
                    <h2 className="font-heading text-lg font-bold text-charcoal-900">Existing student account</h2>
                    <p className="mt-1 text-sm text-charcoal-700">Sign in to skip straight to organization details.</p>
                  </div>
                  <StudentIdField
                    id="org-signup-existing-student-id"
                    value={values.studentId}
                    error={errors.studentId}
                    onChange={(value) => {
                      setField('studentId', value);
                      if (existingSignInError) setExistingSignInError('');
                    }}
                    onBlur={() => setErrors((current) => ({ ...current, studentId: validate('studentId', values) }))}
                  />
                  <PasswordField
                    id="org-signup-existing-password"
                    label="Account password"
                    required
                    autoComplete="current-password"
                    value={values.password}
                    error={errors.password}
                    onChange={(value) => {
                      setField('password', value);
                      if (existingSignInError) setExistingSignInError('');
                    }}
                  />
                </section>
                {existingSignInError && <p role="alert" className="text-sm font-medium text-danger-ink">{existingSignInError}</p>}
                <Button type="submit" loading={existingSigningIn} loadingLabel="Signing in..." icon={<Icon name="arrow_forward" size={16} />}>
                  Sign in and continue to Step 3
                </Button>
                <div className="border-t border-border-subtle pt-4">
                  <Button
                    variant="secondary"
                    disabled={existingSigningIn}
                    onClick={() => {
                      setExistingSignInMode(false);
                      setExistingSignInError('');
                      setErrors({});
                      setFailure(null);
                    }}
                  >
                    Create a new student account instead
                  </Button>
                </div>
              </form>
            ) : (
              <form noValidate onSubmit={continueStep} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-6">
                <section className="space-y-4">
                  <div className="border-b border-border-subtle pb-3"><h2 className="font-heading text-lg font-bold text-charcoal-900">Credentials and OTP</h2></div>
                  <StudentIdField id="org-signup-student-id" value={values.studentId} error={errors.studentId} onChange={(value) => setField('studentId', value)} onBlur={() => setErrors((current) => ({ ...current, studentId: validate('studentId', values) }))} />
                  <OtpField key={values.studentId} id="org-signup-otp" studentId={values.studentId} password={values.password} verified={otpVerified} onVerifiedChange={(verified) => { setOtpVerified(verified); if (verified) setOtpError(''); }} />
                  <div><PasswordField id="org-signup-password" label="Account password" required autoComplete="new-password" value={values.password} error={errors.password} onChange={(value) => setField('password', value)} onBlur={() => setErrors((current) => ({ ...current, password: validate('password', values) }))} /><PasswordRules password={values.password} /></div>
                </section>
                {!otpVerified && otpError && <p role="alert" className="text-sm font-medium text-danger-ink">{otpError}</p>}
                <Button type="submit" icon={<Icon name="arrow_forward" size={16} />}>Continue to personal information</Button>
                <div className="border-t border-border-subtle pt-4">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setExistingSignInMode(true);
                      setExistingSignInError('');
                      setErrors({});
                      setFailure(null);
                    }}
                  >
                    Already have a student account? Sign in to skip to Step 3
                  </Button>
                </div>
              </form>
            )
          ) : effectiveStep === 2 ? (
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
              <div className="border-b border-border-subtle pb-3"><h2 className="font-heading text-lg font-bold text-charcoal-900">Your organization</h2><p className="mt-1 text-sm text-charcoal-700">Choose the organization and appointed role you represent.</p></div>
              <div className="rounded-xl bg-surface-container-low p-4"><p className="font-caption text-caption font-semibold text-text-subtle">Account identity</p><p className="mt-1 font-semibold text-charcoal-900">{identityName || 'Your name'}, {values.studentId || 'Student ID'}</p><p className="mt-1 text-sm text-text-secondary">{values.program ? programLabel(values.program as Program) : 'Program'}, {values.yearLevel ? yearLevelLabel(Number(values.yearLevel) as YearLevel) : 'Year level'}, {values.block ? blockLabel(values.block as Block) : 'Block'}</p></div>
              {orgState.status === 'error' && <InlineError onRetry={reloadOrgs}>Organizations could not be loaded.</InlineError>}
              <SelectField id="org-signup-organization" label="Student organization" required placeholder={orgState.status === 'loading' ? 'Loading organizations' : 'Select your organization'} disabled={orgState.status !== 'success'} options={organizations} value={values.organization} error={errors.organization} onChange={(value) => setField('organization', value)} />
              <SelectField id="org-signup-role" label="Constitutional role" required placeholder="Select your official role" options={OFFICER_POSITION_OPTIONS} value={values.role} error={errors.role} onChange={(value) => setField('role', value)} />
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
              <Button type="submit" disabled={!acceptedTerms || pending} loading={pending} loadingLabel="Creating request...">{usingExistingApplicant ? 'Send organization access request' : 'Create account and send request'}</Button>
              {usingExistingApplicant && candidateAccounts.length >= 2 && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  icon={<Icon name="arrow_back" size={16} />}
                  onClick={() => {
                    setAccountChoice('none');
                    setChooserPinned(false);
                    setSelectedRememberedId(null);
                    setRememberedPassword('');
                    setRememberedError('');
                    setFailure(null);
                  }}
                >
                  Back to account selection
                </Button>
              )}
              {!usingExistingApplicant && <Button variant="secondary" disabled={pending} icon={<Icon name="arrow_back" size={16} />} onClick={() => setStep(2)}>Back to personal information</Button>}
            </form>
          )}
          <p className="mt-5 text-center text-sm text-charcoal-700">Already have an account? <Link to="/organization/sign-in" className="font-semibold text-maroon hover:underline">Sign in</Link></p>
          <p className="mt-5 text-center text-xs text-charcoal-500">College of Computer Studies, Gordon College Olongapo</p>
        </div>
      </main>
    </div>
  );
}
