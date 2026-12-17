import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import { problem } from '@tests/fixtures/problem.fixture';
import { GlobalSearch } from '@/layout/GlobalSearch';

afterEach(() => jest.restoreAllMocks());

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

const results = {
  query: 'erp',
  hosts: [
    {
      id: 'erp-db-01',
      name: 'erp-db-01',
      ip: '10.0.0.1',
      group: 'ERP',
      status: 'down',
      activeProblems: 1,
      cpuPct: 10,
      memPct: 20,
      lastSeen: '2026-01-01T00:00:00Z',
    },
  ],
  problems: [problem()],
  incidents: [],
};

describe('GlobalSearch', () => {
  it('searches the active tenant and opens a result with the keyboard', async () => {
    const spy = mockFetch({ 'GET /api/search': results });
    renderWithProviders(
      <>
        <GlobalSearch />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </>,
      { roles: ['viewer'] },
    );
    const box = screen.getByRole('combobox', { name: /search hosts/i });
    await userEvent.type(box, 'erp');
    expect(await screen.findByRole('option', { name: /erp-db-01.*10\.0\.0\.1/ })).toBeInTheDocument();
    const url = new URL((spy.mock.calls.at(-1)![0] as Request).url);
    expect(url.searchParams.get('q')).toBe('erp');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/monitoring/hosts/erp-db-01'));
  });

  it('says when nothing matches', async () => {
    mockFetch({ 'GET /api/search': { query: 'zzz', hosts: [], problems: [], incidents: [] } });
    renderWithProviders(<GlobalSearch />);
    await userEvent.type(screen.getByRole('combobox'), 'zzz');
    expect(await screen.findByText(/No hosts, problems or incidents match “zzz” in Tenant One/)).toBeInTheDocument();
  });

  it('focuses with the "/" shortcut', async () => {
    renderWithProviders(<GlobalSearch />);
    await userEvent.keyboard('/');
    expect(screen.getByRole('combobox')).toHaveFocus();
  });
});
