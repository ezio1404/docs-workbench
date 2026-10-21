#!/usr/bin/env node
// Board Phase 3 ("pages + PDF export") regression check (CDP, Chrome on :9222).
// Through the real UI: three A4 pages added from the Pages menu export as a
// 3-page vector PDF (server-side Chromium) at A4; one SVG per page; a
// frameless 3 m x 3 m board tiles at 100% into numbered A4 sheets, warns above
// 50 sheets, and "fit to one page" refuses as unreadable. PDFs are saved next
// to the screenshots and checked with pypdfium2 (page sizes, text, page
// numbers) from the API venv. Throwaway boards only, deleted afterwards.
// Usage: node tools/board-export-cdp-check.cjs <out-dir> [base-url]
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
// A failed run still deletes the throwaway boards it created.
let onFail = async () => {};
const OUT = path.resolve(process.argv[2]);
const BASE = process.argv[3] || "http://127.0.0.1:5173";
const API = "http://127.0.0.1:8787";
const VAULT = path.resolve(__dirname, "../ai_docs");
const PY = path.resolve(__dirname, "../apps/api/.venv/bin/python");
const PAGE_HELPERS = `
window.__fiberUp = (el, pick) => { if (!el) return null; const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); for (let f = el[k]; f; f = f.return) { const v = pick(f.memoizedProps); if (v) return v; } return null; };
window.__ed = () => window.__fiberUp(document.querySelector('.tl-canvas'), (p) => (p?.value?.store && typeof p.value.getCamera === 'function' ? p.value : null));
// Capture downloads and the PDF request instead of saving / printing.
window.__blobs = []; const createUrl = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blobs.push(b); return createUrl(b); };
const anchorClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (!this.download) return anchorClick.call(this); window.__downloads = [...(window.__downloads || []), this.download]; };
window.__pdfHtml = []; const realFetch = window.fetch; window.fetch = (url, init) => { if (String(url).includes('/api/export/pdf')) window.__pdfHtml.push(JSON.parse(init.body).html); return realFetch(url, init); };
window.__blobB64 = async (i) => { const buf = new Uint8Array(await window.__blobs[i].arrayBuffer()); let s = ''; for (let j = 0; j < buf.length; j += 0x8000) s += String.fromCharCode(...buf.subarray(j, j + 0x8000)); return btoa(s); };`;

