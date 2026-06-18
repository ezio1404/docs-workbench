import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type MermaidApi = (typeof import("mermaid"))["default"];

type DiagramModeClickEvent = {
  currentTarget: EventTarget | null;
  preventDefault: () => void;
  stopPropagation: () => void;
  target: EventTarget | null;
};

type RenderedMermaidDiagram = {
  alt: string;
  html: string;
  orientation: "default" | "tall";
};

type DiagramViewState = {
  scale: number;
  x: number;
  y: number;
};

let mermaidPromise: Promise<MermaidApi> | null = null;
let renderSequence = 0;

const renderedDiagramCache = new Map<string, RenderedMermaidDiagram>();
// Last rendered block height per source. Used to reserve space so toggling
// Code<->Diagram (and switching Editor/Split/Preview) doesn't shift the page when
// the rendered SVG is taller/shorter than its source code.
// ponytail: px snapshot, not reactive to viewport resize (rendered height tracks
// 58vh); good enough — recaptured on every render.
const diagramHeightByKey = new Map<string, number>();
// Zoom/pan state lives outside the DOM, keyed by the diagram source hash, so it
// survives the frequent innerHTML re-commits that the reader performs on scroll.
const diagramViewStateByKey = new Map<string, DiagramViewState>();
const UNSAFE_SVG_TAGS = new Set(["audio", "canvas", "embed", "iframe", "image", "object", "script", "video"]);

const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.2;
const MODAL_MIN_SCALE = 0.2;
const MODAL_MAX_SCALE = 8;

const MERMAID_BASE_CONFIG = {
  flowchart: { htmlLabels: false },
  securityLevel: "strict" as const,
  startOnLoad: false,
};

// Mermaid bakes colors into the SVG at render time, so we pick the theme per the
// active mode: "dark" for dark mode, "neutral" (a calm grayscale) for light.
function mermaidTheme() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "neutral";
}

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((module) => {
      const mermaid = module.default;
      mermaid.initialize({ ...MERMAID_BASE_CONFIG, theme: mermaidTheme() });
      return mermaid;
    });
  }
  return mermaidPromise;
}

function nextRenderId() {
  renderSequence += 1;
  return `markdown-mermaid-${Date.now()}-${renderSequence}`;
}

function stableSourceHash(source: string) {
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

// Theme is part of the key so a light- and dark-mode render of the same source
// are cached separately and never reuse the wrong-color SVG.
function cacheKey(source: string) {
  return `mermaid:${mermaidTheme()}:${source.length}:${stableSourceHash(source)}`;
}

function errorMessage(error: unknown) {
  const fallback = "Could not render Mermaid diagram.";
  return error instanceof Error && error.message.trim() ? error.message.trim() : fallback;
}

function parseSvgLength(value: string | null) {
  const match = /^\s*([0-9]+(?:\.[0-9]+)?)/.exec(value || "");
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function svgAspectRatio(svg: SVGSVGElement) {
  const viewBox = svg.getAttribute("viewBox")?.trim();
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map((part) => Number(part));
    if (parts.length === 4 && Number.isFinite(parts[2]) && Number.isFinite(parts[3]) && parts[2] > 0 && parts[3] > 0) {
      return parts[3] / parts[2];
    }
  }

  const width = parseSvgLength(svg.getAttribute("width"));
  const height = parseSvgLength(svg.getAttribute("height"));
  return width && height ? height / width : 0;
}

// Mermaid styles its nodes through an injected <style> block and inline `style`
// attributes that use internal `url(#gradient)` references. Those fragment refs
// are safe, so we keep them and only neutralize the dangerous bits (`@import`
// and external `url(...)` that could load remote assets). Dropping the whole
// block — as the old sanitizer did — left every node with the SVG default black
// fill, which is what produced the "black diagram" bug.
function sanitizeCssText(css: string) {
  return css
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (match, _quote, reference) =>
      reference.trim().startsWith("#") ? match : "none",
    );
}

