#!/usr/bin/env node
// Board Phase 5 ("Board inside AppShell") check (CDP, Chrome on :9222, dev :5173,
// API :8787). Reader -> Board -> Reader -> Board through the workspace tabs:
//   - the AppShell is not remounted (same tab-bar DOM node throughout);
//   - the board is kept alive: same tldraw editor, shapes and undo history, no
//     second board GET on return;
//   - while hidden, the canvas ignores keys (Delete in the Reader must not
//     delete the selected board shape);
//   - a file dragged from the explorer tree onto the canvas becomes a doc card
//     centred on the drop point (and not a tldraw text shape).
// Usage: node tools/board-shell-cdp-check.cjs <out-dir> [base-url]
const fs = require("node:fs");
const path = require("node:path");
let onFail = async () => {};
const OUT = path.resolve(process.argv[2]);
const BASE = process.argv[3] || "http://127.0.0.1:5173";
const API = "http://127.0.0.1:8787";
const VAULT = path.resolve(__dirname, "../ai_docs");

(async () => {
  const vaultId = (await (await fetch(`${API}/api/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: VAULT, prefer_ai_docs: true }) })).json()).vault_id;
  const q = `vault_id=${encodeURIComponent(vaultId)}`;
  const listBoards = async () => (await (await fetch(`${API}/api/boards?${q}`)).json()).boards.map((b) => b.name);
  const boardsBefore = await listBoards();
  const cleanup = async () => { for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`, { method: "DELETE" }); };
  onFail = cleanup;

  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (fn, arg) => { const r = await send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result?.result?.value; };
  const waitFor = (fn, what) => ev(async ([src, what]) => { const f = eval(src); for (let i = 0; i < 150; i++) { try { if (await f()) return true; } catch {} await new Promise((r) => setTimeout(r, 100)); } throw new Error(`waitFor timed out: ${what}`); }, [String(fn), what]);
  const tab = (label) => ev((label) => [...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === label).click(), label);
  const key = async (k, code, vk) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk }); };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };

  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `if (!localStorage.getItem("docs-workbench.last-workspace.v1")) localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(JSON.stringify({ path: VAULT, preferAiDocs: true }))});` });
  await send("Page.navigate", { url: `${BASE}/reader` });
  await waitFor(() => document.querySelectorAll("[data-tree-document-path]").length >= 3, "tree");
  // A fresh board (no remembered one), and a handle on the shell's tab bar.
  await ev(() => { Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)); window.__shell = document.querySelector("[aria-label='Workspace pages']"); });
  const PAGE_HELPERS = () => {
    window.__ed = () => { const el = document.querySelector(".tl-canvas"); const k = Object.keys(el).find((x) => x.startsWith("__reactFiber$")); for (let f = el[k]; f; f = f.return) { const v = f.memoizedProps?.value; if (v?.store && typeof v.getCamera === "function") return v; } return null; };
    window.__boardGets = () => performance.getEntriesByType("resource").filter((e) => /\/api\/boards\/[^?]+\?/.test(e.name)).length;
  };
  await ev(PAGE_HELPERS);

  await tab("Board");
  await waitFor(() => window.__ed() && /New board/.test(document.querySelector("[data-board-toolbar]").textContent), "board ready");
  const rect = await ev(() => { const r = document.querySelector(".tl-canvas").getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.5), y: Math.round(r.top + r.height * 0.5) }; });
  await key("r", "KeyR", 82);
  await mouse("mousePressed", rect.x, rect.y);
  for (let i = 1; i <= 8; i++) await mouse("mouseMoved", rect.x + i * 12, rect.y + i * 8);
  await mouse("mouseReleased", rect.x + 96, rect.y + 64);
  await sleep(300);
  const before = await ev(() => { const ed = window.__ed(); window.__ed0 = ed; ed.selectAll(); return { shapes: ed.getCurrentPageShapeIds().size, selected: ed.getSelectedShapeIds().length, canUndo: ed.getCanUndo(), gets: window.__boardGets() }; });
  await shot("1-board");

  await tab("Reader");
  await waitFor(() => location.pathname === "/reader" && document.querySelector(".tl-canvas").closest(".hidden"), "reader shown, board hidden");
  await sleep(500);
  await key("Delete", "Delete", 46);
  await key("Backspace", "Backspace", 8);
  await sleep(300);
  const onReader = await ev(() => ({ shapes: window.__ed().getCurrentPageShapeIds().size, boardFocused: window.__ed().getInstanceState().isFocused }));
  await shot("2-reader");

  await tab("Board");
  await waitFor(() => location.pathname === "/board" && !document.querySelector(".tl-canvas").closest(".hidden"), "board shown");
  await sleep(500);
  const after = await ev(() => { const ed = window.__ed(); return { sameEditor: ed === window.__ed0, shapes: ed.getCurrentPageShapeIds().size, canUndo: ed.getCanUndo(), gets: window.__boardGets(), shellKept: window.__shell?.isConnected === true && document.querySelector("[aria-label='Workspace pages']") === window.__shell }; });
  await shot("3-board-again");

  const dropped = await ev(() => {
    const row = document.querySelector("[data-tree-document-path]");
    const dataTransfer = new DataTransfer();
    row.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
    const canvas = document.querySelector(".tl-canvas"); const r = canvas.getBoundingClientRect();
    const init = { bubbles: true, cancelable: true, dataTransfer, clientX: Math.round(r.left + 200), clientY: Math.round(r.top + 200) };
    canvas.dispatchEvent(new DragEvent("dragover", init));
    canvas.dispatchEvent(new DragEvent("drop", init));
    const ed = window.__ed(); const shapes = ed.getCurrentPageShapes();
    const card = shapes.find((x) => x.type === "docCard"); const b = card && ed.getShapePageBounds(card.id);
    const at = ed.screenToPage({ x: init.clientX, y: init.clientY });
    return { path: row.dataset.treeDocumentPath, card: card?.meta.path ?? null, centred: b ? Math.abs(b.midX - at.x) < 2 && Math.abs(b.midY - at.y) < 2 : false, textShapes: shapes.filter((x) => x.type === "text").length };
  });
  await sleep(300);
  await shot("4-tree-drop");

  const res = { before, onReader, after, dropped, pageErrors: errors };
  const ok = before.shapes >= 1 && onReader.shapes === before.shapes && !onReader.boardFocused && after.sameEditor && after.shapes === before.shapes && after.canUndo && after.gets === before.gets && after.shellKept && dropped.card === dropped.path && dropped.centred && dropped.textShapes === 0 && errors.length === 0;
  await cleanup();
  res.boardsAfter = await listBoards();
  console.log(JSON.stringify(res, null, 1));
  ws.close();
  if (!ok) { console.error("FAIL"); process.exit(1); }
})().catch(async (error) => { console.error(error); await onFail().catch(() => undefined); process.exit(1); });
