'use strict';

const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const { bundleComponent, describeError, parseSourceTag } = require('./bundler');
const { previewHtml, messageHtml, escapeHtml } = require('./html');
const toolbox = require('./toolbox');
const { computeInsertion, computeClassEdit } = require('./inserter');
const bsclasses = require('./bsclasses');
const bootstrap = require('./bootstrap');
const { planImport } = require('./imports');

const CONFIG = 'reactPreview';
const SOURCE_GLOB = '**/*.{jsx,tsx,js,ts}';
const SOURCE_EXCLUDE = '**/{node_modules,dist,build,out,.next,coverage}/**';
const TOOLBOX_VIEW = 'reactPreview.toolbox';
const TOOLBOX_MIME = `application/vnd.code.tree.${TOOLBOX_VIEW.toLowerCase()}`;
const JSX_LANGUAGES = ['javascriptreact', 'typescriptreact', 'javascript', 'typescript'];
const POSITION_LABELS = { before: 'przed', inside: 'wewnątrz', after: 'za' };

/** Nearest folder containing package.json, walking up from `file` but not past `stopAt`. */
function findProjectRoot(file, stopAt) {
  let dir = path.dirname(file);
  const stop = path.resolve(stopAt);
  for (;;) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    if (path.resolve(dir) === stop) return stop;
    const parent = path.dirname(dir);
    if (parent === dir) return stop;
    dir = parent;
  }
}

class PreviewController {
  constructor(context) {
    this.context = context;
    /** @type {vscode.WebviewView | undefined} */
    this.view = undefined;
    /** @type {Set<vscode.WebviewPanel>} */
    this.panels = new Set();
    /** Last successful/failed render, re-used for newly opened webviews. */
    this.state = { kind: 'idle' };
    this.inputs = new Set();
    this.renderSeq = 0;
    this.output = vscode.window.createOutputChannel('Bootstrap Suggestioner');
    this.designMode = context.workspaceState.get('reactPreview.designMode', false);
    vscode.commands.executeCommand('setContext', 'reactPreview.designMode', this.designMode);
  }

  // ---- hide everything (screenshots) --------------------------------------

  /**
   * Hides the activity bar icon, both views, editor previews and designer overlays (and brings them back).
   * The views have `when: !reactPreview.hidden`; VS Code drops the icon when none of its views is visible.
   * Not persisted: a window reload always shows the extension again.
   */
  async toggleHidden(force) {
    const hide = typeof force === 'boolean' ? force : !this.hidden;
    if (hide === !!this.hidden) return this.hidden;
    if (hide) {
      this.hiddenState = { designMode: this.designMode, panels: this.panels.size, sidebarWasOurs: !!(this.view && this.view.visible) };
      for (const p of [...this.panels]) p.dispose();
      if (this.designMode) await this.setDesignMode(false);
      this.hidden = true;
      await vscode.commands.executeCommand('setContext', 'reactPreview.hidden', true);
      vscode.window.setStatusBarMessage('Bootstrap Suggestioner ukryty: Ctrl+Alt+H, aby przywrócić', 4000);
    } else {
      this.hidden = false;
      await vscode.commands.executeCommand('setContext', 'reactPreview.hidden', false);
      const st = this.hiddenState || {};
      if (st.designMode) await this.setDesignMode(true);
      if (st.sidebarWasOurs) await vscode.commands.executeCommand('reactPreview.view.focus');
      for (let i = 0; i < (st.panels || 0); i++) this.openInPanel();
      this.hiddenState = undefined;
    }
    return this.hidden;
  }

  // ---- design mode (WPF-like designer surface) ---------------------------

  async setDesignMode(on) {
    this.designMode = !!on;
    await this.context.workspaceState.update('reactPreview.designMode', this.designMode);
    await vscode.commands.executeCommand('setContext', 'reactPreview.designMode', this.designMode);
    this.paintAll();
  }

