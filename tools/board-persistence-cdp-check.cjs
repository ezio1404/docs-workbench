#!/usr/bin/env node
// Board persistence + history regression check (CDP, dev build :5173, API :8787,
// Chrome on :9222). Exercises autosave, naming a draft (moves it), Reader round
// trip reopen, cross-tab conflict + "Keep mine", named version + restore, and
// asserts 0 requests to cdn.tldraw.com. Creates only throwaway boards and deletes
// every board it created. Usage: node tools/board-persistence-cdp-check.cjs <screenshot-dir>
const fs = require("node:fs");
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
// A failed run still deletes the throwaway boards it created.
let onFail = async () => {};
const API = "http://127.0.0.1:8787";
(async () => {
  const vaultId = (await (await fetch(`${API}/api/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: require("node:path").resolve(__dirname, "../ai_docs"), prefer_ai_docs: true }) })).json()).vault_id;
  const api = (path, init) => fetch(`${API}${path}${path.includes("?") ? "&" : "?"}vault_id=${encodeURIComponent(vaultId)}`, init).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  const boardsBefore = (await api("/api/boards")).body.boards.map((b) => b.name);
  onFail = async () => { for (const b of (await api("/api/boards")).body.boards.map((x) => x.name)) if (!boardsBefore.includes(b)) await api(`/api/boards/${encodeURIComponent(b)}`, { method: "DELETE" }); };
  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const cdnRequests = []; let dialogs = 0;
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    if (d.method === "Network.requestWillBeSent" && /cdn\.tldraw\.com/.test(d.params.request.url)) cdnRequests.push(d.params.request.url);
    if (d.method === "Page.javascriptDialogOpening") { dialogs++; send("Page.handleJavaScriptDialog", { accept: true }); }
    // step 6 holds the board GET for 2.5 s (a slow vault); everything else passes straight through
    if (d.method === "Fetch.requestPaused") { const slow = d.params.request.method === "GET" && /\/api\/boards\/agent-p1-test\?/.test(d.params.request.url); setTimeout(() => send("Fetch.continueRequest", { requestId: d.params.requestId }), slow ? 2500 : 0); } };
  const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result?.result?.value; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const key = async (k) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, text: k.length === 1 ? k : undefined }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k }); };
  const chip = () => ev(`[...document.querySelectorAll("[data-board-toolbar] button")].find((b) => /New board|Opening|Unsaved|Saving|Saved|Changed in another|Save failed/.test(b.textContent))?.textContent`);
  const shapes = () => ev(`document.querySelectorAll(".tl-shape").length`);
  const drawRect = async (dx = 0) => { const a = await ev(`(() => { const r = document.querySelector(".tl-container").getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.45), y: Math.round(r.top + r.height * 0.5) }; })()`); await key("r"); await mouse("mousePressed", a.x + dx, a.y); for (let i = 1; i <= 8; i++) await mouse("mouseMoved", a.x + dx + i * 10, a.y + i * 7); await mouse("mouseReleased", a.x + dx + 80, a.y + 56); await key("Escape"); await key("v"); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(150); } return null; };
  const gotoBoard = async () => { await ev(`[...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Board").click()`); await waitFor(() => ev(`!!document.querySelector(".tl-container")`)); await sleep(1500); };
  const res = {};
  await send("Page.enable"); await send("Network.enable");
  // start clean: no remembered board for this vault
  await send("Page.navigate", { url: "http://127.0.0.1:5173/reader" });
  await ev(`(async () => { for (let i = 0; i < 80 && document.querySelectorAll("[data-tree-document-path]").length < 3; i++) await new Promise((r) => setTimeout(r, 250)); Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)); })()`);
  cdnRequests.length = 0;
  await gotoBoard();
  res.initial = { chip: await chip(), name: await ev(`document.querySelector("input[aria-label^='Board name']").value`) };
  // 1. autosave
  await drawRect();
  res.afterDraw = await chip();
  res.autosaved = await waitFor(async () => /Saved/.test(await chip()) && (await chip()));
  const draftName = res.initial.name;
  res.draftOnDisk = (await api("/api/boards")).body.boards.some((b) => b.name === draftName);
  // 2. name the draft -> moved
  await ev(`(() => { const i = document.querySelector("input[aria-label^='Board name']"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; i.focus(); set.call(i, "agent-p1-test"); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await key("Enter"); await sleep(1500);
  const names = (await api("/api/boards")).body.boards.map((b) => b.name);
  res.rename = { hasNew: names.includes("agent-p1-test"), draftGone: !names.includes(draftName), chip: await chip() };
  // 3. reader round trip reopens the board
  await drawRect(160); await waitFor(async () => /Saved/.test(await chip()));
  const shapesBefore = await shapes();
  await ev(`[...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Reader").click()`); await sleep(2500);
  await gotoBoard();
  res.roundTrip = { shapesBefore, shapesAfter: await shapes(), name: await ev(`document.querySelector("input[aria-label^='Board name']").value`), chip: await chip() };
  await shot("01-reopened");
  // 4. conflict: another "tab" saves via the API, then we edit
  const server = (await api("/api/boards/agent-p1-test")).body;
  await api("/api/boards/agent-p1-test", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ snapshot: server.snapshot }) });
  await drawRect(-200);
  res.conflict = await waitFor(async () => (await ev(`document.querySelector("[role=alert]")?.textContent || ""`)).includes("another tab") && (await chip()));
  await shot("02-conflict");
  await ev(`[...document.querySelectorAll("[role=alert] button")].find((b) => b.textContent === "Keep mine").click()`);
  res.keepMine = await waitFor(async () => /Saved/.test(await chip()) && !(await ev(`!!document.querySelector("[role=alert]")`)) && (await chip()));
  const shapesMine = await shapes();
  // 5. history: name a version, change, restore it
  await ev(`[...document.querySelectorAll("[data-board-toolbar] button")].find((b) => b.textContent.includes("History")).click()`); await sleep(500);
  await ev(`(() => { const i = document.querySelector("input[aria-label='Version name']"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "milestone"); i.dispatchEvent(new Event("input", { bubbles: true })); i.form.requestSubmit(); })()`);
  await sleep(1500);
  res.versionsAfterNamed = await ev(`[...document.querySelectorAll("[role=dialog] li")].map((li) => li.textContent.replace(/Restore$/, "").trim()).slice(0, 4)`);
  await shot("03-history");
  await key("Escape");
  await drawRect(300); await waitFor(async () => /Saved/.test(await chip()));
  const shapesChanged = await shapes();
  await ev(`[...document.querySelectorAll("[data-board-toolbar] button")].find((b) => b.textContent.includes("History")).click()`); await sleep(800);
  await ev(`[...document.querySelectorAll("[role=dialog] li")].find((li) => li.textContent.includes("milestone")).querySelector("button").click()`);
  await sleep(2500);
  res.restore = { shapesMine, shapesChanged, shapesAfterRestore: await shapes(), dialogs, versions: await ev(`[...document.querySelectorAll("[role=dialog] li")].map((li) => li.textContent.replace(/Restore$/, "").trim()).slice(0, 4)`) };
  await key("Escape");
  // 6. slow reopen: the canvas is read-only ("Opening…") until the board arrives,
  // so a stroke drawn meanwhile can't be silently replaced by the load (it used
  // to be, and the late load also cleared a conflict raised in between).
  const shapesSaved = await shapes();
  await ev(`[...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Reader").click()`); await sleep(2500);
  await send("Fetch.enable", { patterns: [{ urlPattern: "*api/boards/agent-p1-test*", requestStage: "Request" }] });
  await ev(`[...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Board").click()`); await waitFor(() => ev(`!!document.querySelector(".tl-container")`)); await sleep(300);
  const during = await chip();
  await drawRect(-300);
  const shapesDuring = await shapes();
  res.slowReopen = { during, shapesDuring, after: await waitFor(async () => /Saved/.test(await chip()) && (await chip())), shapesSaved, shapesAfter: await shapes(), editable: await ev(`!document.querySelector(".tl-container").closest("[data-readonly]")`) };
  await send("Fetch.disable");
  // 7. offline assets
  res.cdnRequests = cdnRequests.length;
  // cleanup: test boards + remembered board
  for (const b of (await api("/api/boards")).body.boards.map((x) => x.name)) if (!boardsBefore.includes(b)) await api(`/api/boards/${encodeURIComponent(b)}`, { method: "DELETE" });
  await ev(`Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k))`);
  res.boardsAfter = (await api("/api/boards")).body.boards.map((b) => b.name);
  console.log(JSON.stringify(res, null, 1));
  ws.close();
// Wait past the board's 1 s autosave first, or a save still pending writes a
// board back after it was deleted.
})().catch(async (e) => { console.error(e); await new Promise((r) => setTimeout(r, 2500)); await onFail(); process.exit(1); });
