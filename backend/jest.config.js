/**
 * Two projects:
 *  - unit: pure logic (*.spec.ts next to the source), no database
 *  - e2e:  full HTTP tests (test/*.e2e-spec.ts) against an isolated
 *          "dennys_ops_test" schema that is migrated and seeded first
 */
const base = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', isolatedModules: true }] },
};

module.exports = {
  projects: [
    { ...base, displayName: 'unit', rootDir: 'src', testMatch: ['**/*.spec.ts'] },
    {
      ...base,
      displayName: 'e2e',
      rootDir: '.',
      testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
      globalSetup: '<rootDir>/test/global-setup.js',
      setupFiles: ['<rootDir>/test/env.js'],
    },
  ],
  testTimeout: 60000,
};
