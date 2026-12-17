import { useEffect, useRef, useState } from 'react';
import { Box, useTheme } from '@mui/material';
import { UI } from '@/constants';
import type { ECharts, EChartsOption } from 'echarts';

export interface EChartProps {
  option: EChartsOption;
  height?: number | string;
  /** Accessible description – ECharts renders to canvas, so screen readers need this. */
  ariaLabel: string;
  loading?: boolean;
  onEvents?: Partial<Record<'click' | 'legendselectchanged' | 'datazoom', (params: unknown) => void>>;
}

/**
 * Theme-aware ECharts wrapper.
 *  - ECharts (~1 MB) is LAZY-LOADED the first time a chart mounts, so screens without
 *    charts and the initial page load never download it
 *  - one instance per mount, disposed on unmount; re-created on light/dark switch
 *  - resizes with ResizeObserver; `notMerge` so removed series really disappear
 */
export function EChart({ option, height = UI.CHART_HEIGHT, ariaLabel, loading, onEvents }: EChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts | null>(null);
  const [generation, setGeneration] = useState(0);
  const theme = useTheme();
  const mode = theme.palette.mode;

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    void import('echarts').then((echarts) => {
      if (disposed || !ref.current) return;
      const instance = echarts.init(ref.current, mode === 'dark' ? 'dark' : undefined, { renderer: 'canvas' });
      chart.current = instance;
      observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => instance.resize()) : null;
      observer?.observe(ref.current);
      setGeneration((g) => g + 1);
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, [mode]);

  useEffect(() => {
    chart.current?.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: { fontFamily: theme.typography.fontFamily },
        aria: { enabled: true, label: { description: ariaLabel } },
        ...option,
      } as EChartsOption,
      { notMerge: true },
    );
  }, [option, ariaLabel, generation, theme.typography.fontFamily]);

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    if (loading) c.showLoading();
    else c.hideLoading();
  }, [loading, generation]);

  useEffect(() => {
    const c = chart.current;
    if (!c || !onEvents) return undefined;
    const entries = Object.entries(onEvents) as Array<[string, (p: unknown) => void]>;
    entries.forEach(([evt, fn]) => c.on(evt, fn));
    return () => entries.forEach(([evt, fn]) => c.off(evt, fn));
  }, [onEvents, generation]);

  return <Box ref={ref} role="img" aria-label={ariaLabel} sx={{ width: '100%', height }} />;
}
