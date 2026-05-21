#!/usr/bin/env node

const fs = require("node:fs/promises");

const DEFAULT_URL = "http://127.0.0.1:5173/reader";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/home/ejanton/personal/projects/finance-suite/ai_docs";
const DEFAULT_SAMPLE_SIZE = 14;
const DEFAULT_DELAY_MS = 200;

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

function hasFlag(name) {
  return process.argv.includes(name);
}

const appUrl = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);
const fixture = argValue("--fixture", process.env.FIXTURE_PATH || DEFAULT_FIXTURE);
const sampleSize = Number(argValue("--sample", process.env.SAMPLE_SIZE || DEFAULT_SAMPLE_SIZE));
const delayMs = Number(argValue("--delay-ms", process.env.DELAY_MS || DEFAULT_DELAY_MS));
const outputJson = argValue("--output-json", process.env.OUTPUT_JSON || "");
const outputMd = argValue("--output-md", process.env.OUTPUT_MD || "");
const noPrefetch = hasFlag("--no-prefetch") || process.env.NO_PREFETCH === "1";
const rootOnly = hasFlag("--root-only") || process.env.ROOT_ONLY === "1";

function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  let id = 0;
  const pending = new Map();
  const handlers = new Map();

  socket.addEventListener("message", (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) {
        reject(new Error(data.error.message || JSON.stringify(data.error)));
        return;
      }
      resolve(data.result);
      return;
    }
    if (data.method && handlers.has(data.method)) {
      handlers.get(data.method).forEach((handler) => handler(data.params || {}));
    }
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    close: () => socket.close(),
    on: (method, handler) => {
      const list = handlers.get(method) || [];
      list.push(handler);
      handlers.set(method, list);
    },
    ready,
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const requestId = id + 1;
        id = requestId;
        pending.set(requestId, { resolve, reject });
        socket.send(JSON.stringify({ id: requestId, method, params }));
      }),
  };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    awaitPromise: true,
    expression,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || "Browser evaluation failed");
  }
  return result.result.value;
}

function endpointFromUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const pathname = parsed.pathname;
  if (pathname === "/api/read") return { endpoint: "read", path: parsed.searchParams.get("path") || "" };
  if (pathname === "/api/annotations") return { endpoint: "annotations", path: parsed.searchParams.get("path") || "" };
  if (pathname === "/api/bookmarks") return { endpoint: "bookmarks", path: parsed.searchParams.get("path") || "" };
  if (pathname === "/api/ai/sessions") return { endpoint: "sessions", path: "" };
  if (pathname === "/api/ai/memory") return { endpoint: "memory", path: parsed.searchParams.get("path") || "" };
  if (pathname === "/api/fingerprint") return { endpoint: "fingerprint", path: "" };
  return null;
}

function requestCriticality(endpoint) {
  return endpoint === "read" ? "critical" : "background";
}

function headerValue(headers, name) {
  const match = Object.entries(headers || {}).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return match ? String(match[1]) : "";
}

function parseServerTiming(header) {
  const metrics = {};
  if (!header) return metrics;
  header.split(",").forEach((part) => {
    const [rawName, ...params] = part.trim().split(";");
    const name = rawName.trim();
    const durParam = params.find((param) => param.trim().startsWith("dur="));
    if (!name || !durParam) return;
    const value = Number(durParam.trim().slice("dur=".length));
    if (Number.isFinite(value)) metrics[name] = value;
  });
  return metrics;
}

function primaryServerTimingMs(endpoint, header) {
  const metrics = parseServerTiming(header);
  const directName = endpoint === "sessions" ? "ai_sessions" : endpoint === "memory" ? "ai_memory" : endpoint;
  if (Number.isFinite(metrics[directName])) return metrics[directName];
  const first = Object.values(metrics).find((value) => Number.isFinite(value));
  return first ?? null;
}

function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

function round(value) {
  return value == null ? null : Math.round(value * 10) / 10;
}

