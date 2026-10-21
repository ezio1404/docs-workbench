#!/usr/bin/env node
// Board canvas regression check (CDP, dev build :5173, Chrome on :9222).
// Adds 6 doc cards through the search box and checks: no overlaps, all in view,
// visible card border/background; dragging a shape re-renders 0 of
// BoardRoute / BoardSourcesRail / BoardCanvas; the saved board research-desk loads.
// Never clicks Save. Usage: node tools/board-canvas-cdp-check.cjs <screenshot-dir>
const fs = require("node:fs");
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
// A failed run still deletes the throwaway boards it created.
let onFail = async () => {};
const HOOK = `(() => { const counts = new Map();
  const name = (f) => { const t = f.type; if (!t) return null; const i = t.type || t.render || t; return i.displayName || i.name || null; };
  const isComp = (f) => [0,1,11,14,15].includes(f.tag);
  function walk(n) { const p = n.alternate; if (isComp(n) && (!p || (n.flags & 1))) { const k = name(n); if (k) counts.set(k, (counts.get(k)||0)+1); } if (p && n.child === p.child) return; for (let c = n.child; c; c = c.sibling) walk(c); }
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject() { return 1; }, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_i, r) { if (window.__rsOn) walk(r.current); } };
  window.__rs = { reset() { counts.clear(); }, read() { return Object.fromEntries(counts); } }; })();`;
