#!/usr/bin/env node
// Rapid file-switch measurement (CDP): does the display keep up with the clicks?
// Clicks 5 tree files in a cycle with real mouse input sent from Node on a fixed
// wall-clock schedule (so a busy page cannot slow the clicks down), and records
// for every click when that file's content was on screen.
//   latency  = input event time -> first frame (just before paint) whose body shows the clicked file
//   kept up  = the file was on screen before the next click arrived
//   skipped  = a later click's file showed first (fine when the display is current)
//   settle   = last click -> its file on screen; inputDelay = click waited in the queue
// Works on docs-workbench (--app dw) and on ZenNotes' web build (--app zn), so
// the two can be compared on the same vault.
// Needs: the app running, and a Chrome with --remote-debugging-port.
//   node tools/reader-rapid-switch-cdp-measure.cjs --vault <abs path>
//     [--url http://localhost:8788] [--cdp http://127.0.0.1:9222] [--app dw|zn]
//     [--mode preview|source|split] [--interval 100] [--rounds 4]
//     [--files a.md,b/c.md,...] [--throttle <cpu slowdown, e.g. 4>] [--shot <dir>]
//     [--budget-ms <max warm-rapid settle and input delay>] [--json]
//     [--rapid-only]  (skip the two 1 click/s passes: about 20 s instead of 40 s)
const fs = require("node:fs");
const path = require("node:path");

function arg(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 || index + 1 >= process.argv.length ? fallback : process.argv[index + 1];
}
const app = arg("--app", "dw");
const appUrl = arg("--url", app === "zn" ? "http://127.0.0.1:7878" : "http://localhost:8788");
const cdpUrl = arg("--cdp", "http://127.0.0.1:9222");
const vault = arg("--vault", "");
const mode = arg("--mode", "");
const interval = Number(arg("--interval", "100"));
const rounds = Number(arg("--rounds", "4"));
const wantedFiles = arg("--files", "").split(",").filter(Boolean);
const shotDir = arg("--shot", "");
const budgetMs = Number(arg("--budget-ms", "0"));
const throttle = Number(arg("--throttle", "1"));
const rapidOnly = process.argv.includes("--rapid-only");
const FILE_COUNT = 5;

// Per-app DOM: the tree row for a path, and the element holding the document body.
const ADAPTERS = {
  dw: {
    start: "/reader",
    prepare: async () => {},
    rowSelector: "[data-tree-document-path]",
    rowPath: (row) => row.getAttribute("data-tree-document-path"),
    body: () => document.querySelector(".reader-content-stability"),
    loading: () => Boolean(document.querySelector('[data-reader-loading="true"]')),
  },
  zn: {
    start: "/",
    // First run shows a setup wizard; folders start collapsed.
    prepare: async (wanted) => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      [...document.querySelectorAll("button")].find((button) => /Skip setup/.test(button.textContent))?.click();
      await wait(1500);
      // Open the folders above the wanted files (all of them when none are named).
      const needed = (key) => !wanted.length || wanted.some((file) => file.startsWith(`${key.replace(":", "/").replace(/\/$/, "")}/`));
      for (let i = 0; i < 40; i += 1) {
        const closed = [...document.querySelectorAll('[data-sidebar-type="folder"][data-sidebar-expandable="true"][data-sidebar-collapsed="true"]')].find((row) => needed(row.dataset.sidebarKey));
        if (!closed) break;
        closed.click();
        await wait(250);
      }
    },
    rowSelector: "[data-sidebar-path]",
    rowPath: (row) => row.getAttribute("data-sidebar-path"),
    body: () => document.querySelector(".cm-content") ?? document.querySelector("main"),
    loading: () => false,
  },
};
const adapter = ADAPTERS[app];
if (!adapter || !vault) {
  console.error("usage: --vault <abs path> [--app dw|zn]; see the comment at the top of this file");
  process.exit(2);
}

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function evaluate(client, fn, input) {
  const adapterSource = `{${Object.entries(adapter).map(([key, value]) => `${key}: ${typeof value === "function" ? value.toString() : JSON.stringify(value)}`).join(",")}}`;
  const result = await client.send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `(${fn})(${JSON.stringify(input ?? null)}, ${adapterSource})`,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

// A file qualifies when its first line is a plain "# Title": the title is the
// signature looked for on screen, in rendered and in source form alike.
function signatureOf(relativePath) {
  let text;
  try {
    text = fs.readFileSync(path.join(vault, relativePath), "utf8");
  } catch {
    return null;
  }
  const match = /^# ([A-Za-z0-9][A-Za-z0-9 ,.:()&/-]{6,50})/.exec(text);
  return match && text.length > 1500 && text.length < 90000 ? { signature: match[1].trim(), bytes: text.length } : null;
}

// In the page: the tree rows that are on screen, top to bottom.
async function visibleRows({ wanted }, dom) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(1500);
  await dom.prepare(wanted);
  for (let i = 0; i < 300 && document.querySelectorAll(dom.rowSelector).length < 5; i += 1) await wait(100);
  await wait(1500); // first paint, initial prefetch
  return [...document.querySelectorAll(dom.rowSelector)]
    .map((row) => ({ path: dom.rowPath(row), rect: row.getBoundingClientRect() }))
    .filter(({ rect }) => rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight)
    .map(({ path: p, rect }) => ({ path: p, x: Math.round(rect.left + Math.min(rect.width / 2, 120)), y: Math.round(rect.top + rect.height / 2) }));
}