  /** Handles messages posted by the preview webview (designer). */
  async onMessage(msg, webview) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'insert') {
      try {
        const text = await this.insertFromDesigner(msg);
        webview.postMessage({ type: 'insert-result', ok: true, message: text });
      } catch (err) {
        const message = (err && err.message) || String(err);
        webview.postMessage({ type: 'insert-result', ok: false, message });
        vscode.window.showWarningMessage(`Bootstrap Suggestioner: ${message}`);
      }
    } else if (msg.type === 'classes') {
      try {
        const text = await this.classesFromDesigner(msg);
        webview.postMessage({ type: 'classes-result', ok: true, message: text });
      } catch (err) {
        const message = (err && err.message) || String(err);
        webview.postMessage({ type: 'classes-result', ok: false, message });
        vscode.window.showWarningMessage(`Bootstrap Suggestioner: ${message}`);
      }
    } else if (msg.type === 'reveal') {
      await this.revealSource(msg.src);
    }
  }

  sourceLocation(src) {
    const loc = this.state.root && parseSourceTag(this.state.root, src);
    if (!loc) throw new Error('Nie rozpoznano położenia elementu w kodzie. Odśwież podgląd.');
    return loc;
  }

  /** Writes a toolbox item into the source file next to / inside the element the user dropped it on. */
  async insertFromDesigner({ item, src, position }) {
    const jsx = toolbox.itemJsx(item);
    if (!jsx) throw new Error(`Nieznany element przybornika: ${item}`);
    if (!POSITION_LABELS[position]) throw new Error(`Nieznana pozycja: ${position}`);
    const loc = this.sourceLocation(src);
    const uri = vscode.Uri.file(loc.file);
    const doc = await vscode.workspace.openTextDocument(uri);
    if (doc.isDirty) {
      throw new Error(`Plik ${path.basename(loc.file)} ma niezapisane zmiany. Zapisz go (podgląd się odświeży) i upuść element jeszcze raz.`);
    }
    const editor = vscode.window.visibleTextEditors.find((e) => e.document === doc);
    const indentUnit = editor && editor.options.insertSpaces === false ? '\t' : editor ? ' '.repeat(Number(editor.options.tabSize) || 2) : undefined;
    const edit = computeInsertion(doc.getText(), loc, position, jsx, { fileName: loc.file, indentUnit });

    const we = new vscode.WorkspaceEdit();
    const range = new vscode.Range(doc.positionAt(edit.start), doc.positionAt(edit.end));
    we.replace(uri, range, edit.text);
    if (!(await vscode.workspace.applyEdit(we))) throw new Error('VS Code odrzucił zmianę pliku.');
    await doc.save(); // triggers the preview refresh

    if (editor) {
      const start = doc.positionAt(edit.start);
      const end = doc.positionAt(edit.start + edit.text.length);
      editor.selection = new vscode.Selection(start, end);
      editor.revealRange(new vscode.Range(start, end), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
    const label = (toolbox.getItem(item) || {}).label || item;
    const message = `Wstawiono „${label}” ${POSITION_LABELS[edit.position]} elementem (${path.basename(loc.file)}:${loc.line}).`;
    this.output.appendLine(message);
    return message;
  }

  /** Adds / removes Bootstrap classes in the className of the element selected in the designer. */
  async classesFromDesigner({ src, add, remove }) {
    const list = (v) => (Array.isArray(v) ? v.filter((c) => typeof c === 'string') : []);
    add = list(add);
    remove = list(remove);
    if (!add.length && !remove.length) throw new Error('Brak klas do zmiany.');
    const loc = this.sourceLocation(src);
    const uri = vscode.Uri.file(loc.file);
    const doc = await vscode.workspace.openTextDocument(uri);
    if (doc.isDirty) {
      throw new Error(`Plik ${path.basename(loc.file)} ma niezapisane zmiany. Zapisz go (podgląd się odświeży) i spróbuj jeszcze raz.`);
    }
    const edit = computeClassEdit(doc.getText(), loc, { add, remove }, { fileName: loc.file });
    if (doc.getText().slice(edit.start, edit.end) !== edit.text) {
      const we = new vscode.WorkspaceEdit();
      we.replace(uri, new vscode.Range(doc.positionAt(edit.start), doc.positionAt(edit.end)), edit.text);
      if (!(await vscode.workspace.applyEdit(we))) throw new Error('VS Code odrzucił zmianę pliku.');
      await doc.save(); // triggers the preview refresh
    }
    const parts = [];
    if (add.length) parts.push('dodano ' + add.join(' '));
    if (remove.length) parts.push('usunięto ' + remove.join(' '));
    const message = `Klasy: ${parts.join(', ')} (${path.basename(loc.file)}:${loc.line}).`;
    this.output.appendLine(message);
    return message;
  }

  async revealSource(src) {
    const loc = this.sourceLocation(src);
    const pos = new vscode.Position(loc.line - 1, loc.column - 1);
    const existing = vscode.window.visibleTextEditors.find((e) => e.document.uri.fsPath.toLowerCase() === loc.file.toLowerCase());
    await vscode.window.showTextDocument(vscode.Uri.file(loc.file), {
      viewColumn: existing ? existing.viewColumn : vscode.ViewColumn.One,
      selection: new vscode.Range(pos, pos),
      preserveFocus: false,
      preview: false,
    });
  }

  // ---- bundled Bootstrap -------------------------------------------------

  /** Once per project and session: offer to add Bootstrap so the real app is styled like the preview. */
  async suggestAddingBootstrap(root) {
    this.suggested = this.suggested || new Set();
    if (this.suggested.has(root)) return;
    this.suggested.add(root);
    const add = 'Dodaj Bootstrap do projektu';
    const pick = await vscode.window.showInformationMessage(
      `Projekt ${path.basename(root)} nie ładuje Bootstrapa. Podgląd używa Bootstrapa wbudowanego we wtyczkę, ale Twoja aplikacja nie będzie ostylowana, dopóki go nie dodasz.`,
      add,
    );
    if (pick === add) await this.addBootstrapToProject();
  }

  projectRoot() {
    const folder = this.workspaceFolder();
    const file = this.targetFile();
    if (this.state.root) return this.state.root;
    if (folder && file) {
      const stopAt = (vscode.workspace.getWorkspaceFolder(vscode.Uri.file(file)) || folder).uri.fsPath;
      return findProjectRoot(file, stopAt);
    }
    return folder && folder.uri.fsPath;
  }

  /** Adds Bootstrap to the project: npm package if installed, else copies the bundled files (offline). */
  async addBootstrapToProject() {
    const root = this.projectRoot();
    if (!root) {
      vscode.window.showWarningMessage('Otwórz folder projektu React.');
      return undefined;
    }
    let plan;
    try {
      plan = bootstrap.planAddBootstrap(root, this.targetFile());
    } catch (err) {
      vscode.window.showWarningMessage(`Bootstrap Suggestioner: ${err.message}`);
      return undefined;
    }
    const entryRel = path.relative(root, plan.entryFile).replace(/\\/g, '/');
    if (plan.alreadyThere) {
      vscode.window.showInformationMessage(`Bootstrap jest już importowany w ${entryRel}.`);
      return plan;
    }
    for (const c of plan.copies) {
      fs.mkdirSync(path.dirname(c.to), { recursive: true });
      if (!fs.existsSync(c.to)) fs.copyFileSync(c.from, c.to);
    }
    const uri = vscode.Uri.file(plan.entryFile);
    const doc = await vscode.workspace.openTextDocument(uri);
    const we = new vscode.WorkspaceEdit();
    we.insert(uri, doc.positionAt(plan.insert.offset), plan.insert.text);
    await vscode.workspace.applyEdit(we);
    await doc.save();
    const where = plan.source === 'npm' ? 'z pakietu npm „bootstrap”' : `skopiowany do ${path.relative(root, path.dirname(path.dirname(plan.copies[0].to))).replace(/\\/g, '/')}/bootstrap`;
    const msg = `Dodano Bootstrap (${where}) i importy w ${entryRel}.`;
    this.output.appendLine(msg);
    vscode.window.showInformationMessage(msg);
    // the previewed component may not import the entry file: make sure its preview uses the same CSS and JS
    const cfg = vscode.workspace.getConfiguration(CONFIG);
    const target = this.targetFile();
    if (target && path.resolve(target) !== path.resolve(plan.entryFile)) {
      const extra = cfg.get('extraImports') || [];
      const specs = plan.source === 'npm' ? plan.imports : plan.copies.slice(0, 2).map((c) => path.relative(root, c.to).replace(/\\/g, '/'));
      const missing = specs.filter((s) => !extra.includes(s));
      if (missing.length) {
        await cfg.update('extraImports', [...extra, ...missing], vscode.ConfigurationTarget.Workspace);
      }
    }
    await this.render();
    return plan;
  }

  /** Inserts a toolbox item at the cursor of the active editor (toolbox context menu / inline button). */
  async insertAtCursor(itemOrNode) {
    const id = typeof itemOrNode === 'string' ? itemOrNode : itemOrNode && itemOrNode.id;
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showInformationMessage('Otwórz plik JSX i ustaw kursor, albo przeciągnij element do edytora lub na podgląd.');
      return;
    }
    const item = toolbox.getItem(id);
    if (toolbox.isImportItem(item)) {
      const { edit, plan, root } = buildImportEdit(editor.document, item);
      if (!plan.already) await vscode.workspace.applyEdit(edit);
      const msg = describeImportPlan(plan, root);
      (plan.unresolved ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(msg);
      return plan;
    }
    const jsx = toolbox.itemJsx(id);
    if (!jsx) return;
    const pos = editor.selection.active;
    const indent = /^[ \t]*/.exec(editor.document.lineAt(pos.line).text)[0];
    await editor.insertSnippet(new vscode.SnippetString().appendText(toolbox.indentSnippet(jsx, indent)), editor.selection);
  }

  // ---- target file -------------------------------------------------------

  workspaceFolder() {
    const folders = vscode.workspace.workspaceFolders;
    return folders && folders.length ? folders[0] : undefined;
  }

  /** Absolute path of the file to preview, or undefined when no folder is open. */
  targetFile() {
    const folder = this.workspaceFolder();
    if (!folder) return undefined;
    const configured = vscode.workspace.getConfiguration(CONFIG, folder.uri).get('file') || '';
    if (!configured) return undefined;
    return path.isAbsolute(configured) ? configured : path.join(folder.uri.fsPath, configured);
  }

  async setTargetFile(uri) {
    const folder = vscode.workspace.getWorkspaceFolder(uri) || this.workspaceFolder();
    const base = this.workspaceFolder() || folder;
    if (!base) {
      vscode.window.showWarningMessage('Otwórz folder projektu React, aby korzystać z podglądu.');
      return;
    }
    const rel = path.relative(base.uri.fsPath, uri.fsPath).replace(/\\/g, '/');
    const value = rel.startsWith('..') ? uri.fsPath : rel;
    await vscode.workspace
      .getConfiguration(CONFIG, base.uri)
      .update('file', value, vscode.ConfigurationTarget.Workspace);
    // onDidChangeConfiguration triggers the render
  }

  async pickFile() {
    const folder = this.workspaceFolder();
    if (!folder) {
      vscode.window.showWarningMessage('Otwórz folder projektu React, aby korzystać z podglądu.');
      return;
    }
    const files = await vscode.workspace.findFiles(SOURCE_GLOB, SOURCE_EXCLUDE, 5000);
    const current = this.targetFile();
    const items = files
      .map((uri) => {
        const rel = vscode.workspace.asRelativePath(uri, false);
        return {
          label: path.basename(uri.fsPath),
          description: path.dirname(rel) === '.' ? '' : path.dirname(rel),
          detail: current && path.resolve(current) === path.resolve(uri.fsPath) ? 'aktualnie wybrany' : undefined,
          uri,
          // components first: .jsx/.tsx and capitalised file names
          rank: (/\.(jsx|tsx)$/.test(uri.fsPath) ? 0 : 2) + (/^[A-Z]/.test(path.basename(uri.fsPath)) ? 0 : 1),
        };
      })
      .sort((a, b) => a.rank - b.rank || (a.description + a.label).localeCompare(b.description + b.label));

    const picked = await vscode.window.showQuickPick(items, {
      title: 'Bootstrap Suggestioner: wybierz plik z komponentem',
      placeHolder: 'Zacznij pisać nazwę pliku…',
      matchOnDescription: true,
    });
    if (picked) await this.setTargetFile(picked.uri);
  }

  async openSource() {
    const file = this.targetFile();
    if (!file || !fs.existsSync(file)) {
      vscode.window.showWarningMessage('Wybrany plik nie istnieje. Wybierz inny plik do podglądu.');
      return;
    }
    await vscode.window.showTextDocument(vscode.Uri.file(file), { preview: false });
  }

  // ---- webviews ----------------------------------------------------------

  webviewOptions() {
    const folders = vscode.workspace.workspaceFolders || [];
    return {
      enableScripts: true,
      localResourceRoots: [...folders.map((f) => f.uri), this.context.extensionUri],
    };
  }

  resolveWebviewView(view) {
    this.view = view;
    view.webview.options = this.webviewOptions();
    view.webview.onDidReceiveMessage((m) => this.onMessage(m, view.webview));
    view.onDidDispose(() => {
      if (this.view === view) this.view = undefined;
    });
    view.onDidChangeVisibility(() => {
      if (view.visible && this.stale) this.render();
    });
    this.render();
  }

  async openInPanel() {
    if (this.hidden) {
      const hadPanels = !!(this.hiddenState && this.hiddenState.panels);
      await this.toggleHidden(false);
      if (hadPanels) return;
    }
    const file = this.targetFile();
    const panel = vscode.window.createWebviewPanel(
      'reactPreview.panel',
      file ? `Podgląd: ${path.basename(file)}` : 'Bootstrap Suggestioner',
      vscode.ViewColumn.Beside,
      { ...this.webviewOptions(), retainContextWhenHidden: true },
    );
    panel.iconPath = vscode.Uri.joinPath(this.context.extensionUri, 'media', 'icon.svg');
    this.panels.add(panel);
    panel.webview.onDidReceiveMessage((m) => this.onMessage(m, panel.webview));
    panel.onDidDispose(() => this.panels.delete(panel));
    this.paint(panel.webview);
  }

  webviews() {
    const list = [];
    if (this.view) list.push(this.view.webview);
    this.panels.forEach((p) => list.push(p.webview));
    return list;
  }

  /** Writes the current state into one webview. */
  paint(webview) {
    const cspSource = webview.cspSource;
    const s = this.state;
    let html;
    switch (s.kind) {
      case 'ok':
        html = previewHtml({
          js: s.js,
          css: s.css,
          scripts: s.scripts,
          cspSource,
          background: vscode.workspace.getConfiguration(CONFIG).get('background'),
          designer: this.designMode
            ? {
                // imports have no place on the design surface: they go to a file's import block
                categories: toolbox.CATEGORIES.filter((c) => c.id !== 'imports'),
                items: toolbox.ITEMS.filter((i) => i.jsx).map(({ id, category, label, js }) => ({ id, category, label, js: !!js })),
                bootstrapClasses: bsclasses.designerCatalog(),
              }
            : undefined,
        });
        break;
      case 'no-folder':
        html = messageHtml({
          cspSource,
          title: 'Brak otwartego projektu',
          body: 'Otwórz folder z projektem React (Plik → Otwórz folder).',
        });
        break;
      case 'no-file':
        html = messageHtml({
          cspSource,
          title: 'Nie wybrano pliku',
          body: 'Kliknij ikonę <b>Wybierz plik do podglądu</b> na pasku tego widoku albo ustaw <code>reactPreview.file</code> w ustawieniach.',
        });
        break;
      case 'loading':
        html = messageHtml({ cspSource, title: 'Buduję podgląd…', body: escapeHtml(s.file || '') });
        break;
      case 'error':
      default:
        html = messageHtml({
          cspSource,
          title: s.title || 'Nie udało się zbudować podglądu',
          body: s.file ? `<code>${escapeHtml(s.file)}</code>` : '',
          details: s.details,
        });
    }
    webview.html = html;
  }

  paintAll() {
    for (const w of this.webviews()) this.paint(w);
    const file = this.targetFile();
    const note = this.state.kind === 'ok' && this.state.bundledBootstrap ? ' · Bootstrap z wtyczki' : '';
    if (this.view) this.view.description = file ? path.basename(file) + note : undefined;
    for (const p of this.panels) p.title = file ? `Podgląd: ${path.basename(file)}` : 'Bootstrap Suggestioner';
  }

  // ---- rendering ---------------------------------------------------------

  async render() {
    if (!this.view && this.panels.size === 0) return;
    if (this.view && !this.view.visible && this.panels.size === 0) {
      this.stale = true; // render when the sidebar becomes visible
      return;
    }
    this.stale = false;
    const seq = ++this.renderSeq;

    const folder = this.workspaceFolder();
    if (!folder) {
      this.state = { kind: 'no-folder' };
      return this.paintAll();
    }
    const file = this.targetFile();
    if (!file) {
      this.state = { kind: 'no-file' };
      return this.paintAll();
    }
    const rel = vscode.workspace.asRelativePath(file, false);

    if (this.state.kind !== 'ok') {
      this.state = { kind: 'loading', file: rel };
      this.paintAll();
    }

    const cfg = vscode.workspace.getConfiguration(CONFIG, folder.uri);
    const stopAt = (vscode.workspace.getWorkspaceFolder(vscode.Uri.file(file)) || folder).uri.fsPath;
    const root = findProjectRoot(file, stopAt);
    const started = Date.now();
    try {
      const result = await bundleComponent({
        root,
        file,
        extraImports: cfg.get('extraImports') || [],
        indexHtml: cfg.get('indexHtmlAssets') !== false,
      });
      if (seq !== this.renderSeq) return; // a newer render started meanwhile
      this.inputs = new Set(result.inputs.map((p) => path.normalize(p).toLowerCase()));
      const styled = bootstrap.withBundledBootstrap(result, cfg.get('bundledBootstrap') !== false);
      this.state = {
        kind: 'ok',
        js: result.js,
        css: styled.css,
        scripts: styled.scripts,
        file: rel,
        root,
        bundledBootstrap: styled.injected ? styled.version : undefined,
      };
      if (styled.injected) {
        this.output.appendLine(`  projekt nie ładuje Bootstrapa: podgląd używa Bootstrapa ${styled.version} wbudowanego we wtyczkę`);
        this.suggestAddingBootstrap(root);
      }
      this.output.appendLine(`[${new Date().toLocaleTimeString()}] ${rel}: zbudowano w ${Date.now() - started} ms`);
      result.warnings.forEach((w) => this.output.appendLine(`  ostrzeżenie: ${w}`));
    } catch (err) {
      if (seq !== this.renderSeq) return;
      this.inputs = new Set();
      const details = describeError(err);
      const title =
        err.kind === 'missing-file'
          ? 'Nie znaleziono pliku'
          : err.kind === 'no-react'
            ? 'Brak Reacta w projekcie'
            : 'Nie udało się zbudować podglądu';
      this.state = { kind: 'error', title, details, file: rel };
      this.output.appendLine(`[${new Date().toLocaleTimeString()}] ${rel}: błąd\n${details}`);
    }
    this.paintAll();
  }

  /** Re-render after a save when the file belongs to the current preview (or the last build failed). */
  onSaved(doc) {
    if (!vscode.workspace.getConfiguration(CONFIG).get('autoRefresh')) return;
    if (doc.uri.scheme !== 'file') return;
    const p = path.normalize(doc.uri.fsPath).toLowerCase();
    const relevant = this.state.kind !== 'ok' || this.inputs.has(p);
    if (!relevant) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.render(), 150);
  }
}

