import { ChevronLeft, ChevronRight, FileText, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, ZoomIn, ZoomOut } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import * as XLSX from "xlsx";

import { Button } from "@/components/ui/button";
import { assetUrl } from "@/lib/api";
import type { ReadResult } from "@/lib/api";
import { resolveDocumentPath, type MarkdownRenderContext } from "@/lib/markdown";
import { rendererLabel } from "@/lib/workbench";
import { cn } from "@/lib/utils";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PDF_MIN_ZOOM = 0.35;
const PDF_MAX_ZOOM = 2.5;
const SHEET_MAX_ROWS = 200;
const SHEET_MAX_COLS = 50;
const HTML_IMAGE_ASSET_EXTENSIONS = new Set([".avif", ".gif", ".jpeg", ".jpg", ".png", ".svg", ".webp"]);
const HTML_STYLESHEET_EXTENSIONS = new Set([".css"]);
const CSS_URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
const CSS_IMPORT_RE = /@import\s+(?:url\()?[^;]+;/gi;

type ViewerState = {
  status: "loading" | "ready" | "error";
  message: string;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function firstUrlDelimiterIndex(value: string) {
  const indexes = [value.indexOf("?"), value.indexOf("#")].filter((index) => index >= 0);
  return indexes.length ? Math.min(...indexes) : -1;
}

function stripUrlDecorations(value: string) {
  const index = firstUrlDelimiterIndex(value);
  return index >= 0 ? value.slice(0, index) : value;
}

function decodePathSegment(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch (_error) {
    return segment;
  }
}

function isProtocolOrRemoteUrl(value: string) {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//");
}

function isSafeInlineImageUrl(value: string) {
  return value.trim().toLowerCase().startsWith("data:image/");
}

function extensionForPath(path: string) {
  const cleanPath = stripUrlDecorations(path).toLowerCase();
  const index = cleanPath.lastIndexOf(".");
  return index >= 0 ? cleanPath.slice(index) : "";
}

function resolveVaultRelativeUrl(basePath: string, value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("#") || isProtocolOrRemoteUrl(trimmed)) return null;

  const pathPart = stripUrlDecorations(trimmed);
  if (!pathPart) return null;

  const baseParts = basePath.split("/").slice(0, -1);
  const rawParts = pathPart.startsWith("/")
    ? pathPart.replace(/^\/+/, "").split("/")
    : [...baseParts, ...pathPart.split("/")];
  const resolved: string[] = [];

  for (const rawPart of rawParts) {
    const part = decodePathSegment(rawPart.trim());
    if (!part || part === ".") continue;
    if (part === "..") {
      if (resolved.length === 0) return null;
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }

  return resolved.length ? resolved.join("/") : null;
}

function htmlPreviewCsp(assetOrigin: string) {
  const assetSource = assetOrigin ? ` ${assetOrigin}` : "";
  return [
    "default-src 'none'",
    `img-src data: blob:${assetSource}`,
    "style-src 'unsafe-inline'",
    "font-src 'none'",
    "script-src 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
}

function assetOrigin(vaultId: string) {
  try {
    return new URL(assetUrl(vaultId, "__docs_workbench_asset_origin__"), window.location.href).origin;
  } catch (_error) {
    return window.location.origin;
  }
}

function rewriteCssUrls(css: string, cssPath: string, vaultId: string) {
  return css.replace(CSS_IMPORT_RE, "/* blocked @import */").replace(CSS_URL_RE, (match, _quote: string, rawValue: string) => {
    const value = rawValue.trim();
    if (!value || isSafeInlineImageUrl(value)) return match;

    const relPath = resolveVaultRelativeUrl(cssPath, value);
    if (!relPath || !HTML_IMAGE_ASSET_EXTENSIONS.has(extensionForPath(relPath))) {
      return 'url("about:blank")';
    }

    return `url("${assetUrl(vaultId, relPath)}")`;
  });
}

function rewriteAssetAttribute(
  element: Element,
  attributeName: string,
  basePath: string,
  vaultId: string,
  allowedExtensions: Set<string>,
) {
  const value = element.getAttribute(attributeName);
  if (!value) return;
  if (isSafeInlineImageUrl(value)) return;

  const relPath = resolveVaultRelativeUrl(basePath, value);
  if (!relPath || !allowedExtensions.has(extensionForPath(relPath))) {
    element.setAttribute(`data-blocked-${attributeName}`, value);
    element.removeAttribute(attributeName);
    return;
  }

  element.setAttribute(attributeName, assetUrl(vaultId, relPath));
}

async function inlineHtmlStylesheets(doc: Document, documentPath: string, vaultId: string) {
  const links = Array.from(doc.querySelectorAll<HTMLLinkElement>("link[rel~='stylesheet'][href]"));

  await Promise.all(
    links.map(async (link) => {
      const href = link.getAttribute("href") || "";
      const relPath = resolveVaultRelativeUrl(documentPath, href);
      if (!relPath || !HTML_STYLESHEET_EXTENSIONS.has(extensionForPath(relPath))) {
        link.remove();
        return;
      }

      try {
        const response = await fetch(assetUrl(vaultId, relPath));
        if (!response.ok) throw new Error(response.statusText || "Could not load stylesheet");
        const css = await response.text();
        const style = doc.createElement("style");
        style.dataset.source = relPath;
        style.textContent = rewriteCssUrls(css, relPath, vaultId);
        link.replaceWith(style);
      } catch (_error) {
        link.remove();
      }
    }),
  );
}

function htmlDocumentLinkTarget(href: string, documentPath: string, markdownContext?: MarkdownRenderContext) {
  if (!markdownContext) return null;
  const relPath = resolveVaultRelativeUrl(documentPath, href);
  if (!relPath) return null;
  return resolveDocumentPath(relPath, { ...markdownContext, currentPath: documentPath });
}

async function buildHtmlPreviewSource(
  html: string,
  documentPath: string,
  vaultId: string,
  markdownContext?: MarkdownRenderContext,
) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  doc
    .querySelectorAll("script, iframe, object, embed, base")
    .forEach((element) => element.remove());
  Array.from(doc.querySelectorAll("meta")).forEach((meta) => {
    if (meta.httpEquiv.toLowerCase() === "content-security-policy") meta.remove();
  });

  const csp = doc.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = htmlPreviewCsp(assetOrigin(vaultId));
  doc.head.prepend(csp);

  const viewport = doc.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  doc.head.prepend(viewport);

  const previewStyle = doc.createElement("style");
  previewStyle.textContent = "html,body{min-height:100%;}img,svg,canvas{max-width:100%;}";
  doc.head.prepend(previewStyle);

  doc.querySelectorAll<HTMLElement>("*").forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      if (attribute.name.toLowerCase().startsWith("on")) element.removeAttribute(attribute.name);
    });
  });

  doc.querySelectorAll("form").forEach((form) => {
    form.removeAttribute("action");
    form.removeAttribute("method");
    form.setAttribute("data-docs-workbench-form-disabled", "true");
  });

  await inlineHtmlStylesheets(doc, documentPath, vaultId);

  doc
    .querySelectorAll("link[href]")
    .forEach((element) => element.remove());
  doc
    .querySelectorAll("[srcset]")
    .forEach((element) => element.removeAttribute("srcset"));
  doc
    .querySelectorAll("img[src], source[src]")
    .forEach((element) => rewriteAssetAttribute(element, "src", documentPath, vaultId, HTML_IMAGE_ASSET_EXTENSIONS));
  doc
    .querySelectorAll("video[poster]")
    .forEach((element) => rewriteAssetAttribute(element, "poster", documentPath, vaultId, HTML_IMAGE_ASSET_EXTENSIONS));
  doc.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href") || "";
    if (href.trim().startsWith("#")) return;
    const documentTarget = htmlDocumentLinkTarget(href, documentPath, markdownContext);
    if (documentTarget) {
      anchor.setAttribute("data-docs-workbench-document-path", documentTarget);
      anchor.setAttribute("href", "#");
      anchor.removeAttribute("target");
      anchor.removeAttribute("download");
      anchor.setAttribute("rel", "noreferrer");
      return;
    }
    anchor.setAttribute("data-blocked-href", href);
    anchor.setAttribute("href", "#");
    anchor.setAttribute("rel", "noreferrer");
  });

  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

