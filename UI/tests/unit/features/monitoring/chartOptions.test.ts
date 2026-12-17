import { availabilityOption, metricsOption, severityBarOption } from '@/features/monitoring/charts/chartOptions';
import { correlationOption } from '@/features/aiops/charts/correlationOption';
import { Severity } from '@/types/domain';

describe('chart option builders', () => {
  it('severity bars are ordered low → high with the right counts', () => {
    const opt = severityBarOption({ 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 } as Record<Severity, number>);
    const y = (opt.yAxis as { data: string[] }).data;
    expect(y[0]).toBe('Not classified');
    expect(y.at(-1)).toBe('Disaster');
    const data = (opt.series as Array<{ data: Array<{ value: number }> }>)[0].data;
    expect(data.map((d) => d.value)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('availability chart draws the SLA line', () => {
    const opt = availabilityOption([['2026-12-01T00:00:00Z', 99.9]], 99.5);
    const s = (opt.series as Array<{ markLine: { data: Array<{ yAxis: number }> } }>)[0];
    expect(s.markLine.data[0].yAxis).toBe(99.5);
  });

  it('metrics chart creates one LTTB-sampled series per metric', () => {
    const opt = metricsOption([
      { itemKey: 'cpu', label: 'CPU', unit: '%', points: [] },
      { itemKey: 'mem', label: 'Mem', unit: '%', points: [] },
    ]);
    const series = opt.series as Array<{ name: string; sampling: string }>;
    expect(series.map((s) => s.name)).toEqual(['CPU', 'Mem']);
    expect(series.every((s) => s.sampling === 'lttb')).toBe(true);
  });

  it('correlation graph maps nodes and weighted edges', () => {
    const opt = correlationOption({
      incidentId: 'i1',
      nodes: [
        { id: 's', label: 'ERP', kind: 'service' },
        { id: 'p', label: 'Disk full', kind: 'problem', severity: Severity.Disaster },
      ],
      edges: [{ source: 'p', target: 's', weight: 1, reason: 'topology' }],
    });
    const g = (opt.series as Array<{ data: unknown[]; links: Array<{ lineStyle: { width: number } }> }>)[0];
    expect(g.data).toHaveLength(2);
    expect(g.links[0].lineStyle.width).toBe(5);
  });
});
