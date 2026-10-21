#!/usr/bin/env node
// Board canvas regression check (CDP, Chrome on :9222): the board runs on
// tldraw's own UI (grid, style panel, menus) plus its measuring overlays.
// Through the real UI: tldraw's grid shows and snaps; tldraw's color picker
// offers all 24 named colors; legacy custom ink (meta.ink) still renders in the
// canvas and SVG export, and gives way when tldraw's panel changes color/size;
// the "More" menu's page / select-none actions; rulers / coordinates /
// crosshair; render scope (editing and panning re-render none of the board's
// React pieces). Light and dark screenshots. Throwaway boards only, all
// deleted afterwards; resets the board UI prefs and app theme.
// Usage: node tools/board-drawing-cdp-check.cjs <screenshot-dir> [base-url]
const fs = require("node:fs");
const path = require("node:path");
// A failed run still deletes the throwaway boards it created.
let onFail = async () => {};
const OUT = process.argv[2];
const BASE = process.argv[3] || "http://127.0.0.1:5173";
const API = "http://127.0.0.1:8787";
const VAULT = path.resolve(__dirname, "../ai_docs");
const HOOK = `(() => { const counts = new Map();
  const name = (f) => { const t = f.type; if (!t) return null; const i = t.type || t.render || t; return i.displayName || i.name || null; };
  const isComp = (f) => [0,1,11,14,15].includes(f.tag);
  function walk(n) { const p = n.alternate; if (isComp(n) && (!p || (n.flags & 1))) { const k = name(n); if (k) counts.set(k, (counts.get(k)||0)+1); } if (p && n.child === p.child) return; for (let c = n.child; c; c = c.sibling) walk(c); }
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject() { return 1; }, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_i, r) { if (window.__rsOn) walk(r.current); } };
  window.__rs = { reset() { counts.clear(); }, read() { return Object.fromEntries(counts); } }; })();`;
// The tldraw editor and the app theme setter, found through the React tree.
const PAGE_HELPERS = `
window.__fiberUp = (el, pick) => { if (!el) return null; const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); for (let f = el[k]; f; f = f.return) { const v = pick(f.memoizedProps); if (v) return v; } return null; };
window.__ed = () => window.__fiberUp(document.querySelector('.tl-canvas'), (p) => (p?.value?.store && typeof p.value.getCamera === 'function' ? p.value : null));
window.__setDark = (dark) => { for (const sel of ['.tl-canvas', '[data-tree-document-path]', 'header', '#root > *']) { const ctx = window.__fiberUp(document.querySelector(sel), (p) => (typeof p?.value?.setDark === 'function' ? p.value : null)); if (ctx) return ctx.setDark(dark); } throw new Error('theme context not found'); };`;