function canUseFullscreen() {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.fullscreenEnabled &&
      typeof document.documentElement.requestFullscreen === "function" &&
      typeof document.exitFullscreen === "function",
  );
}

function useFullscreen() {
  const shellRef = useRef<HTMLElement | null>(null);
  const [fullscreenElement, setFullscreenElement] = useState<Element | null>(() =>
    typeof document === "undefined" ? null : document.fullscreenElement,
  );
  const [fullscreenSupported, setFullscreenSupported] = useState(canUseFullscreen);
  const [fullscreenError, setFullscreenError] = useState("");

  useEffect(() => {
    const syncFullscreenState = () => {
      setFullscreenElement(document.fullscreenElement);
      setFullscreenSupported(canUseFullscreen());
      if (!document.fullscreenElement) setFullscreenError("");
    };

    syncFullscreenState();
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("fullscreenerror", syncFullscreenState);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener("fullscreenerror", syncFullscreenState);
    };
  }, []);

  const isFullscreen = fullscreenElement === shellRef.current;

  const toggleFullscreen = async () => {
    const shell = shellRef.current;
    if (!shell || !fullscreenSupported) return;

    setFullscreenError("");
    try {
      if (isFullscreen) {
        await document.exitFullscreen();
      } else {
        await shell.requestFullscreen({ navigationUI: "hide" });
      }
    } catch (error) {
      setFullscreenError(error instanceof Error ? error.message : "Fullscreen is not available for this viewer.");
    }
  };

  return {
    fullscreenError,
    fullscreenSupported,
    isFullscreen,
    shellRef,
    toggleFullscreen,
  };
}

