#!/usr/bin/env node
// Board Phase 2 ("drawing-board feel") regression check (CDP, Chrome on :9222).
// Through the real UI: paper styles (+ toggle cost), snap to grid, the named
// palette, custom ink + pen width (keyboard-driven picker) surviving save ->
// reload and SVG export, rulers / coordinates / crosshair, and render scope
// (editing and panning re-render 0 of BoardRoute / BoardSourcesRail /
// BoardCanvas). Light and dark screenshots. Uses throwaway boards only and
// deletes every board it created; resets the board UI prefs and app theme.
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
  const KEYS = { Enter: 13, Escape: 27, " ": 32, ArrowRight: 39, ArrowLeft: 37, End: 35, Tab: 9 };
  const key = async (k) => {
    const code = KEYS[k] ?? (/^[a-z0-9]$/i.test(k) ? k.toUpperCase().charCodeAt(0) : undefined);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, windowsVirtualKeyCode: code, text: k.length === 1 ? k : undefined });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, windowsVirtualKeyCode: code });
  };
  // Tool switches go through the editor (keyboard shortcuts need canvas focus,
  // which the header popovers take away); the features under test are not the tools.
  const tool = (name) => ev((n) => window.__ed().setCurrentTool(n), name);
  const typeText = async (text) => { for (const ch of text) await key(ch); };
  const focus = (selector) => ev((s) => { const el = document.querySelector(s); el.focus(); return document.activeElement === el; }, selector);
  const toggleView = () => ev(() => [...document.querySelectorAll("header button")].find((b) => b.textContent.trim() === "View").click());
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
  await ev(() => document.querySelector("a[href='/board']").click());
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

  // A. Paper styles: each style, light and dark; toggle cost (click -> DOM updated, and the next frame).
  res.paper = {};
  for (const dark of [false, true]) {
    await setDark(dark);
    for (const style of ["dots", "ruled", "graph", "blank"]) {
      const timing = await view(async (style) => {
        const btn = [...document.querySelectorAll("[aria-label='Paper style'] button")].find((b) => b.textContent.trim().toLowerCase() === style);
        const t0 = performance.now(); btn.click();
        await Promise.resolve();
        let applied = performance.now();
        for (let i = 0; i < 50 && document.querySelector(".board-paper")?.dataset.paper !== style; i++) { await new Promise((r) => setTimeout(r, 0)); applied = performance.now(); }
        await new Promise((r) => requestAnimationFrame(() => r()));
        const frame = performance.now();
        const pattern = document.querySelector(".board-paper__pattern");
        return { appliedMs: +(applied - t0).toFixed(2), nextFrameMs: +(frame - t0).toFixed(2), paper: document.querySelector(".board-paper").dataset.paper, image: pattern ? getComputedStyle(pattern).backgroundImage.slice(0, 40) : "none" };
      }, style);
      res.paper[`${style}-${dark ? "dark" : "light"}`] = timing;
      await shot(`A-paper-${style}-${dark ? "dark" : "light"}`);
    }
  }
  await setDark(false);
  await view(() => [...document.querySelectorAll("[aria-label='Paper style'] button")].find((b) => b.textContent.trim() === "Dots").click());
  // Level of detail: zoomed far out the dots step up instead of turning grey.
  res.paperLod = await ev(async () => {
    const ed = window.__ed(); const out = [];
    for (const z of [1, 0.5, 0.25, 0.1]) { ed.setCamera({ ...ed.getCamera(), z }); await new Promise((r) => requestAnimationFrame(() => r())); out.push([z, document.querySelector(".board-paper__pattern").style.getPropertyValue("--paper-minor")]); }
    return out;
  });
  await shot("A-paper-dots-zoom-10pct");
  await ev(() => window.__ed().setCamera({ x: 0, y: 0, z: 1 }));

  // B. Grid + snap: toggle in View, draw a rectangle, drag it by an odd offset.
  await view(() => { const input = [...document.querySelectorAll("[aria-label='Board view settings'] label")].find((l) => l.textContent.includes("Snap to grid")).querySelector("input"); if (!input.checked) input.click(); });
  res.snap = { gridMode: await ev(() => window.__ed().getInstanceState().isGridMode) };
  const r0 = at(0.62, 0.62);
  await tool("geo");
  await mouse("mousePressed", r0.x, r0.y); for (let i = 1; i <= 8; i++) await mouse("mouseMoved", r0.x + i * 13, r0.y + i * 9); await mouse("mouseReleased", r0.x + 104, r0.y + 72);
  await sleep(200);
  const before = await ev(() => { const s = window.__ed().getOnlySelectedShape(); return { id: s.id, x: s.x, y: s.y }; });
  await mouse("mousePressed", r0.x + 50, r0.y + 30); for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", r0.x + 50 + i * 7.3, r0.y + 30 + i * 3.7); await sleep(16); } await mouse("mouseReleased", r0.x + 50 + 87.6, r0.y + 30 + 44.4);
  await sleep(200);
  res.snap.shape = await ev((id) => { const ed = window.__ed(); const s = ed.getShape(id); const g = ed.getDocumentSettings().gridSize; return { before: null, x: s.x, y: s.y, gridSize: g, onGrid: s.x % g === 0 && s.y % g === 0 }; }, before.id);
  res.snap.shape.before = before;
  await shot("B-snap-grid-light");
  await view(() => [...document.querySelectorAll("[aria-label='Board view settings'] label")].find((l) => l.textContent.includes("Snap to grid")).querySelector("input").click());

  // C. Palette: pick a named color for the selected rectangle via the picker.
  await tool("select"); await ev((id) => window.__ed().select(id), before.id); await sleep(150);
  res.palette = await ev(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector("button[aria-label='More colors']").click(); await sleep(150);
    const all = [...document.querySelectorAll("[aria-label='All colors'] button")];
    all.find((b) => b.getAttribute("aria-label") === "Teal").click(); await sleep(100);
    const s = window.__ed().getOnlySelectedShape();
    return { swatches: all.length, favorites: document.querySelectorAll("[aria-label='Favorite colors'] .board-ink__swatch").length, color: s.props.color, tealPressed: document.querySelector("[aria-label='All colors'] button[aria-label='Teal']").getAttribute("aria-pressed") };
  });
  await shot("C-palette-light");
  await setDark(true); await shot("C-palette-dark"); await setDark(false);

  // D/E. Custom ink + pen width, keyboard only: hex input, opacity and size sliders.
  await ev(() => window.__ed().selectNone()); await tool("draw"); await sleep(200);
  res.keyboard = {};
  await ev(() => { const more = document.querySelector("button[aria-label='More colors']"); if (more) more.focus(); });
  if (await ev(() => document.activeElement?.getAttribute("aria-label") === "More colors")) { await key("Enter"); await sleep(150); }
  await focus("input[aria-label='Hex color']");
  await ev(() => { const i = document.querySelector("input[aria-label='Hex color']"); i.select(); });
  await typeText("#e8590c"); await key("Enter"); await sleep(150);
  res.keyboard.toolAfterTyping = await ev(() => window.__ed().getCurrentToolId()); // "e" must not switch to the eraser
  await focus("input[aria-label='Hex color'] ~ input, .board-ink input[type=range][id$='-alpha']");
  for (let i = 0; i < 10; i++) await key("ArrowLeft");
  await focus("input[aria-label='Pen size']");
  for (let i = 0; i < 12; i++) await key("ArrowRight");
  res.keyboard.focusVisible = await ev(() => getComputedStyle(document.activeElement).outlineStyle);
  res.keyboard.slider = await ev(() => { const s = document.querySelector("input[aria-label='Pen size']"); return { role: s.type, valuetext: s.getAttribute("aria-valuetext"), min: s.min, max: s.max }; });
  await sleep(400); // prefs persist after a short debounce
  res.keyboard.pen = await ev(() => JSON.parse(localStorage.getItem("docs-workbench.board.ui.v1") || "null"));
  await shot("E-picker-keyboard-light");
  // Draw with the custom pen (stamped through registerBeforeCreateHandler).
  const d0 = at(0.3, 0.75);
  await mouse("mousePressed", d0.x, d0.y); for (let i = 1; i <= 24; i++) await mouse("mouseMoved", d0.x + i * 9, d0.y + Math.sin(i / 3) * 30); await mouse("mouseReleased", d0.x + 216, d0.y);
  await tool("geo"); const g0 = at(0.3, 0.45);
  await mouse("mousePressed", g0.x, g0.y); for (let i = 1; i <= 6; i++) await mouse("mouseMoved", g0.x + i * 20, g0.y + i * 12); await mouse("mouseReleased", g0.x + 120, g0.y + 72);
  await tool("select"); await sleep(300);
  res.ink = await ev(() => { const ed = window.__ed(); return ed.getCurrentPageShapes().filter((s) => s.meta?.ink).map((s) => ({ id: s.id, type: s.type, color: s.props.color, ink: s.meta.ink })); });
  res.inkDom = await ev((ids) => ids.map((id) => { const p = document.querySelector(`.tl-shape[data-shape-id='${id}'] path`); return p && (p.getAttribute("stroke") || p.getAttribute("fill")); }), res.ink.map((s) => s.id));
  await shot("D-custom-ink-light");
  await setDark(true);
  res.inkDomDark = await ev((ids) => ids.map((id) => { const p = document.querySelector(`.tl-shape[data-shape-id='${id}'] path`); return p && (p.getAttribute("stroke") || p.getAttribute("fill")); }), res.ink.map((s) => s.id));
  await shot("D-custom-ink-dark");
  await setDark(false);
  res.inkExport = await ev(async (ids) => {
    const ed = window.__ed(); const out = {};
    for (const darkMode of [false, true]) { const { svg } = await ed.getSvgString(ids, { darkMode }); out[darkMode ? "dark" : "light"] = { rgba: [...new Set(svg.match(/rgba\([^)]*\)|#[0-9a-f]{6}/gi))].slice(0, 6), strokeWidths: [...new Set(svg.match(/stroke-width="[^"]*"/g))] }; }
    return out;
  }, res.ink.map((s) => s.id));

  // Save -> full page reload -> the board reopens with its ink.
  await ev(async () => { for (let i = 0; i < 60 && ![...document.querySelectorAll("header button")].some((b) => /^Saved /.test(b.textContent)); i++) await new Promise((r) => setTimeout(r, 100)); });
  res.saved = await ev(() => ({ name: document.querySelector("input[aria-label^='Board name']").value, status: [...document.querySelectorAll("header button")].find((b) => /Saved|Saving|Unsaved|New/.test(b.textContent))?.textContent }));
  for (const i of scripts.splice(2)) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: i });
  await send("Page.reload");
  await sleep(1500);
  await ev(async () => { for (let i = 0; i < 100 && !(window.__ed() && window.__ed().getCurrentPageShapes().length > 20); i++) await new Promise((r) => setTimeout(r, 100)); });
  await sleep(600);
  res.reload = await ev((ids) => { const ed = window.__ed(); return { name: document.querySelector("input[aria-label^='Board name']").value, inks: ids.map((id) => JSON.stringify(ed.getShape(id)?.meta?.ink ?? null)), dom: ids.map((id) => { const p = document.querySelector(`.tl-shape[data-shape-id='${id}'] path`); return p && (p.getAttribute("stroke") || p.getAttribute("fill")); }), grid: ed.getInstanceState().isGridMode, prefs: JSON.parse(localStorage.getItem("docs-workbench.board.ui.v1")) }; }, res.ink.map((s) => s.id));
  const disk = await getBoard(res.saved.name);
  res.reload.onDisk = Object.values(disk.snapshot.document.store).filter((r) => r.typeName === "shape" && r.meta?.ink).map((r) => r.meta.ink);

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

  // G. Render scope: drag a shape and pan (wheel) with paper + overlays on.
  await ev(() => { window.__rs.reset(); window.__rsOn = true; });
  const s0 = at(0.62, 0.62);
  await tool("select");
  await mouse("mousePressed", s0.x + 50, s0.y + 30); for (let i = 1; i <= 30; i++) { await mouse("mouseMoved", s0.x + 50 - i * 4, s0.y + 30 - i * 2); await sleep(16); } await mouse("mouseReleased", s0.x - 70, s0.y - 30);
  for (let i = 0; i < 30; i++) { await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: m0.x, y: m0.y, deltaX: 12, deltaY: 8 }); await sleep(16); }
  await sleep(300);
  res.renderScope = await ev(() => { window.__rsOn = false; const c = window.__rs.read(); return { BoardRoute: c.BoardRoute || 0, BoardSourcesRail: c.BoardSourcesRail || 0, BoardCanvas: c.BoardCanvas || 0, BoardPaper: c.BoardPaper || 0, BoardOverlays: c.BoardOverlays || 0, BoardRulers: c.BoardRulers || 0, BoardCardActions: c.BoardCardActions || 0 }; });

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
})().catch(async (e) => { console.error(e); await onFail(); process.exit(1); });
