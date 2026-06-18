import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

// Shared "nothing here yet" treatment so empty panels (tree, connections,
// comments) read as designed states rather than bare sentences: a softly
// tinted icon, a short title, and an optional guiding hint.
export function EmptyState({
  icon: Icon,
  title,
  hint,
  className,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-md border border-dashed bg-muted/30 px-4 py-6 text-center",
        className,
      )}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <div className="text-sm font-semibold text-foreground">{title}</div>
      {hint && <p className="max-w-[28ch] text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
