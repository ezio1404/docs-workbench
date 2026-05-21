#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/tmp/docs-workbench-runtime-vault";

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const appUrl = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);
const fixture = argValue("--fixture", process.env.FIXTURE_PATH || DEFAULT_FIXTURE);

function readerUrl(value) {
  const target = new URL(value);
  target.searchParams.set("p", "r");
  return target.toString();
}

function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  let id = 0;
  const pending = new Map();

  socket.addEventListener("message", (message) => {
    const data = JSON.parse(message.data);
    if (!data.id || !pending.has(data.id)) return;
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) {
      reject(new Error(data.error.message || JSON.stringify(data.error)));
      return;
    }
    resolve(data.result);
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    close: () => socket.close(),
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

async function browserMeasurement(options) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const textOf = (element) => (element?.innerText || element?.textContent || "").trim().replace(/\s+/g, " ");
  const normalize = (value) => (value || "").trim().replace(/\s+/g, " ");

  const waitFor = async (predicate, label, timeoutMs = 15000) => {
    const startedAt = performance.now();
    let lastError = "";
    while (performance.now() - startedAt < timeoutMs) {
      try {
        const value = await predicate();
        if (value) return value;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
      await sleep(100);
    }
    throw new Error(`${label} timed out${lastError ? `: ${lastError}` : ""}`);
  };

  const clickButton = async (label, { root = document, exact = true, timeoutMs = 10000 } = {}) => {
    const wanted = normalize(label);
    return waitFor(() => {
      const button = Array.from(root.querySelectorAll("button")).find((candidate) => {
        if (candidate.disabled) return false;
        const text = textOf(candidate);
        return exact ? text === wanted : text.includes(wanted);
      });
      if (!button) return false;
      button.scrollIntoView({ block: "center", inline: "nearest" });
      button.click();
      return true;
    }, `button "${label}"`, timeoutMs);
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

  const activatePage = async (label) => {
    await clickButton(label, {
      root: document.querySelector('[role="tablist"]') || document,
    });
    await sleep(250);
  };

  const scanFixture = async () => {
    const hooks = await waitFor(() => window.__APP_TEST_HOOKS__, "test hooks before scan");
    await sleep(2000);
    await waitFor(
      () => !document.body.innerText.includes("Status: scanning") && !document.body.innerText.includes("Scan status: scanning"),
      "initial scan settled",
      60000,
    );
    await hooks.scanPath(options.fixture, false);
    await waitFor(() => document.body.innerText.includes("Status: loaded"), "loaded scan status", 30000);
    await waitFor(() => document.body.innerText.includes(`Root: ${options.fixture}`), "fixture root", 5000);
    await sleep(500);
  };

  const docButtons = () => {
    const seen = new Set();
    return Array.from(document.querySelectorAll("button"))
      .map((button) => {
        const title = button.getAttribute("title") || "";
        const text = textOf(button);
        const lines = (button.innerText || "").split("\n").map((line) => line.trim()).filter(Boolean);
        const path = title.includes(".") ? title : lines.at(-1) || "";
        return { button, path, text, title };
      })
      .filter(({ path, text }) => {
        if (!path.includes(".")) return false;
        if (!/\b(MD|TXT|HTML|PDF|DOCX|XLSX|CSV)\b/i.test(text)) return false;
        if (path.startsWith("Open ") || path.startsWith("Remove ")) return false;
        if (seen.has(path)) return false;
        seen.add(path);
        return true;
      });
  };

  const openDocument = async (path, timeoutMs = 15000) => {
    await activatePage("Reader");
    const target = await waitFor(() => docButtons().find((item) => item.path === path), `document ${path}`, timeoutMs);
    target.button.scrollIntoView({ block: "center", inline: "nearest" });
    target.button.click();
    await waitFor(() => {
      const main = document.querySelector("main");
      if (!main) return false;
      const currentPath = Array.from(main.querySelectorAll("p")).find((item) => normalize(item.textContent) === path);
      return Boolean(currentPath);
    }, `reader path ${path}`, timeoutMs);
  };

  const measureReader = async () => {
    window.docsWorkbenchReaderPerf?.clear();
    await openDocument("guides/markdown-with-image.md");
    await sleep(700);
    await openDocument("base/review.md");
    await sleep(700);
    await openDocument("guides/markdown-with-image.md");
    await sleep(1200);
    return {
      events: window.docsWorkbenchReaderPerf?.snapshot?.() || [],
      summary: window.docsWorkbenchReaderPerf?.summary?.() || null,
    };
  };

  const runSearch = async () => {
    performance.clearMarks("search:request");
    performance.clearMarks("search:firstResult");
    performance.clearMeasures("search:timeToFirstHit");
    await activatePage("Search");
    const main = document.querySelector("main");
    const input = await waitFor(
      () => main?.querySelector('input[placeholder="Search loaded docs"]'),
      "search input",
    );
    setInputValue(input, "runtime-marker");
    await clickButton("Search", { root: main });
    await waitFor(() => performance.getEntriesByName("search:timeToFirstHit").length > 0, "search timing", 15000);
    await waitFor(() => document.body.innerText.includes("ranked matches"), "search results", 15000);
    const measure = performance.getEntriesByName("search:timeToFirstHit").at(-1);
    return {
      durationMs: measure?.duration ?? null,
      totalText: Array.from(document.querySelectorAll("main p"))
        .map((item) => normalize(item.textContent))
        .find((item) => item.includes("ranked matches")) || "",
    };
  };

  const runCompare = async () => {
    performance.clearMarks("compare:request");
    performance.clearMarks("compare:firstResult");
    performance.clearMeasures("compare:timeToFirstResult");
    await activatePage("Compare");
    const main = document.querySelector("main");
    await waitFor(() => document.body.innerText.includes("Base + 1 compare folder ready"), "compare readiness", 10000);
    await clickButton("Compare same filename", { root: main });
    await waitFor(() => performance.getEntriesByName("compare:timeToFirstResult").length > 0, "compare timing", 15000);
    await waitFor(() => document.body.innerText.includes("folders compared"), "compare result", 15000);
    const measure = performance.getEntriesByName("compare:timeToFirstResult").at(-1);
    return {
      durationMs: measure?.duration ?? null,
      resultText: Array.from(document.querySelectorAll("main *"))
        .map((item) => normalize(item.textContent))
        .find((item) => item.includes("folders compared")) || "",
    };
  };

  const measurePdf = async () => {
    const startedAt = performance.now();
    await openDocument("view-only/sample-10-page.pdf", 20000);
    await waitFor(() => {
      const canvas = document.querySelector(".pdf-stage canvas");
      return canvas && canvas.width > 0 && canvas.height > 0;
    }, "PDF first page canvas", 30000);
    return { firstPageRenderedMs: performance.now() - startedAt };
  };

  const verifyDocx = async () => {
    const startedAt = performance.now();
    await openDocument("view-only/sample-word.docx", 20000);
    await waitFor(() => document.querySelector(".docx-canvas")?.textContent?.includes("runtime metrics DOCX"), "DOCX content", 30000);
    return { readyMs: performance.now() - startedAt };
  };

  const verifyXlsx = async () => {
    const startedAt = performance.now();
    await openDocument("view-only/sample-workbook.xlsx", 20000);
    await waitFor(() => document.querySelector(".spreadsheet-grid")?.textContent?.includes("runtime-marker"), "spreadsheet content", 30000);
    return { readyMs: performance.now() - startedAt };
  };

  const navigationEntry = performance.getEntriesByType("navigation")[0];
  const paintEntries = Object.fromEntries(performance.getEntriesByType("paint").map((entry) => [entry.name, entry.startTime]));
  const longTasks = performance.getEntriesByType("longtask");

  await waitFor(() => document.querySelector('input[list="valid-scan-paths"]'), "app shell");
  const appShellReadyMs = window.__docsWorkbenchRuntimeAppShellReadyAt || performance.now();
  await scanFixture();
  const documents = docButtons().map((item) => item.path).sort();
  const reader = await measureReader();
  const search = await runSearch();
  const compare = await runCompare();
  const pdf = await measurePdf();
  const docx = await verifyDocx();
  const spreadsheet = await verifyXlsx();

  return {
    fixture: options.fixture,
    location: location.href,
    navigation: {
      appShellReadyMs,
      domContentLoadedMs: navigationEntry?.domContentLoadedEventEnd ?? null,
      firstContentfulPaintMs: paintEntries["first-contentful-paint"] ?? null,
      loadEventEndMs: navigationEntry?.loadEventEnd ?? null,
      transferSize: navigationEntry?.transferSize ?? null,
      totalBlockingApproxMs: longTasks.reduce((total, entry) => total + Math.max(0, entry.duration - 50), 0),
    },
    scan: {
      root: options.fixture,
      documentCount: documents.length,
      documents,
    },
    reader,
    search,
    compare,
    viewOnly: {
      pdf,
      docx,
      spreadsheet,
    },
  };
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
      (() => {
        const recordReady = () => {
          if (window.__docsWorkbenchRuntimeAppShellReadyAt) return;
          if (document.querySelector('input[list="valid-scan-paths"]')) {
            window.__docsWorkbenchRuntimeAppShellReadyAt = performance.now();
          }
        };
        const observe = () => {
          recordReady();
          const root = document.documentElement || document.body;
          if (!root) {
            requestAnimationFrame(observe);
            return;
          }
          new MutationObserver(recordReady).observe(root, { childList: true, subtree: true });
        };
        document.addEventListener("DOMContentLoaded", recordReady);
        document.addEventListener("readystatechange", recordReady);
        observe();
      })();
    `,
  });
  await client.send("Page.navigate", { url: readerUrl(appUrl) });
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const expression = `(${browserMeasurement.toString()})(${JSON.stringify({ fixture })})`;
  const result = await client.send("Runtime.evaluate", {
    awaitPromise: true,
    expression,
    returnByValue: true,
  });
  client.close();

  if (result.exceptionDetails) {
    const details = result.exceptionDetails;
    throw new Error(details.exception?.description || details.text || "Browser runtime measurement failed");
  }
  console.log(JSON.stringify(result.result.value, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
