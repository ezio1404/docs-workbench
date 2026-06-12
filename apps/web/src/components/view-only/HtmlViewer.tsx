import { useEffect, useRef, useState } from "react";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import { buildHtmlPreviewSource } from "@/components/view-only/htmlPreview";
import type { ViewerState } from "@/components/view-only/types";
import type { ReadResult } from "@/lib/api";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";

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
