import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const state = vi.hoisted(() => ({
  session: null as unknown,
  signUp: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('../../../session/useSession', () => ({
  useSession: () => state.session,
}));
vi.mock('../../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }));
vi.mock('../../../api/client', () => ({
  api: {
    signUp: state.signUp,
    signOut: state.signOut,
  },
}));
vi.mock('../../../components/auth/BrandPanel', () => ({ BrandPanel: () => null, MobileBrandHeader: () => null }));
vi.mock('../../../components/shell/BrandMark', () => ({ BrandMark: () => null }));
vi.mock('../../../components/auth/PasswordRules', () => ({ PasswordRules: () => null }));
vi.mock('../../../components/ui/Alert', () => ({ Alert: () => null }));
vi.mock('../../../components/ui/Button', () => ({
  Button: ({
    children,
    type = 'button',
    onClick,
    disabled,
    icon,
    ...rest
  }: {
    children: ReactNode;
    type?: 'button' | 'submit' | 'reset';
    onClick?: () => void;
    disabled?: boolean;
    icon?: ReactNode;
    'aria-describedby'?: string;
  }) => (
    <button type={type} onClick={onClick} disabled={disabled} aria-describedby={rest['aria-describedby']}>
      {icon}
      {children}
    </button>
  ),
}));
vi.mock('../../../components/ui/Icon', () => ({ Icon: () => null }));
vi.mock('../../../components/ui/SelectField', () => ({
  SelectField: ({
    id,
    label,
    value,
    disabled,
    options,
    onChange,
  }: {
    id: string;
    label: string;
    value: string;
    disabled?: boolean;
    options: Array<{ value: string; label: string }>;
    onChange: (value: string) => void;
  }) => (
    <label htmlFor={id}>
      {label}
      <select id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        <option value="">Choose</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  ),
}));
vi.mock('../../../components/auth/OtpField', () => ({
  OtpField: ({ onVerifiedChange }: { onVerifiedChange: (verified: boolean) => void }) => (
    <button type="button" onClick={() => onVerifiedChange(true)}>
      Mock verify OTP
    </button>
  ),
}));

import SignUpPage from './SignUpPage';

describe('SignUpPage Terms and Privacy consent', () => {
  beforeEach(() => {
    state.session = null;
    state.signUp.mockReset().mockResolvedValue({ ok: true, data: { email: '202410001@gordoncollege.edu.ph' } });
    state.signOut.mockReset().mockResolvedValue({ ok: true, data: undefined });
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps Create account disabled until Terms of Use and Privacy Policy are checked', () => {
    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/student id/i), { target: { value: '202410001' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'ValidPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mock verify OTP' }));
    fireEvent.click(screen.getByRole('button', { name: /continue to step 2/i }));

    fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Dela Cruz' } });
    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Juan' } });
    fireEvent.change(screen.getByLabelText(/program/i), { target: { value: 'CS' } });
    fireEvent.change(screen.getByLabelText(/year level/i), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText(/block/i), { target: { value: 'A' } });

    const consent = screen.getByRole('checkbox', { name: /terms of use/i }) as HTMLInputElement;
    const submitButton = screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement;

    expect(consent.checked).toBe(false);
    expect(submitButton.disabled).toBe(true);
    expect(screen.getByText(/agree to the terms of use and privacy policy to continue/i)).toBeTruthy();

    fireEvent.click(submitButton);
    expect(state.signUp).not.toHaveBeenCalled();

    fireEvent.submit(submitButton.closest('form')!);
    expect(state.signUp).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/terms of use and privacy policy/i);

    fireEvent.click(consent);
    expect(submitButton.disabled).toBe(false);
    expect(screen.queryByText(/agree to the terms of use and privacy policy to continue/i)).toBeNull();
  });

  it('returns to Step 1 with editable Student ID when signup fails with session_expired', async () => {
    state.signUp.mockResolvedValueOnce({ ok: false, error: { code: 'session_expired' } });

    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/student id/i), { target: { value: '202410001' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'ValidPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mock verify OTP' }));
    fireEvent.click(screen.getByRole('button', { name: /continue to step 2/i }));

    fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Dela Cruz' } });
    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Juan' } });
    fireEvent.change(screen.getByLabelText(/program/i), { target: { value: 'CS' } });
    fireEvent.change(screen.getByLabelText(/year level/i), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText(/block/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /terms of use/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    const studentIdInput = (await screen.findByLabelText(/student id/i)) as HTMLInputElement;
    expect(studentIdInput.readOnly).toBe(false);
    expect(screen.getByRole('button', { name: 'Mock verify OTP' })).toBeTruthy();
  });

  it('lets a resumed incomplete signup clear the locked Student ID via Use a different Student ID', async () => {
    state.session = {
      studentId: '202410001',
      expiresAt: Date.now() + 60_000,
      role: 'participant',
      organizationIds: [],
      onboardingComplete: false,
    };

    render(
      <MemoryRouter>
        <SignUpPage />
      </MemoryRouter>,
    );

    const studentIdInput = screen.getByLabelText(/student id/i) as HTMLInputElement;
    expect(studentIdInput.readOnly).toBe(true);
    expect(studentIdInput.value).toBe('202410001');

    fireEvent.click(screen.getByRole('button', { name: /use a different student id/i }));
    expect(state.signOut).toHaveBeenCalledOnce();
  });
});
