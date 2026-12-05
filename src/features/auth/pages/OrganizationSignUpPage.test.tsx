import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import { recordKnownApplicant } from '../../../session/knownApplicants';

const state = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    session: null as unknown,
    notify: () => listeners.forEach((listener) => listener()),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSession: vi.fn(),
    getProfile: vi.fn(),
    listOrganizations: vi.fn(),
    orgSignUp: vi.fn(),
    submitOrgAccessRequest: vi.fn(),
    signIn: vi.fn(),
  };
});

vi.mock('../../../session/useSession', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useSession: () => useSyncExternalStore(state.subscribe, () => state.session, () => null),
  };
});
vi.mock('../../../session/storage', () => ({
  saveCachedIdentity: (identity: unknown) => {
    state.session = identity;
    state.notify();
  },
}));
vi.mock('../../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }));
vi.mock('../../../hooks/useNow', () => ({ useNow: () => null }));
vi.mock('../../../api/client', () => ({
  api: {
    getSession: state.getSession,
    getProfile: state.getProfile,
    listOrganizations: state.listOrganizations,
    orgSignUp: state.orgSignUp,
    submitOrgAccessRequest: state.submitOrgAccessRequest,
    signIn: state.signIn,
  },
}));
vi.mock('../../../components/auth/BrandPanel', () => ({ BrandPanel: () => null }));
vi.mock('../../../components/shell/BrandMark', () => ({ BrandMark: () => null }));
vi.mock('../../../components/auth/PasswordRules', () => ({ PasswordRules: () => null }));
vi.mock('../../../components/ui/Alert', () => ({ Alert: () => null }));
vi.mock('../../../components/ui/StateMessage', () => ({
  InlineError: ({ children }: { children: ReactNode }) => <p role="alert">{children}</p>,
}));
vi.mock('../../../components/ui/Button', () => ({
  Button: ({ children, type = 'button', onClick, disabled, icon }: {
    children: ReactNode;
    type?: 'button' | 'submit' | 'reset';
    onClick?: () => void;
    disabled?: boolean;
    icon?: ReactNode;
  }) => <button type={type} onClick={onClick} disabled={disabled}>{children}{icon}</button>,
}));
vi.mock('../../../components/ui/TextField', () => ({
  TextField: ({ id, label, value, onChange, error }: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
  }) => <label htmlFor={id}>{label}<input id={id} value={value} onChange={(event) => onChange(event.target.value)} />{error && <span role="alert">{error}</span>}</label>,
}));
vi.mock('../../../components/ui/PasswordField', () => ({
  PasswordField: ({ id, label, value, onChange, error }: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
  }) => <label htmlFor={id}>{label}<input id={id} type="password" value={value} onChange={(event) => onChange(event.target.value)} />{error && <span role="alert">{error}</span>}</label>,
}));
vi.mock('../../../components/auth/StudentIdField', () => ({
  StudentIdField: ({ id, value, onChange }: {
    id: string;
    value: string;
    onChange: (value: string) => void;
  }) => <label htmlFor={id}>Student ID<input id={id} value={value} onChange={(event) => onChange(event.target.value)} /></label>,
}));
vi.mock('../../../components/ui/SelectField', () => ({
  SelectField: ({ id, label, options, value, onChange, disabled }: {
    id: string;
    label: string;
    options: Array<{ value: string; label: string }>;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
  }) => (
    <label htmlFor={id}>{label}<select id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
  ),
}));
vi.mock('../../../components/auth/OtpField', () => ({
  OtpField: ({ verified, onVerifiedChange }: { verified: boolean; onVerifiedChange: (verified: boolean) => void }) => (
    <button type="button" onClick={() => {
      state.session = { studentId: '209999901', role: 'participant', onboardingComplete: false };
      onVerifiedChange(true);
    }}>{verified ? 'OTP verified' : 'Verify test OTP'}</button>
  ),
}));

import OrganizationSignUpPage from './OrganizationSignUpPage';

const completedProfile = {
  studentId: '209999901',
  firstName: 'Test',
  lastName: 'Student',
  middleInitial: '',
  program: 'CS',
  yearLevel: 2,
  block: 'A',
  college: null,
};

function RequestStatusProbe() {
  const location = useLocation();
  const submitted = (location.state as { submitted?: unknown } | null)?.submitted === true;
  return <p data-testid="request-status-route">{`status:${location.pathname}:submitted=${String(submitted)}`}</p>;
}

function renderPage(initialEntry = '/organization/sign-up') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/organization/sign-up" element={<OrganizationSignUpPage />} />
        <Route path="/organization/request-status" element={<RequestStatusProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

function fillCredentials() {
  fireEvent.change(screen.getByLabelText('Student ID'), { target: { value: '209999901' } });
  fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'Seminex1!' } });
}

