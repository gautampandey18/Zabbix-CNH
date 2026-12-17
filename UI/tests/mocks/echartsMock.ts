/* Canvas-free ECharts stand-in. Tests read `lastInstance()` to assert on options. */
export interface FakeChart {
  setOption: jest.Mock;
  resize: jest.Mock;
  dispose: jest.Mock;
  showLoading: jest.Mock;
  hideLoading: jest.Mock;
  on: jest.Mock;
  off: jest.Mock;
  theme?: string;
}

const instances: FakeChart[] = [];

export function init(_el: HTMLElement, theme?: string): FakeChart {
  const c: FakeChart = {
    setOption: jest.fn(),
    resize: jest.fn(),
    dispose: jest.fn(),
    showLoading: jest.fn(),
    hideLoading: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
    theme,
  };
  instances.push(c);
  return c;
}

export const lastInstance = () => instances[instances.length - 1];
export const allInstances = () => instances;
export const resetInstances = () => {
  instances.length = 0;
};