function summarize(values) {
  const clean = values.filter((value) => Number.isFinite(value));
  if (clean.length === 0) return { count: 0, avg: null, min: null, p50: null, p95: null, max: null };
  return {
    count: clean.length,
    avg: round(clean.reduce((sum, value) => sum + value, 0) / clean.length),
    min: round(Math.min(...clean)),
    p50: round(percentile(clean, 50)),
    p95: round(percentile(clean, 95)),
    max: round(Math.max(...clean)),
  };
}

function metricCell(value) {
  return value == null ? "" : String(round(value));
}

function markdownTable(rows) {
  const headers = [
    "Index",
    "Path",
    "Result",
    "Ack ms",
    "URL ms",
    "Commit ms",
    "Paint ms",
    "Markdown render ms",
    "Highlight ms",
    "Read server ms",
    "Sidecar server ms",
  ];
  const body = rows.map((row) => [
    String(row.index),
    `\`${row.path}\``,
    row.error ? `error: ${row.error}` : "ok",
    metricCell(row.clickToAckMs),
    metricCell(row.clickToUrlMs),
    metricCell(row.clickToDocumentCommitMs),
    metricCell(row.clickToFirstPaintAfterCommitMs),
    metricCell(row.markdownRenderMs),
    metricCell(row.highlightPaintMs),
    metricCell(row.readServerTimingMs),
    metricCell(row.sidecarServerTimingMs),
  ]);
  const separator = headers.map(() => "---");
  return [headers, separator, ...body].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
}

function metricSummaryRows(summary) {
  return [
    ["Click to active-row ack", summary.criticalPath.clickToAck],
    ["Click to URL update", summary.criticalPath.clickToUrl],
    ["Click to document commit", summary.criticalPath.clickToDocumentCommit],
    ["Click to document paint", summary.criticalPath.clickToFirstPaintAfterCommit],
    ["Markdown render/cache", summary.markdownRender],
    ["Highlight paint", summary.highlightPaint],
    ["Read Server-Timing", summary.readServerTiming],
    ["Annotations Server-Timing", summary.annotationsServerTiming],
    ["Bookmarks Server-Timing", summary.bookmarksServerTiming],
    ["AI sessions Chrome total", summary.sessionsChromeTotal],
  ]
    .map(
      ([name, metric]) =>
        `| ${name} | ${metric.count} | ${metric.avg ?? ""} | ${metric.min ?? ""} | ${metric.p50 ?? ""} | ${metric.p95 ?? ""} | ${metric.max ?? ""} |`,
    )
    .join("\n");
}

function buildMarkdown(report) {
  return `# Reader File Switch Measurement

Date: ${report.generatedAt}
App: \`${report.appUrl}\`
Fixture: \`${report.fixture}\`
Sample: ${report.sampleSize} requested, ${report.rows.length} measured
Requested click delay: ${report.delayMs} ms
Prefetch intent simulation: ${report.noPrefetch ? "disabled" : "hover/focus before click"}
Target filter: ${report.rootOnly ? "root files only" : "all files"}
Matching targets available: ${report.targetCount ?? report.availableCount}

## Summary

| Metric | Count | Avg ms | Min ms | P50 ms | P95 ms | Max ms |
|---|---:|---:|---:|---:|---:|---:|
${metricSummaryRows(report.summary)}

## Per File

${markdownTable(report.rows)}

## Gates

- clickToAckMs.p95 < 50ms: ${report.summary.criticalPath.clickToAck.p95 ?? "n/a"}ms
- clickToUrlMs.p95 < 50ms: ${report.summary.criticalPath.clickToUrl.p95 ?? "n/a"}ms
- clickToDocumentCommitMs.p95 < 100ms: ${report.summary.criticalPath.clickToDocumentCommit.p95 ?? "n/a"}ms
- read/annotations/bookmarks Server-Timing p95 < 200ms: read ${report.summary.readServerTiming.p95 ?? "n/a"}ms, annotations ${report.summary.annotationsServerTiming.p95 ?? "n/a"}ms, bookmarks ${report.summary.bookmarksServerTiming.p95 ?? "n/a"}ms
- Console hook-order errors observed: ${report.hookOrderErrors.length}

## Notes

- Ack is the clicked source-tree row becoming active.
- URL and document commit are observed from the browser history/header mutations so delayed polling continuations do not inflate the synchronous intent path.
- Document commit is the reader header path changing to the target document; the old reader body may stay mounted until this point.
- Paint uses the reader runtime document-paint event when available, with the raw next-frame-after-header value retained in JSON as \`rawNextPaintAfterHeaderMs\`.
- Markdown render/cache and highlight paint rows come from reader runtime perf events observed during hover/focus and click handling for each target.
- Request details include CDP start/response/finish timing plus response-header Server-Timing where the API returned it.
`;
}