/**
 * WorkspaceEdit that adds the import of a toolbox import item to `document`'s import block, creating the
 * bundled copy of the file in the project first when the npm package is not installed (offline).
 */
function buildImportEdit(document, item) {
  const fileName = document.uri.fsPath;
  const folder = vscode.workspace.getWorkspaceFolder(document.uri);
  const root = findProjectRoot(fileName, folder ? folder.uri.fsPath : path.parse(fileName).root);
  const plan = planImport({ text: document.getText(), fileName, root, spec: item.import.spec, clause: item.import.clause });
  const edit = new vscode.WorkspaceEdit();
  if (!plan.already) {
    for (const c of plan.copies) {
      edit.createFile(vscode.Uri.file(c.to), { ignoreIfExists: true, contents: fs.readFileSync(c.from) });
    }
    edit.insert(document.uri, document.positionAt(plan.insert.offset), plan.insert.text);
  }
  return { edit, plan, root };
}

function describeImportPlan(plan, root) {
  if (plan.already) return `Import „${plan.spec}” już jest w tym pliku.`;
  if (plan.local) {
    return `Pakietu npm nie ma w projekcie, więc dodano lokalną kopię (offline) i import „${plan.spec}”.`;
  }
  if (plan.unresolved) return `Dodano import „${plan.spec}”, ale nie znaleziono go w projekcie (${path.basename(root)}).`;
  return `Dodano ${plan.statement}`;
}

