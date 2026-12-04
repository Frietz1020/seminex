import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  session: null as { role: string } | null,
}));

vi.mock('../session/useSession', () => ({ useSession: () => state.session }));
vi.mock('../components/shell/BrandMark', () => ({ BrandMark: () => null }));

import { NotFoundPage } from './NotFoundPage';

afterEach(() => {
  cleanup();
  state.session = null;
});

describe('NotFoundPage', () => {
  it('links signed-out visitors back to portals and sign in', () => {
    render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /back to portals/i }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /sign in/i }).getAttribute('href')).toBe('/sign-in');
  });

  it('links participants to /home', () => {
    state.session = { role: 'participant' };
    render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /go to home/i }).getAttribute('href')).toBe('/home');
    expect(screen.queryByRole('link', { name: /sign in/i })).toBeNull();
  });

  it('links organization members to /org', () => {
    state.session = { role: 'org_member' };
    render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /go to organization portal/i }).getAttribute('href')).toBe('/org');
  });

  it('links advisers to /org/adviser/requests', () => {
    state.session = { role: 'adviser' };
    render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /go to adviser portal/i }).getAttribute('href')).toBe('/org/adviser/requests');
  });
});