function attachNetworkCollector(client) {
  const active = new Map();
  const completed = [];

  client.on("Network.requestWillBeSent", (params) => {
    const match = endpointFromUrl(params.request?.url || "");
    if (!match) return;
    active.set(params.requestId, {
      criticality: requestCriticality(match.endpoint),
      endpoint: match.endpoint,
      path: match.path,
      requestId: params.requestId,
      requestStart: params.timestamp,
      requestStartWallTime: params.wallTime || null,
      url: params.request.url,
    });
  });

  client.on("Network.responseReceived", (params) => {
    const entry = active.get(params.requestId);
    if (!entry) return;
    const serverTiming = headerValue(params.response?.headers, "Server-Timing");
    Object.assign(entry, {
      fromDiskCache: Boolean(params.response?.fromDiskCache),
      fromPrefetchCache: Boolean(params.response?.fromPrefetchCache),
      mimeType: params.response?.mimeType || "",
      responseReceived: params.timestamp,
      serverTiming,
      serverTimingMetrics: parseServerTiming(serverTiming),
      serverTimingMs: primaryServerTimingMs(entry.endpoint, serverTiming),
      status: params.response?.status ?? null,
    });
  });

  client.on("Network.loadingFinished", (params) => {
    const entry = active.get(params.requestId);
    if (!entry) return;
    entry.loadingFinished = params.timestamp;
    entry.encodedSize = params.encodedDataLength ?? null;
    entry.chromeTotalMs = Number.isFinite(entry.requestStart)
      ? round((entry.loadingFinished - entry.requestStart) * 1000)
      : null;
    completed.push(entry);
    active.delete(params.requestId);
  });

  client.on("Network.loadingFailed", (params) => {
    const entry = active.get(params.requestId);
    if (!entry) return;
    entry.loadingFinished = params.timestamp;
    entry.errorText = params.errorText || "loading failed";
    entry.chromeTotalMs = Number.isFinite(entry.requestStart)
      ? round((entry.loadingFinished - entry.requestStart) * 1000)
      : null;
    completed.push(entry);
    active.delete(params.requestId);
  });

  return {
    requests: () =>
      [...completed, ...active.values()].map((entry) => ({
        chromeTotalMs: entry.chromeTotalMs ?? null,
        criticality: entry.criticality,
        encodedSize: entry.encodedSize ?? null,
        endpoint: entry.endpoint,
        errorText: entry.errorText || "",
        loadingFinished: entry.loadingFinished ?? null,
        path: entry.path,
        requestId: entry.requestId,
        requestStart: entry.requestStart ?? null,
        responseReceived: entry.responseReceived ?? null,
        serverTiming: entry.serverTiming || "",
        serverTimingMetrics: entry.serverTimingMetrics || {},
        serverTimingMs: entry.serverTimingMs ?? null,
        status: entry.status ?? null,
        url: entry.url,
      })),
  };
}