function completePersonalAndOrganizationDetails() {
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Student' } });
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Test' } });
  fireEvent.change(screen.getByLabelText('Academic program'), { target: { value: 'CS' } });
  fireEvent.change(screen.getByLabelText('Year level'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Assigned block'), { target: { value: 'A' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue to your organization' }));
  fireEvent.change(screen.getByLabelText('Student organization'), { target: { value: 'org-1' } });
  fireEvent.change(screen.getByLabelText('Constitutional role'), { target: { value: 'President' } });
}

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  state.session = null;
  state.getSession.mockResolvedValue({ ok: true, data: null });
  state.getProfile.mockResolvedValue({ ok: false, error: { code: 'not_available' } });
  state.listOrganizations.mockResolvedValue({
    ok: true,
    data: [{ id: 'org-1', name: 'CCS Student Council', department: 'CCS', adviserId: '' }],
  });
  state.orgSignUp.mockResolvedValue({ ok: true, data: { email: '209999901@gordoncollege.edu.ph' } });
  state.submitOrgAccessRequest.mockResolvedValue({ ok: true, data: {} });
  state.signIn.mockResolvedValue({
    ok: true,
    data: { studentId: '209999902', expiresAt: Date.now() + 60_000, role: 'participant', organizationIds: [], onboardingComplete: true },
  });
});

describe('organization signup with an incomplete profile', () => {
  it('keeps the credentials step usable when OTP verification creates an incomplete session', async () => {
    renderPage();
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Verify test OTP' }));

    await waitFor(() => expect(state.session).toMatchObject({ role: 'participant', onboardingComplete: false }));
    expect(screen.queryByText('Your student profile could not be loaded.')).toBeNull();
    expect(screen.getByRole('button', { name: 'OTP verified' })).toBeTruthy();
    expect(state.getProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /personal information/i }));
    expect(screen.getByRole('heading', { name: 'Personal information' })).toBeTruthy();
  });

  it('advances valid verified credentials to personal details', () => {
    renderPage();
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Verify test OTP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to personal information' }));

    expect(screen.getByRole('heading', { name: 'Personal information' })).toBeTruthy();
  });

  it('resumes a verified incomplete session and completes organization signup without a second OTP', async () => {
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: false };

    renderPage();

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Personal information' })).toBeTruthy());
    expect(state.getProfile).not.toHaveBeenCalled();

    completePersonalAndOrganizationDetails();
    expect(screen.getByText(/Test Student.*209999901/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of use/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Create account and send request' }));

    await waitFor(() => expect(state.orgSignUp).toHaveBeenCalledWith(
      expect.objectContaining({ studentId: '209999901', firstName: 'Test', lastName: 'Student' }),
      { organizationId: 'org-1', position: 'President' },
    ));
    expect(state.submitOrgAccessRequest).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId('request-status-route').textContent).toBe('status:/organization/request-status:submitted=true'),
    );
  });

  it('blocks organization signup until the Terms and Privacy consent checkbox is checked', async () => {
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: false };

    renderPage();

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Personal information' })).toBeTruthy());
    completePersonalAndOrganizationDetails();
    const consent = screen.getByRole('checkbox', { name: /terms of use/i }) as HTMLInputElement;
    const submitButton = screen.getByRole('button', { name: 'Create account and send request' }) as HTMLButtonElement;
    expect(consent.checked).toBe(false);
    expect(submitButton.disabled).toBe(true);

    fireEvent.click(submitButton);
    expect(state.orgSignUp).not.toHaveBeenCalled();

    fireEvent.submit(submitButton.closest('form')!);
    expect(state.orgSignUp).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/terms of use and privacy policy/i);

    fireEvent.click(consent);
    expect(submitButton.disabled).toBe(false);
  });

  it('does not advance to organization selection while personal details are missing', async () => {
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: false };

    renderPage();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Personal information' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Continue to your organization' }));

    expect(screen.getByRole('heading', { name: 'Personal information' })).toBeTruthy();
    expect(screen.getByText('Last name is missing. Enter your last name.')).toBeTruthy();
  });

  it('keeps the profile-prefilled access-request path for a completed participant', async () => {
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    await waitFor(() => expect(screen.getByText(/Test Student.*209999901/)).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Send organization access request' })).toBeTruthy();
    expect(state.orgSignUp).not.toHaveBeenCalled();
  });
});