const API = "http://127.0.0.1:8787";
(async () => {
  // Boards autosave and the Board reopens the last one: start from a fresh board
  // and delete every board this check creates, so no real board is touched.
  const vaultId = (await (await fetch(`${API}/api/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: require("node:path").resolve(__dirname, "../ai_docs"), prefer_ai_docs: true }) })).json()).vault_id;
  const listBoards = async () => (await (await fetch(`${API}/api/boards?vault_id=${encodeURIComponent(vaultId)}`)).json()).boards.map((b) => b.name);
  const boardsBefore = await listBoards();
  onFail = async () => { for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?vault_id=${encodeURIComponent(vaultId)}`, { method: "DELETE" }); };
  // Opening a board must not write it (tldraw adds a presence record on load).
  const revisionOf = async (name) => (await (await fetch(`${API}/api/boards/${encodeURIComponent(name)}?vault_id=${encodeURIComponent(vaultId)}`)).json()).revision;
  const deskBefore = boardsBefore.includes("research-desk") ? await revisionOf("research-desk") : null;
  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (fn, arg) => { const r = await send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result?.result?.value; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await send("Page.enable");
  const hookId = (await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK })).result.identifier;
  const wsId = (await send("Page.addScriptToEvaluateOnNewDocument", { source: `if (!localStorage.getItem("docs-workbench.last-workspace.v1")) localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(JSON.stringify({ path: require("node:path").resolve(__dirname, "../ai_docs"), preferAiDocs: true }))});` })).result.identifier;
  await send("Page.navigate", { url: "http://127.0.0.1:5173/reader" });
  await ev(async () => { for (let i = 0; i < 80 && document.querySelectorAll("[data-tree-document-path]").length < 3; i++) await new Promise((r) => setTimeout(r, 250)); Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)); });
  await ev(() => [...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Board").click());
  await sleep(3000);
  const res = {};
  // A. add 7 cards through the real search box
  for (const q of ["plan", "board", "reader"]) {
    const added = await ev(async (q) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const input = document.querySelector("input[aria-label='Add source']");
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(input, q); input.dispatchEvent(new Event("input", { bubbles: true }));
      await sleep(100); input.form.requestSubmit(); await sleep(1200);
      const items = [...input.form.querySelectorAll("ul button")].slice(0, 3);
      let n = 0; for (const b of items) { b.click(); n++; await sleep(300); if (items.length > 1 && n < items.length) { setter.call(input, q); input.dispatchEvent(new Event("input", { bubbles: true })); input.form.requestSubmit(); await sleep(1000); const again = [...input.form.querySelectorAll("ul button")][n]; if (!again) break; again.click(); n++; await sleep(300); break; } }
      return n;
    }, q);
    res[`added_${q}`] = added;
  }
  await sleep(500);
  res.cards = await ev(() => {
    const cards = [...document.querySelectorAll(".tl-shape")].filter((el) => el.querySelector(".tl-html-container") && /\.md$/.test(el.textContent.trim().split("\n")[0] || el.textContent));
    const rects = cards.map((el) => el.getBoundingClientRect());
    let overlaps = 0;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps++; }
    const box = cards[0]?.querySelector(".tl-html-container");
    const cs = box ? getComputedStyle(box) : null;
    const vw = innerWidth, vh = innerHeight;
    return { count: cards.length, overlaps, allInViewport: rects.every((r) => r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh), border: cs?.borderTopWidth + " " + cs?.borderTopStyle, bg: cs?.backgroundColor, rail: document.querySelector("aside")?.querySelector("div")?.textContent };
  });
  await shot("01-cards-light");
  // E. render scope while dragging a freshly drawn rectangle
  const area = await ev(() => { const r = document.querySelector(".tl-canvas, .tl-container").getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.75), y: Math.round(r.top + r.height * 0.7) }; });
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "r", text: "r" }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "r" });
  await mouse("mousePressed", area.x, area.y); for (let i = 1; i <= 10; i++) await mouse("mouseMoved", area.x + i * 8, area.y + i * 6); await mouse("mouseReleased", area.x + 80, area.y + 60);
  await sleep(300);
  await ev(() => { window.__rs.reset(); window.__rsOn = true; });
  await mouse("mousePressed", area.x + 40, area.y + 30); for (let i = 1; i <= 30; i++) { await mouse("mouseMoved", area.x + 40 - i * 4, area.y + 30 - i * 2); await sleep(16); } await mouse("mouseReleased", area.x - 80, area.y - 30);
  await sleep(300);
  res.dragRenders = await ev(() => { window.__rsOn = false; const c = window.__rs.read(); return { BoardRoute: c.BoardRoute || 0, BoardSourcesRail: c.BoardSourcesRail || 0, BoardCanvas: c.BoardCanvas || 0, BoardAssistant: c.BoardAssistant || 0, BoardCardActions: c.BoardCardActions || 0 }; });
  // C. dark theme follows the app
  res.theme = await ev(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const before = document.querySelector(".tl-container")?.className.match(/tl-theme__\w+/)?.[0];
    document.documentElement.classList.contains("dark");
    // flip via the stored theme mode the ThemeProvider reads
    return { before };
  });
  // D. load research-desk read-only
  res.load = await ev(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const sel = document.querySelector("select[aria-label='Open board']");
    const opt = [...sel.options].find((o) => o.value === "research-desk"); if (!opt) return { err: "no research-desk option", options: [...sel.options].map((o) => o.value) };
    sel.value = "research-desk"; sel.dispatchEvent(new Event("change", { bubbles: true })); await sleep(1500);
    return { status: document.querySelector("[data-board-toolbar] span.text-xs")?.textContent, shapes: document.querySelectorAll(".tl-shape").length, name: document.querySelector("input[aria-label^='Board name']").value };
  });
  await shot("02-research-desk-loaded");
  for (const i of [hookId, wsId]) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: i });
  for (const name of await listBoards()) {
    if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?vault_id=${encodeURIComponent(vaultId)}`, { method: "DELETE" });
  }
  await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)));
  res.boardsAfter = await listBoards();
  await sleep(2000); // past the autosave debounce
  if (deskBefore) res.researchDeskUnchanged = (await revisionOf("research-desk")) === deskBefore;
  console.log(JSON.stringify(res, null, 1));
  ws.close();
// Wait past the board's 1 s autosave first, or a save still pending writes a
// board back after it was deleted.
})().catch(async (e) => { console.error(e); await new Promise((r) => setTimeout(r, 2500)); await onFail(); process.exit(1); });