/** Toolbox tree: categories -> Bootstrap items. Items can be dragged into a JSX editor or onto the preview. */
class ToolboxProvider {
  getChildren(node) {
    if (!node) return toolbox.CATEGORIES.map((c) => ({ kind: 'category', ...c }));
    if (node.kind === 'category') return toolbox.ITEMS.filter((i) => i.category === node.id).map((i) => ({ kind: 'item', ...i }));
    return [];
  }

  getTreeItem(node) {
    if (node.kind === 'category') {
      const t = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.Expanded);
      t.iconPath = new vscode.ThemeIcon(node.icon);
      t.contextValue = 'category';
      return t;
    }
    const t = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.None);
    t.id = `item:${node.id}`;
    const isImport = toolbox.isImportItem(node);
    t.iconPath = new vscode.ThemeIcon(isImport ? 'package' : 'symbol-snippet');
    t.description = isImport ? node.import.spec : node.js ? 'JS' : undefined;
    t.contextValue = 'toolboxItem';
    const md = new vscode.MarkdownString();
    md.appendMarkdown(`**${node.label}**${node.js ? ' · wymaga JavaScriptu Bootstrapa' : ''}\n\n`);
    md.appendMarkdown(
      isImport
        ? 'Przeciągnij do pliku JS/JSX: import trafi na górę pliku, do pozostałych importów. Jeśli pakietu npm nie ma w projekcie, wtyczka doda lokalną kopię (offline) i ścieżkę względną.\n'
        : 'Przeciągnij do pliku JSX albo na podgląd w trybie projektowania.\n',
    );
    md.appendCodeblock(toolbox.itemPreviewText(node), isImport ? 'js' : 'jsx');
    t.tooltip = md;
    return t;
  }
}

