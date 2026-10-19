#!/usr/bin/env node
// Reader click-storm stress test (CDP). Fires bursts of tree clicks at several
// intervals and checks the things single-click timing can't see:
//   - hang:      longest main-thread frame gap during the burst + settle
//   - settle:    time from the LAST click until the last file is fully shown
//   - overwrite: a stale (earlier) response replacing the last file after it showed
//   - state:     exactly one active tree row, URL ?d= and breadcrumb == last click
//   - requests:  /api calls issued, cancelled, still pending after settle
// Usage: start the app (prod: ./docs-workbench-preview) and a Chrome with
// --remote-debugging-port, then:
//   node tools/reader-stress-click-cdp.cjs [--url http://127.0.0.1:4173]
//     [--cdp http://127.0.0.1:9222] [--vault <abs path>] [--clicks 20]
//     [--intervals 0,16,50,150] [--mode source|split|preview]
//     [--settle-budget-ms 1500] [--frame-budget-ms 250]
const path = require("node:path");

function arg(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 || index + 1 >= process.argv.length ? fallback : process.argv[index + 1];
}

const appUrl = arg("--url", "http://127.0.0.1:4173");
const cdpUrl = arg("--cdp", "http://127.0.0.1:9222");
const vault = arg("--vault", path.resolve(__dirname, "../ai_docs"));
const clicks = Number(arg("--clicks", "20"));
const intervals = arg("--intervals", "0,16,50,150").split(",").map(Number);
const mode = arg("--mode", "");
const settleBudgetMs = Number(arg("--settle-budget-ms", "1500"));
const frameBudgetMs = Number(arg("--frame-budget-ms", "250"));

function connect(url) {
  const socket = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const handlers = new Map();
  socket.addEventListener("message", (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message || JSON.stringify(data.error)));
      else resolve(data.result);
    } else if (data.method) {
      (handlers.get(data.method) || []).forEach((handler) => handler(data.params || {}));
    }
  });
  return {
    ready: new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    }),
    on: (method, handler) => handlers.set(method, [...(handlers.get(method) || []), handler]),
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        id += 1;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      }),
    close: () => socket.close(),
  };
}

async function evaluate(client, fn, arg) {
  const result = await client.send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `(${fn})(${JSON.stringify(arg ?? null)})`,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

// Runs inside the page: load the vault, return the visible tree paths.
async function prepare({ vault }) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFor = async (predicate, label, timeoutMs = 60000) => {
    const startedAt = performance.now();
    while (performance.now() - startedAt < timeoutMs) {
      const value = predicate();
      if (value) return value;
      await sleep(100);
    }
    throw new Error(`${label} timed out`);
  };
  // The vault is selected by the init script (saved-workspace restore), which
  // works in prod builds too; __APP_TEST_HOOKS__ only exist in dev.
  const rows = () => [...document.querySelectorAll("[data-tree-document-path]")];
  await waitFor(() => rows().length >= 2, `tree rows for ${vault}`);
  await sleep(1500); // let initial prefetch / sidecars settle
  return rows().map((row) => row.getAttribute("data-tree-document-path"));
}

