import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginPage } from './LoginPage';
import { apiService } from '../services/api';

vi.mock('../services/api', () => ({
  apiService: {
    login: vi.fn(),
    register: vi.fn(),
  },
}));

describe('LoginPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders split-screen with branding, illustration, role gateway dropdown, and login form fields', () => {
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={vi.fn()}
        onBackToHome={vi.fn()}
      />
    );

    // Left panel branding & welcome
    expect(screen.getByRole('region', { name: /informasi civictrack/i })).toBeInTheDocument();
    expect(screen.getByText('Welcome!')).toBeInTheDocument();

    // Right panel login header & role dropdown
    expect(screen.getByRole('heading', { level: 2, name: /log in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/peran akses portal/i)).toBeInTheDocument();
    expect(screen.getByText("Don't have an account?")).toBeInTheDocument();
    expect(screen.getByText('It will take less than a minute.')).toBeInTheDocument();

    // Inputs & action controls
    expect(screen.getByPlaceholderText('Username')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/remember password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /forget your password\?/i })).toBeInTheDocument();
  });

  it('adapts gateway UI per selected login role and hides register link for non-warga roles', () => {
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={vi.fn()}
        onBackToHome={vi.fn()}
      />
    );

    const roleSelect = screen.getByLabelText(/peran akses portal/i);
    fireEvent.change(roleSelect, { target: { value: 'penanggung_jawab' } });

    expect(screen.queryByRole('button', { name: /create an account/i })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Email / Username Admin Dinas')).toBeInTheDocument();
    expect(screen.getByText(/Siapkan PIN Kode Akses Proyek/i)).toBeInTheDocument();

    fireEvent.change(roleSelect, { target: { value: 'aparatur_pemerintah' } });
    expect(screen.getByPlaceholderText('Email / Username Pimpinan Instansi')).toBeInTheDocument();
    expect(screen.getByText(/evaluasi kinerja lintas OPD/i)).toBeInTheDocument();
  });

  it('switches between Login and Create an Account modes without role dropdown or gray role box in register', () => {
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={vi.fn()}
        onBackToHome={vi.fn()}
      />
    );

    const switchBtn = screen.getByRole('button', { name: /create an account/i });
    fireEvent.click(switchBtn);

    expect(screen.getByRole('heading', { level: 2, name: /create an account/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Masukkan nama lengkap Anda')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('nama@email.com')).toBeInTheDocument();
    expect(screen.queryByLabelText(/peran akses portal/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pendaftaran mandiri terdaftar otomatis/i)).not.toBeInTheDocument();

    // Sign up disabled until privacy policy checkbox is checked
    const signUpBtn = screen.getByRole('button', { name: /sign up/i });
    expect(signUpBtn).toBeDisabled();

    const loginBackBtn = screen.getByRole('button', { name: /masuk sekarang/i });
    fireEvent.click(loginBackBtn);
    expect(screen.getByRole('heading', { level: 2, name: /log in/i })).toBeInTheDocument();
  });

  it('opens Privacy Policy page from register and enables Sign up upon accepting', async () => {
    const mockUser = {
      id: 99,
      nama: 'Warga Baru',
      email: 'wargabaru@civictrack.id',
      role: 'warga' as const,
      privacy_accepted_at: null,
    };
    (apiService.register as any).mockResolvedValueOnce({
      token: 'fake-token-reg',
      user: mockUser,
    });

    const mockOnLoginSuccess = vi.fn();
    render(
      <LoginPage
        initialMode="register"
        onLoginSuccess={mockOnLoginSuccess}
        onBackToHome={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Masukkan nama lengkap Anda'), {
      target: { value: 'Warga Baru' },
    });
    fireEvent.change(screen.getByPlaceholderText('nama@email.com'), {
      target: { value: 'wargabaru@civictrack.id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'password123' },
    });

    expect(screen.getByRole('button', { name: /sign up/i })).toBeDisabled();

    // Open privacy policy page from link
    fireEvent.click(screen.getByRole('button', { name: /Kebijakan Privasi & Ketentuan Layanan/i }));
    expect(screen.getByText(/Pelindungan Data Pribadi & Transparansi Partisipatif CivicTrack/i)).toBeInTheDocument();

    // Accept from privacy policy page -> returns to register with checkbox checked & inputs preserved
    fireEvent.click(screen.getByRole('button', { name: /Setujui & Kembali ke Pendaftaran/i }));
    const signUpBtn = screen.getByRole('button', { name: /sign up/i });
    expect(signUpBtn).not.toBeDisabled();

    fireEvent.click(signUpBtn);

    await waitFor(() => {
      expect(apiService.register).toHaveBeenCalledWith('Warga Baru', 'wargabaru@civictrack.id', 'password123', true);
      expect(mockOnLoginSuccess).toHaveBeenCalledWith(mockUser);
    });
  });

  it('submits valid login credentials with selected gateway role and calls onLoginSuccess', async () => {
    const mockUser = {
      id: 1,
      nama: 'Warga Lamongan',
      email: 'warga@civictrack.id',
      role: 'warga' as const,
    };
    (apiService.login as any).mockResolvedValueOnce({
      access_token: 'fake-token-123',
      user: mockUser,
    });

    const mockOnLoginSuccess = vi.fn();
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={mockOnLoginSuccess}
        onBackToHome={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Username'), {
      target: { value: 'warga@civictrack.id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'password123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(apiService.login).toHaveBeenCalledWith('warga@civictrack.id', 'password123', 'warga');
      expect(mockOnLoginSuccess).toHaveBeenCalledWith(mockUser);
    });
  });

  it('rejects login when user role does not match selected portal gateway', async () => {
    (apiService.login as any).mockResolvedValueOnce({
      access_token: 'fake-token-mismatch',
      user: {
        id: 5,
        nama: 'Warga Biasa',
        email: 'warga@civictrack.id',
        role: 'warga' as const,
      },
    });

    const mockOnLoginSuccess = vi.fn();
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={mockOnLoginSuccess}
        onBackToHome={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/peran akses portal/i), {
      target: { value: 'aparatur_pemerintah' },
    });
    fireEvent.change(screen.getByPlaceholderText('Email / Username Pimpinan Instansi'), {
      target: { value: 'warga@civictrack.id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'password123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/tidak sesuai dengan portal/i);
      expect(mockOnLoginSuccess).not.toHaveBeenCalled();
    });
  });

  it('displays error alert when login fails', async () => {
    (apiService.login as any).mockRejectedValueOnce(new Error('Email atau password salah'));

    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={vi.fn()}
        onBackToHome={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Username'), {
      target: { value: 'wrong@civictrack.id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'wrongpass' },
    });

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Email atau password salah')).toBeInTheDocument();
    });
  });

  it('navigates back to home when back button is clicked', () => {
    const mockOnBackToHome = vi.fn();
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={vi.fn()}
        onBackToHome={mockOnBackToHome}
      />
    );

    const backBtn = screen.getByRole('button', { name: /kembali ke beranda civictrack/i });
    fireEvent.click(backBtn);
    expect(mockOnBackToHome).toHaveBeenCalled();
  });

  it('changes active carousel slide when clicking dot', () => {
    render(
      <LoginPage
        initialMode="login"
        onLoginSuccess={vi.fn()}
        onBackToHome={vi.fn()}
      />
    );

    const slide2Dot = screen.getByRole('tab', { name: /lihat slide 2/i });
    fireEvent.click(slide2Dot);

    expect(screen.getByText('Smart AI Routing')).toBeInTheDocument();
  });
});