function stripUnsafeSvgContent(svgElement: SVGSVGElement) {
  [svgElement, ...Array.from(svgElement.querySelectorAll("*"))].forEach((element) => {
    if (UNSAFE_SVG_TAGS.has(element.localName.toLowerCase())) {
      element.remove();
      return;
    }

    Array.from(element.attributes).forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith("on")) {
        element.removeAttribute(attribute.name);
      } else if ((name === "href" || name === "xlink:href") && value && !value.startsWith("#")) {
        element.removeAttribute(attribute.name);
      } else if (name === "style" && /@import|url\s*\(/i.test(value)) {
        element.setAttribute(attribute.name, sanitizeCssText(value));
      }
    });
  });

  svgElement.querySelectorAll("style").forEach((styleElement) => {
    const css = styleElement.textContent || "";
    if (/@import|url\s*\(/i.test(css)) {
      const sanitized = sanitizeCssText(css);
      if (sanitized.trim()) {
        styleElement.textContent = sanitized;
      } else {
        styleElement.remove();
      }
    }
  });
}

// Mermaid output is meant to live in an HTML document, not standalone XML. Even
// with htmlLabels:false it emits foreignObject HTML for `<br/>` line breaks and
// HTML entities like `&nbsp;`, both of which a strict image/svg+xml parse rejects
// ("Unexpected closing tag …xhtml}p", "Unexpected entity: nbsp") — the source of
// the "Could not parse Mermaid SVG." error. Try strict XML first (cheap, exact),
// then fall back to the tolerant HTML parser, which handles foreign SVG content
// and still preserves camelCase attributes like viewBox.
function parseMermaidSvg(svg: string) {
  const xml = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (!xml.querySelector("parsererror")) {
    const root = xml.documentElement;
    if (root instanceof SVGSVGElement) return root;
    const nestedSvg = xml.querySelector("svg");
    if (nestedSvg instanceof SVGSVGElement) return nestedSvg;
  }
  const html = new DOMParser().parseFromString(svg, "text/html");
  const fromHtml = html.querySelector("svg");
  return fromHtml instanceof SVGSVGElement ? fromHtml : null;
}

function sanitizedMermaidDiagram(svg: string): RenderedMermaidDiagram {
  const svgElement = parseMermaidSvg(svg);
  let orientation: RenderedMermaidDiagram["orientation"] = "default";

  if (!svgElement) throw new Error("Could not parse Mermaid SVG.");

  stripUnsafeSvgContent(svgElement);
  orientation = svgAspectRatio(svgElement) > 1.15 ? "tall" : "default";
  svgElement.classList.add("markdown-diagram-svg-node");
  svgElement.setAttribute("aria-hidden", "true");
  svgElement.setAttribute("focusable", "false");
  svgElement.setAttribute("preserveAspectRatio", "xMidYMin meet");
  svgElement.removeAttribute("height");
  svgElement.removeAttribute("width");

  return {
    alt: "Mermaid diagram",
    html: new XMLSerializer().serializeToString(svgElement),
    orientation,
  };
}

function setActiveMode(node: HTMLElement, mode: "diagram" | "source") {
  node.querySelectorAll<HTMLElement>("[data-diagram-render-mode]").forEach((button) => {
    button.setAttribute("aria-selected", button.dataset.diagramRenderMode === mode ? "true" : "false");
  });
}

function clampScale(scale: number, min: number, max: number) {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(max, Math.max(min, scale));
}

function viewStateForKey(key: string) {
  return diagramViewStateByKey.get(key) || { scale: 1, x: 0, y: 0 };
}

function formatZoom(scale: number) {
  return `${Math.round(scale * 100)}%`;
}

function applyPanTransform(pan: HTMLElement, state: DiagramViewState) {
  pan.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
}

function updateZoomLabel(node: HTMLElement, scale: number) {
  const label = node.querySelector<HTMLElement>("[data-diagram-zoom-label]");
  if (label) label.textContent = formatZoom(scale);
}

