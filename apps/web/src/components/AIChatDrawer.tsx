import { AlertCircle, Bot, MessageSquarePlus, RefreshCw, Send, Settings2, Terminal, X } from "lucide-react";
import type { CSSProperties } from "react";

import { AIChatContextSummary, settingLabel } from "@/components/AIChatContextSummary";
import { AIChatPersonalizationControls } from "@/components/AIChatPersonalizationControls";
import { ChatMessageList } from "@/components/ChatMessageList";
import { Button } from "@/components/ui/button";
import type { AIChatWorkspace } from "@/features/ai/aiChatTypes";
import type {
  AgentInfo,
  AIChatSettings,
  AIMemoryReadResult,
  AIPackResult,
  AISessionReadResult,
  AISessionSummary,
} from "@/lib/api";
import {
  agentAccent,
  type AIChatMessage,
  sessionOptionLabel,
} from "@/lib/workbench";
import { cn } from "@/lib/utils";

export function AIChatDrawer({
  agents,
  busy,
  error,
  includeMemory,
  memory,
  messages,
  onAgentChange,
  onClose,
  onIncludeMemoryChange,
  onNewSession,
  onPreview,
  onPromptChange,
  onRun,
  onSettingsChange,
  onSessionChange,
  open,
  pack,
  prompt,
  selectedAgent,
  selectedSession,
  selectedSessionId,
  sessions,
  settings,
  workspace,
}: {
  agents: AgentInfo[];
  busy: boolean;
  error: string;
  includeMemory: boolean;
  memory: AIMemoryReadResult | null;
  messages: AIChatMessage[];
  onAgentChange: (value: string) => void;
  onClose: () => void;
  onIncludeMemoryChange: (value: boolean) => void;
  onNewSession: () => void;
  onPreview: () => void;
  onPromptChange: (value: string) => void;
  onRun: () => void;
  onSettingsChange: (value: Partial<AIChatSettings>) => void;
  onSessionChange: (value: string) => void;
  open: boolean;
  pack: AIPackResult | null;
  prompt: string;
  selectedAgent: string;
  selectedSession: AISessionReadResult | null;
  selectedSessionId: string;
  sessions: AISessionSummary[];
  settings: AIChatSettings;
  workspace: AIChatWorkspace;
}) {
  const selectedAgentInfo = agents.find((agent) => agent.alias === selectedAgent);
  const accent = agentAccent(selectedAgent);
  const accentStyle = { "--agent-accent": accent.hsl } as CSSProperties;
  const askModeLabel = settingLabel(settings.tone);
  const settingsSummary = [
    settingLabel(settings.tone),
    settingLabel(settings.detail_level),
    settingLabel(settings.warmth),
    settingLabel(settings.learning_mode),
  ].join(" · ");

  return (
    <aside
      style={accentStyle}
      className={cn(
        "fixed inset-y-0 right-0 z-50 grid w-full max-w-[460px] grid-rows-[auto_minmax(0,1fr)_auto] border-l border-[hsl(var(--agent-accent)/0.38)] bg-background shadow-2xl transition-transform duration-200",
        open ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
      aria-hidden={!open}
    >
      <div className="border-b p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Bot className="h-4 w-4 text-[hsl(var(--agent-accent))]" />
              AI Chat
              <span className="rounded-full border border-[hsl(var(--agent-accent)/0.32)] bg-[hsl(var(--agent-accent)/0.10)] px-2 py-0.5 text-[11px] font-medium text-[hsl(var(--agent-accent))]">
                {accent.label}
              </span>
            </div>
            <div className="mt-1 truncate text-xs text-muted-foreground">{workspace.contextLabel}</div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close AI chat">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <AIChatContextSummary
          askModeLabel={askModeLabel}
          className="mt-3"
          includeMemory={includeMemory}
          selectedSessionTitle={selectedSession?.title || null}
          settingsSummary={settingsSummary}
          workspace={workspace}
        />
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <select
            className="h-9 min-w-0 rounded-md border border-[hsl(var(--agent-accent)/0.45)] bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.28)]"
            disabled={busy}
            value={selectedAgent}
            onChange={(event) => onAgentChange(event.target.value)}
          >
            {agents.map((agent) => (
              <option key={agent.alias} value={agent.alias}>
                {agent.label}
                {agent.available ? "" : " unavailable"}
              </option>
            ))}
          </select>
          <label className="flex h-9 items-center gap-2 rounded-md border px-3 text-xs text-muted-foreground">
            <input
              checked={includeMemory}
              disabled={busy || workspace.mode !== "reader"}
              type="checkbox"
              onChange={(event) => onIncludeMemoryChange(event.target.checked)}
            />
            Memory: selected file
          </label>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <select
            className="h-9 min-w-0 rounded-md border bg-background px-3 text-sm"
            disabled={busy}
            value={selectedSessionId}
            onChange={(event) => onSessionChange(event.target.value)}
          >
            <option value="">New session on send</option>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {sessionOptionLabel(session)}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            size="icon"
            className="border-[hsl(var(--agent-accent)/0.38)] text-[hsl(var(--agent-accent))] hover:bg-[hsl(var(--agent-accent)/0.10)]"
            disabled={!workspace.ready || busy}
            onClick={onNewSession}
            aria-label="Start new AI session"
            title="Start new AI session"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </Button>
        </div>
        <div className="mt-2 truncate rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
          {selectedSession
            ? `${selectedSession.message_count} message${selectedSession.message_count === 1 ? "" : "s"} · ${selectedSession.session_path}`
            : "No saved session selected."}
        </div>
        <details className="mt-2 rounded-md border bg-background p-2" open>
          <summary className="cursor-pointer text-xs font-semibold uppercase text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Settings2 className="h-3.5 w-3.5" />
              Settings
            </span>
          </summary>
          <div className="mt-2">
            <AIChatPersonalizationControls settings={settings} onSettingsChange={onSettingsChange} />
          </div>
        </details>
        {selectedAgentInfo && !selectedAgentInfo.available && (
          <div className="mt-2 rounded-md border border-warning bg-warning px-2 py-1 text-xs text-warning-foreground">
            {selectedAgentInfo.label} is configured as `{selectedAgentInfo.command.join(" ") || "missing command"}` but is not available on PATH.
          </div>
        )}
      </div>

      <div className="min-h-0 overflow-auto p-3">
        <ChatMessageList
          messages={messages}
          empty={
            <div className="flex min-h-[180px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-6 text-center text-sm text-muted-foreground">
              Ask about the active context. Reader sends only the opened file; Compare sends only the compared files.
            </div>
          }
        />

        <div className="mt-4 space-y-3">
          {pack && (
            <details className="rounded-md border bg-background p-3 text-sm">
              <summary className="cursor-pointer font-medium">Prompt preview</summary>
              <div className="mt-2 text-xs text-muted-foreground">{pack.included_paths.length} path(s) included</div>
              <div className="mt-1 text-xs text-muted-foreground">
                Tone: {pack.settings.tone} · Detail: {pack.settings.detail_level} · Learning: {pack.settings.learning_mode}
              </div>
              {pack.session && <div className="mt-1 truncate text-xs text-muted-foreground">Session: {pack.session.title}</div>}
              <pre className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs">
                <code>{pack.context_markdown}</code>
              </pre>
            </details>
          )}
          {workspace.mode === "reader" && memory && (
            <details className="rounded-md border bg-background p-3 text-sm">
              <summary className="cursor-pointer font-medium">
                {memory.exists ? "Selected-file memory" : "Selected-file memory will be created"}
              </summary>
              <div className="mt-2 truncate text-xs text-muted-foreground">{memory.memory_path}</div>
              {memory.exists && (
                <pre className="mt-2 max-h-56 overflow-auto rounded-md bg-muted p-3 text-xs">
                  <code>{memory.content}</code>
                </pre>
              )}
            </details>
          )}
        </div>
      </div>

      <div className="border-t p-3">
        {error && (
          <div className="mb-2 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 whitespace-pre-wrap break-words">{error}</div>
          </div>
        )}
        <textarea
          className="min-h-24 w-full resize-none rounded-md border bg-background p-3 text-sm outline-none ring-offset-background focus:ring-2 focus:ring-ring"
          disabled={busy}
          placeholder={workspace.ready ? "Ask about this context..." : "Open a file or run Compare first"}
          value={prompt}
          onChange={(event) => onPromptChange(event.target.value)}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <Button variant="secondary" disabled={!workspace.ready || busy || !prompt.trim()} onClick={onPreview}>
            <Terminal className="h-4 w-4" />
            Preview
          </Button>
          <Button
            className="border-[hsl(var(--agent-accent))] bg-[hsl(var(--agent-accent))] text-white hover:bg-[hsl(var(--agent-accent)/0.88)]"
            disabled={!workspace.ready || busy || !prompt.trim() || !selectedAgent}
            onClick={onRun}
          >
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {busy ? "Thinking" : "Send"}
          </Button>
        </div>
      </div>
    </aside>
  );
}
