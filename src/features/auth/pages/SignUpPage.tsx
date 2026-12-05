import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type ApiErrorCode, type Block, type Program, type YearLevel } from '../../../api/client';
import { useOnlineStatus } from '../../../hooks/useOnlineStatus';
import { AuthLayout } from '../../../components/auth/AuthLayout';
import { PasswordRules } from '../../../components/auth/PasswordRules';
import { OtpField } from '../../../components/auth/OtpField';
import { StepProgress } from '../../../components/auth/StepProgress';
import { StudentIdField } from '../../../components/auth/StudentIdField';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Icon } from '../../../components/ui/Icon';
import { PasswordField } from '../../../components/ui/PasswordField';
import { SelectField } from '../../../components/ui/SelectField';
import { BLOCKS, PROGRAMS, YEAR_LEVELS } from '../../../data/academic';
import { TextField } from '../../../components/ui/TextField';
import { useSession } from '../../../session/useSession';
import {
  sanitizeMiddleInitial,
  validateNewPassword,
  validateRequiredName,
  validateSelection,
  validateStudentId,
} from '../validation';

type FieldName = 'studentId' | 'password' | 'lastName' | 'firstName' | 'program' | 'yearLevel' | 'block';
type FieldErrors = Partial<Record<FieldName, string>>;
type Pending = 'submit' | null;
type Step = 1 | 2;

interface FormValues {
  studentId: string;
  password: string;
  lastName: string;
  firstName: string;
  middleInitial: string;
  program: string;
  yearLevel: string;
  block: string;
}

const INITIAL_VALUES: FormValues = {
  studentId: '',
  password: '',
  lastName: '',
  firstName: '',
  middleInitial: '',
  program: '',
  yearLevel: '',
  block: '',
};

const STEP_ONE_FIELDS: readonly FieldName[] = ['studentId', 'password'];
const STEP_TWO_FIELDS: readonly FieldName[] = ['lastName', 'firstName', 'program', 'yearLevel', 'block'];
const ALL_FIELDS: readonly FieldName[] = [...STEP_ONE_FIELDS, ...STEP_TWO_FIELDS];

const REASON_ID = 'create-account-reason';

function signUpErrorCopy(code: ApiErrorCode): { title: string; message: string } {
  switch (code) {
    case 'configuration_error':
      return {
        title: 'Sign-up is not configured',
        message: 'Set the Supabase project URL and publishable key in the app environment, then reload.',
      };
    case 'validation_failed':
      return {
        title: 'Check your details',
        message: 'Some account details could not be validated. Review your entries and try again.',
      };
    case 'conflict':
      return {
        title: 'Account already exists',
        message: 'An account with these details already exists. Try signing in instead.',
      };
    case 'forbidden':
      return {
        title: 'Sign-up not permitted',
        message: 'This Student ID is not eligible to register right now. Contact your administrator if this is unexpected.',
      };
    case 'rate_limited':
      return {
        title: 'Too many attempts',
        message: 'Wait a moment before submitting your registration again.',
      };
    case 'session_expired':
      return {
        title: 'Verification expired',
        message: 'Your verification session ended. Verify your email again and retry.',
      };
    case 'server_error':
      return {
        title: 'Service unavailable',
        message: 'Seminex could not create your account right now. Wait a moment and try again.',
      };
    default:
      return {
        title: 'Account could not be created',
        message: 'Seminex could not complete your registration. Review your details and try again.',
      };
  }
}

