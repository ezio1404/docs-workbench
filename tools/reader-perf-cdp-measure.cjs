#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_SAMPLE_SIZE = 15;
const DEFAULT_WAIT_MS = 650;

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const url = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);
const sampleSize = Number(argValue("--sample", process.env.SAMPLE_SIZE || DEFAULT_SAMPLE_SIZE));
const offset = Number(argValue("--offset", process.env.SAMPLE_OFFSET || 0));
const waitMs = Number(argValue("--wait-ms", process.env.WAIT_MS || DEFAULT_WAIT_MS));
const summaryOnly = process.argv.includes("--summary-only") || process.env.SUMMARY_ONLY === "1";
const shuffle = process.argv.includes("--shuffle") || process.env.SHUFFLE === "1";
const seed = Number(argValue("--seed", process.env.SHUFFLE_SEED || 1337));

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
  const shuffled = (items, seed) => {
    let state = seed || 1;
    const random = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
    }
    return copy;
  };
  const buttonText = (button) => (button.innerText || "").trim();
  const docButtons = () => {
    const seen = new Set();
    return Array.from(document.querySelectorAll("button"))
      .map((button) => {
        const text = buttonText(button);
        const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
        const path = lines.at(-1) || "";
        return { button, path, text };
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

  const rootMatch = document.body.innerText.match(/Root: ([^\n]+)/);
  window.docsWorkbenchReaderPerf.clear();
  await sleep(100);

  const availableDocuments = docButtons();
  const selectionPool = options.shuffle
    ? shuffled(availableDocuments.slice(options.offset), options.seed)
    : availableDocuments.slice(options.offset);
  const targets = selectionPool.slice(0, options.sampleSize);
  const opened = [];
  const missing = [];

  for (const target of targets) {
    const current = docButtons().find((item) => item.path === target.path);
    if (!current) {
      missing.push(target.path);
      continue;
    }
    current.button.scrollIntoView({ block: "center" });
    await sleep(80);
    current.button.click();
    opened.push(target.path);
    await sleep(options.waitMs);
  }

  await sleep(1000);
  return {
    availableCount: availableDocuments.length,
    location: location.href,
    root: rootMatch?.[1] || "",
    sample: {
      offset: options.offset,
      requested: options.sampleSize,
      seed: options.seed,
      selected: targets.length,
      shuffle: options.shuffle,
      waitMs: options.waitMs,
    },
    opened,
    missing,
    summary: window.docsWorkbenchReaderPerf.summary(),
    events: window.docsWorkbenchReaderPerf.snapshot(),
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
  await client.send("Page.navigate", { url });
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const expression = `(${browserMeasurement.toString()})(${JSON.stringify({ offset, sampleSize, waitMs, shuffle, seed })})`;
  const result = await client.send("Runtime.evaluate", {
    awaitPromise: true,
    expression,
    returnByValue: true,
  });
  client.close();

  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || "Browser measurement failed");
  }
  const value = result.result.value;
  if (summaryOnly) {
    delete value.events;
  }
  console.log(JSON.stringify(value, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
