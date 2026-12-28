'use strict';
// Runs inside VS Code (--extensionTestsPath). Writes results to test/out/integration.json.
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

console.log('[IT] module loaded');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 40000) {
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
    const ext = vscode.extensions.all.find((e) => e.packageJSON.name === 'bootstrap-suggestioner');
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
    // WorkspaceEdit instead of editor.edit: not cancelled when focus moves to the preview view
    const weBreak = new vscode.WorkspaceEdit();
    weBreak.insert(doc.uri, new vscode.Position(0, 0), 'export const = ;\n');
    await vscode.workspace.applyEdit(weBreak);
    await doc.save();
    await waitFor(() => controller.state.kind === 'error');
    check('save with syntax error -> error view', controller.state.kind === 'error' && /Card\.jsx:\d+/.test(controller.state.details), controller.state.details);

    // Fix and save -> auto refresh back to ok
    const weFix = new vscode.WorkspaceEdit();
    weFix.replace(doc.uri, new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), original);
    await vscode.workspace.applyEdit(weFix);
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

    // ---- Bootstrap toolbox / WPF-like designer ----
    await vscode.workspace.getConfiguration('reactPreview').update('extraImports', extraBefore, vscode.ConfigurationTarget.Workspace);
    await vscode.workspace.getConfiguration('reactPreview').update('file', 'src/App.jsx', vscode.ConfigurationTarget.Workspace);
    await sleep(300);
    await waitFor(() => controller.state.kind === 'ok' && controller.state.file.endsWith('App.jsx'));
    const appPath = path.join(root, 'src', 'App.jsx');
    const appOriginal = fs.readFileSync(appPath, 'utf8');
    check('preview DOM elements carry source tags', controller.view.webview.html.includes('data-rp-src'));

    await vscode.commands.executeCommand('reactPreview.designOn');
    check('design mode adds toolbox to preview', controller.designMode && controller.view.webview.html.includes('__RP_DESIGNER__'));

    // drop "Alert" inside the container <div> (App.jsx line 8, col 5), as the webview would post it
    const posted = [];
    const fakeWebview = { postMessage: (m) => posted.push(m) };
    await controller.onMessage({ type: 'insert', item: 'alert', src: 'src/App.jsx:8:5', position: 'inside' }, fakeWebview);
    const appAfter = fs.readFileSync(appPath, 'utf8');
    check('designer drop writes JSX into the source file', posted[0] && posted[0].ok && /\n      <div className="alert alert-primary" role="alert">Informacja dla użytkownika.<\/div>\n    <\/div>/.test(appAfter), JSON.stringify(posted[0]));
    await waitFor(() => controller.state.kind === 'ok' && controller.view.webview.html.includes('Informacja dla u'));
    check('preview refreshes with the dropped element', controller.view.webview.html.includes('Informacja dla u'));

    // dropping on a stale position gives a clear error, file untouched
    const before2 = fs.readFileSync(appPath, 'utf8');
    await controller.onMessage({ type: 'insert', item: 'alert', src: 'src/App.jsx:2:1', position: 'inside' }, fakeWebview);
    check('bad position -> error message, file unchanged', posted[1] && !posted[1].ok && fs.readFileSync(appPath, 'utf8') === before2, JSON.stringify(posted[1]));

    // click on an element in the designer -> reveal its JSX
    await controller.onMessage({ type: 'reveal', src: 'src/App.jsx:9:7' }, fakeWebview);
    const ed = vscode.window.activeTextEditor;
    check('click reveals source line', ed && ed.document.uri.fsPath.toLowerCase() === appPath.toLowerCase() && ed.selection.active.line === 8 && ed.selection.active.character === 6,
      ed && `${ed.document.uri.fsPath}:${ed.selection.active.line}:${ed.selection.active.character}`);

    // "Klasy" panel: the catalog reaches the webview, a class change is written into className
    check('designer gets the Bootstrap class catalog', controller.view.webview.html.includes('"bootstrapClasses"') && controller.view.webview.html.includes('"btn-primary"'));
    await controller.onMessage({ type: 'classes', src: 'src/App.jsx:9:7', add: ['text-center'], remove: [] }, fakeWebview);
    const appClasses = fs.readFileSync(appPath, 'utf8');
    check('designer class change writes className', posted[2] && posted[2].ok && appClasses.includes('<h1 className="app-title text-center">'), JSON.stringify(posted[2]));
    await waitFor(() => controller.state.kind === 'ok' && controller.view.webview.html.includes('app-title text-center'));
    check('preview refreshes with the new class', controller.view.webview.html.includes('app-title text-center'));

    // React JSX snippet dropped on the preview (designer)
    check('designer toolbox has a React section', controller.view.webview.html.includes('"react:jsx-map"'));
    await controller.onMessage({ type: 'insert', item: 'react:jsx-map', src: 'src/App.jsx:8:5', position: 'inside' }, fakeWebview);
    const appReact = fs.readFileSync(appPath, 'utf8');
    check('designer drop of a React snippet writes plain JSX', posted[3] && posted[3].ok && appReact.includes(".map((element) => (") && !appReact.includes('${'), JSON.stringify(posted[3]));
    await waitFor(() => controller.state.kind === 'ok' && controller.view.webview.html.includes('Pierwszy'));
    check('preview renders the React snippet', controller.state.kind === 'ok' && controller.view.webview.html.includes('Pierwszy'), controller.state.details);

    // drag from the toolbox tree into the editor -> DocumentDropEditProvider
    const { toolboxDropProvider, TOOLBOX_MIME } = ext.exports;
    const dt = new vscode.DataTransfer();
    dt.set(TOOLBOX_MIME, new vscode.DataTransferItem('badge'));
    const dropEdit = await toolboxDropProvider.provideDocumentDropEdits(ed.document, new vscode.Position(9, 6), dt, new vscode.CancellationTokenSource().token);
    check('drop from toolbox tree into editor gives JSX', dropEdit && String(dropEdit.insertText).includes('badge text-bg-primary'), dropEdit && String(dropEdit.insertText));

    // toolbox context menu: insert at cursor
    ed.selection = new vscode.Selection(new vscode.Position(9, 6), new vscode.Position(9, 6));
    await vscode.commands.executeCommand('reactPreview.insertItem', { kind: 'item', id: 'h3' });
    check('insert at cursor command', ed.document.getText().includes('<h3>Nagłówek sekcji</h3>'));
    await vscode.commands.executeCommand('workbench.action.files.revert');

    // buttons / inputs come wired: onChange + useState above return, onClick + handler
    ed.selection = new vscode.Selection(new vscode.Position(9, 6), new vscode.Position(9, 6));
    await vscode.commands.executeCommand('reactPreview.insertItem', { kind: 'item', id: 'input' });
    const wiredText = ed.document.getText();
    check('inserted input gets value/onChange and useState in the component',
      wiredText.includes('value={text} onChange={(e) => setText(e.target.value)}') &&
        wiredText.includes("  const [text, setText] = useState('');\n\n  return (") &&
        (wiredText.match(/from 'react'/g) || []).length === 1,
      wiredText);
    await vscode.commands.executeCommand('workbench.action.files.revert');
    const bdt = new vscode.DataTransfer();
    bdt.set(TOOLBOX_MIME, new vscode.DataTransferItem('btn-primary'));
    const bdrop = await toolboxDropProvider.provideDocumentDropEdits(ed.document, new vscode.Position(9, 6), bdt, new vscode.CancellationTokenSource().token);
    check('dropped button gets onClick and a handler edit', bdrop && String(bdrop.insertText).includes('onClick={handleClick}') && bdrop.additionalEdit && bdrop.additionalEdit.size === 1,
      bdrop && String(bdrop.insertText));

    // "Snippety React": separate tree, drop into the editor, insert at cursor with the import merged
    const { ReactSnippetsProvider, REACT_MIME } = ext.exports;
    const rp = new ReactSnippetsProvider();
    const rcats = rp.getChildren();
    const hooks = rp.getChildren(rcats.find((c) => c.id === 'hooks'));
    check('React snippets tree: own categories and items', rcats.length >= 5 && hooks.some((h) => h.id === 'react:use-state') && rp.getTreeItem(hooks[0]).contextValue === 'reactSnippet',
      rcats.map((c) => c.label).join(', '));
    const tp = new ext.exports.ToolboxProvider();
    check('both lists start collapsed (Bootstrap toolbox and React snippets)',
      tp.getChildren().every((c) => tp.getTreeItem(c).collapsibleState === vscode.TreeItemCollapsibleState.Collapsed) &&
        rcats.every((c) => rp.getTreeItem(c).collapsibleState === vscode.TreeItemCollapsibleState.Collapsed));
    // real drag: handleDrag gets the tree nodes and must put the snippet id under REACT_MIME
    const { ReactSnippetsDragController } = ext.exports;
    const dragDt = new vscode.DataTransfer();
    await new ReactSnippetsDragController().handleDrag([hooks[0]], dragDt, new vscode.CancellationTokenSource().token);
    const dragged = dragDt.get(REACT_MIME);
    check('handleDrag of a React snippet node puts its id in the data transfer', dragged && (await dragged.asString()) === hooks[0].id, dragged && (await dragged.asString()));
    const rdt = new vscode.DataTransfer();
    rdt.set(REACT_MIME, new vscode.DataTransferItem('react:use-effect'));
    const rdrop = await toolboxDropProvider.provideDocumentDropEdits(ed.document, new vscode.Position(6, 2), rdt, new vscode.CancellationTokenSource().token);
    const rtext = rdrop && (rdrop.insertText.value || String(rdrop.insertText));
    check('drop React snippet into editor: snippet + import edit', rtext && rtext.includes('useEffect(() =>') && rdrop.additionalEdit && rdrop.additionalEdit.size === 1, rtext);
    ed.selection = new vscode.Selection(new vscode.Position(6, 2), new vscode.Position(6, 2));
    await vscode.commands.executeCommand('reactPreview.insertItem', { kind: 'react', id: 'react:use-ref' });
    const withRef = ed.document.getText();
    check('insert React snippet at cursor merges the react import', withRef.includes('const ref = useRef(null);') && /import \{ useState, useRef \} from 'react'/.test(withRef),
      withRef.split('\n').slice(0, 8).join(' | '));
    await vscode.commands.executeCommand('workbench.action.files.revert');
    // click on a tree item (focus in the "Snippety React" view) inserts at the editor's cursor
    const memoNode = rp.getChildren(rcats.find((c) => c.id === 'jsx')).find((n) => n.id === 'react:jsx-map');
    const clickCmd = rp.getTreeItem(memoNode).command;
    await vscode.commands.executeCommand('reactPreview.reactSnippets.focus');
    ed.selection = new vscode.Selection(new vscode.Position(9, 6), new vscode.Position(9, 6));
    await vscode.commands.executeCommand(clickCmd.command, ...clickCmd.arguments);
    const afterClick = vscode.window.activeTextEditor;
    check('click on a React snippet inserts it at the cursor and focuses the editor',
      clickCmd.command === 'reactPreview.insertItem' && afterClick && afterClick.document === ed.document && ed.document.getText().includes("'Pierwszy'"),
      afterClick && afterClick.document.uri.fsPath);
    await vscode.commands.executeCommand('workbench.action.files.revert');

    await vscode.commands.executeCommand('reactPreview.designOff');
    check('design mode off removes toolbox', !controller.designMode && !controller.view.webview.html.includes('__RP_DESIGNER__'));
    fs.writeFileSync(appPath, appOriginal);

    // ---- bundled Bootstrap: project without Bootstrap is still styled; "add Bootstrap to project" ----
    const os = require('os');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-it-'));
    fs.mkdirSync(path.join(tmp, 'src'));
    fs.writeFileSync(path.join(tmp, 'package.json'), '{ "name": "tmp", "dependencies": { "react": "^19.0.0", "react-dom": "^19.0.0" } }');
    fs.writeFileSync(path.join(tmp, 'src', 'main.jsx'), "import { createRoot } from 'react-dom/client';\nimport App from './App.jsx';\n\ncreateRoot(document.getElementById('root')).render(<App />);\n");
    fs.writeFileSync(path.join(tmp, 'src', 'App.jsx'), 'export default function App() {\n  return (\n    <div className="container">\n      <button className="btn btn-primary">OK</button>\n    </div>\n  );\n}\n');
    fs.symlinkSync(path.join(root, '..', 'test', 'fixtures', 'local-bootstrap-app', 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
    const cfgRp = () => vscode.workspace.getConfiguration('reactPreview');
    const extraSaved = cfgRp().get('extraImports');
    await cfgRp().update('extraImports', [], vscode.ConfigurationTarget.Workspace);
    await cfgRp().update('file', path.join(tmp, 'src', 'App.jsx'), vscode.ConfigurationTarget.Workspace);
    await sleep(300);
    await waitFor(() => controller.state.kind !== 'loading' && controller.state.root === tmp);
    check('project without Bootstrap -> preview uses bundled Bootstrap',
      controller.state.kind === 'ok' && controller.state.bundledBootstrap === '5.3.9' && controller.view.webview.html.includes('--bs-body-font-family') && controller.view.webview.html.includes('bs.dropdown'),
      `${controller.state.kind} ${controller.state.bundledBootstrap} ${controller.state.details || ''}`);
    check('view description says Bootstrap comes from the extension', /Bootstrap z wtyczki/.test(controller.view.description || ''), controller.view.description);

    const plan = await vscode.commands.executeCommand('reactPreview.addBootstrap');
    const mainText = fs.readFileSync(path.join(tmp, 'src', 'main.jsx'), 'utf8');
    check('add Bootstrap: files copied + imports in src/main.jsx',
      plan && plan.source === 'bundled' && fs.existsSync(path.join(tmp, 'src', 'assets', 'bootstrap', 'css', 'bootstrap.min.css')) && fs.existsSync(path.join(tmp, 'src', 'assets', 'bootstrap', 'js', 'bootstrap.bundle.min.js')) &&
        mainText.startsWith("import './assets/bootstrap/css/bootstrap.min.css';\nimport './assets/bootstrap/js/bootstrap.bundle.min.js';\n"),
      mainText.slice(0, 160));
    await waitFor(() => controller.state.kind === 'ok' && !controller.state.bundledBootstrap);
    check('after adding: preview uses the project copy, not the bundled one',
      controller.state.kind === 'ok' && !controller.state.bundledBootstrap && controller.view.webview.html.includes('--bs-body-font-family') && !/Bootstrap z wtyczki/.test(controller.view.description || ''),
      `${controller.state.bundledBootstrap} ${JSON.stringify(cfgRp().get('extraImports'))}`);
    // ---- import items: npm path in a project without npm bootstrap -> local copy via WorkspaceEdit ----
    const tmpApp = vscode.Uri.file(path.join(tmp, 'src', 'App.jsx'));
    const tmpEditor = await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(tmpApp));
    const impPlan = await vscode.commands.executeCommand('reactPreview.insertItem', { kind: 'item', id: 'import-css' });
    const tmpText = tmpEditor.document.getText();
    check('import item without npm -> local copy + relative import at the top',
      impPlan && impPlan.local && tmpText.startsWith('import "./assets/bootstrap/css/bootstrap.css";\n\nexport default function App()') &&
        fs.existsSync(path.join(tmp, 'src', 'assets', 'bootstrap', 'css', 'bootstrap.css')),
      tmpText.slice(0, 120));
    await tmpEditor.document.save();
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

    await cfgRp().update('extraImports', extraSaved, vscode.ConfigurationTarget.Workspace);

    // ---- import item dragged into App.jsx of the npm project -> exact npm path in the import block ----
    {
      const appDoc = await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(root, 'src', 'App.jsx')));
      const before = appDoc.getText();
      const dt2 = new vscode.DataTransfer();
      dt2.set(TOOLBOX_MIME, new vscode.DataTransferItem('import-css'));
      const drop = await toolboxDropProvider.provideDocumentDropEdits(appDoc, new vscode.Position(8, 0), dt2, new vscode.CancellationTokenSource().token);
      await vscode.workspace.applyEdit(drop.additionalEdit);
      const after = appDoc.getText();
      check('drag import into editor -> goes after the last import, npm path kept, nothing at drop position',
        drop.insertText === '' && after === before.replace("import Card from './components/Card.jsx';\n", "import Card from './components/Card.jsx';\nimport 'bootstrap/dist/css/bootstrap.css';\n"),
        after.slice(0, 200));
      const again = await toolboxDropProvider.provideDocumentDropEdits(appDoc, new vscode.Position(8, 0), dt2, new vscode.CancellationTokenSource().token);
      check('dragging the same import again -> no change', again.additionalEdit.size === 0 && /już jest/.test(again.title), again.title);
      await vscode.window.showTextDocument(appDoc);
      await vscode.commands.executeCommand('workbench.action.files.revert');
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    }

    // ---- hide everything for screenshots (Ctrl+Alt+H) ----
    {
      const pkg = ext.packageJSON.contributes;
      check('views hide with reactPreview.hidden + keybinding ctrl+alt+h',
        pkg.views.reactPreview.every((v) => v.when === '!reactPreview.hidden') &&
          pkg.keybindings.some((k) => k.command === 'reactPreview.toggleHidden' && k.key === 'ctrl+alt+h'));
      await vscode.commands.executeCommand('reactPreview.view.focus');
      await vscode.commands.executeCommand('reactPreview.designOn');
      await vscode.commands.executeCommand('reactPreview.openInPanel');
      const panelsBefore = controller.panels.size;
      await vscode.commands.executeCommand('reactPreview.toggleHidden');
      await sleep(500);
      check('hide: panels closed, designer off, flag set',
        controller.hidden === true && controller.panels.size === 0 && controller.designMode === false && panelsBefore >= 1,
        `hidden=${controller.hidden} panels=${controller.panels.size} design=${controller.designMode}`);
      // the view's when-clause is now false: VS Code must not show it
      await vscode.commands.executeCommand('reactPreview.view.focus').then(() => {}, () => {});
      await sleep(500);
      check('hidden view is not shown when focused', !(controller.view && controller.view.visible), `visible=${controller.view && controller.view.visible}`);
      await vscode.commands.executeCommand('reactPreview.toggleHidden');
      await waitFor(() => controller.view && controller.view.visible && controller.panels.size === panelsBefore);
      check('show again: view, panels and designer restored',
        controller.hidden === false && controller.designMode === true && controller.panels.size === panelsBefore && controller.view && controller.view.visible,
        `hidden=${controller.hidden} panels=${controller.panels.size} design=${controller.designMode} visible=${controller.view && controller.view.visible}`);
      await vscode.commands.executeCommand('reactPreview.designOff');
      for (const p of [...controller.panels]) p.dispose();
    }

    // restore settings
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