// Pointer drag turns the rendered diagram into a pan surface. We translate the
// inner pan layer rather than scrolling so the same gesture works identically in
// the inline view and the expanded modal.
function attachPanInteraction(viewport: HTMLElement, pan: HTMLElement, getState: () => DiagramViewState, onChange: (state: DiagramViewState) => void) {
  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button, a")) return;
    const state = getState();
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    originX = state.x;
    originY = state.y;
    viewport.setPointerCapture(pointerId);
    viewport.dataset.diagramDragging = "true";
    event.preventDefault();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    const state = getState();
    const next = { scale: state.scale, x: originX + (event.clientX - startX), y: originY + (event.clientY - startY) };
    applyPanTransform(pan, next);
    onChange(next);
  };

  const endDrag = (event: PointerEvent) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
    pointerId = null;
    delete viewport.dataset.diagramDragging;
  };

  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
}

function buildDiagramSvgWrapper(rendered: RenderedMermaidDiagram) {
  const wrapper = document.createElement("div");
  wrapper.className = `markdown-diagram-svg${rendered.orientation === "tall" ? " markdown-diagram-svg--tall" : ""}`;
  wrapper.setAttribute("aria-label", rendered.alt);
  wrapper.innerHTML = rendered.html;
  return wrapper;
}

// Builds the interactive pan layer for the inline diagram and re-applies any
// stored zoom/pan so the view is stable across re-renders.
// Reserve the last-known rendered height immediately (before render/restore) so
// the block doesn't grow/shrink — and the page doesn't reflow — when the SVG is a
// different height than the source code it replaces.
function reserveDiagramHeight(node: HTMLElement, key: string) {
  const height = diagramHeightByKey.get(key);
  if (height && height > 0) node.style.minHeight = `${height}px`;
}

// Snapshot the rendered block height and pin it as the reserved height, keeping it
// stable across later Code/Diagram toggles and mode switches.
function captureDiagramHeight(node: HTMLElement, key: string) {
  const height = Math.ceil(node.getBoundingClientRect().height);
  if (height > 0) {
    diagramHeightByKey.set(key, height);
    node.style.minHeight = `${height}px`;
  }
}

function mountDiagramOutput(output: HTMLElement, rendered: RenderedMermaidDiagram, key: string) {
  const pan = document.createElement("div");
  pan.className = "markdown-diagram-pan";
  pan.appendChild(buildDiagramSvgWrapper(rendered));
  output.replaceChildren(pan);

  const state = viewStateForKey(key);
  applyPanTransform(pan, state);
  attachPanInteraction(output, pan, () => viewStateForKey(key), (next) => diagramViewStateByKey.set(key, next));
}

function setDiagramError(node: HTMLElement, output: HTMLElement, message: string) {
  output.replaceChildren();
  output.dataset.diagramError = message.slice(0, 180);
  node.dataset.diagramStatus = "error";
  setActiveMode(node, "diagram");
}

function diagramSource(node: HTMLElement) {
  return node.querySelector<HTMLElement>("[data-diagram-source]")?.textContent || "";
}

function diagramCacheKey(node: HTMLElement) {
  const source = diagramSource(node);
  return source.trim() ? cacheKey(source) : null;
}

function setDiagramSourceMode(node: HTMLElement, preferredModeByKey?: Map<string, "diagram" | "source">) {
  const output = node.querySelector<HTMLElement>("[data-diagram-output]");
  output?.replaceChildren();
  if (output) delete output.dataset.diagramError;
  const key = diagramCacheKey(node);
  if (key) preferredModeByKey?.set(key, "source");
  delete node.dataset.diagramRun;
  node.dataset.diagramStatus = "source";
  setActiveMode(node, "source");
}

async function renderMermaidSvg(source: string) {
  const mermaid = await loadMermaid();
  // Re-apply the per-mode theme: the module is initialized once, but the mode
  // can change between renders.
  mermaid.initialize({ ...MERMAID_BASE_CONFIG, theme: mermaidTheme() });
  const result = await mermaid.render(nextRenderId(), source);
  return result.svg;
}

