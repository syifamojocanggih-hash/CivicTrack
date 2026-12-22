import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectStatusBadge } from './ProjectStatusBadge';

describe('ProjectStatusBadge (DESIGN.md neutral lifecycle)', () => {
  const cases: Array<[string, string]> = [
    ['planned', 'Direncanakan'],
    ['scheduled', 'Segera dimulai'],
    ['berjalan', 'Sedang berjalan'],
    ['selesai', 'Selesai'],
    ['ditangguhkan', 'Ditangguhkan'],
    ['dibatalkan', 'Dibatalkan'],
  ];

  it.each(cases)('renders lifecycle status "%s" as "%s"', (status, label) => {
    render(<ProjectStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