(async () => {
  const vaultId = (await (await fetch(`${API}/api/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: VAULT, prefer_ai_docs: true }) })).json()).vault_id;
  const q = `vault_id=${encodeURIComponent(vaultId)}`;
  const listBoards = async () => (await (await fetch(`${API}/api/boards?${q}`)).json()).boards.map((b) => b.name);
  const boardsBefore = await listBoards();
  onFail = async () => { for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`, { method: "DELETE" }); };

  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (fn, arg) => { const r = await Promise.race([send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true }), sleep(120000).then(() => { throw new Error(`evaluate timed out: ${String(fn).slice(0, 80)}`); })]); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result?.result?.value; };
  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };
  const clickText = (scope, text) => ev(([scope, text]) => { const b = [...document.querySelectorAll(`${scope} button`)].find((x) => x.textContent.trim().startsWith(text)); if (!b) throw new Error(`no button ${text}`); b.click(); }, [scope, text]);
  const waitFor = (fn, arg) => ev(async ([src, arg]) => { const f = eval(src); for (let i = 0; i < 600; i++) { const v = await f(arg); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`waitFor timed out: ${src.slice(0, 80)}`); }, [String(fn), arg]);
  // Download PDF in the open dialog -> the saved PDF, inspected with pypdfium2.
  const exportPdf = async (name) => {
    const n = await ev(() => window.__blobs.length);
    await clickText("[role='dialog']", "Download PDF");
    await waitFor((n) => window.__blobs.length > n && window.__blobs.at(-1).type === "application/pdf", n);
    const file = `${OUT}/${name}.pdf`;
    fs.writeFileSync(file, Buffer.from(await ev(() => window.__blobB64(window.__blobs.length - 1)), "base64"));
    const html = await ev(() => window.__pdfHtml.at(-1));
    const info = JSON.parse(execFileSync(PY, ["-I", "-c", `
import json, sys, pypdfium2 as pdfium
doc = pdfium.PdfDocument(sys.argv[1]); out = []
for i, page in enumerate(doc):
    if i < 3: page.render(scale=1).to_pil().save(sys.argv[2] + f"-p{i + 1}.png")
    out.append({"pt": [round(page.get_width()), round(page.get_height())], "text": page.get_textpage().get_text_range().strip()[:200]})
print(json.dumps(out))`, file, `${OUT}/${name}`]).toString());
    return { bytes: fs.statSync(file).size, htmlBytes: html.length, fontFaceBlocks: (html.match(/@font-face/g) || []).length, pages: info.length, sizes: [...new Set(info.map((p) => p.pt.join("x")))], first: info[0]?.text, last: info.at(-1)?.text };
  };

  await send("Page.enable"); await send("Runtime.enable");
  const scripts = [];
  for (const source of [PAGE_HELPERS, `if (!localStorage.getItem("docs-workbench.last-workspace.v1")) localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(JSON.stringify({ path: VAULT, preferAiDocs: true }))});`]) {
    scripts.push((await send("Page.addScriptToEvaluateOnNewDocument", { source })).result.identifier);
  }
  await send("Page.navigate", { url: `${BASE}/reader` });
  await ev(async () => { for (let i = 0; i < 80 && document.querySelectorAll("[data-tree-document-path]").length < 3; i++) await new Promise((r) => setTimeout(r, 250)); Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)); });
  await ev(() => [...document.querySelectorAll("[role=tab]")].find((b) => b.textContent.trim() === "Board").click());
  await waitFor(() => window.__ed());
  await sleep(1000);
  const res = { base: BASE };

  // A. Three A4 portrait pages through the Pages menu, some content in each.
  await clickText("[data-board-toolbar]", "Pages");
  await waitFor(() => document.querySelector("[aria-label='Board pages']"));
  for (let i = 0; i < 3; i++) { await clickText("[aria-label='Board pages']", "Add A4 portrait"); await sleep(300); }
  res.pagesMenu = await ev(() => [...document.querySelectorAll("[aria-label='Pages'] li")].map((li) => li.textContent));
  await shot("A-pages-menu");
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await ev(() => {
    const ed = window.__ed();
    const frames = ed.getCurrentPageShapes().filter((s) => s.type === "frame");
    frames.forEach((frame, i) => ed.createShapes([
      { type: "text", parentId: frame.id, x: 60, y: 60, props: { richText: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `Page ${i + 1} heading` }] }] } } },
      { type: "geo", parentId: frame.id, x: 60, y: 160, props: { w: 600, h: 300, color: ["red", "blue", "green"][i], fill: "semi" } },
    ]));
    ed.zoomToFit();
  });
  await sleep(500);
  await shot("A-three-a4-pages");

  // B. Export dialog (pages) -> PDF and per-page SVG.
  await clickText("[data-board-toolbar]", "Export");
  await waitFor(() => document.querySelectorAll("[aria-label='Pages to export'] img").length === 3);
  res.dialogPages = await ev(() => ({ selected: document.querySelector("[aria-label='Export'] [aria-checked='true']").textContent, status: document.querySelector("[role='dialog'] [role='status']").textContent }));
  await shot("B-export-dialog-pages");
  res.framePdf = await exportPdf("B-three-a4");
  await clickText("[data-board-toolbar]", "Export");
  await waitFor(() => document.querySelectorAll("[aria-label='Pages to export'] img").length === 3);
  const svgBefore = await ev(() => (window.__downloads || []).length);
  await clickText("[role='dialog']", "svg");
  await waitFor((n) => (window.__downloads || []).length >= n + 3, svgBefore);
  res.svgDownloads = await ev((n) => window.__downloads.slice(n), svgBefore);
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await sleep(300);

  // C. Frameless 3 m x 3 m board: tile at 100% on A4, warns > 50, fit refuses.
  await ev(() => {
    const ed = window.__ed();
    ed.deleteShapes([...ed.getCurrentPageShapeIds()]);
    const M3 = Math.round((3000 * 96) / 25.4); // 3 m in px
    const shapes = [{ type: "geo", x: 0, y: 0, props: { w: M3, h: M3, fill: "none" } }];
    for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) shapes.push({ type: "text", x: 200 + c * (M3 / 10), y: 200 + r * (M3 / 10), props: { richText: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `cell ${r + 1}-${c + 1}` }] }] } } });
    ed.createShapes(shapes);
    ed.zoomToFit();
  });
  await sleep(500);
  await clickText("[data-board-toolbar]", "Export");
  await waitFor(() => document.querySelector("[aria-label='Export'] [aria-checked='true']")?.textContent === "Whole board");
  await waitFor(() => document.querySelector("[role='dialog'] img[alt='Board preview']"));
  await sleep(300);
  res.tile = await ev(() => ({ status: document.querySelector("[role='dialog'] [role='status']").textContent, warning: [...document.querySelectorAll("[role='dialog'] [role='alert']")].map((a) => a.textContent) }));
  await shot("C-export-dialog-tile");
  res.tilePdf = await exportPdf("C-tiled-3m");
  await clickText("[data-board-toolbar]", "Export");
  await waitFor(() => document.querySelector("[role='dialog'] img[alt='Board preview']"));
  await clickText("[aria-label='Layout']", "Fit to one page");
  await sleep(200);
  res.fit = await ev(() => ({ status: document.querySelector("[role='dialog'] [role='status']").textContent, alert: [...document.querySelectorAll("[role='dialog'] [role='alert']")].map((a) => a.textContent), pdfDisabled: [...document.querySelectorAll("[role='dialog'] button")].find((b) => b.textContent.includes("Download PDF")).disabled }));
  await shot("C-export-dialog-fit-refused");
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

  // Cleanup: throwaway boards, scripts.
  await sleep(2500);
  for (const i of scripts) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: i });
  for (const name of await listBoards()) if (!boardsBefore.includes(name)) await fetch(`${API}/api/boards/${encodeURIComponent(name)}?${q}`, { method: "DELETE" });
  await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("docs-workbench.board.last.v1")).forEach((k) => localStorage.removeItem(k)));
  res.boardsAfter = await listBoards();
  res.boardsBefore = boardsBefore;
  res.pageErrors = errors;
  console.log(JSON.stringify(res, null, 1));
  ws.close();
// Wait past the board's 1 s autosave first, or a save still pending writes a
// board back after it was deleted.
})().catch(async (e) => { console.error(e); await new Promise((r) => setTimeout(r, 2500)); await onFail(); process.exit(1); });
