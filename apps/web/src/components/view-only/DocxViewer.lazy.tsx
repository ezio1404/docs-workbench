import { Suspense, lazy } from "react";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ReadResult } from "@/lib/api";

const DocxViewerImpl = lazy(() =>
  import("@/components/view-only/DocxViewer").then((m) => ({ default: m.DocxViewer })),
);

export function DocxViewer(props: { document: ReadResult; fileUrl: string }) {
  return (
    <Suspense fallback={<DocxViewerFallback document={props.document} />}>
      <DocxViewerImpl {...props} />
    </Suspense>
  );
}

function DocxViewerFallback({ document }: { document: ReadResult }) {
  return (
    <ViewerShell
      description={document.path}
      state={{ status: "loading", message: "Loading DOCX viewer..." }}
      title={document.name}
    >
      <div className="view-only-loading-panel text-sm text-muted-foreground">Loading DOCX viewer...</div>
    </ViewerShell>
  );
}
