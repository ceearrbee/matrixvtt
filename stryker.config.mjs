// Mutation testing for the sync, retry and rules core: `npm run test:mutation`.
// Kept out of check:ci because a run takes about 20 minutes.
export default {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: 'vitest.config.js' },
  // The project tsconfig is for editor hints only; skipping it keeps Stryker
  // from needing to rewrite it in the sandbox.
  tsconfigFile: 'no-tsconfig.json',
  coverageAnalysis: 'perTest',
  concurrency: 6,
  timeoutMS: 20000,
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  thresholds: { high: 85, low: 70, break: 60 },
  mutate: [
    'src/state/syncer.js',
    'src/state/syncer-apply.js',
    'src/state/writer.js',
    'src/state/reader.js',
    'src/state/queue.js',
    'src/state/YjsManager.js',
    'src/state/fog-store.js',
    'src/state/map-preview.js',
    'src/state/campaign-sync.js',
    'src/utils/matrixRetry.js',
    'src/engine/evaluate.js',
    'src/engine/roll.js',
    'src/client/YjsMatrixTransport.js',
    'src/client/MatrixApiAdapter.js',
    'src/client/timeline-router.js',
    'src/client/history-pager.js',
    'src/client/gm-room.js',
    'src/map/actions/combat.js',
    'src/map/actions/group-combat.js',
  ],
};