function ViewerShell({
  children,
  description,
  state,
  title,
}: {
  children: ReactNode;
  description?: string;
  state?: ViewerState;
  title: string;
}) {
  const { fullscreenError, fullscreenSupported, isFullscreen, shellRef, toggleFullscreen } = useFullscreen();
  const fullscreenLabel = isFullscreen ? "Exit fullscreen" : "Enter fullscreen";

  return (
    <section
      ref={shellRef}
      className={cn("view-only-shell rounded-lg border bg-background", isFullscreen && "view-only-shell-fullscreen")}
    >
      <div className="view-only-heading border-b px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
          {description && <div className="truncate text-xs text-muted-foreground">{description}</div>}
        </div>
        <div className="view-only-heading-actions">
          <div className="rounded-md border bg-muted/45 px-2 py-1 text-xs font-semibold text-muted-foreground">View only</div>
          <Button
            size="icon"
            variant="secondary"
            disabled={!fullscreenSupported}
            title={fullscreenSupported ? fullscreenLabel : "Fullscreen is not available in this browser"}
            aria-label={fullscreenLabel}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>
      {fullscreenError && (
        <div className="border-b bg-warning px-4 py-2 text-xs text-warning-foreground">{fullscreenError}</div>
      )}
      {state?.status === "error" ? (
        <div className="m-4 rounded-md border bg-warning p-3 text-sm text-warning-foreground">{state.message}</div>
      ) : (
        <div className="view-only-content">{children}</div>
      )}
    </section>
  );
}