// Runs inside the page: one burst of clicks, then settle + stability watch.
async function burst({ paths, interval, settleTimeoutMs }) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const basename = (p) => p.split("/").pop();
  const displayPath = () => document.querySelector("[data-reader-display-path]")?.getAttribute("data-reader-display-path") ?? null;
  const loading = () => Boolean(document.querySelector('[data-reader-loading="true"]'));
  const activeRows = () =>
    [...document.querySelectorAll('[data-tree-document-active="true"]')].map((row) => row.getAttribute("data-tree-document-path"));
  const urlDoc = () => new URL(location.href).searchParams.get("d");

  // Frame-gap monitor: any long task shows up as a gap between frames.
  let monitoring = true;
  let lastFrame = performance.now();
  let maxGap = 0;
  const transitions = [];
  let lastSeen = displayPath();
  // Teardown detector: the reader body element being replaced (unmount +
  // remount) instead of updated in place.
  const bodyNode = () => document.querySelector(".reader-content-stability")?.firstElementChild ?? null;
  let lastBody = bodyNode();
  let bodySwaps = 0;
  (async () => {
    while (monitoring) {
      await nextFrame();
      const now = performance.now();
      maxGap = Math.max(maxGap, now - lastFrame);
      lastFrame = now;
      const body = bodyNode();
      if (body !== lastBody) {
        bodySwaps += 1;
        lastBody = body;
      }
      const shown = loading() ? `(loading) ${displayPath()}` : displayPath();
      if (shown !== lastSeen) {
        transitions.push({ t: Math.round(now), shown });
        lastSeen = shown;
      }
    }
  })();
  const longTasks = [];
  const observer = new PerformanceObserver((list) => list.getEntries().forEach((entry) => longTasks.push(entry.duration)));
  try { observer.observe({ type: "longtask" }); } catch {}
  // Raw layout-shift sum: CLS ignores shifts right after input, but users still see them.
  let layoutShift = 0;
  const shiftObserver = new PerformanceObserver((list) => list.getEntries().forEach((entry) => { layoutShift += entry.value; }));
  try { shiftObserver.observe({ type: "layout-shift" }); } catch {}

  const burstStart = performance.now();
  let lastClickAt = burstStart;
  for (const [index, p] of paths.entries()) {
    const row = document.querySelector(`[data-tree-document-path="${CSS.escape(p)}"]`);
    if (!row) continue;
    row.scrollIntoView({ block: "nearest" });
    row.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1, pointerType: "mouse" }));
    row.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerType: "mouse" }));
    row.click();
    lastClickAt = performance.now();
    // interval 0 = adversarial: every click in the same task, no yielding.
    // No wait after the last click: settle is measured from it.
    if (interval > 0 && index < paths.length - 1) await sleep(interval);
  }
  const last = paths[paths.length - 1];
  const settled = () =>
    displayPath() === last &&
    !loading() &&
    document.querySelector("main h1")?.textContent?.trim() === basename(last) &&
    (document.querySelector("main")?.innerText.length ?? 0) > 200;

  let settleMs = null;
  while (performance.now() - lastClickAt < settleTimeoutMs) {
    await nextFrame();
    if (settled()) {
      settleMs = Math.round(performance.now() - lastClickAt);
      break;
    }
  }
  // Stability watch: nothing may replace the last file after it showed.
  const settledAtTransition = transitions.length;
  if (settleMs !== null) await sleep(1200);
  const overwrites = settleMs === null ? [] : transitions.slice(settledAtTransition).filter((t) => t.shown !== last);
  monitoring = false;
  observer.disconnect();
  shiftObserver.disconnect();
  await nextFrame();
  const finalActive = activeRows();
  return {
    bodySwaps,
    layoutShift: Math.round(layoutShift * 1000) / 1000,
    interval,
    clicks: paths.length,
    burstMs: Math.round(lastClickAt - burstStart),
    settleMs,
    hung: settleMs === null,
    maxFrameGapMs: Math.round(maxGap),
    longTasks: longTasks.length,
    longestTaskMs: Math.round(Math.max(0, ...longTasks)),
    distinctShown: new Set(transitions.map((t) => t.shown)).size,
    overwrites,
    finalShown: displayPath(),
    finalActiveRows: finalActive,
    urlDocMatches: urlDoc() === last,
    last,
  };
}

