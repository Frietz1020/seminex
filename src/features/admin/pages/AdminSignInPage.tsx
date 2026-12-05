import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, type ApiErrorCode } from '../../../api/client';
import { BrandPanel } from '../../../components/auth/BrandPanel';
import { BrandMark } from '../../../components/shell/BrandMark';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Icon } from '../../../components/ui/Icon';
import { PasswordField } from '../../../components/ui/PasswordField';
import { TextField } from '../../../components/ui/TextField';
import { STUDENT_EMAIL_DOMAIN } from '../../../config';
import { useOnlineStatus } from '../../../hooks/useOnlineStatus';
import { useSession } from '../../../session/useSession';
import {
  resolveInstitutionalEmail,
  stripInstitutionalDomain,
  validateInstitutionalEmail,
  validateSignInPassword,
} from '../../auth/validation';

type Errors = Partial<Record<'email' | 'password', string>>;

export default function AdminSignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnlineStatus();
  const session = useSession();
  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<ApiErrorCode | 'not_adviser' | null>(null);
  const [pending, setPending] = useState(false);
  const offlineRef = useRef<HTMLDivElement>(null);
  const successMessage = typeof location.state?.message === 'string' ? location.state.message : null;

  useEffect(() => { document.title = 'Faculty adviser sign in - Seminex'; }, []);

  if (session?.role === 'adviser') return <Navigate to="/org/adviser" replace />;
  if (session?.role === 'org_member') return <Navigate to="/org" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const email = resolveInstitutionalEmail(values.email);
    const next: Errors = {
      email: validateInstitutionalEmail(values.email),
      password: validateSignInPassword(values.password),
    };
    setErrors(next);
    if (next.email || next.password) return;
    if (!online) { offlineRef.current?.focus(); return; }
    setFailure(null);
    setPending(true);
    const result = await api.orgSignIn({ identifier: email, password: values.password });
    setPending(false);
    if (!result.ok) { setFailure(result.error.code); return; }
    if (result.data.access === 'adviser') navigate('/org/adviser', { replace: true });
    else setFailure('not_adviser');
  }

  return (
    <div className="min-h-dvh bg-cream-50 md:flex">
      <BrandPanel
        message="Governance and administration for student organizations"
        supportingText="Faculty advisers review officer appointments and help guide recognized CCS organizations."
        footer="College of Computer Studies, Gordon College"
      />

      <main className="flex min-h-dvh flex-1 items-center justify-center px-5 py-8 sm:px-10 md:py-12">
        <div className="w-full max-w-[480px]">
          <div className="mb-6 flex items-center justify-between">
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-charcoal-700 hover:text-maroon"><Icon name="arrow_back" size={16} />Back to portal selection</Link>
          </div>
          <div className="mb-5 flex items-center gap-3 md:hidden"><BrandMark size={40} /><span><strong className="block font-heading text-xl text-charcoal-900">Seminex CCS</strong><small className="font-caption text-caption text-burnt">Gordon College Identity Gateway</small></span></div>
          <h1 className="font-heading text-3xl font-bold text-charcoal-900">Faculty adviser sign in</h1>
          <p className="mt-2 text-sm leading-relaxed text-charcoal-700">Enter your faculty credentials to manage organization memberships.</p>

          <div className="my-5 space-y-3">
            {successMessage && <Alert variant="neutral" role="status" icon="check_circle" title="Password updated">{successMessage}</Alert>}
            {!online && <Alert ref={offlineRef} variant="neutral" role="status" icon="cloud_off" title="You are offline">Connect to the internet to verify faculty credentials.</Alert>}
            {failure === 'invalid_credentials' && <Alert variant="error" icon="warning" title="Authentication failed">Invalid faculty credentials. Check your email and password.</Alert>}
            {failure === 'network' && online && <Alert variant="error" icon="warning" title="Connection problem">Seminex could not be reached. Check your connection and try again.</Alert>}
            {failure === 'not_adviser' && <Alert variant="error" icon="warning" title="Faculty adviser access required">This account does not have faculty adviser access.</Alert>}
            {failure !== null && failure !== 'invalid_credentials' && failure !== 'network' && failure !== 'not_adviser' && <Alert variant="error" icon="warning" title="Sign in failed">We could not verify your faculty credentials right now. Check your connection and try again.</Alert>}
          </div>

          <form noValidate onSubmit={submit} aria-busy={pending} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-card p-5 md:p-7">
            <TextField id="admin-email" label="Faculty email address" required suffix={`@${STUDENT_EMAIL_DOMAIN}`} type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="name" value={values.email} error={errors.email} readOnly={pending} onChange={(email) => setValues((current) => ({ ...current, email: stripInstitutionalDomain(email) }))} onBlur={() => setErrors((current) => ({ ...current, email: validateInstitutionalEmail(values.email) }))} />
            <div><PasswordField id="admin-password" label="Password" required autoComplete="current-password" value={values.password} error={errors.password} readOnly={pending} onChange={(password) => setValues((current) => ({ ...current, password }))} onBlur={() => setErrors((current) => ({ ...current, password: validateSignInPassword(values.password) }))} /><div className="mt-1 flex justify-end"><Link to="/forgot-password" state={{ returnTo: '/admin/sign-in' }} className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon hover:underline">Forgot password?</Link></div></div>
            <Button type="submit" loading={pending} loadingLabel="Signing in..." icon={<Icon name="arrow_forward" size={16} />}>Sign in as faculty adviser</Button>
            <div className="-mx-5 -mb-5 flex items-start gap-2 rounded-b-2xl border-t border-border-subtle bg-surface-container-low px-5 py-4 text-xs leading-relaxed text-charcoal-700 md:-mx-7 md:-mb-7 md:px-7"><Icon name="error" size={16} className="mt-0.5 text-maroon" /><span><strong>Controlled faculty access.</strong> Registration is disabled. Accounts are provisioned for authorized Gordon College CCS advisers and faculty administrators.</span></div>
          </form>
          <div className="mt-5 flex items-center justify-center gap-2 text-xs text-charcoal-500"><Icon name="cloud_off" size={16} /><span>Offline access is unavailable. Sign-in resumes when the network is restored.</span></div>
        </div>
      </main>
    </div>
  );
}
