// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { apiService } from './api';
import { StatStrip } from '../components/StatStrip';
import { DashboardHeader } from '../components/dashboard/DashboardHeader';

describe('Dynamic API & Cross-Component Connectivity (No Static Mock Leaks)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('apiService.getStats() returns exact zero/live metrics from backend without magic fallbacks (247 / 12 / 18)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        total_proyek: 0,
        total_anggaran: 0,
        total_laporan: 0,
        total_dinas: 4,
        total_warga: 120,
      }),
    } as any);

    const stats = await apiService.getStats();

    expect(stats.totalProyekCount).toBe(0);
    expect(stats.totalProyek).toBe('0');
    expect(stats.totalAnggaran).toBe('Rp 0.0M');
    expect(stats.totalDinas).toBe(4);
    expect(stats.totalWarga).toBe('120');

    // Render StatStrip directly with live stats and confirm dynamic numbers render (no static defaults)
    render(<StatStrip stats={stats} />);
    expect(screen.getByText('Rp 0.0M')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
  });

  it('apiService.getAllReports() and getAllReviews() do NOT leak mock records when backend responds 200 OK', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any) => {
      if (typeof url === 'string' && url.includes('/laporan')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 501,
              proyek_id: 1,
              nama_proyek: 'Proyek Live Test',
              user_id: 7,
              isi_laporan: 'Judul Live: Laporan nyata dari PostgreSQL.',
              status_tindak_lanjut: 'baru',
              created_at: '2026-12-04T10:00:00Z',
              pelapor: { id: 7, nama: 'Warga Nyata', email: 'nyata@test.id', role: 'warga' },
            },
          ],
        } as any;
      }
      if (typeof url === 'string' && url.includes('/ulasan')) {
        return {
          ok: true,
          json: async () => [],
        } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    const reports = await apiService.getAllReports();
    expect(reports).toHaveLength(1);
    expect(reports[0].id).toBe(501);
    expect(reports[0].judul).toBe('Judul Live');

    const reviews = await apiService.getAllReviews();
    expect(reviews).toHaveLength(0);
  });

  it('subscribeProject & unsubscribeProject sync backend /subscriptions and dispatch live cross-component events', async () => {
    window.localStorage.setItem('civictrack_token', 'fake-jwt');
    window.localStorage.setItem(
      'civictrack_user',
      JSON.stringify({ id: 55, nama: 'Warga Sync', email: 'sync@test.id', role: 'warga' })
    );

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, opts: any) => {
      if (typeof url === 'string' && url.endsWith('/subscriptions')) {
        return { ok: true, json: async () => [1, 7] } as any;
      }
      if (typeof url === 'string' && url.includes('/subscribe') && opts?.method === 'POST') {
        return { ok: true, json: async () => ({ proyek_id: 9, is_subscribed: true }) } as any;
      }
      if (typeof url === 'string' && url.includes('/subscribe') && opts?.method === 'DELETE') {
        return { ok: true, json: async () => ({ proyek_id: 9, is_subscribed: false }) } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    const eventSpy = vi.fn();
    window.addEventListener('civictrack_subscription_updated', eventSpy);

    const subRes = await apiService.subscribeProject(9);
    expect(subRes.is_subscribed).toBe(true);
    expect(eventSpy).toHaveBeenCalledTimes(1);
    expect(eventSpy.mock.calls[0][0].detail).toEqual({ proyek_id: 9, is_subscribed: true });

    const ids = await apiService.getSubscribedProjectIds(55);
    expect(ids).toEqual([1, 7]);
    expect(fetchMock).toHaveBeenCalled();

    const unsubRes = await apiService.unsubscribeProject(9);
    expect(unsubRes.is_subscribed).toBe(false);
    expect(eventSpy).toHaveBeenCalledTimes(2);

    window.removeEventListener('civictrack_subscription_updated', eventSpy);
  });

  it('DashboardHeader shows empty notification state (never static MOCK_DYNAMIC_NOTIFICATIONS) when API returns []', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [],
    } as any);
    window.localStorage.setItem('civictrack_token', 'fake-jwt');

    render(
      <DashboardHeader
        currentUser={{ id: 88, nama: 'Budi', email: 'budi@test.id', role: 'warga' }}
        onLogout={() => {}}
        onToggleMobileSidebar={() => {}}
      />
    );

    const bellBtn = screen.getByTitle('Notifikasi Pembaruan');
    bellBtn.click();

    await waitFor(() => {
      expect(screen.getByText(/Belum ada notifikasi pembaruan proyek/i)).toBeInTheDocument();
    });
  });
});
