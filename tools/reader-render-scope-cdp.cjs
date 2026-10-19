#!/usr/bin/env node
// Reader render-scope probe (CDP, dev build). Per warm same-source tree click:
//   - React commits, and which components rendered (DevTools-hook fiber walk:
//     a fiber rendered if it is new or has the PerformedWork flag; subtrees whose
//     child pointer is unchanged are skipped as untouched)
//   - per commit: the shallowest rendered components (what triggered it) and
//     which watched reader components it reached
//   - DOM nodes added/removed and attribute/text changes, by page region
// Usage: start the dev app (:5173) and a Chrome with --remote-debugging-port=9222, then:
//   node tools/reader-render-scope-cdp.cjs [source|preview] [clicks=4]
//   OUT=/path/result.json to keep the per-click commit log.
const path = require("node:path");
const [mode = "source", N = "4"] = process.argv.slice(2);
const root = path.resolve(__dirname, "../ai_docs");
const HOOK = `(() => {
  const counts = new Map(); let commits = 0;
  const name = (f) => { const t = f.type; if (!t) return null; const inner = t.type || t.render || t; return inner.displayName || inner.name || null; };
  const isComp = (f) => [0, 1, 11, 14, 15].includes(f.tag);
  let roots = null; const log = []; let seen = null;
  function walk(next, under) {
    const prev = next.alternate;
    let r = under;
    if (isComp(next) && (!prev || (next.flags & 1))) { const n = name(next); if (n) { counts.set(n, (counts.get(n) || 0) + 1); if (seen) seen.add(n); if (!under && roots) { roots.push(n); r = true; } } }
    if (prev && next.child === prev.child) return; // subtree untouched this commit
    for (let c = next.child; c; c = c.sibling) walk(c, r);
  }
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject() { return 1; }, checkDCE() {},
    onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id, root) { commits++; if (window.__rsOn) { roots = []; seen = new Set(); walk(root.current, false); const watch = ['AppShell2','ReaderRoute','ReaderPage','ReaderSidePanel','EditableDocumentBody','ReaderStatusBar','AppShellRightAside','Outline']; log.push(Math.round(performance.now()) + ' ' + roots.slice(0, 4).join(', ') + '  => ' + watch.filter((w) => seen.has(w)).join(' ')); roots = null; seen = null; } } };
  window.__rs = { reset() { counts.clear(); commits = 0; log.length = 0; }, read() { return { commits, counts: [...counts], log: [...log] }; } };
})();`;
(async () => {
  const t = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (fn, arg) => { const r = await send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg)})`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result?.result?.value; };
  await send("Page.enable");
  const ids = [];
  ids.push((await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK })).result.identifier);
  ids.push((await send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(JSON.stringify({ path: root, preferAiDocs: true }))});localStorage.setItem("docs-workbench.default-doc-mode.v1", ${JSON.stringify(mode)});}catch{}` })).result.identifier);
  await send("Page.navigate", { url: "http://127.0.0.1:5173/reader" });
  await new Promise((r) => setTimeout(r, 3000));
  const res = await ev(async ({ N }) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 80 && document.querySelectorAll("[data-tree-document-path]").length < 8; i++) await sleep(250);
    const all = [...document.querySelectorAll("[data-tree-document-path]")].map((r) => r.dataset.treeDocumentPath);
    const by = {}; for (const p of all) (by[p.split("/")[0]] ??= []).push(p);
    const paths = Object.values(by).sort((a, b) => b.length - a.length)[0].slice(0, N);
    for (const p of paths) { document.querySelector(`[data-tree-document-path="${CSS.escape(p)}"]`).click(); await sleep(900); } // warm pass
    const region = (n) => { const el = n.nodeType === 1 ? n : n.parentElement; if (!el) return "?";
      if (el.closest(".app-chrome-sidebar")) return "left sidebar (tree)"; if (el.closest("header")) return "top header";
      if (el.closest('[aria-label="Open documents"]')) return "tab strip"; if (el.closest(".reader-content-stability")) return "reader body";
      if (el.closest("aside")) return "right panel"; if (el.closest("main")) return "main (other)"; return "other"; };
    const perClick = [];
    for (const p of [...paths].reverse()) {
      const dom = {}; const mo = new MutationObserver((ms) => ms.forEach((m) => { const r = region(m.target); dom[r] ??= { added: 0, removed: 0, attrs: 0, text: 0 };
        if (m.type === "childList") { dom[r].added += m.addedNodes.length; dom[r].removed += m.removedNodes.length; } else if (m.type === "attributes") dom[r].attrs++; else dom[r].text++; }));
      mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      window.__rs.reset(); window.__rsOn = true;
      document.querySelector(`[data-tree-document-path="${CSS.escape(p)}"]`).click();
      await sleep(1500);
      window.__rsOn = false; mo.disconnect();
      perClick.push({ p, ...window.__rs.read(), dom });
    }
    return perClick;
  }, { N: Number(N) });
  for (const i of ids) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: i });
  // aggregate
  const total = new Map(); let commits = 0; const dom = {};
  for (const c of res) { commits += c.commits; for (const [k, v] of c.counts) total.set(k, (total.get(k) || 0) + v);
    for (const [r, d] of Object.entries(c.dom)) { dom[r] ??= { added: 0, removed: 0, attrs: 0, text: 0 }; for (const k in d) dom[r][k] += d[k]; } }
  const n = res.length; const comps = [...total].sort((a, b) => b[1] - a[1]);
  console.log(`mode=${mode} clicks=${n} commits/click=${(commits / n).toFixed(1)} distinct components rendered=${comps.length} renders/click=${(comps.reduce((s, [, v]) => s + v, 0) / n).toFixed(0)}`);
  console.log("\nDOM changes per click by region (nodes added / removed / attr changes / text changes):");
  for (const [r, d] of Object.entries(dom)) console.log(`  ${r.padEnd(22)} +${(d.added / n).toFixed(0)} -${(d.removed / n).toFixed(0)} attrs ${(d.attrs / n).toFixed(0)} text ${(d.text / n).toFixed(0)}`);
  console.log("\nTop components, renders per click:");
  for (const [k, v] of comps.slice(0, 60)) console.log(`  ${(v / n).toFixed(1).padStart(6)}  ${k}`);
  const last = res[res.length - 1];
  if (last?.log?.length) {
    const t0 = Number(last.log[0].split(" ")[0]);
    console.log(`\nCommits for the last click (${last.p}): trigger => watched components reached`);
    for (const line of last.log) { const [t, ...rest] = line.split(" "); console.log(`  +${String(Number(t) - t0).padStart(4)}ms  ${rest.join(" ")}`); }
  }
  if (process.env.OUT) require("node:fs").writeFileSync(process.env.OUT, JSON.stringify(res, null, 1));
  ws.close();
})();
