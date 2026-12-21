import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrivacyPolicyPage } from './PrivacyPolicyPage';

describe('PrivacyPolicyPage Component', () => {
  it('requires checking consent checkbox before allowing first-time login user to continue', async () => {
    const onAcceptFirstLogin = vi.fn().mockResolvedValue(undefined);
    const onDeclineFirstLogin = vi.fn();

    render(
      <PrivacyPolicyPage
        mode="first-login-consent"
        user={{
          id: 12,
          nama: 'Admin Dinas PU',
          email: 'pu@lamongankab.go.id',
          role: 'penanggung_jawab',
          privacy_accepted_at: null,
        }}
        onAcceptFirstLogin={onAcceptFirstLogin}
        onDeclineFirstLogin={onDeclineFirstLogin}
      />
    );

    expect(screen.getByText(/Persetujuan Pengguna Pertama/i)).toBeInTheDocument();
    expect(screen.getByText(/Admin Dinas PU/i)).toBeInTheDocument();

    const continueBtn = screen.getByRole('button', { name: /Setujui & Lanjutkan/i });
    expect(continueBtn).toBeDisabled();

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(continueBtn).not.toBeDisabled();

    fireEvent.click(continueBtn);
    await waitFor(() => {
      expect(onAcceptFirstLogin).toHaveBeenCalledTimes(1);
    });
  });
});
