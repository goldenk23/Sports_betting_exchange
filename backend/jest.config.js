/** Jest config: ts-jest, tests live next to source under src/**\/test. */
module.exports = {
  testEnvironment: 'node',
  rootDir: 'src',
  testMatch: ['**/*.test.ts', '**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  clearMocks: true,
  moduleNameMapper: {
    // `uuid` v14 ships ESM-only; map to a tiny CJS stub so Jest needn't transform node_modules.
    '^uuid$': '<rootDir>/../test/uuid.mock.js',
  },
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.spec.json' }],
  },
  collectCoverageFrom: ['**/*.ts', '!**/test/**', '!**/*.dto.ts', '!**/entities/**'],
};
