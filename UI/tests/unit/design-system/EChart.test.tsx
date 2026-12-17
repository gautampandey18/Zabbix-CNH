import { screen, waitFor } from '@testing-library/react';
import { lastInstance, resetInstances } from '@tests/mocks/echartsMock';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import { EChart } from '@/design-system/EChart';

beforeEach(() => resetInstances());

/** ECharts is imported lazily, so wait for the instance before asserting. */
const waitForChart = () => waitFor(() => expect(lastInstance()?.setOption).toHaveBeenCalled());

describe('EChart', () => {
  it('lazy-loads ECharts, exposes an accessible label and applies options with notMerge', async () => {
    renderWithProviders(<EChart option={{ series: [{ type: 'bar', data: [1, 2] }] }} ariaLabel="Test chart" />);
    expect(screen.getByRole('img', { name: 'Test chart' })).toBeInTheDocument();
    await waitForChart();
    const [opt, settings] = lastInstance().setOption.mock.calls.at(-1)!;
    expect(opt.series).toEqual([{ type: 'bar', data: [1, 2] }]);
    expect(opt.aria.enabled).toBe(true);
    expect(settings).toEqual({ notMerge: true });
  });

  it('toggles the loading overlay and disposes on unmount', async () => {
    const { rerender, unmount } = renderWithProviders(<EChart option={{}} ariaLabel="c" loading />);
    await waitForChart();
    const chart = lastInstance();
    await waitFor(() => expect(chart.showLoading).toHaveBeenCalled());
    rerender(<EChart option={{}} ariaLabel="c" loading={false} />);
    expect(chart.hideLoading).toHaveBeenCalled();
    unmount();
    expect(chart.dispose).toHaveBeenCalled();
  });
});
