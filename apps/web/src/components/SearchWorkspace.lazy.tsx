import { Suspense, lazy, type ComponentProps } from "react";
import type { SearchWorkspace as SearchWorkspaceComponent } from "@/components/SearchWorkspace";

const SearchWorkspaceImpl = lazy(() =>
  import("@/components/SearchWorkspace").then((m) => ({ default: m.SearchWorkspace })),
);

export function SearchWorkspace(props: ComponentProps<typeof SearchWorkspaceComponent>) {
  return (
    <Suspense fallback={<WorkspaceLazyFallback label="Loading search workspace..." />}>
      <SearchWorkspaceImpl {...props} />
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
