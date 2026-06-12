import { Suspense, lazy } from "react";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ReadResult } from "@/lib/api";

const PdfViewerImpl = lazy(() =>
  import("@/components/view-only/PdfViewer").then((m) => ({ default: m.PdfViewer })),
);

export function PdfViewer(props: { document: ReadResult; fileUrl: string }) {
  return (
    <Suspense fallback={<PdfViewerFallback document={props.document} />}>
      <PdfViewerImpl {...props} />
    </Suspense>
  );
}

function PdfViewerFallback({ document }: { document: ReadResult }) {
  return (
    <ViewerShell
      description={document.path}
      state={{ status: "loading", message: "Loading PDF viewer..." }}
      title={document.name}
    >
      <div className="view-only-loading-panel text-sm text-muted-foreground">Loading PDF viewer...</div>
    </ViewerShell>
  );
}
