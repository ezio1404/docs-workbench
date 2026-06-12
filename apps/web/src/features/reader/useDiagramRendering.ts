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

let mermaidPromise: Promise<MermaidApi> | null = null;
let renderSequence = 0;

const renderedDiagramCache = new Map<string, RenderedMermaidDiagram>();
const UNSAFE_SVG_TAGS = new Set(["audio", "canvas", "embed", "iframe", "image", "object", "script", "video"]);

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((module) => {
      const mermaid = module.default;
      mermaid.initialize({
        flowchart: { htmlLabels: false },
        securityLevel: "strict",
        startOnLoad: false,
        theme: "default",
      });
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

function cacheKey(source: string) {
  return `mermaid:${source.length}:${stableSourceHash(source)}`;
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
      } else if (name === "style" && /url\s*\(/i.test(value)) {
        element.removeAttribute(attribute.name);
      }
    });
  });

  svgElement.querySelectorAll("style").forEach((styleElement) => {
    if (/@import|url\s*\(/i.test(styleElement.textContent || "")) styleElement.remove();
  });
}

function parseMermaidSvg(svg: string) {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (parsed.querySelector("parsererror")) return null;
  const root = parsed.documentElement;
  if (root instanceof SVGSVGElement) return root;
  const nestedSvg = parsed.querySelector("svg");
  return nestedSvg instanceof SVGSVGElement ? nestedSvg : null;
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
    html: svgElement ? new XMLSerializer().serializeToString(svgElement) : "",
    orientation,
  };
}

function setActiveMode(node: HTMLElement, mode: "diagram" | "source") {
  node.querySelectorAll<HTMLElement>("[data-diagram-render-mode]").forEach((button) => {
    button.setAttribute("aria-selected", button.dataset.diagramRenderMode === mode ? "true" : "false");
  });
}

function createDiagramElement(rendered: RenderedMermaidDiagram) {
  const wrapper = document.createElement("div");
  wrapper.className = `markdown-diagram-svg${rendered.orientation === "tall" ? " markdown-diagram-svg--tall" : ""}`;
  wrapper.setAttribute("aria-label", rendered.alt);
  wrapper.innerHTML = rendered.html;
  return wrapper;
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
  const result = await mermaid.render(nextRenderId(), source);
  return result.svg;
}

function restoreRenderedDiagram(node: HTMLElement, preferredModeByKey: Map<string, "diagram" | "source">) {
  const source = diagramSource(node);
  const output = node.querySelector<HTMLElement>("[data-diagram-output]");
  if (node.dataset.diagramKind !== "mermaid" || !output || !source.trim()) return false;
  const key = cacheKey(source);
  if (preferredModeByKey.get(key) !== "diagram") return false;
  const rendered = renderedDiagramCache.get(key);
  if (!rendered) return false;
  output.replaceChildren(createDiagramElement(rendered));
  delete output.dataset.diagramError;
  delete node.dataset.diagramRun;
  node.dataset.diagramStatus = "rendered";
  setActiveMode(node, "diagram");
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

  const runId = nextRenderId();
  const key = cacheKey(source);
  preferredModeByKey.set(key, "diagram");
  node.dataset.diagramRun = runId;
  node.dataset.diagramStatus = "loading";
  setActiveMode(node, "diagram");
  delete output.dataset.diagramError;
  output.replaceChildren();

  try {
    const svg = await renderMermaidSvg(source);
    if (cancelled(runId)) return;
    const rendered = sanitizedMermaidDiagram(svg);
    renderedDiagramCache.set(key, rendered);
    output.replaceChildren(createDiagramElement(rendered));
    node.dataset.diagramStatus = "rendered";
  } catch (error) {
    if (!cancelled(runId)) setDiagramError(node, output, errorMessage(error));
  }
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
    Array.from(root.querySelectorAll<HTMLElement>("[data-diagram-block]")).forEach((node) => {
      if (restoreRenderedDiagram(node, preferredModeByKeyRef.current)) return;
      if (node.dataset.diagramStatus === "pending") renderNode(node);
    });
  }, [enabled, renderKey, renderNode, rootRef]);

  return useCallback(
    (event: DiagramModeClickEvent) => {
      if (!enabled) return false;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const root = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      const button = target?.closest<HTMLElement>("[data-diagram-render-mode]");
      if (!button || !root?.contains(button)) return false;

      const node = button.closest<HTMLElement>("[data-diagram-block]");
      if (!node || !root.contains(node)) return false;

      event.preventDefault();
      event.stopPropagation();

      if (button.dataset.diagramRenderMode === "source") {
        setDiagramSourceMode(node, preferredModeByKeyRef.current);
      } else {
        renderNode(node);
      }
      return true;
    },
    [enabled, renderNode],
  );
}
