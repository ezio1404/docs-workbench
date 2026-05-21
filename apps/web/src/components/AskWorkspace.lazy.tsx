import { Suspense, lazy } from "react";

const AskWorkspaceImpl = lazy(() =>
  import("@/components/AskWorkspace").then((m) => ({ default: m.AskWorkspace })),
);

export function AskWorkspace() {
  return (
    <Suspense fallback={<WorkspaceLazyFallback label="Loading Ask workspace..." />}>
      <AskWorkspaceImpl />
    </Suspense>
  );
}

function WorkspaceLazyFallback({ label }: { label: string }) {
  return (
    <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-8 text-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}