(async () => {
  const vaultId = (await (await fetch(`${API}/api/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: VAULT, prefer_ai_docs: true }) })).json()).vault_id;
  const q = `vault_id=${encodeURIComponent(vaultId)}`;
  const listBoards = async () => (await (await fetch(`${API}/api/boards?${q}`)).json()).boards.map((b) => b.name);
  const getBoard = async (name) => (await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`)).json();
  const boardsBefore = await listBoards();
  onFail = async () => { for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`, { method: "DELETE" }); };
  const deskBefore = boardsBefore.includes("research-desk") ? (await getBoard("research-desk")).revision : null;

  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === "Page.javascriptDialogOpening") { errors.push(`dialog: ${d.params.type} ${d.params.message}`.slice(0, 200)); send("Page.handleJavaScriptDialog", { accept: true }); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (fn, arg) => { const r = await Promise.race([send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true }), sleep(30000).then(() => { throw new Error(`evaluate timed out: ${String(fn).slice(0, 80)}`); })]); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result?.result?.value; };
  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const hover = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0 });
  // Tool switches go through the editor (keyboard shortcuts need canvas focus,
  // which the header popovers take away); the features under test are not the tools.
  const tool = (name) => ev((n) => window.__ed().setCurrentTool(n), name);
  const toggleView = () => ev(() => [...document.querySelectorAll("[data-board-toolbar] button")].find((b) => b.textContent.trim() === "View").click());
  const view = async (fn, arg) => {
    if (!(await ev(() => !!document.querySelector("[aria-label='Board view settings']")))) await toggleView();
    await sleep(150);
    const out = await ev(fn, arg);
    await toggleView(); // close it again
    await sleep(100);
    return out;
  };
  const setDark = async (dark) => { await ev((d) => window.__setDark(d), dark); await sleep(500); };

  await send("Page.enable"); await send("Runtime.enable");
  const scripts = [];
  for (const source of [HOOK, PAGE_HELPERS, `if (!localStorage.getItem("docs-workbench.last-workspace.v1")) localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(JSON.stringify({ path: VAULT, preferAiDocs: true }))});`]) {
    scripts.push((await send("Page.addScriptToEvaluateOnNewDocument", { source })).result.identifier);
  }
  await send("Page.navigate", { url: `${BASE}/reader` });
  await ev(async () => { for (let i = 0; i < 80 && document.querySelectorAll("[data-tree-document-path]").length < 3; i++) await new Promise((r) => setTimeout(r, 250)); Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1") || k === "docs-workbench.board.ui.v1").forEach((k) => localStorage.removeItem(k)); });
  await send("Page.reload"); // start from default board prefs
  await sleep(1500); // let the old document go before polling the new one
  await ev(async () => { for (let i = 0; i < 80 && document.querySelectorAll("[data-tree-document-path]").length < 3; i++) await new Promise((r) => setTimeout(r, 250)); });
  await setDark(false);
  await ev(() => [...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Board").click());
  await ev(async () => { for (let i = 0; i < 80 && !window.__ed(); i++) await new Promise((r) => setTimeout(r, 100)); });
  await sleep(1000);
  const res = { base: BASE };
  const canvas = await ev(() => { const r = document.querySelector(".tl-canvas").getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
  const at = (fx, fy) => ({ x: Math.round(canvas.x + canvas.w * fx), y: Math.round(canvas.y + canvas.h * fy) });

  // Sample content: the 24 named colors as filled squares, a few strokes.
  await ev(() => {
    const ed = window.__ed();
    const names = ["black", "grey", "slate", "brown", "olive", "white", "red", "light-red", "orange", "amber", "yellow", "lime", "green", "light-green", "teal", "cyan", "light-blue", "blue", "navy", "indigo", "violet", "light-violet", "magenta", "pink"];
    ed.createShapes(names.map((color, i) => ({ type: "geo", x: 60 + (i % 6) * 70, y: 80 + Math.floor(i / 6) * 70, props: { w: 56, h: 56, color, fill: "semi" } })));
    ed.createShape({ type: "text", x: 60, y: 380, props: { richText: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Default ink" }] }] } } });
  });

  // A. tldraw's grid: on via its own toggle, it renders and shapes snap to it.
  await ev(() => window.__ed().updateInstanceState({ isGridMode: true }));
  await sleep(300);
  res.grid = { rendered: await ev(() => Boolean(document.querySelector(".tl-grid"))) };
  const r0 = at(0.62, 0.62);
  await tool("geo");
  await mouse("mousePressed", r0.x, r0.y); for (let i = 1; i <= 8; i++) await mouse("mouseMoved", r0.x + i * 13, r0.y + i * 9); await mouse("mouseReleased", r0.x + 104, r0.y + 72);
  await sleep(200);
  const rect = await ev(() => window.__ed().getOnlySelectedShape().id);
  await mouse("mousePressed", r0.x + 50, r0.y + 30); for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", r0.x + 50 + i * 7.3, r0.y + 30 + i * 3.7); await sleep(16); } await mouse("mouseReleased", r0.x + 50 + 87.6, r0.y + 30 + 44.4);
  await sleep(200);
  res.grid.snap = await ev((id) => { const ed = window.__ed(); const s = ed.getShape(id); const g = ed.getDocumentSettings().gridSize; return { x: s.x, y: s.y, gridSize: g, onGrid: s.x % g === 0 && s.y % g === 0 }; }, rect);
  await shot("A-grid-light");
  await setDark(true); await shot("A-grid-dark"); await setDark(false);
  await ev(() => window.__ed().updateInstanceState({ isGridMode: false }));

  // B. tldraw's style panel: every named color, and picking one recolors the selection.
  await tool("select"); await ev((id) => window.__ed().select(id), rect); await sleep(300);
  res.palette = await ev(async (id) => {
    const swatches = [...document.querySelectorAll("[data-testid^='style.color.']")].map((b) => b.dataset.testid.replace("style.color.", ""));
    document.querySelector("[data-testid='style.color.teal']").click();
    await new Promise((r) => setTimeout(r, 150));
    return { swatches: swatches.length, hasAdded: ["slate", "navy", "teal", "amber"].every((n) => swatches.includes(n)), color: window.__ed().getShape(id).props.color };
  }, rect);
  await shot("B-style-panel-light");
  await setDark(true); await shot("B-style-panel-dark"); await setDark(false);

  // C. Legacy custom ink (boards drawn with the old picker): renders in canvas
  // and export, light and dark; a color change in tldraw's panel drops its
  // colors, a size change its width.
  const inkId = await ev(() => { const ed = window.__ed(); const id = "shape:legacyInk"; ed.createShape({ id, type: "geo", x: 640, y: 80, props: { w: 120, h: 80, color: "orange" }, meta: { ink: { light: "#e8590c", dark: "#ffa94d", alpha: 0.9, width: 12 } } }); return id; });
  await sleep(200);
  const stroke = (id) => ev((id) => document.querySelector(`.tl-shape[data-shape-id='${id}'] path`)?.getAttribute("stroke"), id);
  res.legacyInk = { light: await stroke(inkId) };
  await setDark(true); res.legacyInk.dark = await stroke(inkId); await setDark(false);
  res.legacyInk.export = await ev(async (id) => { const { svg } = await window.__ed().getSvgString([id]); return { rgba: (svg.match(/rgba\([^)]*\)/) || [null])[0], width: (svg.match(/stroke-width="12"/) || [null])[0] }; }, inkId);
  await ev((id) => window.__ed().select(id), inkId); await sleep(200);
  await ev(() => document.querySelector("[data-testid='style.color.blue']").click()); await sleep(200);
  res.legacyInk.afterColor = await ev((id) => window.__ed().getShape(id).meta.ink, inkId);
  res.legacyInk.strokeAfterColor = await stroke(inkId);
  await ev(() => document.querySelector("[data-testid='style.size.xl']").click()); await sleep(200);
  res.legacyInk.afterSize = await ev((id) => window.__ed().getShape(id).meta.ink, inkId);
  await shot("C-legacy-ink-released");

  // D. The "More" submenu: previous / next page and select none.
  await ev(() => { const ed = window.__ed(); ed.createPage({ name: "Second page" }); });
  const openMore = () => ev(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const click = (e) => { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse" })); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerType: "mouse" })); e.click(); };
    click(document.querySelector("[data-testid='main-menu.button']")); await sleep(400);
    const more = document.querySelector("[data-testid='main-menu-sub.board-more-button']");
    more.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true, pointerType: "mouse" })); click(more); await sleep(400);
    return [...document.querySelectorAll("[data-testid='main-menu-sub.board-more-content'] [role=menuitem]")].map((e) => e.textContent.trim());
  });
  res.more = { items: await openMore() };
  await shot("D-more-menu");
  const pageBefore = await ev(() => window.__ed().getCurrentPageId());
  await ev(() => document.querySelector("[data-testid='main-menu.change-page-next']").click()); await sleep(300);
  res.more.nextPage = (await ev(() => window.__ed().getCurrentPageId())) !== pageBefore;
  await openMore();
  await ev(() => document.querySelector("[data-testid='main-menu.change-page-prev']").click()); await sleep(300);
  res.more.backToFirst = (await ev(() => window.__ed().getCurrentPageId())) === pageBefore;
  await ev((id) => window.__ed().select(id), rect);
  await openMore();
  await ev(() => document.querySelector("[data-testid='main-menu.select-none']").click()); await sleep(200);
  res.more.selectNone = await ev(() => window.__ed().getSelectedShapeIds().length === 0);
  await ev(() => { const ed = window.__ed(); const second = ed.getPages().find((p) => p.name === "Second page"); if (second) ed.deletePage(second.id); });

  // F. Rulers + coordinates + crosshair (mm), light and dark.
  await view(() => { const labels = [...document.querySelectorAll("[aria-label='Board view settings'] label")]; for (const t of ["Rulers", "Cursor coordinates", "Crosshair"]) labels.find((l) => l.textContent.trim() === t).querySelector("input").click(); [...document.querySelectorAll("[aria-label='Units'] button")].find((b) => b.textContent === "mm").click(); });
  const m0 = at(0.5, 0.5);
  await hover(m0.x - 40, m0.y - 30); await hover(m0.x, m0.y); await sleep(200);
  res.measure = await ev((m) => {
    const ed = window.__ed(); const c = document.querySelector(".board-rulers"); const ctx = c.getContext("2d");
    const dpr = devicePixelRatio; const band = ctx.getImageData(100 * dpr, 5 * dpr, 1, 1).data; const field = ctx.getImageData(300 * dpr, 300 * dpr, 1, 1).data;
    const p = ed.inputs.getCurrentPagePoint(); const v = document.querySelector(".board-crosshair[data-axis='x']");
    return { rulerBandAlpha: band[3], fieldAlpha: field[3], coords: document.querySelector(".board-coordinates").textContent, pagePoint: [Math.round(p.x), Math.round(p.y)], crosshairX: v.style.transform, expectedX: Math.round(m.x - document.querySelector(".tl-canvas").getBoundingClientRect().left), pointerEvents: getComputedStyle(document.querySelector(".board-overlay")).pointerEvents };
  }, m0);
  await shot("F-rulers-mm-light");
  await setDark(true); await hover(m0.x + 5, m0.y + 5); await sleep(300); await shot("F-rulers-mm-dark"); await setDark(false);

  // G. Render scope: drag a shape and pan (wheel) with the overlays on.
  await ev(() => { window.__rs.reset(); window.__rsOn = true; });
  const s0 = at(0.62, 0.62);
  await tool("select");
  await mouse("mousePressed", s0.x + 50, s0.y + 30); for (let i = 1; i <= 30; i++) { await mouse("mouseMoved", s0.x + 50 - i * 4, s0.y + 30 - i * 2); await sleep(16); } await mouse("mouseReleased", s0.x - 70, s0.y - 30);
  for (let i = 0; i < 30; i++) { await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: m0.x, y: m0.y, deltaX: 12, deltaY: 8 }); await sleep(16); }
  await sleep(300);
  res.renderScope = await ev(() => { window.__rsOn = false; const c = window.__rs.read(); return { BoardRoute: c.BoardRoute || 0, BoardSourcesRail: c.BoardSourcesRail || 0, BoardCanvas: c.BoardCanvas || 0, BoardOverlays: c.BoardOverlays || 0, BoardRulers: c.BoardRulers || 0, BoardCardActions: c.BoardCardActions || 0 }; });

  // Cleanup: throwaway boards, prefs, theme.
  await view(() => { const labels = [...document.querySelectorAll("[aria-label='Board view settings'] label")]; for (const t of ["Rulers", "Cursor coordinates", "Crosshair"]) labels.find((l) => l.textContent.trim() === t).querySelector("input").click(); });
  for (const i of scripts) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: i });
  await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1") || k === "docs-workbench.board.ui.v1").forEach((k) => localStorage.removeItem(k)));
  await sleep(2000);
  for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`, { method: "DELETE" });
  await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1") || k === "docs-workbench.board.ui.v1").forEach((k) => localStorage.removeItem(k)));
  res.boardsAfter = await listBoards();
  if (deskBefore) res.researchDeskUnchanged = (await getBoard("research-desk")).revision === deskBefore;
  res.pageErrors = errors;
  console.log(JSON.stringify(res, null, 1));
  ws.close();
// Wait past the board's 1 s autosave first, or a save still pending writes a
// board back after it was deleted.
})().catch(async (e) => { console.error(e); await new Promise((r) => setTimeout(r, 2500)); await onFail(); process.exit(1); });
