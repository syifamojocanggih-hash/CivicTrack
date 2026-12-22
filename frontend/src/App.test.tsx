import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';

vi.mock('./components/dashboard/DashboardMain', () => ({
  DashboardMain: ({ currentUser }: { currentUser: { nama: string } }) => (
    <div data-testid="dashboard-main-view">Dashboard: {currentUser.nama}</div>
  ),
}));

vi.mock('./components/HeroSection', () => ({
  HeroSection: () => <div data-testid="landing-hero-view">Landing Page</div>,
}));

vi.mock('./services/api', () => ({
  apiService: {
    getProjects: vi.fn().mockResolvedValue([]),
    getStats: vi.fn().mockResolvedValue({
      totalProyekCount: 0,
      totalAnggaran: 'Rp 0',
      totalWarga: 0,
      totalDinas: 0,
    }),
  },
}));

describe('App auth & landing page visibility', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('shows landing page when logged out', () => {
    render(<App />);
    expect(screen.getByTestId('landing-hero-view')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-main-view')).not.toBeInTheDocument();
  });

  it('hides landing page and renders dashboard directly when user is already logged in', () => {
    localStorage.setItem(
      'civictrack_user',
      JSON.stringify({
        id: 3,
        nama: 'Budi Santoso',
        email: 'budi.santoso@civictrack.demo',
        role: 'warga',
        privacy_accepted_at: '2026-12-22T00:00:00Z',
      })
    );
    window.history.pushState({}, '', '/');

    render(<App />);
    expect(screen.getByTestId('dashboard-main-view')).toHaveTextContent('Dashboard: Budi Santoso');
    expect(screen.queryByTestId('landing-hero-view')).not.toBeInTheDocument();
  });
});