// In the page: record every tree click and, per frame, which file is on screen.
function install({ signatures }, dom) {
  const state = { clicks: [], frames: [], longTasks: [], maxFrameGap: 0, running: true };
  window.__rapidSwitch = state;
  document.addEventListener(
    "click",
    (event) => {
      const row = event.target.closest?.(dom.rowSelector);
      if (row) state.clicks.push({ path: dom.rowPath(row), event: event.timeStamp, handled: performance.now() });
    },
    true,
  );
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => state.longTasks.push(Math.round(entry.duration)))).observe({ type: "longtask" });
  } catch {}
  // Sampled once per frame after every frame callback and layout, just before
  // paint: a ResizeObserver on a probe that changes size each frame. Sampling in
  // a frame callback instead would miss work that the app itself does in one.
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:-9px;top:0;width:1px;height:1px;contain:strict;pointer-events:none";
  document.body.appendChild(probe);
  let lastShown = null;
  let lastFrame = performance.now();
  new ResizeObserver(() => {
    const now = performance.now();
    state.maxFrameGap = Math.max(state.maxFrameGap, now - lastFrame);
    lastFrame = now;
    const text = dom.loading() ? "" : (dom.body()?.textContent ?? "").slice(0, 800);
    // The title that comes first in the body wins: one file may quote another's title.
    let shown = -1;
    let best = Infinity;
    signatures.forEach((signature, i) => {
      const at = text.indexOf(signature);
      if (at !== -1 && at < best) {
        best = at;
        shown = i;
      }
    });
    if (shown !== lastShown) {
      state.frames.push({ t: now, shown });
      lastShown = shown;
    }
  }).observe(probe);
  let tick = 0;
  const frame = () => {
    if (!state.running) return;
    tick += 1;
    probe.style.width = tick % 2 ? "2px" : "1px";
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function isSettled({ clicks, wanted }) {
  const state = window.__rapidSwitch;
  const frame = state.frames.at(-1);
  const since = Math.max(frame?.t ?? 0, state.clicks.at(-1)?.handled ?? 0);
  return state.clicks.length >= clicks && frame?.shown === wanted && performance.now() - since > 1000;
}

function collect() {
  const state = window.__rapidSwitch;
  const result = { clicks: state.clicks.splice(0), frames: state.frames.slice(), longTasks: state.longTasks.splice(0), maxFrameGap: Math.round(state.maxFrameGap) };
  state.maxFrameGap = 0;
  return result;
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
}

// Turn raw clicks + frame transitions into per-click results.
function analyse(raw, files) {
  const index = new Map(files.map((file, i) => [file.path, i]));
  const perClick = raw.clicks.map((click, k) => {
    const next = raw.clicks[k + 1];
    const sameAgain = raw.clicks.slice(k + 1).find((later) => later.path === click.path);
    const wanted = index.get(click.path);
    const shown = raw.frames.find((f) => f.t >= click.handled && f.shown === wanted && (!sameAgain || f.t < sameAgain.handled));
    // Still on screen from an earlier click (the display skipped a whole cycle):
    // correct for the user, but not a switch, so it stays out of the latency numbers.
    const alreadyThere = !shown && raw.frames.filter((f) => f.t < click.handled).at(-1)?.shown === wanted;
    return {
      path: click.path,
      inputDelay: Math.round(click.handled - click.event),
      latency: shown ? Math.round(shown.t - click.event) : null,
      keptUp: Boolean(alreadyThere || (shown && (!next || shown.t <= next.event))),
    };
  });
  const latencies = perClick.filter((c) => c.latency !== null).map((c) => c.latency);
  // Settle: from the last click until the screen holds that file for good.
  const lastClick = raw.clicks.at(-1);
  const lastFrame = raw.frames.at(-1);
  const settle = lastClick && lastFrame?.shown === index.get(lastClick.path) ? Math.max(0, Math.round(lastFrame.t - lastClick.event)) : null;
  return {
    clicks: perClick.length,
    shown: latencies.length,
    keptUp: perClick.filter((c) => c.keptUp).length,
    latencyP50: percentile(latencies, 50),
    latencyP90: percentile(latencies, 90),
    latencyMax: latencies.length ? Math.max(...latencies) : null,
    inputDelayMax: Math.max(0, ...perClick.map((c) => c.inputDelay)),
    settle,
    maxFrameGap: raw.maxFrameGap,
    longTasks: raw.longTasks.length,
    longestTask: Math.max(0, ...raw.longTasks),
    perClick,
  };
}

async function main() {
  const targets = await fetch(`${cdpUrl}/json/list`).then((response) => response.json());
  const target = targets.find((t) => t.type === "page");
  if (!target) throw new Error(`no page target at ${cdpUrl}`);
  const client = connect(target.webSocketDebuggerUrl);
  await client.ready;

  const errors = [];
  let apiCalls = 0;
  client.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  client.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") errors.push((p.args || []).map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200));
  });
  client.on("Network.requestWillBeSent", (p) => {
    if (p.request.url.includes("/api/")) apiCalls += 1;
  });
  await client.send("Runtime.enable");
  await client.send("Network.enable");
  await client.send("Page.enable");
  await client.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 950, deviceScaleFactor: 1, mobile: false });
  if (app === "dw") {
    const workspace = JSON.stringify({ path: vault, preferAiDocs: false });
    await client.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `try {
        localStorage.setItem("docs-workbench.last-workspace.v1", ${JSON.stringify(workspace)});
        ${mode ? `localStorage.setItem("docs-workbench.default-doc-mode.v1", ${JSON.stringify(mode)});` : ""}
      } catch {}`,
    });
  }
  // Fresh page (empty client caches), then pick the 5 files and start recording.
  const load = async () => {
    await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await client.send("Page.navigate", { url: `${appUrl}${adapter.start}` });
    const rows = await evaluate(client, visibleRows, { wanted: wantedFiles });
    const candidates = rows.map((row) => ({ ...row, ...signatureOf(row.path) })).filter((row) => row.signature);
    let picked;
    if (wantedFiles.length) {
      picked = wantedFiles.map((wanted) => candidates.find((row) => row.path === wanted)).filter(Boolean);
    } else {
      // Spread over folders: at most one file per folder first, then fill up.
      const seenFolders = new Set();
      const seenSignatures = new Set();
      const spread = candidates.filter((row) => {
        const folder = path.dirname(row.path);
        if (seenFolders.has(folder) || seenSignatures.has(row.signature)) return false;
        seenFolders.add(folder);
        seenSignatures.add(row.signature);
        return true;
      });
      picked = [...spread, ...candidates.filter((row) => !spread.includes(row) && !seenSignatures.has(row.signature))].slice(0, FILE_COUNT);
    }
    if (picked.length < FILE_COUNT) {
      throw new Error(`need ${FILE_COUNT} on-screen tree files that start with a plain "# Title"; found ${picked.length} of ${rows.length} visible rows`);
    }
    await evaluate(client, install, { signatures: picked.map((file) => file.signature) });
    if (throttle > 1) await client.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    return picked;
  };
  // Sent without waiting for the page to answer; the browser keeps the order.
  const click = (file) => {
    const base = { x: file.x, y: file.y, button: "left", clickCount: 1 };
    void client.send("Input.dispatchMouseEvent", { ...base, type: "mouseMoved", button: "none" });
    void client.send("Input.dispatchMouseEvent", { ...base, type: "mousePressed", buttons: 1 });
    void client.send("Input.dispatchMouseEvent", { ...base, type: "mouseReleased" });
  };
  let files = [];
  const run = async (label, sequence, gapMs) => {
    apiCalls = 0;
    const startedAt = Date.now();
    for (const [i, file] of sequence.entries()) {
      const due = startedAt + i * gapMs;
      if (Date.now() < due) await sleep(due - Date.now());
      click(file);
    }
    // Settled = every click arrived and the last file has been on screen for 1 s.
    const giveUpAt = Date.now() + 2500 * Math.max(1, throttle / 2);
    const last = { clicks: sequence.length, wanted: files.indexOf(sequence.at(-1)) };
    do await sleep(250);
    while (Date.now() < giveUpAt && !(await evaluate(client, isSettled, last)));
    return { label, gapMs, apiCalls, ...analyse(await evaluate(client, collect), files) };
  };
  const cycle = () => Array.from({ length: rounds }, () => files).flat();
  const rapidLabel = `${Math.round(1000 / interval)} clicks/s`;

  const results = [];
  if (!rapidOnly || shotDir) files = await load();
  if (!rapidOnly) {
    results.push(await run("first open, 1 click/s", files, 1000));
    results.push(await run("re-open, 1 click/s", files, 1000));
  }
  if (shotDir) {
    // One screenshot per file, to check the rendered page by eye.
    fs.mkdirSync(shotDir, { recursive: true });
    await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    for (const [i, file] of files.entries()) {
      click(file);
      await sleep(1500);
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(shotDir, `${app}${mode ? `-${mode}` : ""}-file-${i + 1}.png`), Buffer.from(shot.data, "base64"));
    }
    await evaluate(client, collect);
  }
  files = await load();
  results.push(await run(`cold rapid, ${rapidLabel}`, cycle(), interval));
  results.push(await run(`warm rapid, ${rapidLabel}`, cycle(), interval));
  results.push(await run("warm burst, 30 ms apart", cycle(), 30));
  await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  client.close();

  console.log(`app=${app} url=${appUrl} mode=${mode || "(default)"} cpu=${throttle}x files:`);
  files.forEach((file, i) => console.log(`  ${i + 1}. ${file.path} (${Math.round(file.bytes / 1024)} KB)`));
  console.log("\nscenario                 clicks shown keptUp  latency p50/p90/max  settle inputDelay  frameGap  longTasks(max)  api");
  for (const r of results) {
    console.log(
      [
        r.label.padEnd(24), String(r.clicks).padEnd(6), String(r.shown).padEnd(5), `${r.keptUp}/${r.clicks}`.padEnd(7),
        `${r.latencyP50}/${r.latencyP90}/${r.latencyMax}`.padEnd(20), String(r.settle).padEnd(6), String(r.inputDelayMax).padEnd(11),
        String(r.maxFrameGap).padEnd(9), `${r.longTasks}(${r.longestTask})`.padEnd(15), r.apiCalls,
      ].join(" "),
    );
  }
  if (errors.length) console.log(`\npage errors: ${[...new Set(errors)].join(" | ").slice(0, 600)}`);
  if (process.argv.includes("--json")) console.log(JSON.stringify(results, null, 2));
  const rapid = results.at(-2);
  const failures = [
    results.slice(-3).some((r) => r.settle === null) && "the last file never showed in a rapid run",
    budgetMs > 0 && Math.max(rapid.settle ?? Infinity, rapid.inputDelayMax) > budgetMs && `warm rapid settle ${rapid.settle} ms / input delay ${rapid.inputDelayMax} ms > budget ${budgetMs} ms`,
  ].filter(Boolean);
  if (failures.length) console.log(`\nFAIL: ${failures.join("; ")}`);
  process.exit(failures.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(2);
});
