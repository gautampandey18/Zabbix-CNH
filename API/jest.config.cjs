module.exports = require('../jest.config.base.cjs')(__dirname, {
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  // Route handlers are thin wrappers – coverage targets services and core.
  collectCoverageFrom: ['<rootDir>/src/{core,modules,constants}/**/*.ts', '!<rootDir>/src/**/index.ts'],
});