async function runBrowserMeasurement(client) {
  return evaluate(
    client,
    `(${async ({ fixture, sampleSize, delayMs, noPrefetch, rootOnly }) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const textOf = (element) => (element?.innerText || element?.textContent || "").trim().replace(/\s+/g, " ");
      const waitFor = async (predicate, label, timeoutMs = 60000, intervalMs = 25) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(intervalMs);
        }
        throw new Error(label + " timed out");
      };
      const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now()))));
      const parseServerTiming = (header) => {
        const metrics = {};
        String(header || "")
          .split(",")
          .forEach((part) => {
            const [rawName, ...params] = part.trim().split(";");
            const durParam = params.find((param) => param.trim().startsWith("dur="));
            if (!rawName || !durParam) return;
            const value = Number(durParam.trim().slice("dur=".length));
            if (Number.isFinite(value)) metrics[rawName.trim()] = value;
          });
        return metrics;
      };
      const primaryServerTimingMs = (endpoint, header) => {
        const metrics = parseServerTiming(header);
        const directName = endpoint === "sessions" ? "ai_sessions" : endpoint === "memory" ? "ai_memory" : endpoint;
        if (Number.isFinite(metrics[directName])) return metrics[directName];
        return Object.values(metrics).find((value) => Number.isFinite(value)) ?? null;
      };
      const endpointFor = (url) => {
        const parsed = new URL(url, window.location.href);
        const pathname = parsed.pathname;
        if (pathname === "/api/read") return { endpoint: "read", path: parsed.searchParams.get("path") || "" };
        if (pathname === "/api/annotations") return { endpoint: "annotations", path: parsed.searchParams.get("path") || "" };
        if (pathname === "/api/bookmarks") return { endpoint: "bookmarks", path: parsed.searchParams.get("path") || "" };
        if (pathname === "/api/ai/sessions") return { endpoint: "sessions", path: "" };
        if (pathname === "/api/ai/memory") return { endpoint: "memory", path: parsed.searchParams.get("path") || "" };
        if (pathname === "/api/fingerprint") return { endpoint: "fingerprint", path: "" };
        return { endpoint: "", path: "" };
      };
      const docPathFromUrl = (url) => {
        const parsed = new URL(url || window.location.href, window.location.href);
        return parsed.searchParams.get("d") || parsed.searchParams.get("doc") || "";
      };
      const setInputValue = (input, value) => {
        input.focus();
        input.select();
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (setter) {
          setter.call(input, value);
        } else {
          input.value = value;
        }
        input.dispatchEvent(new InputEvent("input", { bubbles: true, data: value, inputType: "insertText" }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const clickButton = async (label) => {
        const button = await waitFor(
          () => Array.from(document.querySelectorAll("button")).find((candidate) => !candidate.disabled && textOf(candidate) === label),
          "button " + label,
        );
        button.click();
      };
      const docButtons = () => {
        const seen = new Set();
        return Array.from(document.querySelectorAll("button[title]"))
          .map((button) => {
            const path = button.getAttribute("title") || "";
            return { button, path };
          })
          .filter(({ path }) => {
            if (!path.includes(".")) return false;
            if (path === "Open folder in Explorer" || path === "Collapse all folders") return false;
            if (seen.has(path)) return false;
            seen.add(path);
            return true;
          });
      };
      const activeButtonFor = (path) =>
        docButtons().find(({ button, path: buttonPath }) => buttonPath === path && String(button.className).includes("bg-primary"))?.button || null;
      const readerCommittedPath = (path) => {
        const main = document.querySelector("main");
        if (!main) return false;
        return Array.from(main.querySelectorAll("p")).some((item) => textOf(item) === path);
      };
      const docParam = () => new URL(window.location.href).searchParams.get("d") || new URL(window.location.href).searchParams.get("doc") || "";
      const fetchEvents = [];
      const headerEvents = [];
      const readerPerfEvents = [];
      const urlEvents = [];
      const originalPushState = window.history.pushState.bind(window.history);
      const originalReplaceState = window.history.replaceState.bind(window.history);
      const textContentDescriptor = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
      const recordUrlEvent = (url) => {
        const path = docPathFromUrl(url || window.location.href);
        const targetPath = window.__readerSwitchMeasureTarget || "";
        if (!path || path !== targetPath) return;
        urlEvents.push({ at: performance.now(), path });
      };
      if (textContentDescriptor?.get && textContentDescriptor?.set) {
        Object.defineProperty(Node.prototype, "textContent", {
          configurable: true,
          enumerable: textContentDescriptor.enumerable,
          get() {
            return textContentDescriptor.get.call(this);
          },
          set(value) {
            if (this instanceof HTMLElement && this.matches("[data-reader-header-path='true']")) {
              const path = String(value || "");
              const targetPath = window.__readerSwitchMeasureTarget || "";
              if (path && path === targetPath) headerEvents.push({ at: performance.now(), path });
            }
            return textContentDescriptor.set.call(this, value);
          },
        });
      }
      window.history.pushState = (...args) => {
        const result = originalPushState(...args);
        recordUrlEvent(args[2] || window.location.href);
        return result;
      };
      window.history.replaceState = (...args) => {
        const result = originalReplaceState(...args);
        recordUrlEvent(args[2] || window.location.href);
        return result;
      };
      const onReaderPerf = (event) => {
        const detail = event.detail || {};
        readerPerfEvents.push({
          ...detail,
          observedAt: performance.now(),
          phase: window.__readerSwitchMeasurePhase || "unknown",
          targetPath: window.__readerSwitchMeasureTarget || "",
        });
      };
      window.addEventListener("reader-perf", onReaderPerf);
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input?.url || "";
        const { endpoint, path } = endpointFor(url);
        const phase = window.__readerSwitchMeasurePhase || "unknown";
        const startedAt = performance.now();
        try {
          const response = await originalFetch(input, init);
          if (endpoint) {
            const serverTiming = response.headers.get("Server-Timing") || "";
            fetchEvents.push({
              criticality: endpoint === "read" ? "critical" : "background",
              endpoint,
              phase,
              path,
              serverTiming,
              serverTimingMetrics: parseServerTiming(serverTiming),
              serverTimingMs: primaryServerTimingMs(endpoint, serverTiming),
              status: response.status,
              totalMs: performance.now() - startedAt,
            });
          }
          return response;
        } catch (error) {
          if (endpoint) {
            fetchEvents.push({
              criticality: endpoint === "read" ? "critical" : "background",
              endpoint,
              error: String(error),
              phase,
              path,
              status: null,
              totalMs: performance.now() - startedAt,
            });
          }
          throw error;
        }
      };

      const input = await waitFor(
        () => document.querySelector('input[placeholder*="ai_docs"], input[list="valid-scan-paths"]'),
        "scan path input",
      );
      setInputValue(input, fixture);
      await clickButton("Scan");
      await waitFor(
        () => !document.body.innerText.includes("Status: scanning") && docButtons().length > 0,
        "scan completed",
      );
      await sleep(500);

      const targetButtons = docButtons().filter(({ path }) => !rootOnly || !path.includes("/"));
      const targets = targetButtons.slice(0, sampleSize).map(({ path }) => path);
      const rows = [];
      const hookOrderErrors = [];
      const onError = (event) => {
        const message = String(event.message || "");
        if (message.includes("React has detected a change in the order of Hooks called by")) hookOrderErrors.push(message);
      };
      window.addEventListener("error", onError);

      for (let index = 0; index < targets.length; index += 1) {
        const path = targets[index];
        const current = docButtons().find((item) => item.path === path);
        if (!current) {
          rows.push({ error: "button not found", index: index + 1, path });
          continue;
        }
        const beforeFetchCount = fetchEvents.length;
        const beforePerfCount = readerPerfEvents.length;
        current.button.scrollIntoView({ block: "center", inline: "nearest" });
        await sleep(20);
        if (!noPrefetch) {
          current.button.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true, cancelable: true, view: window }));
          current.button.focus({ preventScroll: true });
          await sleep(30);
        }
        window.__readerSwitchMeasurePhase = "switch";
        window.__readerSwitchMeasureTarget = path;
        const headerWasAlreadyTarget = readerCommittedPath(path);
        const urlWasAlreadyTarget = docParam() === path;
        const clickedAt = performance.now();
        current.button.click();

        let clickToAckMs = null;
        let clickToDocumentCommitMs = null;
        let clickToFirstPaintAfterCommitMs = null;
        let clickToUrlMs = null;
        let error = "";
        try {
          const activeAt = await waitFor(() => (activeButtonFor(path) ? performance.now() : 0), "active row " + path, 5000, 10);
          clickToAckMs = activeAt - clickedAt;
        } catch (activeError) {
          error = activeError.message || String(activeError);
        }
        try {
          const observedUrlEvent = urlEvents.find((event) => event.path === path && event.at >= clickedAt);
          const urlAt = urlWasAlreadyTarget
            ? clickedAt
            : observedUrlEvent?.at || (await waitFor(() => (docParam() === path ? performance.now() : 0), "reader URL " + path, 10000, 10));
          clickToUrlMs = urlAt - clickedAt;
        } catch (urlError) {
          error = error || urlError.message || String(urlError);
        }
        try {
          const observedHeaderEvent = headerEvents.find((event) => event.path === path && event.at >= clickedAt);
          const commitAt = headerWasAlreadyTarget
            ? clickedAt
            : observedHeaderEvent?.at || (await waitFor(() => (readerCommittedPath(path) ? performance.now() : 0), "reader commit " + path, 10000, 10));
          clickToDocumentCommitMs = commitAt - clickedAt;
          clickToFirstPaintAfterCommitMs = (await nextPaint()) - clickedAt;
        } catch (contentError) {
          error = error || contentError.message || String(contentError);
        }

        await sleep(Math.max(0, delayMs));
        const switchFetches = fetchEvents.slice(beforeFetchCount).filter((event) => event.path === path || event.endpoint === "sessions");
        const switchPerfEvents = readerPerfEvents
          .slice(beforePerfCount)
          .filter((event) => event.path === path || (!event.path && event.targetPath === path));
        const documentPaintEvent = switchPerfEvents.find((event) => event.kind === "click_to_document_paint_ms");
        const readEvents = switchFetches.filter((event) => event.endpoint === "read");
        const annotationsEvents = switchFetches.filter((event) => event.endpoint === "annotations");
        const bookmarksEvents = switchFetches.filter((event) => event.endpoint === "bookmarks");
        const markdownRenderEvents = switchPerfEvents.filter((event) => event.kind === "markdown_render_ms");
        const highlightPaintEvents = switchPerfEvents.filter((event) => event.kind === "highlight_paint_ms");
        const sidecarServerTimings = [...annotationsEvents, ...bookmarksEvents]
          .map((event) => event.serverTimingMs)
          .filter((value) => Number.isFinite(value));
        rows.push({
          backgroundFetches: switchFetches.filter((event) => event.criticality === "background"),
          appDocumentPaintMs:
            documentPaintEvent && Number.isFinite(Number(documentPaintEvent.value))
              ? Number(documentPaintEvent.value)
              : null,
          clickToAckMs,
          clickToDocumentCommitMs,
          clickToFirstPaintAfterCommitMs:
            documentPaintEvent && Number.isFinite(Number(documentPaintEvent.value))
              ? Number(documentPaintEvent.value)
              : clickToFirstPaintAfterCommitMs,
          clickToUrlMs,
          error,
          fetches: switchFetches,
          highlightPaintMs: highlightPaintEvents.reduce((sum, event) => sum + (Number(event.value) || 0), 0) || null,
          index: index + 1,
          markdownRenderMs: markdownRenderEvents.reduce((sum, event) => sum + (Number(event.value) || 0), 0) || null,
          path,
          perfEvents: switchPerfEvents,
          rawNextPaintAfterHeaderMs: clickToFirstPaintAfterCommitMs,
          readChromeTotalMs: readEvents.reduce((sum, event) => sum + event.totalMs, 0) || null,
          readServerTimingMs: readEvents.map((event) => event.serverTimingMs).find((value) => Number.isFinite(value)) ?? null,
          sidecarChromeTotalMs:
            [...annotationsEvents, ...bookmarksEvents].reduce((sum, event) => sum + event.totalMs, 0) || null,
          sidecarServerTimingMs:
            sidecarServerTimings.length > 0
              ? sidecarServerTimings.reduce((sum, value) => sum + value, 0)
              : null,
        });
      }

      window.removeEventListener("error", onError);
      window.removeEventListener("reader-perf", onReaderPerf);
      if (textContentDescriptor) {
        Object.defineProperty(Node.prototype, "textContent", textContentDescriptor);
      }
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      window.__readerSwitchMeasureTarget = "";
      window.__readerSwitchMeasurePhase = "done";
      return {
        availableCount: docButtons().length,
        fetchEvents,
        finalUrl: window.location.href,
        headerEvents,
        hookOrderErrors,
        readerPerfEvents,
        rows,
        targets,
        targetCount: targetButtons.length,
        urlEvents,
      };
    }})(${JSON.stringify({ fixture, sampleSize, delayMs, noPrefetch, rootOnly })})`,
  );
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  const consoleMessages = [];
  await client.ready;
  const network = attachNetworkCollector(client);
  client.on("Runtime.consoleAPICalled", (params) => {
    consoleMessages.push({
      text: (params.args || []).map((arg) => arg.value || arg.description || "").join(" "),
      type: params.type,
    });
  });
  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await client.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      try {
        localStorage.removeItem("docs-workbench.last-workspace.v1");
        localStorage.removeItem("docs-workbench.reader-perf.v1");
        Object.keys(localStorage)
          .filter((key) => key.startsWith("docs-workbench.workspace.v1:"))
          .forEach((key) => localStorage.removeItem(key));
      } catch {}
    `,
  });
  await client.send("Page.navigate", { url: appUrl });
  await evaluate(
    client,
    `new Promise((resolve) => {
      if (document.readyState === "complete") resolve(true);
      window.addEventListener("load", () => resolve(true), { once: true });
    })`,
  );

  const measurement = await runBrowserMeasurement(client);
  await new Promise((resolve) => setTimeout(resolve, 250));
  client.close();

  const requests = network.requests();
  const fetchEvents = measurement.fetchEvents || [];
  const report = {
    appUrl,
    availableCount: measurement.availableCount,
    consoleErrors: consoleMessages.filter((message) => message.type === "error"),
    delayMs,
    finalUrl: measurement.finalUrl,
    fixture,
    generatedAt: new Date().toISOString(),
    hookOrderErrors: measurement.hookOrderErrors,
    noPrefetch,
    requests,
    rootOnly,
    rows: measurement.rows,
    sampleSize,
    targetCount: measurement.targetCount ?? measurement.availableCount,
    summary: {
      annotationsServerTiming: summarize(fetchEvents.filter((event) => event.endpoint === "annotations").map((event) => event.serverTimingMs)),
      bookmarksServerTiming: summarize(fetchEvents.filter((event) => event.endpoint === "bookmarks").map((event) => event.serverTimingMs)),
      criticalPath: {
        clickToAck: summarize(measurement.rows.map((row) => row.clickToAckMs)),
        clickToDocumentCommit: summarize(measurement.rows.map((row) => row.clickToDocumentCommitMs)),
        clickToFirstPaintAfterCommit: summarize(measurement.rows.map((row) => row.clickToFirstPaintAfterCommitMs)),
        clickToUrl: summarize(measurement.rows.map((row) => row.clickToUrlMs)),
      },
      highlightPaint: summarize(measurement.rows.map((row) => row.highlightPaintMs)),
      markdownRender: summarize(measurement.rows.map((row) => row.markdownRenderMs)),
      readServerTiming: summarize(fetchEvents.filter((event) => event.endpoint === "read").map((event) => event.serverTimingMs)),
      sessionsChromeTotal: summarize(requests.filter((request) => request.endpoint === "sessions").map((request) => request.chromeTotalMs)),
    },
  };

  if (outputJson) {
    await fs.writeFile(outputJson, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (outputMd) {
    await fs.writeFile(outputMd, buildMarkdown(report));
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
