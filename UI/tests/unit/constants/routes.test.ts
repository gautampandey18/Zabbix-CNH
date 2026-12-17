import { API_ENDPOINTS, relative, routeTo } from '@/constants';

describe('route and endpoint builders', () => {
  it('encode ids', () => {
    expect(routeTo.host('a b')).toBe('/monitoring/hosts/a%20b');
    expect(routeTo.incident('INC-1')).toBe('/aiops/incidents/INC-1');
    expect(routeTo.correlation('INC-1')).toBe('/aiops/correlation?incident=INC-1');
    expect(routeTo.rootCause('INC/1')).toBe('/aiops/root-cause?incident=INC%2F1');
    expect(relative('/platform/integrations')).toBe('platform/integrations');
    expect([
      API_ENDPOINTS.host('h'),
      API_ENDPOINTS.hostMetrics('h'),
      API_ENDPOINTS.ackProblem('p'),
      API_ENDPOINTS.incident('i'),
      API_ENDPOINTS.incidentComments('i'),
      API_ENDPOINTS.correlation('i'),
      API_ENDPOINTS.rootCause('i'),
      API_ENDPOINTS.rcaFeedback('i'),
    ]).toEqual([
      '/monitoring/hosts/h',
      '/monitoring/hosts/h/metrics',
      '/monitoring/problems/p/ack',
      '/aiops/incidents/i',
      '/aiops/incidents/i/comments',
      '/aiops/incidents/i/correlation',
      '/aiops/incidents/i/root-cause',
      '/aiops/incidents/i/root-cause/feedback',
    ]);
  });
});
