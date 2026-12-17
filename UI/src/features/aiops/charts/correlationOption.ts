import type { CorrelationGraph } from '@/types/domain';
import { tokens } from '@/theme/theme';
import type { EChartsOption } from 'echarts';

const CATEGORIES = ['service', 'host', 'problem'] as const;
const KIND_COLOR = { service: tokens.brand.primary, host: '#5C6B7A', problem: '#E45959' };

/** Force-directed graph: node colour = kind (problems by severity), edge width = learned weight. */
export function correlationOption(graph: CorrelationGraph): EChartsOption {
  return {
    tooltip: {
      formatter: (p: unknown) => {
        const x = p as {
          dataType: string;
          data: { name?: string; reason?: string; value?: number; source?: string; target?: string };
        };
        if (x.dataType === 'edge')
          return `${x.data.source} → ${x.data.target}<br/>${x.data.reason} · weight ${Number(x.data.value).toFixed(2)}`;
        return x.data.name ?? '';
      },
    },
    legend: { data: CATEGORIES.map((c) => c), top: 0 },
    series: [
      {
        type: 'graph',
        layout: 'force',
        roam: true,
        draggable: true,
        force: { repulsion: 260, edgeLength: [60, 160], gravity: 0.08 },
        categories: CATEGORIES.map((c) => ({ name: c, itemStyle: { color: KIND_COLOR[c] } })),
        label: { show: true, position: 'right', fontSize: 11 },
        emphasis: { focus: 'adjacency', lineStyle: { width: 4 } },
        data: graph.nodes.map((n) => ({
          id: n.id,
          name: n.label,
          category: CATEGORIES.indexOf(n.kind),
          symbolSize: n.kind === 'service' ? 34 : n.kind === 'host' ? 24 : 16,
          ...(n.kind === 'problem' &&
            n.severity !== undefined && { itemStyle: { color: tokens.severity[n.severity] } }),
        })),
        links: graph.edges.map((e) => ({
          source: e.source,
          target: e.target,
          value: e.weight,
          reason: e.reason,
          lineStyle: {
            width: 1 + e.weight * 4,
            opacity: 0.4 + e.weight * 0.5,
            type: e.reason === 'temporal' ? 'dashed' : 'solid',
          },
        })),
      },
    ],
  } as EChartsOption;
}
