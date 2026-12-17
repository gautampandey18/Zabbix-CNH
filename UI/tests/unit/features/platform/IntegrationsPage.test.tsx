import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import IntegrationsPage from '@/features/platform/pages/IntegrationsPage';

afterEach(() => jest.restoreAllMocks());

const status = {
  runtime: 'services',
  checkedAt: '2026-12-15T10:00:00Z',
  zabbix: {
    ok: true,
    endpoint: 'https://zabbix.cnh.example/api_jsonrpc.php',
    version: '7.0.6',
    latencyMs: 42,
    hostGroups: 4,
  },
  kafka: {
    ok: true,
    transport: 'kafka',
    brokers: ['eh.servicebus.windows.net:9093'],
    topics: [
      {
        name: 'zabbix.events.raw',
        partitions: 12,
        consumerGroups: ['aiops-engine'],
        messagesPerSec: 140,
        lag: 7,
        totalMessages: 9000,
      },
      {
        name: 'zabbix.metrics.raw',
        partitions: 24,
        consumerGroups: [],
        messagesPerSec: null,
        lag: 650,
        totalMessages: 1,
      },
    ],
  },
  realtime: {
    ok: false,
    endpoint: '/ws',
    connections: null,
    epoch: null,
    lastSequence: null,
    messagesSent: null,
    error: 'gateway health returned HTTP 503',
  },
};

describe('IntegrationsPage', () => {
  it('shows Zabbix, Kafka topics with lag and gateway health', async () => {
    mockFetch({ 'GET /api/platform/integrations': status });
    renderWithProviders(<IntegrationsPage />);
    expect(await screen.findByText('7.0.6 (apiinfo.version)')).toBeInTheDocument();
    expect(screen.getByText('Kafka topics (Event Hubs)')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('zabbix.events.raw')).toBeInTheDocument();
    expect(screen.getByLabelText('Lag 650 messages')).toBeInTheDocument();
    expect(screen.getByText('gateway health returned HTTP 503')).toBeInTheDocument();
  });

  it('runs a connection test and shows the result', async () => {
    mockFetch({
      'GET /api/platform/integrations': status,
      'POST /api/platform/integrations/test': {
        target: 'zabbix',
        ok: true,
        latencyMs: 40,
        message: 'Connected in 40 ms · Zabbix 7.0.6 · API token accepted',
      },
    });
    renderWithProviders(<IntegrationsPage />);
    const card = await screen.findByRole('region', { name: 'Zabbix API' });
    await userEvent.click(within(card).getByRole('button', { name: 'Test connection' }));
    expect(await within(card).findByText(/API token accepted/)).toBeInTheDocument();
  });
});
