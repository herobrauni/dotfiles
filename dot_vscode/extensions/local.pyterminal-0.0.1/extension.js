// Send the editor selection (or current line) to a plain CPython REPL living in a
// terminal. Code is wrapped in bracketed-paste markers so that multi-line blocks are
// pasted as a unit (Python 3.13+'s pyrepl would otherwise auto-indent / mangle them).
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");

const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";

/** @type {vscode.Terminal | undefined} */
let terminal;
/** @type {boolean} */
let terminalIsFresh = false;

function cfg() {
  return vscode.workspace.getConfiguration("pythonTerminal");
}

function terminalName() {
  return cfg().get("terminalName") || "Python";
}

function resolvePython() {
  const configured = (cfg().get("pythonPath") || "").trim();
  if (configured) {
    return configured;
  }
  const folder = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  if (folder && folder.uri.scheme === "file") {
    const venv = path.join(folder.uri.fsPath, ".venv", "bin", "python");
    if (fs.existsSync(venv)) {
      return venv;
    }
  }
  return "python3";
}

function findTerminal() {
  const name = terminalName();
  if (terminal && terminal.exitStatus === undefined) {
    return terminal;
  }
  terminal = vscode.window.terminals.find((t) => t.name === name && t.exitStatus === undefined);
  return terminal;
}

function ensureTerminal() {
  let t = findTerminal();
  terminalIsFresh = false;
  if (!t) {
    terminal = vscode.window.createTerminal({
      name: terminalName(),
      shellPath: resolvePython(),
      shellArgs: [],
      iconPath: new vscode.ThemeIcon("terminal"),
    });
    terminalIsFresh = true;
    t = terminal;
  }
  return t;
}

function createTerminal() {
  terminal = vscode.window.createTerminal({
    name: terminalName(),
    shellPath: resolvePython(),
    shellArgs: [],
    iconPath: new vscode.ThemeIcon("terminal"),
  });
  terminalIsFresh = true;
  return terminal;
}

/** Remove the common leading indentation (selections taken from inside a block). */
function dedent(text) {
  const lines = text.split(/\r?\n/);
  let min = Infinity;
  for (const line of lines) {
    if (!line.trim()) {
      continue;
    }
    const indent = line.match(/^[ \t]*/)[0].length;
    if (indent < min) {
      min = indent;
    }
  }
  if (!isFinite(min) || min === 0) {
    return text;
  }
  return lines.map((line) => (line.trim() ? line.slice(min) : "")).join("\n");
}

function selectionCode(editor) {
  const selection = editor.selection;
  const text = selection.isEmpty
    ? editor.document.lineAt(selection.active.line).text
    : editor.document.getText(selection);
  if (!text.trim()) {
    return undefined;
  }
  // Trailing newline matters: it terminates a block before the closing paste marker.
  return dedent(text.replace(/[ \t]+$/gm, "").replace(/\s+$/, "")) + "\n";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSelection() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return;
  }
  const code = selectionCode(editor);
  if (code === undefined) {
    return;
  }
  const fresh = terminalIsFresh || !findTerminal();
  const t = ensureTerminal();
  t.show(true); // keep focus in the editor
  if (fresh) {
    await sleep(Number(cfg().get("startupDelayMs")) || 1500);
  }
  // sendText() turns "\n" into "\r"; the REPL needs the trailing one before PASTE_END.
  t.sendText(PASTE_START + code + PASTE_END, false);
  t.sendText("\r", false);
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("pythonTerminal.runSelection", runSelection),
    vscode.commands.registerCommand("pythonTerminal.newTerminal", () => {
      createTerminal().show(false);
    }),
    vscode.commands.registerCommand("pythonTerminal.interrupt", () => {
      const t = findTerminal();
      if (t) {
        t.sendText("\x03", false);
        t.show(true);
      }
    }),
    vscode.window.onDidCloseTerminal((t) => {
      if (t === terminal) {
        terminal = undefined;
      }
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
