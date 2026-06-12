#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/tmp/docs-workbench-runtime-vault";
const TARGET_DOCUMENT = "codex/review.md";
const MIN_HIT_RATE = 0.5;

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const appUrl = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);
const fixture = argValue("--fixture", process.env.FIXTURE_PATH || DEFAULT_FIXTURE);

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
    throw new Error(
      result.exceptionDetails.exception?.description || result.exceptionDetails.text || "Browser evaluation failed",
    );
  }
  return result.result.value;
}

async function scanAndOpenIntent(client) {
  return evaluate(
    client,
    `(${async ({ fixture, targetDocument }) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const textOf = (element) => (element?.innerText || element?.textContent || "").trim().replace(/\\s+/g, " ");
      const waitFor = async (predicate, label, timeoutMs = 30000) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(100);
        }
        throw new Error(label + " timed out");
      };
      const setInputValue = (input, value) => {
        input.focus();
        input.select();
        if (!document.execCommand("insertText", false, value)) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
          if (!setter) throw new Error("Native input setter is unavailable");
          setter.call(input, value);
          input.dispatchEvent(new InputEvent("input", { bubbles: true, data: value, inputType: "insertText" }));
        }
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const clickButton = async (label) => {
        const button = await waitFor(
          () => Array.from(document.querySelectorAll("button")).find((candidate) => !candidate.disabled && textOf(candidate) === label),
          "button " + label,
        );
        button.click();
      };

      const hooks = await waitFor(() => window.__APP_TEST_HOOKS__, "test hooks before scan");
      await sleep(2000);
      await waitFor(
        () => !document.body.innerText.includes("Status: scanning") && !document.body.innerText.includes("Scan status: scanning"),
        "initial scan settled",
        60000,
      );
      await hooks.scanPath(fixture, false);
      await waitFor(() => document.body.innerText.includes(targetDocument), "target markdown in tree");
      await sleep(500);

      const readerResourceRequests = [];
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input?.url || "";
        if (url.includes("/api/read") || url.includes("/api/annotations") || url.includes("/api/bookmarks")) {
          readerResourceRequests.push({
            phase: window.__readerPrefetchCheckPhase || "unknown",
            url: new URL(url, window.location.href).toString(),
          });
        }
        return originalFetch(input, init);
      };

      const urlEvents = [];
      const recordUrlEvent = (kind) => {
        urlEvents.push({
          href: window.location.href,
          kind,
          phase: window.__readerPrefetchCheckPhase || "unknown",
        });
      };
      const originalPushState = window.history.pushState.bind(window.history);
      const originalReplaceState = window.history.replaceState.bind(window.history);
      window.history.pushState = (...args) => {
        const result = originalPushState(...args);
        recordUrlEvent("pushState");
        return result;
      };
      window.history.replaceState = (...args) => {
        const result = originalReplaceState(...args);
        recordUrlEvent("replaceState");
        return result;
      };

      // Reset reader perf so the hit-rate window starts after the scan settles.
      window.docsWorkbenchReaderPerf.clear();
      readerResourceRequests.length = 0;
      urlEvents.length = 0;
      await sleep(50);

      const hoverButton = await waitFor(
        () => Array.from(document.querySelectorAll('button[title]')).find((candidate) => candidate.getAttribute("title") === targetDocument),
        "document button " + targetDocument,
      );
      hoverButton.scrollIntoView({ block: "center", inline: "nearest" });
      window.__readerPrefetchCheckPhase = "prefetch";
      hoverButton.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body, view: window }));
      hoverButton.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true, relatedTarget: document.body, view: window }));
      hoverButton.focus();

      // Wait for the prefetch to settle so the open click hits the cache lane.
      await sleep(1500);

      window.__readerPrefetchCheckPhase = "open";
      urlEvents.length = 0;
      hoverButton.click();
      await waitFor(() => {
        const main = document.querySelector("main");
        return main?.innerText.includes(targetDocument);
      }, "reader content after open");
      await sleep(250);
      window.__readerPrefetchCheckPhase = "post-open";

      return {
        finalUrl: window.location.href,
        readerResourceRequests,
        summary: window.docsWorkbenchReaderPerf.summary(),
        urlEvents,
      };
    }})(${JSON.stringify({ fixture, targetDocument: TARGET_DOCUMENT })})`,
  );
}

function readerResourceFromUrl(url) {
  const parsed = new URL(url);
  if (parsed.pathname.endsWith("/api/read")) return { endpoint: "read", path: parsed.searchParams.get("path") || "" };
  if (parsed.pathname.endsWith("/api/annotations")) return { endpoint: "annotations", path: parsed.searchParams.get("path") || "" };
  if (parsed.pathname.endsWith("/api/bookmarks")) return { endpoint: "bookmarks", path: parsed.searchParams.get("path") || "" };
  return null;
}

