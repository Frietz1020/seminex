import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  resetPassword: vi.fn(),
  lastOtpStudentId: '',
}));

vi.mock('../../../api/client', () => ({
  api: {
    resetPassword: mocks.resetPassword,
  },
}));
vi.mock('../../../components/auth/AuthLayout', () => ({
  AuthLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('../../../components/auth/PasswordRules', () => ({ PasswordRules: () => null }));
vi.mock('../../../components/auth/OtpField', () => ({
  OtpField: ({
    studentId,
    verified,
    onVerifiedChange,
  }: {
    studentId: string;
    verified: boolean;
    onVerifiedChange: (verified: boolean) => void;
  }) => {
    mocks.lastOtpStudentId = studentId;
    return (
      <button type="button" onClick={() => onVerifiedChange(true)}>
        {verified ? 'OTP verified' : 'Verify test OTP'}
      </button>
    );
  },
}));

import ForgotPasswordPage from './ForgotPasswordStub';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.lastOtpStudentId = '';
  mocks.resetPassword.mockResolvedValue({ ok: true, data: undefined });
});

afterEach(() => cleanup());

describe('ForgotPasswordPage', () => {
  it('shows the @gordoncollege.edu.ph suffix and resolves a faculty local-part for OTP and password reset', async () => {
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('@gordoncollege.edu.ph')).toBeTruthy();

    const identifierInput = screen.getByLabelText(/Student ID or faculty email/i) as HTMLInputElement;
    fireEvent.change(identifierInput, { target: { value: 'adviser.ccs' } });
    expect(mocks.lastOtpStudentId).toBe('adviser.ccs@gordoncollege.edu.ph');

    fireEvent.click(screen.getByRole('button', { name: 'Verify test OTP' }));
    fireEvent.change(screen.getByLabelText(/New password/i), { target: { value: 'Seminex_2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() =>
      expect(mocks.resetPassword).toHaveBeenCalledWith('adviser.ccs@gordoncollege.edu.ph', 'Seminex_2026'),
    );
  });

  it('strips pasted @gordoncollege.edu.ph for Student IDs and still resets with the Student ID', async () => {
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    );

    const identifierInput = screen.getByLabelText(/Student ID or faculty email/i) as HTMLInputElement;
    fireEvent.change(identifierInput, { target: { value: '202110482@gordoncollege.edu.ph' } });
    expect(identifierInput.value).toBe('202110482');
    expect(mocks.lastOtpStudentId).toBe('202110482');

    fireEvent.click(screen.getByRole('button', { name: 'Verify test OTP' }));
    fireEvent.change(screen.getByLabelText(/New password/i), { target: { value: 'Seminex_2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledWith('202110482', 'Seminex_2026'));
  });
});