function PdfCanvas({
  className,
  document,
  pageNumber,
  scale,
}: {
  className?: string;
  document: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    setError("");

    const render = async () => {
      const page = await document.getPage(pageNumber);
      if (cancelled) return;
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context) return;
      const viewport = page.getViewport({ scale });
      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
      renderTask = page.render({ canvas, canvasContext: context, viewport });
      await renderTask.promise;
    };

    void render().catch((renderError) => {
      if (cancelled || renderError?.name === "RenderingCancelledException") return;
      setError(renderError instanceof Error ? renderError.message : "Could not render PDF page");
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [document, pageNumber, scale]);

  return (
    <div className={cn("pdf-canvas-wrap", className)}>
      {error && <div className="mb-2 rounded-md border bg-warning p-2 text-xs text-warning-foreground">{error}</div>}
      <canvas ref={canvasRef} className="pdf-canvas" />
    </div>
  );
}

function PdfThumbnail({
  active,
  document,
  pageNumber,
  onSelect,
}: {
  active: boolean;
  document: PDFDocumentProxy;
  pageNumber: number;
  onSelect: (pageNumber: number) => void;
}) {
  return (
    <button
      className={cn(
        "w-full rounded-md border bg-background p-2 text-left text-xs hover:border-primary/50",
        active && "border-primary bg-accent text-accent-foreground",
      )}
      type="button"
      onClick={() => onSelect(pageNumber)}
    >
      <PdfCanvas className="pdf-thumbnail-canvas" document={document} pageNumber={pageNumber} scale={0.18} />
      <div className="mt-1 text-center font-semibold">Page {pageNumber}</div>
    </button>
  );
}

export function PdfViewer({ document, fileUrl }: { document: ReadResult; fileUrl: string }) {
  const [state, setState] = useState<ViewerState>({ status: "loading", message: "Loading PDF..." });
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [thumbnailsOpen, setThumbnailsOpen] = useState(true);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPdfDocument(null);
    setPageNumber(1);
    setState({ status: "loading", message: "Loading PDF..." });
    const task = pdfjsLib.getDocument(fileUrl);

    void task.promise
      .then((loaded) => {
        if (cancelled) return;
        setPdfDocument(loaded);
        setState({ status: "ready", message: "" });
      })
      .catch((error) => {
        if (cancelled) return;
        setState({ status: "error", message: error instanceof Error ? error.message : "Could not open PDF" });
      });

    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [fileUrl]);

  const pageCount = pdfDocument?.numPages || 0;
  const pageNumbers = useMemo(() => Array.from({ length: pageCount }, (_item, index) => index + 1), [pageCount]);

  const updatePage = (value: number) => {
    if (!pageCount) return;
    setPageNumber(clamp(Math.round(value) || 1, 1, pageCount));
  };

  const fitWidth = async () => {
    if (!pdfDocument || !stageRef.current) return;
    const page = await pdfDocument.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const availableWidth = Math.max(280, stageRef.current.clientWidth - 48);
    setZoom(clamp(availableWidth / viewport.width, PDF_MIN_ZOOM, PDF_MAX_ZOOM));
  };

  return (
    <ViewerShell description={document.path} state={state} title={document.name}>
      <div className="view-only-toolbar border-b px-3 py-2">
        <Button
          size="icon"
          variant="secondary"
          title={thumbnailsOpen ? "Hide thumbnails" : "Show thumbnails"}
          aria-label={thumbnailsOpen ? "Hide thumbnails" : "Show thumbnails"}
          onClick={() => setThumbnailsOpen((value) => !value)}
        >
          {thumbnailsOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
        </Button>
        <Button size="icon" variant="secondary" disabled={pageNumber <= 1} title="Previous page" aria-label="Previous page" onClick={() => updatePage(pageNumber - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          Page
          <input
            className="h-8 w-16 rounded-md border bg-background px-2 text-center text-sm text-foreground"
            min={1}
            max={pageCount || 1}
            type="number"
            value={pageNumber}
            onChange={(event) => updatePage(Number(event.target.value))}
          />
          <span>/ {pageCount || "-"}</span>
        </label>
        <Button size="icon" variant="secondary" disabled={!pageCount || pageNumber >= pageCount} title="Next page" aria-label="Next page" onClick={() => updatePage(pageNumber + 1)}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        <div className="h-6 w-px bg-border" />
        <Button size="icon" variant="secondary" title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((value) => clamp(value - 0.15, PDF_MIN_ZOOM, PDF_MAX_ZOOM))}>
          <ZoomOut className="h-4 w-4" />
        </Button>
        <div className="min-w-14 text-center text-xs font-semibold text-muted-foreground">{Math.round(zoom * 100)}%</div>
        <Button size="icon" variant="secondary" title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((value) => clamp(value + 0.15, PDF_MIN_ZOOM, PDF_MAX_ZOOM))}>
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button size="sm" variant="secondary" disabled={!pdfDocument} title="Fit width" onClick={() => void fitWidth()}>
          <Maximize2 className="h-4 w-4" />
          Fit width
        </Button>
      </div>
      {state.status === "loading" && <div className="view-only-loading-panel text-sm text-muted-foreground">{state.message}</div>}
      {pdfDocument && (
        <div className={cn("pdf-reader-grid", !thumbnailsOpen && "pdf-reader-grid-closed")}>
          {thumbnailsOpen && (
            <aside className="pdf-thumbnail-rail border-r bg-muted/30 p-2">
              {pageNumbers.map((item) => (
                <PdfThumbnail
                  key={item}
                  active={item === pageNumber}
                  document={pdfDocument}
                  pageNumber={item}
                  onSelect={updatePage}
                />
              ))}
            </aside>
          )}
          <div ref={stageRef} className="pdf-stage">
            <PdfCanvas document={pdfDocument} pageNumber={pageNumber} scale={zoom} />
          </div>
        </div>
      )}
    </ViewerShell>
  );
}

export function DocxViewer({ document, fileUrl }: { document: ReadResult; fileUrl: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const styleRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<ViewerState>({ status: "loading", message: "Loading DOCX..." });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading", message: "Loading DOCX..." });

    const render = async () => {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(response.statusText || "Could not load DOCX");
      const blob = await response.blob();
      if (cancelled || !containerRef.current) return;
      containerRef.current.innerHTML = "";
      if (styleRef.current) styleRef.current.innerHTML = "";
      await renderAsync(blob, containerRef.current, styleRef.current || undefined, {
        breakPages: true,
        className: "docx-preview-document",
        experimental: true,
        inWrapper: true,
        renderEndnotes: true,
        renderFooters: true,
        renderFootnotes: true,
        renderHeaders: true,
      });
      if (!cancelled) setState({ status: "ready", message: "" });
    };

    void render().catch((error) => {
      if (cancelled) return;
      setState({ status: "error", message: error instanceof Error ? error.message : "Could not open DOCX" });
    });

    return () => {
      cancelled = true;
    };
  }, [fileUrl]);

  return (
    <ViewerShell description={document.path} state={state} title={document.name}>
      <div ref={styleRef} className="hidden" />
      {state.status === "loading" && <div className="view-only-loading-panel text-sm text-muted-foreground">{state.message}</div>}
      <div className="docx-stage bg-muted/35 p-4">
        <div ref={containerRef} className="docx-canvas" />
      </div>
    </ViewerShell>
  );
}

function SpreadsheetValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground/70" />;
  if (value instanceof Date) return <>{value.toLocaleDateString()}</>;
  return <>{String(value)}</>;
}

export function SpreadsheetViewer({ document, fileUrl }: { document: ReadResult; fileUrl: string }) {
  const [state, setState] = useState<ViewerState>({ status: "loading", message: "Loading spreadsheet..." });
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [activeSheet, setActiveSheet] = useState("");

  useEffect(() => {
    let cancelled = false;
    setWorkbook(null);
    setActiveSheet("");
    setState({ status: "loading", message: "Loading spreadsheet..." });

    const load = async () => {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(response.statusText || "Could not load spreadsheet");
      const data = await response.arrayBuffer();
      const nextWorkbook = XLSX.read(data, { cellDates: true, raw: false, type: "array" });
      if (cancelled) return;
      setWorkbook(nextWorkbook);
      setActiveSheet(nextWorkbook.SheetNames[0] || "");
      setState({ status: "ready", message: "" });
    };

    void load().catch((error) => {
      if (cancelled) return;
      setState({ status: "error", message: error instanceof Error ? error.message : "Could not open spreadsheet" });
    });

    return () => {
      cancelled = true;
    };
  }, [fileUrl]);

  const sheetModel = useMemo(() => {
    const sheet = activeSheet ? workbook?.Sheets[activeSheet] : null;
    const ref = sheet?.["!ref"];
    if (!sheet || !ref) {
      return {
        columnIndexes: [] as number[],
        rows: [] as unknown[][],
        totalCols: 0,
        totalRows: 0,
        truncated: false,
        visibleCols: 0,
        visibleRows: 0,
      };
    }
    const range = XLSX.utils.decode_range(ref);
    const totalRows = Math.max(0, range.e.r - range.s.r + 1);
    const totalCols = Math.max(0, range.e.c - range.s.c + 1);
    const visibleRows = Math.min(totalRows, SHEET_MAX_ROWS);
    const visibleCols = Math.min(totalCols, SHEET_MAX_COLS);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      blankrows: true,
      defval: "",
      header: 1,
      raw: false,
    }) as unknown[][];
    return {
      columnIndexes: Array.from({ length: visibleCols }, (_item, index) => index),
      rows: rows.slice(0, visibleRows),
      totalCols,
      totalRows,
      truncated: totalRows > visibleRows || totalCols > visibleCols,
      visibleCols,
      visibleRows,
    };
  }, [activeSheet, workbook]);

  return (
    <ViewerShell description={document.path} state={state} title={document.name}>
      {state.status === "loading" && <div className="view-only-loading-panel text-sm text-muted-foreground">{state.message}</div>}
      {workbook && (
        <div className="spreadsheet-viewer">
          <div className="sheet-tabs border-b px-3 py-2">
            {workbook.SheetNames.map((sheetName) => (
              <button
                key={sheetName}
                className={cn(
                  "h-8 rounded-md border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground",
                  sheetName === activeSheet && "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                )}
                type="button"
                onClick={() => setActiveSheet(sheetName)}
              >
                {sheetName}
              </button>
            ))}
          </div>
          {sheetModel.truncated && (
            <div className="sheet-status-bar border-b bg-warning px-3 py-2 text-xs text-warning-foreground">
              Showing {sheetModel.visibleRows} rows and {sheetModel.visibleCols} columns of {sheetModel.totalRows} rows and {sheetModel.totalCols} columns.
            </div>
          )}
          {sheetModel.totalRows === 0 || sheetModel.totalCols === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">This sheet is empty.</div>
          ) : (
            <div className="spreadsheet-grid-wrap">
              <table className="spreadsheet-grid">
                <thead>
                  <tr>
                    <th className="spreadsheet-corner" aria-label="row and column headers">
                      <FileText className="mx-auto h-3.5 w-3.5" />
                    </th>
                    {sheetModel.columnIndexes.map((columnIndex) => (
                      <th key={columnIndex}>{XLSX.utils.encode_col(columnIndex)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: sheetModel.visibleRows }, (_item, rowIndex) => {
                    const row = sheetModel.rows[rowIndex] || [];
                    return (
                      <tr key={rowIndex}>
                        <th>{rowIndex + 1}</th>
                        {sheetModel.columnIndexes.map((columnIndex) => (
                          <td key={columnIndex}>
                            <SpreadsheetValue value={row[columnIndex]} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </ViewerShell>
  );
}

export function HtmlViewer({
  document,
  fileUrl,
  markdownContext,
  onOpenDocument,
  vaultId,
}: {
  document: ReadResult;
  fileUrl: string;
  markdownContext?: MarkdownRenderContext;
  onOpenDocument: (path: string) => void;
  vaultId: string;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [state, setState] = useState<ViewerState>({ status: "loading", message: "Loading HTML..." });
  const [srcDoc, setSrcDoc] = useState("");

  useEffect(() => {
    let cancelled = false;
    setSrcDoc("");
    setState({ status: "loading", message: "Loading HTML..." });

    const load = async () => {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(response.statusText || "Could not load HTML");
      const html = await response.text();
      const preview = await buildHtmlPreviewSource(html, document.path, vaultId, markdownContext);
      if (cancelled) return;
      setSrcDoc(preview);
      setState({ status: "ready", message: "" });
    };

    void load().catch((error) => {
      if (cancelled) return;
      setState({ status: "error", message: error instanceof Error ? error.message : "Could not open HTML" });
    });

    return () => {
      cancelled = true;
    };
  }, [document.path, fileUrl, markdownContext, vaultId]);

  const handlePreviewLoad = () => {
    const frame = iframeRef.current;
    let frameDocument: Document | null = null;
    try {
      frameDocument = frame?.contentDocument || frame?.contentWindow?.document || null;
    } catch (_error) {
      frameDocument = null;
    }
    if (!frameDocument) return;

    frameDocument.addEventListener(
      "click",
      (event) => {
        const target = event.target as { closest?: (selector: string) => HTMLAnchorElement | null; parentElement?: Element } | null;
        const anchor =
          typeof target?.closest === "function"
            ? target.closest("a[data-docs-workbench-document-path]")
            : target?.parentElement?.closest<HTMLAnchorElement>("a[data-docs-workbench-document-path]") || null;
        const targetPath = anchor?.dataset.docsWorkbenchDocumentPath;
        if (!targetPath) return;
        event.preventDefault();
        event.stopPropagation();
        onOpenDocument(targetPath);
      },
      { capture: true },
    );
  };

  return (
    <ViewerShell description={document.path} state={state} title={document.name}>
      {state.status === "loading" && <div className="view-only-loading-panel text-sm text-muted-foreground">{state.message}</div>}
      {srcDoc && (
        <iframe
          className="html-preview-frame"
          onLoad={handlePreviewLoad}
          referrerPolicy="no-referrer"
          ref={iframeRef}
          sandbox="allow-same-origin"
          srcDoc={srcDoc}
          title={`HTML preview: ${document.name}`}
        />
      )}
    </ViewerShell>
  );
}

export function UnsupportedViewOnlyViewer({ document }: { document: ReadResult }) {
  return (
    <ViewerShell description={document.path} title={document.name}>
      <div className="p-4 text-sm text-muted-foreground">{rendererLabel(document.renderer)} rendering is not available.</div>
    </ViewerShell>
  );
}