class ToolboxDragController {
  constructor() {
    this.dragMimeTypes = [TOOLBOX_MIME, 'text/plain'];
    this.dropMimeTypes = [];
  }

  handleDrag(source, dataTransfer) {
    const node = source.find((n) => n.kind === 'item');
    if (!node) return;
    dataTransfer.set(TOOLBOX_MIME, new vscode.DataTransferItem(node.id));
    // fallback for drop targets without our provider (plain text editors, other fields)
    dataTransfer.set('text/plain', new vscode.DataTransferItem(toolbox.itemJsx(node.id) || toolbox.itemPreviewText(node)));
  }
}

/** Drop of a toolbox item into a JSX/TSX editor: inserts the JSX indented to the drop line. */
const toolboxDropProvider = {
  async provideDocumentDropEdits(document, position, dataTransfer) {
    const entry = dataTransfer.get(TOOLBOX_MIME);
    if (!entry) return undefined;
    const raw = await entry.asString();
    const id = raw.trim().replace(/^item:/, '');
    const item = toolbox.getItem(id);
    if (toolbox.isImportItem(item)) {
      const { edit, plan } = buildImportEdit(document, item);
      const drop = new vscode.DocumentDropEdit('');
      drop.title = plan.already ? `Import „${plan.spec}” już jest` : `Dodaj import: ${plan.spec}`;
      drop.additionalEdit = edit;
      return drop;
    }
    const jsx = toolbox.itemJsx(id);
    if (!jsx) return undefined;
    const indent = /^[ \t]*/.exec(document.lineAt(position.line).text)[0];
    const edit = new vscode.DocumentDropEdit(toolbox.indentSnippet(jsx, indent));
    edit.title = `Wstaw Bootstrap: ${toolbox.getItem(id).label}`;
    return edit;
  },
};

