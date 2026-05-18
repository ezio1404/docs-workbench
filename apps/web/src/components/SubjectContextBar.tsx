import { BookOpen, FileText, Folder, TextQuote } from "lucide-react";

import { type CurrentSubject, compactChipText } from "@/lib/workbench";

export function SubjectContextBar({
  subject,
  viewOnly,
}: {
  subject: CurrentSubject | null;
  viewOnly: boolean;
}) {
  const sourceLabel = !subject ? "" : subject.source === "." ? "root" : subject.source;
  return (
    <div className="flex h-12 min-h-12 items-center gap-2 overflow-hidden border-t bg-muted/25 px-3 text-xs">
      <span className="shrink-0 font-semibold uppercase text-muted-foreground">Context</span>
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        {subject ? (
          <>
            <span className="inline-flex min-w-0 max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1 font-medium">
              <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate">{subject.name}</span>
            </span>
            <span className="inline-flex min-w-0 max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1 text-muted-foreground">
              <Folder className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {sourceLabel}
                {subject.folder && subject.folder !== "." ? ` / ${subject.folder}` : ""}
              </span>
            </span>
            {subject.headingTitle && (
              <span className="inline-flex min-w-0 max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1 text-muted-foreground">
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{subject.headingTitle}</span>
                {subject.headingLine && (
                  <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                    line {subject.headingLine}
                  </span>
                )}
              </span>
            )}
            {subject.selectedText && (
              <span className="inline-flex min-w-0 max-w-[360px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1 text-muted-foreground">
                <TextQuote className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{compactChipText(subject.selectedText)}</span>
              </span>
            )}
            {viewOnly && (
              <span className="inline-flex rounded-full border bg-muted px-2.5 py-1 font-medium text-muted-foreground">
                View-only
              </span>
            )}
          </>
        ) : (
          <span className="rounded-full border bg-background px-2.5 py-1 text-muted-foreground">No document selected</span>
        )}
      </div>
    </div>
  );
}
