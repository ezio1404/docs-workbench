import { ChevronLeft, ChevronRight, Maximize2, PanelLeftClose, PanelLeftOpen, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

import { Button } from "@/components/ui/button";
import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ViewerState } from "@/components/view-only/types";
import type { ReadResult } from "@/lib/api";
import { cn } from "@/lib/utils";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PDF_MIN_ZOOM = 0.35;
const PDF_MAX_ZOOM = 2.5;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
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
        <Button
          size="icon"
          variant="secondary"
          disabled={pageNumber <= 1}
          title="Previous page"
          aria-label="Previous page"
          onClick={() => updatePage(pageNumber - 1)}
        >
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
        <Button
          size="icon"
          variant="secondary"
          disabled={!pageCount || pageNumber >= pageCount}
          title="Next page"
          aria-label="Next page"
          onClick={() => updatePage(pageNumber + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <div className="h-6 w-px bg-border" />
        <Button
          size="icon"
          variant="secondary"
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => setZoom((value) => clamp(value - 0.15, PDF_MIN_ZOOM, PDF_MAX_ZOOM))}
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <div className="min-w-14 text-center text-xs font-semibold text-muted-foreground">{Math.round(zoom * 100)}%</div>
        <Button
          size="icon"
          variant="secondary"
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => setZoom((value) => clamp(value + 0.15, PDF_MIN_ZOOM, PDF_MAX_ZOOM))}
        >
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
