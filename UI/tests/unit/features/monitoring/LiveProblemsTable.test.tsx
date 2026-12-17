import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import { problem } from '@tests/fixtures/problem.fixture';
import { LiveProblemsTable } from '@/features/monitoring/components/LiveProblemsTable';
import { TENANT_HEADER } from '@/services/api/baseQuery';

afterEach(() => jest.restoreAllMocks());

describe('LiveProblemsTable', () => {
  it('loads problems with tenant + bearer headers', async () => {
    const fetchSpy = mockFetch({ 'GET /api/monitoring/problems': [problem()] });
    renderWithProviders(<LiveProblemsTable filter={{}} />, { roles: ['viewer'] });

    expect(await screen.findByText('erp-db-01')).toBeInTheDocument();
    const req = fetchSpy.mock.calls[0][0] as Request;
    expect(req.headers.get(TENANT_HEADER)).toBe('t1');
    expect(req.headers.get('X-Correlation-Id')).toBeTruthy();
  });

  it('viewer cannot acknowledge', async () => {
    mockFetch({ 'GET /api/monitoring/problems': [problem()] });
    renderWithProviders(<LiveProblemsTable filter={{}} />, { roles: ['viewer'] });
    await screen.findByText('erp-db-01');
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
  });

  it('operator acknowledges via dialog (optimistic update)', async () => {
    const ackBodies: unknown[] = [];
    mockFetch({
      'GET /api/monitoring/problems': [problem()],
      'POST /api/monitoring/problems/p1/ack': async (req: Request) => {
        ackBodies.push(await req.clone().json());
        return {};
      },
    });
    renderWithProviders(<LiveProblemsTable filter={{}} />, { roles: ['operator'] });

    await userEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }));
    const dialog = await screen.findByRole('dialog'); // dialog chunk is lazy-loaded
    const confirm = within(dialog).getByRole('button', { name: 'Acknowledge' });
    expect(confirm).toBeDisabled(); // message required
    await userEvent.type(within(dialog).getByLabelText(/Message/), 'Investigating disk');
    await userEvent.click(confirm);

    await waitFor(() => expect(screen.getByText('Acknowledged')).toBeInTheDocument());
    await waitFor(() => expect(ackBodies).toEqual([{ message: 'Investigating disk', close: false }]));
  });

  it('shows an error with retry', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ message: 'Zabbix API unavailable' }), { status: 502 }));
    renderWithProviders(<LiveProblemsTable filter={{}} />);
    expect(await screen.findByText('Zabbix API unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