async function main() {
  const targets = await fetch(`${cdpUrl}/json/list`).then((response) => response.json());
  const target = targets.find((t) => t.type === "page");
  if (!target) throw new Error(`no page target at ${cdpUrl}`);
  const client = connect(target.webSocketDebuggerUrl);
  await client.ready;

  const exceptions = [];
  const consoleErrors = [];
  const requests = new Map(); // requestId -> {url, state}
  client.on("Runtime.exceptionThrown", (p) => exceptions.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  client.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
  });
  client.on("Network.requestWillBeSent", (p) => {
    if (p.request.url.includes("/api/")) requests.set(p.requestId, { url: p.request.url, state: "pending" });
  });
  client.on("Network.loadingFinished", (p) => requests.has(p.requestId) && (requests.get(p.requestId).state = "done"));
  client.on("Network.loadingFailed", (p) => {
    if (requests.has(p.requestId)) requests.get(p.requestId).state = p.canceled ? "cancelled" : "failed";
  });
  await client.send("Runtime.enable");
  await client.send("Network.enable");
  await client.send("Page.enable");
  // Seed the saved workspace so the app restores (scans) the requested vault.
  const workspace = JSON.stringify({ path: vault, preferAiDocs: true });
  await client.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `try {
      localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(workspace)});
      ${mode ? `localStorage.setItem("docs-workbench.default-doc-mode.v1", ${JSON.stringify(mode)});` : ""}
    } catch {}`,
  });

  const load = async () => {
    await client.send("Page.navigate", { url: `${appUrl}/reader` });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return evaluate(client, prepare, { vault });
  };

  let allPaths = await load();
  // Spread picks across the tree (mixes sizes/folders); last pick changes per pass.
  const pick = (offset) => {
    const step = Math.max(1, Math.floor(allPaths.length / clicks));
    return Array.from({ length: clicks }, (_, i) => allPaths[(i * step + offset) % allPaths.length]);
  };

  const results = [];
  for (const interval of intervals) {
    for (const pass of ["cold", "warm"]) {
      if (pass === "cold") allPaths = await load(); // fresh page = empty client cache
      requests.clear();
      exceptions.length = 0;
      consoleErrors.length = 0;
      const paths = pass === "cold" ? pick(0) : [...pick(0)].reverse();
      const result = await evaluate(client, burst, { paths, interval, settleTimeoutMs: 15000 });
      const states = [...requests.values()].map((r) => r.state);
      result.pass = pass;
      result.api = {
        issued: states.length,
        cancelled: states.filter((s) => s === "cancelled").length,
        failed: states.filter((s) => s === "failed").length,
        stillPending: states.filter((s) => s === "pending").length,
      };
      result.exceptions = [...exceptions];
      result.consoleErrors = [...consoleErrors];
      result.failures = [
        result.hung && "HUNG: last file never fully rendered",
        result.settleMs !== null && result.settleMs > settleBudgetMs && `settle ${result.settleMs}ms > ${settleBudgetMs}ms`,
        result.maxFrameGapMs > frameBudgetMs && `frame gap ${result.maxFrameGapMs}ms > ${frameBudgetMs}ms`,
        result.overwrites.length > 0 && `stale overwrite after settle: ${JSON.stringify(result.overwrites)}`,
        result.finalShown !== result.last && `final shown ${result.finalShown} != last ${result.last}`,
        !(result.finalActiveRows.length === 1 && result.finalActiveRows[0] === result.last) &&
          `active rows ${JSON.stringify(result.finalActiveRows)}`,
        !result.urlDocMatches && "URL ?d= != last click",
        result.api.failed > 0 && `${result.api.failed} /api requests failed`,
        result.exceptions.length > 0 && `exceptions: ${result.exceptions.join(" | ").slice(0, 300)}`,
      ].filter(Boolean);
      results.push(result);
    }
  }
  client.close();

  console.log("interval pass  clicks burst  settle  maxGap  longTasks(max)  swaps shift  shown  api(issued/cancel/pending)  result");
  for (const r of results) {
    console.log(
      [
        `${r.interval}ms`.padEnd(8), r.pass.padEnd(5), String(r.clicks).padEnd(6), `${r.burstMs}`.padEnd(6),
        `${r.settleMs ?? "HANG"}`.padEnd(7), `${r.maxFrameGapMs}`.padEnd(7), `${r.longTasks}(${r.longestTaskMs})`.padEnd(15),
        String(r.bodySwaps).padEnd(5), String(r.layoutShift).padEnd(6),
        String(r.distinctShown).padEnd(6), `${r.api.issued}/${r.api.cancelled}/${r.api.stillPending}`.padEnd(27),
        r.failures.length ? `FAIL: ${r.failures.join("; ")}` : "ok",
      ].join(" "),
    );
  }
  const failed = results.filter((r) => r.failures.length);
  if (process.argv.includes("--json")) console.log(JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(2);
});
