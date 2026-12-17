'use strict';
// Downloads a separate VS Code into .vscode-test and runs test/integration inside it.
const path = require('path');
const { runTests } = require('@vscode/test-electron');

(async () => {
  const root = path.resolve(__dirname, '..');
  try {
    await runTests({
      extensionDevelopmentPath: root,
      extensionTestsPath: path.join(__dirname, 'integration', 'index.js'),
      launchArgs: [path.join(root, 'example-react-app'), '--disable-extensions', '--disable-workspace-trust'],
    });
  } catch (e) {
    console.error('Integration tests failed:', e.message || e);
    process.exitCode = 1;
  }
  console.log(require('fs').readFileSync(path.join(__dirname, 'out', 'integration.json'), 'utf8'));
})();