function restoreRenderedDiagram(node: HTMLElement, preferredModeByKey: Map<string, "diagram" | "source">) {
  const source = diagramSource(node);
  const output = node.querySelector<HTMLElement>("[data-diagram-output]");
  if (node.dataset.diagramKind !== "mermaid" || !output || !source.trim()) return false;
  const key = cacheKey(source);
  // "pending" means the block wants to render by default (mermaid: true) but is a
  // freshly committed node — e.g. after an Editor->Split/Preview switch. Restoring
  // the cached SVG synchronously (this runs in a layout effect / observer microtask,
  // before paint) avoids the async re-render that briefly shows source height and
  // shifts the page.
  const wantsDiagram = preferredModeByKey.get(key) === "diagram" || node.dataset.diagramStatus === "pending";
  if (!wantsDiagram) return false;
  const rendered = renderedDiagramCache.get(key);
  if (!rendered) return false;
  reserveDiagramHeight(node, key);
  mountDiagramOutput(output, rendered, key);
  delete output.dataset.diagramError;
  delete node.dataset.diagramRun;
  node.dataset.diagramStatus = "rendered";
  preferredModeByKey.set(key, "diagram");
  updateZoomLabel(node, viewStateForKey(key).scale);
  setActiveMode(node, "diagram");
  captureDiagramHeight(node, key);
  return true;
}

async function renderDiagramNode(
  node: HTMLElement,
  preferredModeByKey: Map<string, "diagram" | "source">,
  cancelled: (runId: string) => boolean,
) {
  const output = node.querySelector<HTMLElement>("[data-diagram-output]");
  const source = diagramSource(node);
  if (!output) return;
  if (node.dataset.diagramKind !== "mermaid") {
    setDiagramError(node, output, "Only Mermaid diagrams can be rendered.");
    return;
  }
  if (!source.trim()) {
    setDiagramError(node, output, "Empty Mermaid diagram.");
    return;
  }

  const key = cacheKey(source);
  preferredModeByKey.set(key, "diagram");

  // Already rendered this source (both previews render on load) — mount the cached
  // SVG synchronously so the Code->Diagram toggle goes source -> SVG in one paint.
  // The async "loading" path below would otherwise empty the box and, with the
  // source <pre> still visible, stack the placeholder under it, growing the block
  // then snapping it back.
  const cached = renderedDiagramCache.get(key);
  if (cached) {
    reserveDiagramHeight(node, key);
    mountDiagramOutput(output, cached, key);
    updateZoomLabel(node, viewStateForKey(key).scale);
    delete node.dataset.diagramRun;
    node.dataset.diagramStatus = "rendered";
    setActiveMode(node, "diagram");
    captureDiagramHeight(node, key);
    return;
  }

  const runId = nextRenderId();
  node.dataset.diagramRun = runId;
  node.dataset.diagramStatus = "loading";
  setActiveMode(node, "diagram");
  delete output.dataset.diagramError;
  output.replaceChildren();
  reserveDiagramHeight(node, key);

  try {
    const svg = await renderMermaidSvg(source);
    if (cancelled(runId)) return;
    const rendered = sanitizedMermaidDiagram(svg);
    renderedDiagramCache.set(key, rendered);
    mountDiagramOutput(output, rendered, key);
    captureDiagramHeight(node, key);
    updateZoomLabel(node, viewStateForKey(key).scale);
    node.dataset.diagramStatus = "rendered";
  } catch (error) {
    if (!cancelled(runId)) setDiagramError(node, output, errorMessage(error));
  }
}

function applyZoom(node: HTMLElement, direction: "in" | "out") {
  const output = node.querySelector<HTMLElement>("[data-diagram-output]");
  const pan = output?.querySelector<HTMLElement>(".markdown-diagram-pan");
  const key = diagramCacheKey(node);
  if (!pan || !key) return;
  const current = viewStateForKey(key);
  const scale = clampScale(current.scale + (direction === "in" ? ZOOM_STEP : -ZOOM_STEP), MIN_SCALE, MAX_SCALE);
  const next = scale === 1 ? { scale, x: 0, y: 0 } : { ...current, scale };
  diagramViewStateByKey.set(key, next);
  applyPanTransform(pan, next);
  updateZoomLabel(node, scale);
}

