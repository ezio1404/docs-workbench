import { type HandoffLineage, pageLabel } from "@/lib/workbench";

export function LineageNotice({ lineage }: { lineage: HandoffLineage | null }) {
  if (!lineage) return null;
  return (
    <div className="mb-3 rounded-md border bg-muted/35 px-3 py-2 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{pageLabel(lineage.fromPage)}</span>
      <span className="px-1">-&gt;</span>
      <span className="font-medium text-foreground">{pageLabel(lineage.toPage)}</span>
      <span className="px-2">|</span>
      <span className="truncate">{lineage.detail || lineage.subjectPath}</span>
    </div>
  );
}