function activate(context) {
  const controller = new PreviewController(context);
  const toolboxView = vscode.window.createTreeView(TOOLBOX_VIEW, {
    treeDataProvider: new ToolboxProvider(),
    dragAndDropController: new ToolboxDragController(),
    showCollapseAll: true,
  });

  context.subscriptions.push(
    controller.output,
    toolboxView,
    vscode.languages.registerDocumentDropEditProvider(
      JSX_LANGUAGES.map((language) => ({ language })),
      toolboxDropProvider,
      { dropMimeTypes: [TOOLBOX_MIME] },
    ),
    vscode.commands.registerCommand('reactPreview.designOn', () => controller.setDesignMode(true)),
    vscode.commands.registerCommand('reactPreview.designOff', () => controller.setDesignMode(false)),
    vscode.commands.registerCommand('reactPreview.insertItem', (node) => controller.insertAtCursor(node)),
    vscode.commands.registerCommand('reactPreview.addBootstrap', () => controller.addBootstrapToProject()),
    vscode.commands.registerCommand('reactPreview.toggleHidden', (force) => controller.toggleHidden(force)),
    vscode.window.registerWebviewViewProvider('reactPreview.view', controller, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('reactPreview.pickFile', () => controller.pickFile()),
    vscode.commands.registerCommand('reactPreview.refresh', () => controller.render()),
    vscode.commands.registerCommand('reactPreview.openInPanel', () => controller.openInPanel()),
    vscode.commands.registerCommand('reactPreview.openSource', () => controller.openSource()),
    vscode.commands.registerCommand('reactPreview.previewThisFile', async (uri) => {
      const target = uri || (vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.uri);
      if (!target) return;
      if (controller.hidden) await controller.toggleHidden(false);
      await controller.setTargetFile(target);
      await vscode.commands.executeCommand('reactPreview.view.focus');
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => controller.onSaved(doc)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(CONFIG)) controller.render();
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => controller.render()),
  );

  return { controller, toolboxDropProvider, TOOLBOX_MIME }; // used by the integration test
}

function deactivate() {}

module.exports = { activate, deactivate, findProjectRoot };
