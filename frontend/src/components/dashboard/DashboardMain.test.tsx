import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardMain } from './DashboardMain';
import type { UserProfile } from '../../types';

vi.mock('./DashboardSidebar', () => ({
  DashboardSidebar: ({ activeNavSection }: { activeNavSection: string }) => (
    <div data-testid="sidebar-section">{activeNavSection}</div>
  ),
  getDashboardNavItems: () => [],
}));

vi.mock('./DashboardHeader', () => ({
  DashboardHeader: ({ activeNavTitle }: { activeNavTitle: string }) => (
    <div data-testid="header-title">{activeNavTitle}</div>
  ),
}));

vi.mock('./WargaDashboard', () => ({
  WargaDashboard: () => <div data-testid="warga-dash" />,
}));

vi.mock('./AdminDinasDashboard', () => ({
  AdminDinasDashboard: () => <div data-testid="dinas-dash" />,
}));

vi.mock('./PimpinanDashboard', () => ({
  PimpinanDashboard: ({ activeSection }: { activeSection?: string }) => (
    <div data-testid="pimpinan-dash">{activeSection}</div>
  ),
}));

const pimpinanUser: UserProfile = {
  id: 1,
  nama: 'Pimpinan Test',
  email: 'pimpinan@test.go.id',
  role: 'pimpinan_instansi',
};

const dinasUser: UserProfile = {
  id: 2,
  nama: 'Dinas Test',
  email: 'dinas@test.go.id',
  role: 'admin_dinas',
};

describe('DashboardMain', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('preserves saved sessionStorage nav section on initial mount and displays lead_time title', () => {
    sessionStorage.setItem('civictrack_active_nav_section', 'lead_time');

    render(
      <DashboardMain
        currentUser={pimpinanUser}
        projects={[]}
        onLogout={vi.fn()}
        onOpenProjectDetail={vi.fn()}
        onOpenAIRoute={vi.fn()}
        onOpenOpenDataModal={vi.fn()}
      />
    );

    expect(screen.getByTestId('sidebar-section')).toHaveTextContent('lead_time');
    expect(screen.getByTestId('header-title')).toHaveTextContent('Lead Time Advantage & Peringatan Dini');
  });

  it('resets nav section to role default when user role changes', () => {
    sessionStorage.setItem('civictrack_active_nav_section', 'sebaran_wilayah');

    const { rerender } = render(
      <DashboardMain
        currentUser={pimpinanUser}
        projects={[]}
        onLogout={vi.fn()}
        onOpenProjectDetail={vi.fn()}
        onOpenAIRoute={vi.fn()}
        onOpenOpenDataModal={vi.fn()}
      />
    );

    expect(screen.getByTestId('sidebar-section')).toHaveTextContent('sebaran_wilayah');

    rerender(
      <DashboardMain
        currentUser={dinasUser}
        projects={[]}
        onLogout={vi.fn()}
        onOpenProjectDetail={vi.fn()}
        onOpenAIRoute={vi.fn()}
        onOpenOpenDataModal={vi.fn()}
      />
    );

    expect(sessionStorage.getItem('civictrack_active_nav_section')).toBe('proyek');
    expect(screen.queryByTestId('sidebar-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('header-title')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buka Lembar Kerja Proyek' })).toBeInTheDocument();
  });

  it('renders mobile PWA bottom navigation bar with Overview button that switches to overview', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem('civictrack_active_nav_section', 'lead_time');

    render(
      <DashboardMain
        currentUser={pimpinanUser}
        projects={[]}
        onLogout={vi.fn()}
        onOpenProjectDetail={vi.fn()}
        onOpenAIRoute={vi.fn()}
        onOpenOpenDataModal={vi.fn()}
      />
    );

    const mobileNav = screen.getByRole('navigation', { name: /Navigasi Cepat Mobile/i });
    expect(mobileNav).toBeInTheDocument();

    const overviewBtn = screen.getByRole('button', { name: /^Overview$/i });
    await user.click(overviewBtn);
    expect(screen.getByTestId('sidebar-section')).toHaveTextContent('overview');
  });
});