describe('organization signup multi-account chooser', () => {
  const secondProfile = {
    studentId: '209999902',
    firstName: 'Maria',
    lastName: 'Santos',
    middleInitial: '',
    program: 'IT',
    yearLevel: 3,
    block: 'B',
    college: null,
  };

  it('skips straight to Step 3 when only one applicant account is active on the device', async () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Organization details' })).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Choose an account' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Send organization access request' })).toBeTruthy();
  });

  it('shows the account chooser when multiple applicant accounts exist on the device', async () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    expect(screen.getByRole('heading', { name: 'Choose an account' })).toBeTruthy();
    expect(screen.getByText('Test Student')).toBeTruthy();
    expect(screen.getByText('Maria Santos')).toBeTruthy();
    expect(screen.getByText('Signed in')).toBeTruthy();
  });

  it('skips straight to Step 3 when choosing the currently signed-in account and lets the user go back', async () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Test Student/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Organization details' })).toBeTruthy());
    expect(screen.getByText(/Test Student.*209999901/)).toBeTruthy();
    expect(state.signIn).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Back to account selection/i }));
    expect(screen.getByRole('heading', { name: 'Choose an account' })).toBeTruthy();
  });

  it('prompts for password, calls api.signIn, and advances to Step 3 for another remembered account', async () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValueOnce({ ok: true, data: completedProfile });
    state.getProfile.mockResolvedValueOnce({ ok: true, data: secondProfile });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^Maria Santos/i }));
    const passwordInput = screen.getByLabelText('Account password');
    fireEvent.change(passwordInput, { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    await waitFor(() => expect(state.signIn).toHaveBeenCalledWith({
      studentId: '209999902',
      password: 'Secret123!',
    }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Organization details' })).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/Maria Santos.*209999902/)).toBeTruthy());
  });

  it('shows an inline error when signing in to another remembered account fails with invalid credentials', async () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });
    state.signIn.mockResolvedValueOnce({ ok: false, error: { code: 'invalid_credentials' } });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^Maria Santos/i }));
    fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'WrongPass!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/incorrect password/i));
    expect(screen.getByRole('heading', { name: 'Choose an account' })).toBeTruthy();
  });

  it('opens Step 1 cleanly when choosing to use a different or new account', () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Use a different or new account' }));

    expect(screen.getByRole('heading', { name: 'Create officer account' })).toBeTruthy();
    expect((screen.getByLabelText('Student ID') as HTMLInputElement).value).toBe('');
  });

  it('bypasses the multi-account chooser when navigated with applicant=0 even with 3 remembered applicant accounts', () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 3000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999903', fullName: 'Juan Dela Cruz', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage('/organization/sign-up?applicant=0');

    expect(screen.queryByRole('heading', { name: 'Choose an account' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Create officer account' })).toBeTruthy();
    expect((screen.getByLabelText('Student ID') as HTMLInputElement).value).toBe('');
    expect(state.getProfile).not.toHaveBeenCalled();
  });

  it('updates the chooser list when removing a non-active remembered account', () => {
    recordKnownApplicant({ studentId: '209999901', fullName: 'Test Student', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = { studentId: '209999901', role: 'participant', onboardingComplete: true };
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    expect(screen.getByText('Maria Santos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Maria Santos' }));

    expect(screen.queryByText('Maria Santos')).toBeNull();
    expect(screen.getByText('Test Student')).toBeTruthy();
  });

  it('hydrates an existing participant session asynchronously and skips straight to Step 3', async () => {
    state.session = null;
    state.getSession.mockResolvedValueOnce({
      ok: true,
      data: {
        studentId: '209999901',
        expiresAt: Date.now() + 60_000,
        role: 'participant',
        organizationIds: [],
        onboardingComplete: true,
      },
    });
    state.getProfile.mockResolvedValue({ ok: true, data: completedProfile });

    renderPage();

    await waitFor(() => expect(state.getSession).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Organization details' })).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/Test Student.*209999901/)).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Choose an account' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Send organization access request' })).toBeTruthy();
  });

  it('shows the account chooser when signed out with 1 remembered applicant account and skips to Step 3 after sign in', async () => {
    recordKnownApplicant({ studentId: '209999902', fullName: 'Maria Santos', lastUsedAt: 1000 });
    state.session = null;
    state.getProfile.mockResolvedValue({ ok: true, data: secondProfile });

    renderPage();

    expect(screen.getByRole('heading', { name: 'Choose an account' })).toBeTruthy();
    expect(screen.getByText('Maria Santos')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Maria Santos/i }));
    fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    await waitFor(() => expect(state.signIn).toHaveBeenCalledWith({
      studentId: '209999902',
      password: 'Secret123!',
    }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Organization details' })).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/Maria Santos.*209999902/)).toBeTruthy());
  });

  it('lets a signed-out user with 0 remembered accounts sign in on Step 1 and skip straight to Step 3', async () => {
    state.session = null;
    state.getProfile.mockResolvedValue({ ok: true, data: secondProfile });

    renderPage();

    expect(screen.getByRole('heading', { name: 'Create officer account' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Already have a student account? Sign in to skip to Step 3' }));

    expect(screen.getByRole('heading', { name: 'Sign in to student account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create a new student account instead' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Student ID'), { target: { value: '209999902' } });
    fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and continue to Step 3' }));

    await waitFor(() => expect(state.signIn).toHaveBeenCalledWith({
      studentId: '209999902',
      password: 'Secret123!',
    }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Organization details' })).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/Maria Santos.*209999902/)).toBeTruthy());
  });
});
