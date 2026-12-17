import { linksOf } from '@/features/aiops/components/CorrelationGraphPanel';
import type { CorrelationGraph } from '@/types/domain';

const graph: CorrelationGraph = {
  incidentId: 'INC-1',
  nodes: [
    { id: 'svc:ERP', label: 'ERP', kind: 'service' },
    { id: 'host:db', label: 'erp-db-01', kind: 'host' },
    { id: 'p:1', label: 'Deadlocks', kind: 'problem', severity: 5 },
  ],
  edges: [
    { source: 'host:db', target: 'svc:ERP', weight: 0.9, reason: 'topology' },
    { source: 'p:1', target: 'host:db', weight: 1, reason: 'topology' },
  ],
};

describe('linksOf', () => {
  it('returns the neighbours of a node, strongest link first', () => {
    expect(linksOf(graph, 'host:db').map((l) => l.other.label)).toEqual(['Deadlocks', 'ERP']);
  });
});