function readerDocParamFromUrl(url) {
  const parsed = new URL(url);
  return parsed.searchParams.get("d") || parsed.searchParams.get("doc") || "";
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  await client.ready;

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
  await client.send("Page.navigate", { url: `${appUrl}/reader` });
  await evaluate(
    client,
    `new Promise((resolve) => {
      if (document.readyState === "complete") resolve(true);
      window.addEventListener("load", () => resolve(true), { once: true });
    })`,
  );

  const result = await scanAndOpenIntent(client);
  client.close();
  const summary = result.summary;

  const intentReason = "document-tree-intent";
  const byReason = summary?.prefetch?.byReason || {};
  const intentRow = byReason[intentReason] || { cancelled: 0, completed: 0, hits: 0, waste: 0, wasteRate: null };
  const overallHits = summary?.prefetch?.hits || 0;
  const overallCompleted = summary?.prefetch?.completed || 0;
  const overallWasteRate = summary?.prefetch?.wasteRate;
  const overallHitRate = overallCompleted > 0 ? overallHits / overallCompleted : null;

  const failures = [];
  if (intentRow.hits < 1) {
    failures.push(
      `hovered markdown document did not register a prefetch_hit under reason="${intentReason}"; intent row=${JSON.stringify(intentRow)}`,
    );
  }
  if (overallCompleted < 1) {
    failures.push(
      `no completed document prefetches were observed; summary.prefetch=${JSON.stringify(summary?.prefetch)}`,
    );
  } else if (overallHitRate !== null && overallHitRate < MIN_HIT_RATE) {
    failures.push(
      `overall hover-prefetch hit-rate ${overallHitRate.toFixed(3)} fell below the ${MIN_HIT_RATE} acceptance gate; summary.prefetch=${JSON.stringify(summary?.prefetch)}`,
    );
  }
  const targetResourceRequests = result.readerResourceRequests
    .map((entry) => ({ ...entry, resource: readerResourceFromUrl(entry.url) }))
    .filter((entry) => entry.resource?.path === TARGET_DOCUMENT);
  const prefetchEndpoints = new Set(
    targetResourceRequests.filter((entry) => entry.phase === "prefetch").map((entry) => entry.resource.endpoint),
  );
  const openMarkRequests = targetResourceRequests.filter(
    (entry) => entry.phase === "open" && (entry.resource.endpoint === "annotations" || entry.resource.endpoint === "bookmarks"),
  );
  const blankReaderUrlEvents = result.urlEvents.filter((entry) => {
    const parsed = new URL(entry.href);
    return parsed.pathname.endsWith("/reader") && !readerDocParamFromUrl(entry.href);
  });

  if (!prefetchEndpoints.has("annotations") || !prefetchEndpoints.has("bookmarks")) {
    failures.push(
      `hover did not prefetch both mark sidecars; target requests=${JSON.stringify(targetResourceRequests)}`,
    );
  }
  if (openMarkRequests.length > 0) {
    failures.push(
      `open click still issued mark sidecar requests; open mark requests=${JSON.stringify(openMarkRequests)}`,
    );
  }
  if (blankReaderUrlEvents.length > 0) {
    failures.push(
      `open click produced a transient /reader URL without a document param; url events=${JSON.stringify(result.urlEvents)}`,
    );
  }

  const report = {
    acceptance: {
      intentHits: intentRow.hits,
      minHitRate: MIN_HIT_RATE,
      overallCompleted,
      overallHitRate,
      overallHits,
      overallWasteRate,
    },
    finalUrl: result.finalUrl,
    markPrefetchEndpoints: [...prefetchEndpoints].sort(),
    markdownTiming: {
      domCommit: summary?.measurements?.markdownDomCommit,
      highlightRepaint: summary?.measurements?.highlightRepaint,
      render: summary?.measurements?.markdownRender,
    },
    openMarkRequests: openMarkRequests.length,
    prefetchByReason: byReason,
    sidecarHydrationStarted: summary?.sidecarHydrationStarted,
    targetDocument: TARGET_DOCUMENT,
    urlEvents: result.urlEvents,
  };

  if (failures.length > 0) {
    console.error("Reader prefetch hit-rate CDP check failed:");
    failures.forEach((failure) => console.error(`- ${failure}`));
    console.error(JSON.stringify(report, null, 2));
    process.exit(1);
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
