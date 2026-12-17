import type { MetricSeries, MonitoringSummary } from '@/types/domain';
import { tokens } from '@/theme/theme';
import { ALL_SEVERITIES, severityLabel } from '@/utils/format';
import type { EChartsOption } from 'echarts';

/* Option builders are pure functions so they can be unit-tested without a canvas. */

export function severityBarOption(s: MonitoringSummary['problemsBySeverity']): EChartsOption {
  const sev = [...ALL_SEVERITIES].reverse();
  return {
    grid: { left: 110, right: 24, top: 8, bottom: 24 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', minInterval: 1 },
    yAxis: { type: 'category', data: sev.map((x) => severityLabel[x]) },
    series: [
      {
        type: 'bar',
        name: 'Active problems',
        data: sev.map((x) => ({ value: s[x] ?? 0, itemStyle: { color: tokens.severity[x] } })),
        label: { show: true, position: 'right' },
        barMaxWidth: 22,
      },
    ],
  };
}

export function availabilityOption(trend: MonitoringSummary['availabilityTrend'], slaTarget = 99.5): EChartsOption {
  return {
    grid: { left: 48, right: 24, top: 24, bottom: 48 },
    tooltip: { trigger: 'axis', valueFormatter: (v) => `${Number(v).toFixed(2)}%` },
    xAxis: { type: 'time' },
    yAxis: {
      type: 'value',
      min: (v: { min: number }) => Math.floor(Math.min(v.min, slaTarget) - 0.5),
      max: 100,
      axisLabel: { formatter: '{value}%' },
    },
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
    series: [
      {
        type: 'line',
        name: 'Availability',
        showSymbol: false,
        smooth: true,
        areaStyle: { opacity: 0.12 },
        data: trend,
        markLine: {
          symbol: 'none',
          lineStyle: { type: 'dashed', color: tokens.brand.secondary },
          label: { formatter: `SLA ${slaTarget}%` },
          data: [{ yAxis: slaTarget }],
        },
      },
    ],
  };
}

export function metricsOption(series: MetricSeries[]): EChartsOption {
  return {
    grid: { left: 56, right: 24, top: 40, bottom: 48 },
    legend: { top: 0, type: 'scroll' },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'time' },
    yAxis: { type: 'value', axisLabel: { formatter: `{value}${series[0]?.unit ?? ''}` } },
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
    series: series.map((s) => ({
      type: 'line',
      name: s.label,
      showSymbol: false,
      sampling: 'lttb', // keeps large Zabbix history series fast
      data: s.points,
    })),
  };
}
