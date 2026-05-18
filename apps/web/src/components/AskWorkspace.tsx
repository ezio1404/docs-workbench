import { Bot, ChevronDown, FileText, MessageSquarePlus, RefreshCw, Send, Settings2, Terminal, X } from "lucide-react";
import { useState, type CSSProperties } from "react";

import {
  AIChatPersonalizationControls,
  TONE_OPTIONS,
} from "@/components/AIChatPersonalizationControls";
import { ChatMessageList } from "@/components/ChatMessageList";
import { useAIChat, type AIChatWorkspace } from "@/components/AIChatProvider";
import { Button } from "@/components/ui/button";
import { agentAccent, agentDisplayName, sessionOptionLabel } from "@/lib/workbench";

function compactText(value: string, maxLength = 120) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 3)}...` : clean;
}

function basename(path: string) {
  return path.split("/").filter(Boolean).pop() || path;
}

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

function settingLabel(value: string) {
  return SETTING_LABELS[value] || value;
}

function contextLabel(workspace: AIChatWorkspace) {
  if (!workspace.ready || workspace.includedPaths.length === 0) return "No context";
  if (workspace.includedPaths.length === 1) return basename(workspace.includedPaths[0]);
  return `${workspace.includedPaths.length} files`;
}

function memoryLabel(workspace: AIChatWorkspace, includeMemory: boolean) {
  if (workspace.mode !== "reader") return "File memory off";
  return workspace.ready && includeMemory ? "File memory on" : "File memory off";
}

function ContextSummary({
  askModeLabel,
  includeMemory,
  selectedSessionTitle,
  settingsSummary,
  workspace,
}: {
  askModeLabel: string;
  includeMemory: boolean;
  selectedSessionTitle: string | null;
  settingsSummary: string;
  workspace: AIChatWorkspace;
}) {
  const [open, setOpen] = useState(false);
  const folder = workspace.contextFolder || (workspace.mode === "compare" ? "Compare set" : "No folder");
  const memory = memoryLabel(workspace, includeMemory);

  return (
    <div className="rounded-md border bg-muted/20 p-2 text-sm">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-muted-foreground">
          <span className="shrink-0 font-semibold text-foreground">Using:</span>
          <span className="min-w-0 truncate">{contextLabel(workspace)}</span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 truncate">{folder}</span>
          <span aria-hidden="true">·</span>
          <span>{memory}</span>
          <span aria-hidden="true">·</span>
          <span>{askModeLabel}</span>
        </div>
        <Button
          aria-expanded={open}
          className="min-h-7 h-7 px-2"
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
          <div className="min-w-0 rounded-md border bg-background px-2 py-1">
            <div className="font-semibold uppercase">Path</div>
            {workspace.includedPaths.length > 0 ? (
              <div className="mt-1 space-y-1">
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
              <div className="mt-1">No Reader or Compare context selected.</div>
            )}
          </div>
          <div className="min-w-0 rounded-md border bg-background px-2 py-1">
            <div className="font-semibold uppercase">Folder</div>
            <div className="mt-1 truncate" title={folder}>
              {folder}
            </div>
          </div>
          <div className="min-w-0 rounded-md border bg-background px-2 py-1">
            <div className="font-semibold uppercase">Memory</div>
            <div className="mt-1">{memory}</div>
          </div>
          <div className="min-w-0 rounded-md border bg-background px-2 py-1">
            <div className="font-semibold uppercase">Ask Mode</div>
            <div className="mt-1">{askModeLabel}</div>
          </div>
          <div className="min-w-0 rounded-md border bg-background px-2 py-1 md:col-span-2">
            <div className="font-semibold uppercase">Assistant Behavior</div>
            <div className="mt-1 truncate" title={settingsSummary}>
              {settingsSummary}
            </div>
          </div>
          {workspace.currentSection && (
            <div className="min-w-0 rounded-md border bg-background px-2 py-1">
              <div className="font-semibold uppercase">Section</div>
              <div className="mt-1 truncate" title={workspace.currentSection}>
                {workspace.currentSection}
              </div>
            </div>
          )}
          {workspace.selectedText && (
            <div className="min-w-0 rounded-md border bg-background px-2 py-1">
              <div className="font-semibold uppercase">Selection</div>
              <div className="mt-1 truncate" title={workspace.selectedText}>
                {compactText(workspace.selectedText)}
              </div>
            </div>
          )}
          {selectedSessionTitle && (
            <div className="min-w-0 rounded-md border bg-background px-2 py-1 md:col-span-2">
              <div className="font-semibold uppercase">Session</div>
              <div className="mt-1 truncate" title={selectedSessionTitle}>
                {selectedSessionTitle}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AskWorkspace() {
  const {
    patchSettings,
    previewPrompt,
    runPrompt,
    setIncludeMemory,
    setPrompt,
    setSelectedAgent,
    setSelectedSessionId,
    startNewSession,
    state,
    workspace,
  } = useAIChat();
  const selectedAgentInfo = state.agents.find((agent) => agent.alias === state.selectedAgent);
  const accent = agentAccent(state.selectedAgent);
  const accentStyle = { "--agent-accent": accent.hsl } as CSSProperties;
  const assistantName = agentDisplayName(state.selectedAgent);
  const askModeLabel = settingLabel(state.settings.tone);
  const settingsSummary = [
    settingLabel(state.settings.tone),
    settingLabel(state.settings.detail_level),
    settingLabel(state.settings.warmth),
    settingLabel(state.settings.learning_mode),
  ].join(" · ");

  return (
    <div className="flex h-full min-h-0 flex-col rounded-md border bg-background" style={accentStyle}>
      <div className="border-b p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <Bot className="h-5 w-5 text-[hsl(var(--agent-accent))]" />
              Ask
              <span className="rounded-full border border-[hsl(var(--agent-accent)/0.32)] bg-[hsl(var(--agent-accent)/0.10)] px-2 py-0.5 text-xs font-medium text-[hsl(var(--agent-accent))]">
                {accent.label}
              </span>
            </div>
          </div>
          <div className="text-sm text-muted-foreground">{workspace.contextLabel}</div>
        </div>

        <ContextSummary
          askModeLabel={askModeLabel}
          includeMemory={state.includeMemory}
          selectedSessionTitle={state.selectedSession?.title || null}
          settingsSummary={settingsSummary}
          workspace={workspace}
        />

        <div className="mt-3 rounded-md border border-[hsl(var(--agent-accent)/0.30)] bg-background p-3 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <select
                aria-label="AI provider"
                className="h-9 min-w-40 rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.28)]"
                disabled={state.busy}
                value={state.selectedAgent}
                onChange={(event) => setSelectedAgent(event.target.value)}
              >
                {state.agents.map((agent) => (
                  <option key={agent.alias} value={agent.alias}>
                    {agent.label}
                    {agent.available ? "" : " unavailable"}
                  </option>
                ))}
              </select>
              <select
                aria-label="AI session"
                className="h-9 min-w-[220px] flex-1 rounded-md border bg-background px-3 text-sm"
                disabled={state.busy}
                value={state.selectedSessionId}
                onChange={(event) => setSelectedSessionId(event.target.value)}
              >
                <option value="">Start a new session when I send</option>
                {state.sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {sessionOptionLabel(session)}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="secondary"
              className="text-[hsl(var(--agent-accent))] hover:bg-[hsl(var(--agent-accent)/0.10)]"
              disabled={!workspace.ready || state.busy}
              onClick={startNewSession}
            >
              <MessageSquarePlus className="h-4 w-4" />
              New session
            </Button>
          </div>

          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-w-[220px] flex-1 items-center gap-2 text-sm text-muted-foreground">
              <span className="shrink-0 font-medium text-foreground">Ask mode</span>
              <select
                className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
                disabled={state.busy}
                value={state.settings.tone}
                onChange={(event) => patchSettings({ tone: event.target.value })}
              >
                {TONE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex h-9 items-center gap-2 rounded-md border px-3 text-xs text-muted-foreground">
              <input
                checked={state.includeMemory}
                disabled={state.busy || workspace.mode !== "reader"}
                type="checkbox"
                onChange={(event) => setIncludeMemory(event.target.checked)}
              />
              Use memory from this file
            </label>
            <details className="relative">
              <summary
                className="flex h-9 min-w-0 cursor-pointer list-none items-center gap-2 rounded-md border bg-muted/20 px-3 text-xs outline-none hover:bg-muted/40 focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.24)] [&::-webkit-details-marker]:hidden"
                title="Assistant behavior settings"
              >
                <Settings2 className="h-4 w-4 shrink-0 text-[hsl(var(--agent-accent))]" />
                <span className="shrink-0 font-semibold text-foreground">Behavior</span>
                <span className="hidden min-w-0 truncate text-muted-foreground xl:inline">{settingsSummary}</span>
                <span className="shrink-0 font-medium text-[hsl(var(--agent-accent))]">Edit</span>
              </summary>
              <div className="absolute right-0 top-10 z-30 w-[28rem] max-w-[calc(100vw-2rem)] rounded-md border bg-background p-2 shadow-lg">
                <AIChatPersonalizationControls settings={state.settings} onSettingsChange={patchSettings} />
              </div>
            </details>
          </div>

          <textarea
            className="min-h-32 w-full resize-none rounded-md border border-[hsl(var(--agent-accent)/0.30)] bg-background p-3 text-sm outline-none ring-offset-background focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.24)]"
            disabled={state.busy}
            placeholder={workspace.ready ? `Ask ${assistantName} about this context...` : "Open a file or run Compare first"}
            value={state.prompt}
            onChange={(event) => setPrompt(event.target.value)}
          />
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" disabled={!workspace.ready || state.busy || !state.prompt.trim()} onClick={previewPrompt}>
              <Terminal className="h-4 w-4" />
              Preview
            </Button>
            <Button
              className="border-[hsl(var(--agent-accent))] bg-[hsl(var(--agent-accent))] text-white hover:bg-[hsl(var(--agent-accent)/0.88)]"
              disabled={!workspace.ready || state.busy || !state.prompt.trim() || !state.selectedAgent}
              onClick={runPrompt}
            >
              {state.busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {state.busy ? "Thinking" : "Send"}
            </Button>
          </div>
        </div>

        {selectedAgentInfo && !selectedAgentInfo.available && (
          <div className="mt-2 rounded-md border border-warning bg-warning px-2 py-1 text-xs text-warning-foreground">
            {selectedAgentInfo.label} is configured as `{selectedAgentInfo.command.join(" ") || "missing command"}` but is not available on PATH.
          </div>
        )}
        {state.error && <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</div>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <ChatMessageList
          messages={state.messages}
          empty={
            <div className="rounded-md border bg-muted/20 p-4 text-sm text-muted-foreground">
              <div className="font-medium text-foreground">No messages yet</div>
            </div>
          }
        />
      </div>
    </div>
  );
}
