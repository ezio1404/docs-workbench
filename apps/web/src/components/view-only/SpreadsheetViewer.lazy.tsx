import { Suspense, lazy } from "react";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ReadResult } from "@/lib/api";

const SpreadsheetViewerImpl = lazy(() =>
  import("@/components/view-only/SpreadsheetViewer").then((m) => ({ default: m.SpreadsheetViewer })),
);

export function SpreadsheetViewer(props: { document: ReadResult; fileUrl: string }) {
  return (
    <Suspense fallback={<SpreadsheetViewerFallback document={props.document} />}>
      <SpreadsheetViewerImpl {...props} />
    </Suspense>
  );
}

function SpreadsheetViewerFallback({ document }: { document: ReadResult }) {
  return (
    <ViewerShell
      description={document.path}
      state={{ status: "loading", message: "Loading spreadsheet viewer..." }}
      title={document.name}
    >
      <div className="view-only-loading-panel text-sm text-muted-foreground">Loading spreadsheet viewer...</div>
    </ViewerShell>
  );
}