// The expanded view is a self-contained overlay appended to <body>, so it is
// immune to the reader re-rendering its markdown subtree. It keeps its own
// zoom/pan state and supports buttons, wheel zoom, and drag-to-pan.
function openDiagramModal(node: HTMLElement) {
  const source = diagramSource(node);
  const key = source.trim() ? cacheKey(source) : null;
  const rendered = key ? renderedDiagramCache.get(key) : null;
  if (!rendered) return;
  const kind = (node.dataset.diagramKind || "diagram").toUpperCase();

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const overlay = document.createElement("div");
  overlay.className = "diagram-modal-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Expanded diagram");

  const state: DiagramViewState = { scale: 1, x: 0, y: 0 };
  const pan = document.createElement("div");
  pan.className = "diagram-modal-pan";
  pan.appendChild(buildDiagramSvgWrapper(rendered));

  const viewport = document.createElement("div");
  viewport.className = "diagram-modal-viewport";
  viewport.appendChild(pan);

  const zoomLabel = document.createElement("span");
  zoomLabel.className = "diagram-modal-zoom-label";
  zoomLabel.textContent = formatZoom(state.scale);

  const syncTransform = () => {
    applyPanTransform(pan, state);
    zoomLabel.textContent = formatZoom(state.scale);
  };
  const zoomBy = (delta: number) => {
    state.scale = clampScale(state.scale + delta, MODAL_MIN_SCALE, MODAL_MAX_SCALE);
    if (state.scale === 1) {
      state.x = 0;
      state.y = 0;
    }
    syncTransform();
  };
  const reset = () => {
    state.scale = 1;
    state.x = 0;
    state.y = 0;
    syncTransform();
  };

  const makeButton = (className: string, label: string, glyph: string, onClick: () => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = glyph;
    button.addEventListener("click", onClick);
    return button;
  };

  const title = document.createElement("div");
  title.className = "diagram-modal-title";
  title.innerHTML = `<span class="diagram-modal-title-main">Expanded diagram</span><span class="diagram-modal-title-kind">${kind}</span>`;

  const controls = document.createElement("div");
  controls.className = "diagram-modal-controls";
  controls.append(
    makeButton("diagram-modal-button", "Zoom out", "&#8722;", () => zoomBy(-ZOOM_STEP)),
    zoomLabel,
    makeButton("diagram-modal-button", "Zoom in", "+", () => zoomBy(ZOOM_STEP)),
    makeButton("diagram-modal-button", "Reset view", "Reset", reset),
  );

  const closeButton = makeButton("diagram-modal-close", "Close expanded diagram", "&#10005;", () => close());
  const header = document.createElement("div");
  header.className = "diagram-modal-header";
  header.append(title, controls, closeButton);

  const dialog = document.createElement("div");
  dialog.className = "diagram-modal-dialog";
  dialog.append(header, viewport);
  overlay.append(dialog);

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
  };
  viewport.addEventListener("wheel", onWheel, { passive: false });
  attachPanInteraction(viewport, pan, () => state, (next) => {
    state.x = next.x;
    state.y = next.y;
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };
  const onOverlayPointerDown = (event: PointerEvent) => {
    if (event.target === overlay) close();
  };
  overlay.addEventListener("pointerdown", onOverlayPointerDown);
  document.addEventListener("keydown", onKeyDown);

  function close() {
    document.removeEventListener("keydown", onKeyDown);
    overlay.remove();
    previousFocus?.focus?.();
  }

  document.body.appendChild(overlay);
  syncTransform();
  closeButton.focus();
}

