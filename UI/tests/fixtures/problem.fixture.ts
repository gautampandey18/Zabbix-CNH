import { Severity, type Problem } from '@/types/domain';

export const problem = (over: Partial<Problem> = {}): Problem => ({
  id: 'p1',
  eventId: 'e1',
  hostId: 'h1',
  hostName: 'erp-db-01',
  name: 'High CPU utilisation (>90% for 5m)',
  severity: Severity.High,
  startedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
  acknowledged: false,
  tags: {},
  ...over,
});
