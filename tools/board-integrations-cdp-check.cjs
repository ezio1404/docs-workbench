#!/usr/bin/env node
// Board Phase 4 ("citation cards + integrations") end-to-end check (CDP, Chrome
// on :9222, dev :5173, API :8787). The five flows, both directions, through the
// real UI:
//   1. Reader selection -> "Board" passage card; card -> "Open in Reader" at its heading
//   2. Search result -> "Add to board"; card -> "Search doc" (document scope)
//   3. Ask sources -> "Add all N to board" (question note + bound arrows); cards -> "Ask (n)" grounding
//   4. Cards -> "Compare (2)" basket; Compare -> "Send to board" (frame + cards + notes card)
//   5. Rail -> "Notebook" (the board's documents as a notebook)
// Screenshots per step. Throwaway boards and the notebook are deleted afterwards.
// Usage: node tools/board-integrations-cdp-check.cjs <out-dir> [base-url]
const fs = require("node:fs");
const path = require("node:path");
// A failed run still deletes the throwaway boards and notebook it created.
let onFail = async () => {};
const OUT = path.resolve(process.argv[2]);
const BASE = process.argv[3] || "http://127.0.0.1:5173";
const API = "http://127.0.0.1:8787";
const VAULT = path.resolve(__dirname, "../ai_docs");
const DOC = "_ONGOING/board-v2/README.md";
const NOTEBOOK = "agent-p4-notebook";
const PAGE_HELPERS = `
window.__fiberUp = (el, pick) => { if (!el) return null; const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); for (let f = el[k]; f; f = f.return) { const v = pick(f.memoizedProps); if (v) return v; } return null; };
window.__ed = () => window.__fiberUp(document.querySelector('.tl-canvas'), (p) => (p?.value?.store && typeof p.value.getCamera === 'function' ? p.value : null));
window.__cards = () => window.__ed().getCurrentPageShapes().filter((s) => s.type === 'docCard').map((s) => ({ id: s.id, parent: s.parentId, ...(s.meta.citation || { path: s.meta.path }) }));
window.__setInput = (el, value) => { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); };
window.__click = (scope, text) => { const b = [...document.querySelectorAll(scope + ' button')].find((x) => (x.getAttribute('aria-label') || x.textContent).trim().startsWith(text)); if (!b) throw new Error('no button ' + text); if (b.disabled) throw new Error('disabled ' + text); b.click(); };`;

