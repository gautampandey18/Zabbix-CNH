import { HttpError } from '@zabbix-cnh/server-common';
import { isDevAction, runDevAction } from '@/modules/dev/dev.service';
import { isIntegrationTarget } from '@/modules/platform/integrations.service';
import { searchTenant } from '@/modules/search/search.service';
import { severityName } from '@/modules/notifications/severity';

// jest.mock calls are hoisted above the imports by babel-jest/ts-jest.
jest.mock('@zabbix-cnh/server-common', () => ({
  ...jest.requireActual('@zabbix-cnh/server-common'),
  getTenantHostGroups: jest.fn(async () => ['AGRI/ERP']),
}));
jest.mock('@/core/audit/audit.service', () => ({ audit: jest.fn() }));
jest.mock('@/modules/monitoring/hosts.service', () => ({ listHosts: jest.fn(async () => []) }));

const t = {
  tenantId: 't1',
  roles: ['viewer'],
  user: { id: 'u', name: 'U', email: '', exp: 0 },
  can: () => false,
} as never;

describe('developer tools', () => {
  const original = process.env.RUNTIME_MODE;
  afterEach(() => {
    process.env.RUNTIME_MODE = original;
    globalThis.__zabbixCnhLocal = undefined;
  });

  it('are refused (404) outside the local runtime', async () => {
    delete process.env.RUNTIME_MODE;
    await expect(runDevAction(t, { action: 'raise-problem' })).rejects.toMatchObject({ status: 404 });
  });

  it('validate the action and call the local stack hooks', async () => {
    process.env.RUNTIME_MODE = 'local';
    const dev = { raiseProblem: jest.fn(async () => undefined), dropRealtime: jest.fn() };
    globalThis.__zabbixCnhLocal = { db: {} as never, bus: {} as never, startedAt: 0, dev };
    await expect(runDevAction(t, { action: 'nope' })).rejects.toBeInstanceOf(HttpError);
    await runDevAction(t, { action: 'raise-problem', severity: 5 });
    expect(dev.raiseProblem).toHaveBeenCalledWith(expect.objectContaining({ severity: 5, groups: ['AGRI/ERP'] }));
    await runDevAction(t, { action: 'raise-problem', severity: 99 });
    expect(dev.raiseProblem).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 4 }));
    await runDevAction(t, { action: 'drop-realtime' });
    expect(dev.dropRealtime).toHaveBeenCalled();
    expect(isDevAction('drop-realtime')).toBe(true);
  });
});

describe('platform helpers', () => {
  it('accept only known integration targets', () => {
    expect(['zabbix', 'kafka', 'realtime', 'itsm'].every(isIntegrationTarget)).toBe(true);
    expect(isIntegrationTarget('postgres')).toBe(false);
  });

  it('names severities', () => {
    expect(severityName(5)).toBe('Disaster');
    expect(severityName(9)).toBe('Unknown');
  });

  it('search needs at least two characters and never queries for less', async () => {
    await expect(searchTenant(t, ' e ')).resolves.toEqual({ query: 'e', hosts: [], problems: [], incidents: [] });
  });
});