function validateField(field: FieldName, values: FormValues): string | undefined {
  switch (field) {
    case 'studentId':
      return validateStudentId(values.studentId);
    case 'password':
      return validateNewPassword(values.password);
    case 'lastName':
      return validateRequiredName(values.lastName, 'Last name');
    case 'firstName':
      return validateRequiredName(values.firstName, 'First name');
    case 'program':
      return validateSelection(values.program, 'Program');
    case 'yearLevel':
      return validateSelection(values.yearLevel, 'Year level');
    case 'block':
      return validateSelection(values.block, 'Block');
  }
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 md:space-y-5 md:p-6"
    >
      <div className="border-b border-border-subtle pb-3">
        <h2
          id={id}
          className="font-heading text-lg font-bold text-charcoal-900"
        >
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

export default function SignUpPage() {
  const navigate = useNavigate();
  const session = useSession();
  const online = useOnlineStatus();
  const resumeSignup = session?.onboardingComplete === false;

  const fieldRefs = useRef<Partial<Record<FieldName, HTMLInputElement | HTMLSelectElement | null>>>({});
  const consentRef = useRef<HTMLInputElement>(null);
  const stepNavRef = useRef<HTMLElement>(null);
  const offlineRef = useRef<HTMLDivElement>(null);
  const prevResumeRef = useRef(resumeSignup);

  const [step, setStep] = useState<Step>(1);
  const [stepDirection, setStepDirection] = useState<'forward' | 'backward' | null>(null);
  const [values, setValues] = useState<FormValues>(() => ({
    ...INITIAL_VALUES,
    studentId: resumeSignup ? session.studentId : '',
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [failure, setFailure] = useState<ApiErrorCode | null>(null);
  const [otpVerified, setOtpVerified] = useState(resumeSignup);
  const [focusRequest, setFocusRequest] = useState<{ target: FieldName | 'step'; seq: number } | null>(null);
  const scheduleFocus = (target: FieldName | 'step') =>
    setFocusRequest((current) => ({ target, seq: (current?.seq ?? 0) + 1 }));

  useEffect(() => {
    document.title = 'Create an account - Seminex';
  }, []);

  // Focus is moved after the render that mounts the target, because the inactive step is not rendered on mobile.
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.target === 'step') {
      stepNavRef.current?.focus();
    } else {
      fieldRefs.current[focusRequest.target]?.focus();
    }
  }, [focusRequest, step]);

  useEffect(() => {
    if (prevResumeRef.current && !resumeSignup) {
      setOtpVerified(false);
    }
    prevResumeRef.current = resumeSignup;
  }, [resumeSignup]);

  const locked = pending !== null;
  const allValid = ALL_FIELDS.every((field) => !validateField(field, values));
  const showCredentials = step === 1;
  const showPersonal = step === 2;

  function setField(field: keyof FormValues, value: string) {
    const next = { ...values, [field]: value };
    setValues(next);
    if (field === 'studentId' && value !== values.studentId) {
      setOtpVerified(false);
      if (failure === 'not_available') setFailure(null);
    }
    // Once a field shows an error, re-validate as the person types.
    if (field !== 'middleInitial' && errors[field]) {
      setErrors((current) => ({ ...current, [field]: validateField(field, next) }));
    }
  }

  function handleBlur(field: FieldName) {
    setErrors((current) => ({ ...current, [field]: validateField(field, values) }));
  }

  function requestFocus(field: FieldName) {
    const nextStep: Step = STEP_ONE_FIELDS.includes(field) ? 1 : 2;
    if (nextStep !== step) {
      setStepDirection(nextStep > step ? 'forward' : 'backward');
      setStep(nextStep);
    }
    scheduleFocus(field);
  }

  function goToStep(next: Step) {
    if (next !== step) {
      setStepDirection(next > step ? 'forward' : 'backward');
      setStep(next);
    }
    scheduleFocus('step');
  }

  function validateFields(fields: readonly FieldName[]): FieldName | null {
    const next: FieldErrors = {};
    for (const field of fields) next[field] = validateField(field, values);
    setErrors((current) => ({ ...current, ...next }));
    return fields.find((field) => next[field]) ?? null;
  }

  function handleContinue() {
    const firstInvalid = validateFields(STEP_ONE_FIELDS);
    if (firstInvalid) {
      requestFocus(firstInvalid);
      return;
    }
    if (!otpVerified) {
      setFailure('not_available');
      scheduleFocus('step');
      return;
    }
    setFailure(null);
    goToStep(2);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    if (step === 1) {
      handleContinue();
      return;
    }

    const firstInvalid = validateFields(ALL_FIELDS);
    if (firstInvalid) {
      requestFocus(firstInvalid);
      return;
    }
    if (!acceptedTerms) {
      setTermsError('Agree to the Terms of Use and Privacy Policy to create your account.');
      consentRef.current?.focus();
      return;
    }
    if (!online) {
      offlineRef.current?.focus();
      return;
    }

    setFailure(null);
    setPending('submit');
    const result = await api.signUp({
      studentId: values.studentId,
      password: values.password,
      lastName: values.lastName.trim(),
      firstName: values.firstName.trim(),
      middleInitial: values.middleInitial,
      program: values.program as Program,
      yearLevel: Number(values.yearLevel) as YearLevel,
      block: values.block as Block,
    });
    setPending(null);

    if (result.ok) {
      navigate('/sign-in', { replace: true });
      return;
    }
    if (result.error.code === 'student_id_taken') {
      setErrors((current) => ({
        ...current,
        studentId: 'An account already exists for this Student ID. Sign in, or check the number and try again.',
      }));
      requestFocus('studentId');
      return;
    }
    if (result.error.code === 'session_expired') {
      setOtpVerified(false);
      setFailure('session_expired');
      goToStep(1);
      return;
    }
    setFailure(result.error.code);
  }

  async function handleStartOver() {
    if (locked) return;
    setFailure(null);
    await api.signOut();
    setOtpVerified(false);
    setValues((current) => ({ ...current, studentId: '', password: '' }));
    setErrors((current) => ({ ...current, studentId: undefined, password: undefined }));
    scheduleFocus('studentId');
  }

  const otpGateFailure = !otpVerified && failure === 'not_available';
  const otherFailure = failure !== null && failure !== 'network' && !otpGateFailure;
  const showAlerts = !online || (failure === 'network' && online) || otherFailure;

  const canSubmit = allValid && acceptedTerms;
  const disabledReason = !allValid
    ? 'Fill all required fields to continue'
    : !acceptedTerms
      ? 'Agree to the Terms of Use and Privacy Policy to continue'
      : undefined;

  const createAccount = (
    <div>
      <Button
        type="submit"
        loading={pending === 'submit'}
        loadingLabel="Creating account..."
        disabled={!canSubmit || locked}
        aria-describedby={disabledReason ? REASON_ID : undefined}
      >
        Create account
      </Button>
      {disabledReason && (
        <p id={REASON_ID} className="mt-1.5 text-center text-xs text-charcoal-500">
          {disabledReason}
        </p>
      )}
    </div>
  );

  const subtitle = step === 1
    ? 'Register with your student ID to access seminars.'
    : 'Provide your profile details and enrolled section.';

  return (
    <AuthLayout
      width="wide"
      footer={
        <p className="text-sm text-charcoal-700">
          Already have an account?{' '}
          <Link
            to="/sign-in"
            className="ml-1 inline-flex min-h-11 items-center font-semibold text-maroon hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <div className="mb-4 md:mb-3">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-charcoal-700 hover:text-maroon"
        >
          <Icon name="arrow_back" size={16} />
          Back to portal selection
        </Link>
      </div>

      <div className="mb-5 md:mb-6">
        <h1 className="font-heading text-2xl font-bold text-charcoal-900 md:text-3xl">
          Create an account
        </h1>
        <p className="mt-1 text-sm text-charcoal-700 md:mt-1.5 md:text-base">{subtitle}</p>
      </div>

      {showAlerts && (
        <div className="mb-5 space-y-3">
          {!online && (
            <Alert ref={offlineRef} variant="neutral" role="status" icon="cloud_off" title="You are offline">
              Connect to the internet to create your account. What you typed is kept.
            </Alert>
          )}
          {failure === 'network' && online && (
            <Alert variant="error" icon="warning" title="Connection problem">
              Seminex could not be reached. Check your connection and try again.
            </Alert>
          )}
          {otherFailure && (
            <Alert variant="error" icon="warning" title={signUpErrorCopy(failure).title}>
              {signUpErrorCopy(failure).message}
            </Alert>
          )}
        </div>
      )}

      <StepProgress
        focusRef={stepNavRef}
        current={step}
        disabled={locked}
        steps={[
          { step: 1, label: 'Credentials' },
          { step: 2, label: 'Personal information' },
        ]}
        onSelect={(item) => (item === 1 ? goToStep(1) : handleContinue())}
      />

      <form noValidate onSubmit={handleSubmit} aria-busy={locked} className="space-y-5 md:space-y-6">
        <div
          key={step}
          className={
            stepDirection === 'forward'
              ? 'ui-step-forward'
              : stepDirection === 'backward'
                ? 'ui-step-backward'
                : undefined
          }
        >
          {showCredentials && (
            <Section id="credentials-heading" title="Login credentials">
            <StudentIdField
              ref={(element) => {
                fieldRefs.current.studentId = element;
              }}
              id="student-id"
              value={values.studentId}
              error={errors.studentId}
              readOnly={locked || resumeSignup}
              onChange={(value) => setField('studentId', value)}
              onBlur={() => handleBlur('studentId')}
            />
            <div>
              <PasswordField
                ref={(element) => {
                  fieldRefs.current.password = element;
                }}
                id="password"
                label="Password"
                required
                autoComplete="new-password"
                value={values.password}
                error={errors.password}
                readOnly={locked}
                onChange={(value) => setField('password', value)}
                onBlur={() => handleBlur('password')}
              />
              <PasswordRules password={values.password} />
            </div>
            {resumeSignup ? (
              <div className="space-y-2">
                <p role="status" className="text-sm text-charcoal-700">Your email is verified. Re-enter your password, then finish your profile.</p>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => void handleStartOver()}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon hover:underline disabled:opacity-60"
                >
                  Use a different Student ID
                </button>
              </div>
            ) : (
              <OtpField key={values.studentId} id="signup-otp" studentId={values.studentId} password={values.password} verified={otpVerified} onVerifiedChange={(verified) => { setOtpVerified(verified); if (verified) setFailure(null); }} />
            )}
            {!otpVerified && failure === 'not_available' && <p role="alert" className="text-sm font-medium text-danger-ink">Send and verify an OTP before continuing.</p>}
          </Section>
        )}

        {showPersonal && (
          <Section id="personal-heading" title="Personal information">
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-12 sm:col-span-5">
                <TextField
                  ref={(element) => {
                    fieldRefs.current.lastName = element;
                  }}
                  id="last-name"
                  label="Last name"
                  required
                  type="text"
                  autoComplete="family-name"
                  autoCapitalize="words"
                  value={values.lastName}
                  error={errors.lastName}
                  readOnly={locked}
                  onChange={(value) => setField('lastName', value)}
                  onBlur={() => handleBlur('lastName')}
                />
              </div>
              <div className="col-span-8 sm:col-span-5">
                <TextField
                  ref={(element) => {
                    fieldRefs.current.firstName = element;
                  }}
                  id="first-name"
                  label="First name"
                  required
                  type="text"
                  autoComplete="given-name"
                  autoCapitalize="words"
                  value={values.firstName}
                  error={errors.firstName}
                  readOnly={locked}
                  onChange={(value) => setField('firstName', value)}
                  onBlur={() => handleBlur('firstName')}
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <TextField
                  id="middle-initial"
                  label="M.I."
                  type="text"
                  autoComplete="additional-name"
                  value={values.middleInitial}
                  readOnly={locked}
                  onChange={(value) => setField('middleInitial', sanitizeMiddleInitial(value))}
                />
              </div>
            </div>

            <SelectField
              ref={(element) => {
                fieldRefs.current.program = element;
              }}
              id="program"
              label="Program"
              required
              placeholder="Select your program"
              options={PROGRAMS}
              value={values.program}
              error={errors.program}
              disabled={locked}
              onChange={(value) => setField('program', value)}
              onBlur={() => handleBlur('program')}
            />

            <div className="grid grid-cols-2 gap-3">
              <SelectField
                ref={(element) => {
                  fieldRefs.current.yearLevel = element;
                }}
                id="year-level"
                label="Year level"
                required
                placeholder="Select year"
                options={YEAR_LEVELS}
                value={values.yearLevel}
                error={errors.yearLevel}
                disabled={locked}
                onChange={(value) => setField('yearLevel', value)}
                onBlur={() => handleBlur('yearLevel')}
              />
              <SelectField
                ref={(element) => {
                  fieldRefs.current.block = element;
                }}
                id="block"
                label="Block"
                required
                placeholder="Select block"
                options={BLOCKS}
                value={values.block}
                error={errors.block}
                disabled={locked}
                onChange={(value) => setField('block', value)}
                onBlur={() => handleBlur('block')}
              />
            </div>
            <div className="border-t border-border-subtle pt-4">
              <label
                htmlFor="signup-consent"
                className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm leading-relaxed text-charcoal-700"
              >
                <input
                  ref={consentRef}
                  id="signup-consent"
                  type="checkbox"
                  checked={acceptedTerms}
                  disabled={locked}
                  aria-invalid={termsError ? true : undefined}
                  aria-describedby={termsError ? 'signup-consent-error' : undefined}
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
                  .
                </span>
              </label>
              {termsError && (
                <p id="signup-consent-error" role="alert" className="mt-1 text-sm font-medium text-danger-ink">
                  {termsError}
                </p>
              )}
            </div>
          </Section>
          )}
        </div>

        {step === 1 && (
          <div>
            <Button onClick={handleContinue}>
              <>
                Continue to step 2
                <Icon name="chevron_right" size={16} className="ml-2 align-middle" />
              </>
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2">
            {createAccount}
            <Button
              variant="secondary"
              icon={<Icon name="chevron_left" size={16} />}
              disabled={locked}
              onClick={() => goToStep(1)}
            >
              Back to step 1
            </Button>
          </div>
        )}

        <p role="status" className="sr-only">
          {pending === 'submit' ? 'Creating account' : ''}
        </p>
      </form>
    </AuthLayout>
  );
}
