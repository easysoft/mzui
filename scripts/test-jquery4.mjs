import {spawnSync} from 'node:child_process';
const result = spawnSync(process.execPath, ['--test', 'tests/ajax-form.test.cjs', 'tests/display.test.cjs', 'tests/scroll-listener.test.cjs'], {
  stdio: 'inherit', env: {...process.env, MZUI_TEST_JQUERY: 'jquery4'}
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
