import { useEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ViewerState } from "@/components/view-only/types";
import type { ReadResult } from "@/lib/api";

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
