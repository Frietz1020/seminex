import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  orgSignIn: vi.fn(),
}));

vi.mock('../../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }));
vi.mock('../../../session/useSession', () => ({ useSession: () => null }));
vi.mock('../../../api/client', () => ({ api: { orgSignIn: mocks.orgSignIn } }));
vi.mock('../../../components/auth/BrandPanel', () => ({ BrandPanel: () => null }));
vi.mock('../../../components/shell/BrandMark', () => ({ BrandMark: () => null }));

import AdminSignInPage from './AdminSignInPage';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.orgSignIn.mockResolvedValue({ ok: true, data: { access: 'adviser' } });
});

afterEach(() => cleanup());

describe('AdminSignInPage', () => {
  it('shows the @gordoncollege.edu.ph suffix and submits a full faculty email from a local-part', async () => {
    render(
      <MemoryRouter>
        <AdminSignInPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('@gordoncollege.edu.ph')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Faculty email address/i), { target: { value: 'adviser.ccs' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in as faculty adviser/i }));

    await waitFor(() =>
      expect(mocks.orgSignIn).toHaveBeenCalledWith({
        identifier: 'adviser.ccs@gordoncollege.edu.ph',
        password: 'Secret123!',
      }),
    );
  });

  it('strips a pasted @gordoncollege.edu.ph domain without doubling and rejects foreign domains', async () => {
    render(
      <MemoryRouter>
        <AdminSignInPage />
      </MemoryRouter>,
    );

    const emailInput = screen.getByLabelText(/Faculty email address/i) as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'adviser.ccs@gordoncollege.edu.ph' } });
    expect(emailInput.value).toBe('adviser.ccs');

    fireEvent.change(emailInput, { target: { value: 'adviser@gmail.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in as faculty adviser/i }));

    expect(screen.getByRole('alert').textContent).toMatch(/Gordon College faculty email/i);
    expect(mocks.orgSignIn).not.toHaveBeenCalled();
  });
});