(async () => {
  const vaultId = (await (await fetch(`${API}/api/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: VAULT, prefer_ai_docs: true }) })).json()).vault_id;
  const q = `vault_id=${encodeURIComponent(vaultId)}`;
  const listBoards = async () => (await (await fetch(`${API}/api/boards?${q}`)).json()).boards.map((b) => b.name);
  const listNotebooks = async () => (await (await fetch(`${API}/api/notebooks?${q}`)).json()).notebooks;
  const boardsBefore = await listBoards();
  const cleanup = async () => {
    for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`, { method: "DELETE" });
    for (const nb of await listNotebooks()) if (nb.name === NOTEBOOK) await fetch(`${API}/api/notebooks/${nb.id}?${q}`, { method: "DELETE" });
  };
  onFail = cleanup;

  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (fn, arg) => { const r = await send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result?.result?.value; };
  const waitFor = (fn, arg, what = String(fn).slice(0, 80)) => ev(async ([src, arg, what]) => { const f = eval(src); for (let i = 0; i < 150; i++) { try { const v = await f(arg); if (v) return v; } catch {} await new Promise((r) => setTimeout(r, 100)); } throw new Error(`waitFor timed out: ${what}`); }, [String(fn), arg, what]);
  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };
  const click = (scope, text) => ev(([s, t]) => window.__click(s, t), [scope, text]);
  const onBoard = async () => { await waitFor(() => location.pathname === "/board" && window.__ed()); await waitFor(() => !/Opening/.test(document.querySelector("[data-board-toolbar]").textContent), null, "board loaded"); await sleep(600); };
  const select = (ids) => ev((ids) => { window.__ed().select(...ids); }, ids);
  const goto = async (url) => { await send("Page.navigate", { url: `${BASE}${url}` }); await sleep(1500); };

  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_HELPERS });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `if (!localStorage.getItem("docs-workbench.last-workspace.v1")) localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(JSON.stringify({ path: VAULT, preferAiDocs: true }))});` });
  await goto("/reader");
  await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)));
  const res = { base: BASE };

  // 1. Reader -> Board: select a paragraph under an h2, right-click, "Board".
  await ev((doc) => sessionStorage.setItem("docs-workbench.pending-open.v1", JSON.stringify({ path: doc, headingSlug: null })), DOC);
  await goto("/reader");
  // The selection menu belongs to the rendered (Preview) surface; the mode is
  // remembered per document, so note it and put it back after step 1.
  await waitFor(() => document.querySelector("[aria-label='Document mode'] [aria-pressed='true']"), null, "reader doc");
  const modeBefore = await ev(() => document.querySelector("[aria-label='Document mode'] [aria-pressed='true']").textContent.trim());
  await ev(() => [...document.querySelectorAll("[aria-label='Document mode'] button")].find((b) => b.textContent.trim() === "Preview").click());
  await waitFor(() => document.querySelector("[data-reader-content] h2"), null, "reader preview");
  await sleep(800);
  const sel = await ev(() => {
    const p = [...document.querySelectorAll("[data-reader-content] h2 ~ p")].find((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length >= 20));
    p.scrollIntoView({ block: "center" });
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let node; while ((node = walker.nextNode()) && node.textContent.trim().length < 20);
    const range = document.createRange(); range.setStart(node, 0); range.setEnd(node, Math.min(60, node.textContent.length));
    const s = getSelection(); s.removeAllRanges(); s.addRange(range);
    const r = range.getBoundingClientRect();
    return { x: Math.round(r.left + 10), y: Math.round(r.top + r.height / 2), text: s.toString() };
  });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: sel.x, y: sel.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: sel.x, y: sel.y, button: "right", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: sel.x, y: sel.y, button: "right", clickCount: 1 });
  await waitFor(() => document.querySelector("[aria-label='Send selected text to Board']"), null, "selection menu");
  await shot("1a-reader-selection-menu");
  await ev(() => document.querySelector("[aria-label='Send selected text to Board']").click());
  await onBoard();
  const readerCard = (await ev(() => window.__cards())).find((c) => c.origin === "reader");
  res.readerToBoard = { selected: sel.text.trim().slice(0, 60), card: readerCard && { kind: readerCard.kind, path: readerCard.path, heading: readerCard.heading, quote: readerCard.quote?.slice(0, 60) } };
  await shot("1b-board-reader-card");
  // Double-click the card (the header's "Open" shares the same open path).
  const cardAt = await ev((cid) => { const ed = window.__ed(); const b = ed.getShapePageBounds(cid); return ed.pageToViewport({ x: b.midX, y: b.midY }); }, readerCard.id);
  const canvasAt = await ev(() => { const r = document.querySelector(".tl-canvas").getBoundingClientRect(); return { x: r.left, y: r.top }; });
  const [dx, dy] = [Math.round(canvasAt.x + cardAt.x), Math.round(canvasAt.y + cardAt.y)];
  for (const clickCount of [1, 2]) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: dx, y: dy, button: "left", buttons: 1, clickCount });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: dx, y: dy, button: "left", buttons: 0, clickCount });
  }
  await waitFor(() => location.pathname === "/reader" && document.querySelector("[data-reader-content] h2"), null, "reader reopened");
  await sleep(1500);
  res.boardToReader = await ev((heading) => {
    const h = [...document.querySelectorAll("[data-reader-content] h1, [data-reader-content] h2, [data-reader-content] h3")].find((x) => x.textContent.trim() === heading);
    const scroller = h?.closest("[class*='overflow-y-auto'], [class*='overflow-auto']") || document.scrollingElement;
    return { url: location.pathname + location.search, headingFound: Boolean(h), headingTopPx: h ? Math.round(h.getBoundingClientRect().top - scroller.getBoundingClientRect().top) : null };
  }, readerCard.heading);
  await shot("1c-reader-at-heading");
  res.modeRestored = modeBefore;
  await ev((m) => [...document.querySelectorAll("[aria-label='Document mode'] button")].find((b) => b.textContent.trim() === m).click(), modeBefore);

  // 2. Search -> Board, Board -> Search (document scope).
  await goto("/search");
  await ev(() => { const i = document.querySelector("input[placeholder='Search loaded docs']"); window.__setInput(i, "tldraw"); });
  await sleep(200);
  await ev(() => { // the Search button next to the box (the top-nav tab is also "Search")
    const box = document.querySelector("input[placeholder='Search loaded docs']").getBoundingClientRect();
    const near = (b) => Math.abs(b.getBoundingClientRect().top - box.top) + Math.abs(b.getBoundingClientRect().left - box.right);
    [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Search").sort((a, b) => near(a) - near(b))[0].click(); });
  await waitFor(() => document.querySelector("[aria-label='Add to board']"), null, "search results");
  await shot("2a-search-results");
  await ev(() => document.querySelector("[aria-label='Add to board']").click());
  await onBoard();
  const searchCard = (await ev(() => window.__cards())).find((c) => c.origin === "search");
  res.searchToBoard = searchCard && { kind: searchCard.kind, path: searchCard.path, heading: searchCard.heading, line: searchCard.line, quote: searchCard.quote?.slice(0, 60) };
  await shot("2b-board-search-card");
  await select([searchCard.id]);
  await sleep(200);
  await click("[data-board-toolbar]", "Search");
  await waitFor(() => location.pathname === "/search", null, "search route");
  await sleep(800);
  res.boardToSearch = await ev(() => [...document.querySelectorAll("[aria-label='Search scope'] button")].map((b) => ({ title: b.title, active: /bg-primary/.test(b.className) })).find((b) => b.active));
  await shot("2c-search-document-scope");

  // 3. Ask -> Board (question note + arrows), Board -> Ask (grounding).
  await goto("/ask");
  await waitFor(() => document.querySelector("input[placeholder^='Search']"), null, "ask sources");
  await ev(() => { const i = document.querySelector("input[placeholder^='Search']"); window.__setInput(i, "board history"); i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  await waitFor(() => [...document.querySelectorAll("button")].some((b) => b.textContent.startsWith("Add all")), null, "ask citations");
  const askCount = await ev(() => Number([...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("Add all")).textContent.match(/\d+/)[0]));
  await shot("3a-ask-sources");
  await ev(() => [...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("Add all")).click());
  await onBoard();
  res.askToBoard = await ev(() => {
    const ed = window.__ed();
    const askCards = window.__cards().filter((c) => c.origin === "ask");
    const notes = ed.getCurrentPageShapes().filter((s) => s.type === "note");
    const arrows = ed.getCurrentPageShapes().filter((s) => s.type === "arrow");
    const bindings = arrows.flatMap((a) => ed.getBindingsFromShape(a.id, "arrow"));
    const noteText = notes[0] ? ed.getShapeUtil(notes[0]).getText(notes[0]) : null;
    return { cards: askCards.length, notes: notes.length, noteText, arrows: arrows.length, bindings: bindings.length, toNote: bindings.filter((b) => b.toId === notes[0]?.id).length, toCards: bindings.filter((b) => askCards.some((c) => c.id === b.toId)).length };
  });
  res.askToBoard.expected = askCount;
  await shot("3b-board-ask-note-arrows");
  const askIds = await ev(() => window.__cards().filter((c) => c.origin === "ask").slice(0, 3).map((c) => c.id));
  await select(askIds);
  await sleep(200);
  await click("[data-board-toolbar]", "Ask");
  await waitFor(() => location.pathname === "/ask" && document.querySelector("textarea"), null, "ask route");
  await sleep(1500);
  res.boardToAsk = await ev(() => ({ prompt: document.querySelector("textarea").value.slice(0, 80), grounding: [...document.querySelectorAll("span")].map((s) => s.textContent).find((x) => x.startsWith("The answer will cite")) || null }));
  await shot("3c-ask-grounded");

  // 4. Board -> Compare (two documents), Compare -> Board (frame).
  await goto("/board");
  await onBoard();
  const twoDocs = await ev(() => { const seen = new Map(); for (const c of window.__cards()) if (!seen.has(c.path)) seen.set(c.path, c.id); return [...seen.values()].slice(0, 2); });
  await select(twoDocs);
  await sleep(200);
  await click("[data-board-toolbar]", "Compare");
  await waitFor(() => location.pathname === "/compare", null, "compare route");
  await sleep(1500);
  res.boardToCompare = await ev(() => [...document.querySelectorAll("div")].map((d) => d.textContent).find((x) => /^Basket · \d+ of/.test(x)) || null);
  await shot("4a-compare-basket");
  await click("main", "Send to board").catch(() => click("body", "Send to board"));
  await onBoard();
  res.compareToBoard = await ev(() => {
    const ed = window.__ed();
    const frame = ed.getCurrentPageShapes().filter((s) => s.type === "frame").at(-1);
    const children = frame ? ed.getSortedChildIdsForParent(frame.id).map((cid) => ed.getShape(cid).type) : [];
    return { frame: frame?.props.name, children };
  });
  await shot("4b-board-compare-frame");

  // 5. Rail -> Notebook.
  await click("[data-board-rail]", "Notebook");
  await waitFor(() => document.querySelector("input[aria-label='Notebook name']"), null, "notebook name");
  await ev((name) => { const i = document.querySelector("input[aria-label='Notebook name']"); window.__setInput(i, name); }, NOTEBOOK);
  await sleep(100);
  await click("[data-board-rail] form", "Save");
  await sleep(1200);
  const boardPaths = await ev(() => [...new Set(window.__cards().map((c) => c.path))].sort());
  const nb = (await listNotebooks()).find((x) => x.name === NOTEBOOK);
  res.notebook = { saved: Boolean(nb), paths: nb?.paths.length, matchesBoard: JSON.stringify([...(nb?.paths || [])].sort()) === JSON.stringify(boardPaths), flash: await ev(() => document.querySelector("[data-board-toolbar]").textContent.match(/Saved notebook[^)]*\)/)?.[0] || null) };
  await shot("5-notebook-saved");

  await sleep(2000); // past the autosave debounce
  await cleanup();
  await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)));
  res.boardsAfter = await listBoards();
  res.boardsBefore = boardsBefore;
  res.notebookLeft = (await listNotebooks()).some((x) => x.name === NOTEBOOK);
  res.pageErrors = errors;
  console.log(JSON.stringify(res, null, 1));
  ws.close();
// Wait past the board's 1 s autosave first, or a save still pending writes a
// board back after it was deleted.
})().catch(async (e) => { console.error(e); await new Promise((r) => setTimeout(r, 2500)); await onFail(); process.exit(1); });
