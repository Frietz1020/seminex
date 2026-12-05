import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

vi.mock('../../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }));
vi.mock('../../../session/useSession', () => ({ useSession: () => null }));
vi.mock('../../../api/client', () => ({ api: { orgSignIn: vi.fn() } }));
vi.mock('../../../components/auth/AuthLayout', () => ({
  AuthLayout: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => (
    <main>
      {children}
      {footer}
    </main>
  ),
}));
vi.mock('../../../components/ui/Dialog', () => ({
  Dialog: ({ open, title, children }: { open: boolean; title: string; children: React.ReactNode }) =>
    open ? <div role="dialog" aria-label={title}><h2>{title}</h2>{children}</div> : null,
}));
vi.mock('../../../components/ui/Button', () => ({
  Button: ({ children, type = 'button', onClick }: { children: React.ReactNode; type?: 'button' | 'submit' | 'reset'; onClick?: () => void }) => (
    <button type={type} onClick={onClick}>{children}</button>
  ),
}));
vi.mock('../../../components/ui/TextField', () => ({
  TextField: ({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) => (
    <label htmlFor={id}>{label}<input id={id} value={value} onChange={(event) => onChange(event.target.value)} /></label>
  ),
}));
vi.mock('../../../components/ui/PasswordField', () => ({
  PasswordField: ({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) => (
    <label htmlFor={id}>{label}<input id={id} type="password" value={value} onChange={(event) => onChange(event.target.value)} /></label>
  ),
}));

import OrganizationSignInPage from './OrganizationSignInPage';

afterEach(() => cleanup());

describe('organization sign-in', () => {
  it('starts with blank credentials and shows no demo account', () => {
    render(<MemoryRouter><OrganizationSignInPage /></MemoryRouter>);

    expect(screen.queryByRole('button', { name: 'Use sample account' })).toBeNull();
    expect((screen.getByLabelText('Student ID') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  });

  it('navigates with applicant=0 when choosing "No, create an account" from the signup prompt', () => {
    function LocationProbe() {
      const location = useLocation();
      return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
    }

    render(
      <MemoryRouter initialEntries={['/organization/sign-in']}>
        <Routes>
          <Route path="/organization/sign-in" element={<OrganizationSignInPage />} />
          <Route path="/organization/sign-up" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create an organization account' }));
    fireEvent.click(screen.getByRole('button', { name: 'No, create an account' }));

    expect(screen.getByTestId('location').textContent).toBe('/organization/sign-up?applicant=0');
  });
});
