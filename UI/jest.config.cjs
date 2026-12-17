/**
 * UI tests: cases in UI/tests (unit/, utils/, mocks/, fixtures/, setup/), coverage in UI/coverage.
 * @type {import('jest').Config}
 */
module.exports = require('../jest.config.base.cjs')(__dirname, {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/tests/setup/setupTests.ts'],
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json', isolatedModules: true }],
  },
  moduleNameMapper: {
    // Vite's import.meta.env is not available under Jest – swap in a static config.
    '^@/config/env$': '<rootDir>/tests/mocks/envMock.ts',
    // ECharts needs a real canvas; tests assert on the options instead.
    '^echarts$': '<rootDir>/tests/mocks/echartsMock.ts',
    '^@tests/(.*)$': '<rootDir>/tests/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '\\.(css|less|scss)$': 'identity-obj-proxy',
  },
  collectCoverageFrom: [
    '<rootDir>/src/**/*.{ts,tsx}',
    '!<rootDir>/src/**/*.d.ts',
    '!<rootDir>/src/main.tsx',
    '!<rootDir>/src/**/index.ts',
  ],
  coverageThreshold: {
    global: { statements: 70, branches: 60, functions: 65, lines: 70 },
  },
});
