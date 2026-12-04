import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HowItWorksSection } from './HowItWorksSection';

describe('HowItWorksSection', () => {
  it('switches through all 4 interactive steps without displaying removed tag badges', async () => {
    const user = userEvent.setup();
    render(<HowItWorksSection />);

    expect(screen.getByText('Tahap 1 dari 4')).toBeInTheDocument();
    expect(screen.queryByText('Akses Publik')).not.toBeInTheDocument();
    expect(screen.queryByText('Keterbukaan Data')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(screen.getByText('Tahap 2 dari 4')).toBeInTheDocument();
    expect(screen.getByText('Rp 4,2 miliar')).toBeInTheDocument();
    expect(screen.queryByText('Keterbukaan Data')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(screen.getByText('Tahap 3 dari 4')).toBeInTheDocument();
    expect(screen.getByText(/-7\.1167, 112\.4167/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(screen.getByText('Tahap 4 dari 4')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mulai dari awal' }));
    expect(screen.getByText('Tahap 1 dari 4')).toBeInTheDocument();
  });
});
