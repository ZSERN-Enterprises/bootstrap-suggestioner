'use strict';
// Runs inside VS Code (--extensionTestsPath). Writes results to test/out/integration.json.
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

console.log('[IT] module loaded');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await sleep(100);
  }
  return fn();
}

exports.run = async function () {
  console.log('[IT] run start');
  const results = [];
  const check = (name, ok, info) => results.push({ name, ok: !!ok, info });
  try {
    const ext = vscode.extensions.all.find((e) => e.packageJSON.name === 'react-file-preview');
    check('extension found', ext);

    // Simulates clicking the activity bar icon
    await vscode.commands.executeCommand('workbench.view.extension.reactPreview');
    await waitFor(() => ext.isActive);
    check('activated by opening the view', ext.isActive);
    const { controller } = ext.exports;

    await waitFor(() => controller.view);
    check('sidebar webview resolved', controller.view);
    await waitFor(() => controller.state.kind === 'ok' || controller.state.kind === 'error');
    check('App.jsx rendered', controller.state.kind === 'ok', controller.state.details || controller.state.file);
    const html = controller.view && controller.view.webview.html;
    check('webview html has component + bootstrap css', html && html.includes('Przyk') && html.includes('.btn-primary'));
    check('view description shows file name', controller.view.description === 'App.jsx', controller.view.description);

    // Switch file via the explorer context command
    const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const card = vscode.Uri.file(path.join(root, 'src', 'components', 'Card.jsx'));
    await vscode.commands.executeCommand('reactPreview.previewThisFile', card);
    await waitFor(() => controller.state.kind === 'ok' && controller.state.file.endsWith('Card.jsx'));
    check('previewThisFile switches target', controller.state.file && controller.state.file.endsWith('Card.jsx'), controller.state.file);

    // Broken build -> error state with location
    const broken = vscode.Uri.file(path.join(root, 'src', 'components', 'Card.jsx'));
    const doc = await vscode.workspace.openTextDocument(broken);
    const editor = await vscode.window.showTextDocument(doc);
    const original = doc.getText();
    await editor.edit((e) => e.insert(new vscode.Position(0, 0), 'export const = ;\n'));
    await doc.save();
    await waitFor(() => controller.state.kind === 'error');
    check('save with syntax error -> error view', controller.state.kind === 'error' && /Card\.jsx:\d+/.test(controller.state.details), controller.state.details);

    // Fix and save -> auto refresh back to ok
    await editor.edit((e) => e.replace(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), original));
    await doc.save();
    await waitFor(() => controller.state.kind === 'ok');
    check('fix + save -> auto refresh', controller.state.kind === 'ok');

    // Panel
    await vscode.commands.executeCommand('reactPreview.openInPanel');
    check('open in panel', controller.panels.size === 1 && [...controller.panels][0].webview.html.includes('Card'));

    // Locally downloaded Bootstrap linked only from index.html (fixture project, no npm bootstrap)
    const fixture = path.join(root, '..', 'test', 'fixtures', 'local-bootstrap-app', 'src', 'Plain.jsx');
    const extraBefore = vscode.workspace.getConfiguration('reactPreview').get('extraImports');
    await vscode.workspace.getConfiguration('reactPreview').update('extraImports', [], vscode.ConfigurationTarget.Workspace);
    await vscode.workspace.getConfiguration('reactPreview').update('file', fixture, vscode.ConfigurationTarget.Workspace);
    await sleep(300);
    await waitFor(() => controller.state.kind !== 'loading' && controller.state.file && controller.state.file.endsWith('Plain.jsx'));
    const lhtml = controller.view.webview.html;
    check('local bootstrap from index.html: css + script in webview',
      controller.state.kind === 'ok' && lhtml.includes('marker-public') && lhtml.includes('bs.dropdown') && !lhtml.includes('should-be-ignored'),
      controller.state.kind + ' ' + (controller.state.details || ''));

    // restore settings
    await vscode.workspace.getConfiguration('reactPreview').update('extraImports', extraBefore, vscode.ConfigurationTarget.Workspace);
    await vscode.workspace.getConfiguration('reactPreview').update('file', 'src/App.jsx', vscode.ConfigurationTarget.Workspace);
    await waitFor(() => controller.state.kind === 'ok' && controller.state.file.endsWith('App.jsx'));
  } catch (e) {
    check('exception', false, String(e && e.stack || e));
  }
  const out = path.join(__dirname, '..', 'out', 'integration.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(results, null, 2));
  console.log('[IT] results', JSON.stringify(results.map((r) => r.ok)));
  if (results.some((r) => !r.ok)) throw new Error('integration checks failed');
};
