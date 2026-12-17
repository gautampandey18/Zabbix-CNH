/**
 * Shared Jest settings for every workspace (UI, API, packages, services).
 * Convention: test cases live in `<workspace>/tests`, coverage is written to `<workspace>/coverage`.
 */
const fs = require('node:fs');
const path = require('node:path');

/** @param {string} dir workspace directory (pass __dirname) */
module.exports = function baseConfig(dir, overrides = {}) {
  return {
    rootDir: dir,
    // A workspace without a tests/ folder yet (e.g. a new service) passes with --passWithNoTests instead of failing.
    roots: [fs.existsSync(path.join(dir, 'tests')) ? '<rootDir>/tests' : '<rootDir>'],
    testMatch: ['<rootDir>/tests/**/*.test.ts?(x)'],
    testEnvironment: 'node',
    transform: {
      '^.+\\.(ts|tsx)$': ['ts-jest', { tsconfig: path.join(__dirname, 'tsconfig.jest.json'), isolatedModules: true }],
    },
    moduleNameMapper: {
      // Workspace sources use ESM-style "./file.js" specifiers for TypeScript files.
      '^(\\.{1,2}/.*)\\.js$': '$1',
    },
    collectCoverageFrom: ['<rootDir>/src/**/*.{ts,tsx}', '!<rootDir>/src/**/*.d.ts', '!<rootDir>/src/**/index.ts'],
    coverageDirectory: '<rootDir>/coverage',
    coverageReporters: ['text-summary', 'lcov', 'cobertura'],
    reporters: ['default', ['jest-junit', { outputDirectory: '<rootDir>/coverage', outputName: 'junit.xml' }]],
    clearMocks: true,
    ...overrides,
  };
};