function runDiagramPass(
  root: HTMLElement,
  preferredModeByKey: Map<string, "diagram" | "source">,
  renderNode: (node: HTMLElement) => void,
) {
  Array.from(root.querySelectorAll<HTMLElement>("[data-diagram-block]")).forEach((node) => {
    if (node.dataset.diagramStatus === "rendered" && node.querySelector(".markdown-diagram-pan svg")) return;
    if (restoreRenderedDiagram(node, preferredModeByKey)) return;
    if (node.dataset.diagramStatus === "pending") renderNode(node);
  });
}

export function useDiagramRendering(
  rootRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  renderKey: string,
) {
  const activeRef = useRef(true);
  const preferredModeByKeyRef = useRef(new Map<string, "diagram" | "source">());

  const renderNode = useCallback(
    (node: HTMLElement) => {
      void renderDiagramNode(node, preferredModeByKeyRef.current, (runId) => {
        return !activeRef.current || !rootRef.current?.contains(node) || node.dataset.diagramRun !== runId;
      });
    },
    [rootRef],
  );

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (!enabled) return;
    const root = rootRef.current;
    if (!root) return;

    activeRef.current = true;
    runDiagramPass(root, preferredModeByKeyRef.current, renderNode);
  }, [enabled, renderKey, renderNode, rootRef]);

  // The reader re-commits its markdown HTML on scroll (active-heading tracking),
  // which wipes the imperatively injected SVG and would otherwise drop the
  // diagram back to source mode. A MutationObserver lets us re-restore the
  // rendered SVG from cache the instant the subtree is rebuilt, regardless of
  // why the re-commit happened.
  //
  // The restore runs synchronously here, not on the next animation frame: the
  // observer callback is a microtask, so it lands before the browser paints. A
  // rendered diagram is tall (up to 58vh) but its re-committed "pending" node is
  // only as tall as the source code; deferring to rAF let that short state paint
  // for a frame, so every scroll re-commit collapsed then re-expanded each
  // diagram above the viewport, shifting content down and fighting an upward
  // scroll ("can't scroll up unless I scroll fast"). Restoring before paint keeps
  // the height stable. The restore only writes into [data-diagram-output] (never
  // a [data-diagram-block]), so it can't re-trigger this observer; `restoring`
  // guards against any edge regardless.
  useEffect(() => {
    if (!enabled) return undefined;
    const root = rootRef.current;
    if (!root || typeof MutationObserver === "undefined") return undefined;

    let restoring = false;
    const observer = new MutationObserver((records) => {
      if (restoring || !activeRef.current || !rootRef.current) return;
      const touchesDiagram = records.some((record) =>
        Array.from(record.addedNodes).some(
          (node) => node instanceof HTMLElement && (node.matches?.("[data-diagram-block]") || node.querySelector?.("[data-diagram-block]")),
        ),
      );
      if (!touchesDiagram) return;
      restoring = true;
      runDiagramPass(rootRef.current, preferredModeByKeyRef.current, renderNode);
      restoring = false;
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [enabled, renderKey, renderNode, rootRef]);

  return useCallback(
    (event: DiagramModeClickEvent) => {
      if (!enabled) return false;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const root = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      if (!target || !root) return false;

      const control = target.closest<HTMLElement>(
        "[data-diagram-render-mode], [data-diagram-zoom], [data-diagram-expand]",
      );
      if (!control || !root.contains(control)) return false;

      const node = control.closest<HTMLElement>("[data-diagram-block]");
      if (!node || !root.contains(node)) return false;

      event.preventDefault();
      event.stopPropagation();

      if (control.dataset.diagramExpand !== undefined) {
        openDiagramModal(node);
      } else if (control.dataset.diagramZoom === "in" || control.dataset.diagramZoom === "out") {
        applyZoom(node, control.dataset.diagramZoom);
      } else if (control.dataset.diagramRenderMode === "source") {
        setDiagramSourceMode(node, preferredModeByKeyRef.current);
      } else {
        renderNode(node);
      }
      return true;
    },
    [enabled, renderNode],
  );
}
