import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import { CorrelationGraphPanel } from '@/features/aiops/components/CorrelationGraphPanel';

afterEach(() => jest.restoreAllMocks());

describe('CorrelationGraphPanel', () => {
  it('explains the grouping for the strongest host and lets the user jump to linked entities', async () => {
    mockFetch({
      'GET /api/aiops/incidents/INC-1/correlation': {
        incidentId: 'INC-1',
        nodes: [
          { id: 'svc:ERP', label: 'ERP', kind: 'service' },
          { id: 'host:db', label: 'erp-db-01', kind: 'host' },
          { id: 'p:1', label: 'Deadlocks', kind: 'problem', severity: 5 },
        ],
        edges: [
          { source: 'host:db', target: 'svc:ERP', weight: 0.9, reason: 'topology' },
          { source: 'p:1', target: 'host:db', weight: 1, reason: 'temporal' },
        ],
      },
    });
    renderWithProviders(<CorrelationGraphPanel incidentId="INC-1" />, { roles: ['engineer'] });
    const panel = await screen.findByRole('complementary', { name: 'Selected entity' });
    expect(panel).toHaveTextContent('Selected host');
    expect(panel).toHaveTextContent('erp-db-01');
    expect(screen.getByText('Started close together in time')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open host' })).toHaveAttribute('href', '/monitoring/hosts/erp-db-01');

    await userEvent.click(screen.getByRole('button', { name: 'Deadlocks' }));
    expect(screen.getByRole('complementary', { name: 'Selected entity' })).toHaveTextContent('Selected problem');
  });

  it('says when there is nothing to show', async () => {
    mockFetch({ 'GET /api/aiops/incidents/INC-2/correlation': { incidentId: 'INC-2', nodes: [], edges: [] } });
    renderWithProviders(<CorrelationGraphPanel incidentId="INC-2" />, { roles: ['engineer'] });
    expect(await screen.findByText('No correlation data')).toBeInTheDocument();
  });
});
