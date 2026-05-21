import { BookOpen, ChevronDown, FileText, Folder, TextQuote, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { AIChatWorkspace } from "@/features/ai/aiChatTypes";
import { Button } from "@/components/ui/button";
import { compactChipText } from "@/lib/workbench";
import { cn } from "@/lib/utils";

const SETTING_LABELS: Record<string, string> = {
  answer_first: "Answer first",
  balanced: "Balanced",
  brief: "Brief",
  concise: "Concise",
  cto: "CTO",
  deep: "Deep",
  default: "Default",
  detailed: "Detailed",
  direct: "Direct",
  encouraging: "Encouraging",
  guided: "Guided learning",
  headers_lists: "Headers & Lists",
  mentor: "Mentor",
  neutral: "Neutral",
  off: "Off",
  restrained: "Restrained",
  review: "Review",
  warm: "Warm",
};

export function settingLabel(value: string) {
  return SETTING_LABELS[value] || value;
}

function basename(path: string) {
  return path.split("/").filter(Boolean).pop() || path;
}

function contextPathLabel(workspace: AIChatWorkspace) {
  if (!workspace.ready || workspace.includedPaths.length === 0) return "No AI context";
  if (workspace.subject?.name) return workspace.subject.name;
  if (workspace.includedPaths.length === 1) return basename(workspace.includedPaths[0]);
  return `${workspace.includedPaths.length} files`;
}

function contextFolderLabel(workspace: AIChatWorkspace) {
  return workspace.subject?.folder || workspace.contextFolder || (workspace.mode === "compare" ? "Compare set" : "No folder");
}

function memoryLabel(workspace: AIChatWorkspace, includeMemory: boolean) {
  if (workspace.mode !== "reader") return "File memory off";
  return workspace.ready && includeMemory ? "File memory on" : "File memory off";
}

function DetailBlock({
  children,
  label,
  wide,
}: {
  children: ReactNode;
  label: string;
  wide?: boolean;
}) {
  return (
    <div className={cn("min-w-0 rounded-md border bg-background px-2 py-1", wide && "md:col-span-2")}>
      <div className="font-semibold uppercase">{label}</div>
      <div className="mt-1 min-w-0">{children}</div>
    </div>
  );
}

export function AIChatContextSummary({
  askModeLabel,
  className,
  includeMemory,
  selectedSessionTitle,
  settingsSummary,
  workspace,
}: {
  askModeLabel: string;
  className?: string;
  includeMemory: boolean;
  selectedSessionTitle: string | null;
  settingsSummary: string;
  workspace: AIChatWorkspace;
}) {
  const [open, setOpen] = useState(false);
  const folder = contextFolderLabel(workspace);
  const memory = memoryLabel(workspace, includeMemory);
  const section = workspace.currentSection || workspace.subject?.headingTitle || null;
  const selectedText = workspace.selectedText || workspace.subject?.selectedText || null;

  return (
    <div className={cn("rounded-md border bg-muted/20 p-2 text-sm", className)}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-muted-foreground">
          <span className="shrink-0 font-semibold text-foreground">Context</span>
          <span className="inline-flex min-w-0 max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2 py-1">
            <FileText className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--agent-accent))]" />
            <span className="truncate">{contextPathLabel(workspace)}</span>
          </span>
          <span className="inline-flex min-w-0 max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2 py-1">
            <Folder className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{folder}</span>
          </span>
          {section && (
            <span className="inline-flex min-w-0 max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2 py-1">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{section}</span>
            </span>
          )}
          {selectedText && (
            <span className="inline-flex min-w-0 max-w-[360px] items-center gap-1 truncate rounded-full border bg-background px-2 py-1">
              <TextQuote className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{compactChipText(selectedText)}</span>
            </span>
          )}
          <span className="rounded-full border bg-background px-2 py-1">{memory}</span>
          <span className="rounded-full border bg-background px-2 py-1">{askModeLabel}</span>
        </div>
        <Button
          aria-expanded={open}
          className="h-7 min-h-7 px-2"
          size="sm"
          type="button"
          variant="ghost"
          onClick={() => setOpen((value) => !value)}
        >
          Details
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </Button>
      </div>
      {open && (
        <div className="mt-2 grid gap-2 border-t pt-2 text-xs text-muted-foreground md:grid-cols-2">
          <DetailBlock label="Path">
            {workspace.includedPaths.length > 0 ? (
              <div className="space-y-1">
                {workspace.includedPaths.map((path) => (
                  <div key={path} className="flex min-w-0 items-center gap-1">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--agent-accent))]" />
                    <span className="min-w-0 flex-1 truncate" title={path}>
                      {path}
                    </span>
                    <button
                      aria-label={`Remove ${path} from Ask context`}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground"
                      title="Remove from Ask context"
                      type="button"
                      onClick={() => workspace.onRemoveIncludedPath(path)}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div>No Reader or Compare context selected.</div>
            )}
          </DetailBlock>
          <DetailBlock label="Folder">
            <div className="truncate" title={folder}>
              {folder}
            </div>
          </DetailBlock>
          <DetailBlock label="Memory">{memory}</DetailBlock>
          <DetailBlock label="Ask Mode">{askModeLabel}</DetailBlock>
          <DetailBlock label="Assistant Behavior" wide>
            <div className="truncate" title={settingsSummary}>
              {settingsSummary}
            </div>
          </DetailBlock>
          {section && (
            <DetailBlock label="Section">
              <div className="truncate" title={section}>
                {section}
              </div>
            </DetailBlock>
          )}
          {selectedText && (
            <DetailBlock label="Selection">
              <div className="truncate" title={selectedText}>
                {compactChipText(selectedText)}
              </div>
            </DetailBlock>
          )}
          {selectedSessionTitle && (
            <DetailBlock label="Session" wide>
              <div className="truncate" title={selectedSessionTitle}>
                {selectedSessionTitle}
              </div>
            </DetailBlock>
          )}
        </div>
      )}
    </div>
  );
}
