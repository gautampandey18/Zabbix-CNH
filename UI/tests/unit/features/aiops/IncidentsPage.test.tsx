import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import IncidentsPage from '@/features/aiops/pages/IncidentsPage';

afterEach(() => jest.restoreAllMocks());

const incident = (id: string, severity: number, status: string) => ({
  id,
  tenantId: 't1',
  title: `Incident ${id}`,
  severity,
  status,
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
  affectedServices: ['ERP'],
  correlatedProblemCount: 3,
  activeProblemCount: 1,
  correlationScore: 0.8,
  version: 1,
});

function Search() {
  return <div data-testid="search">{useLocation().search}</div>;
}

describe('IncidentsPage', () => {
  it('shows counts per status, filters by severity in the URL and by clicking a count', async () => {
    const urls: string[] = [];
    mockFetch({
      'GET /api/aiops/incidents/counts': { open: 4, investigating: 2, mitigated: 0, resolved: 7, active: 6 },
      'GET /api/aiops/incidents': (req: Request) => {
        urls.push(req.url);
        return [incident('INC-1', 5, 'open'), incident('INC-2', 3, 'investigating')];
      },
    });
    renderWithProviders(
      <>
        <IncidentsPage />
        <Routes>
          <Route path="*" element={<Search />} />
        </Routes>
      </>,
      { roles: ['engineer'], route: '/aiops/incidents' },
    );

    const open = await screen.findByRole('button', { name: /^Open/ });
    await waitFor(() => expect(within(open).getByText('4')).toBeInTheDocument());
    expect(await screen.findByText('Incident INC-1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Incidents (2)' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox', { name: 'Min severity' }));
    await userEvent.click(screen.getByRole('option', { name: 'High+' }));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent('minSeverity=4'));
    await waitFor(() => expect(urls.some((u) => u.includes('minSeverity=4'))).toBe(true));

    await userEvent.click(screen.getByRole('button', { name: /^Resolved/ }));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent('status=resolved'));
  });
});
