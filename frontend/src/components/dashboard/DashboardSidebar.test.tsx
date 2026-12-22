import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardSidebar } from './DashboardSidebar';
import type { UserProfile } from '../../types';

const baseProps = {
  activeNavSection: 'proyek',
  onSelectNavSection: vi.fn(),
  onLogout: vi.fn(),
  onOpenOpenDataModal: vi.fn(),
  isCollapsed: false,
  onToggleCollapse: vi.fn(),
  isMobileOpen: false,
  onCloseMobile: vi.fn(),
};

describe('DashboardSidebar', () => {
  it.each<UserProfile['role']>(['warga', 'admin_dinas', 'pimpinan_instansi'])(
    'renders "Overview & Ringkasan" side button for role %s and calls onSelectNavSection("overview")',
    async (role) => {
      const user = userEvent.setup();
      const onSelectNavSection = vi.fn();
      const currentUser: UserProfile = {
        id: 10,
        nama: 'Tester',
        email: 'tester@civictrack.id',
        role,
      };

      render(
        <DashboardSidebar
          {...baseProps}
          currentUser={currentUser}
          onSelectNavSection={onSelectNavSection}
        />
      );

      const overviewBtn = screen.getByRole('button', { name: /Overview & Ringkasan/i });
      expect(overviewBtn).toBeInTheDocument();

      await user.click(overviewBtn);
      expect(onSelectNavSection).toHaveBeenCalledWith('overview');
    }
  );

  it('shows 5 merged pages for warga including Aduan & Evaluasi Proyek', () => {
    const wargaUser: UserProfile = {
      id: 11,
      nama: 'Warga',
      email: 'warga@civictrack.id',
      role: 'warga',
    };

    render(<DashboardSidebar {...baseProps} currentUser={wargaUser} />);

    expect(screen.getByRole('button', { name: /Overview & Ringkasan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Proyek Diikuti/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aduan & Evaluasi Proyek/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rating & Ulasan Kepuasan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rute Alternatif AI/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Evaluasi Cacat Pasca-Proyek/i })).not.toBeInTheDocument();
  });
});
