import { Bot, MessageSquarePlus, RefreshCw, Send, Settings2, Terminal } from "lucide-react";
import { useState, type CSSProperties } from "react";

import {
  AIChatPersonalizationControls,
  TONE_OPTIONS,
} from "@/components/AIChatPersonalizationControls";
import { AIChatContextSummary, settingLabel } from "@/components/AIChatContextSummary";
import { AskSourcesPanel } from "@/components/AskSourcesPanel";
import { ChatMessageList } from "@/components/ChatMessageList";
import { useAIChat } from "@/components/AIChatProvider";
import { Button } from "@/components/ui/button";
import { BOARD_HANDOFF, useArrivalHandoff, type AskHandoff } from "@/features/board/citation";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AIChatSettings, Citation } from "@/lib/api";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";
import { agentAccent, agentDisplayName, sessionOptionLabel } from "@/lib/workbench";

function BehaviorSettingsPopover({
  onSettingsChange,
  settings,
  settingsSummary,
}: {
  onSettingsChange: (value: Partial<AIChatSettings>) => void;
  settings: AIChatSettings;
  settingsSummary: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          aria-expanded={open}
          className="flex h-8 min-h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-md border bg-muted/20 px-2 text-xs outline-none hover:bg-muted/40 focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.24)]"
          title="Assistant behavior settings"
          type="button"
        >
          <Settings2 className="h-4 w-4 shrink-0 text-[hsl(var(--agent-accent))]" />
          <span className="shrink-0 font-semibold text-foreground">Behavior</span>
          <span className="hidden min-w-0 truncate text-muted-foreground 2xl:inline">{settingsSummary}</span>
          <span className="shrink-0 font-medium text-[hsl(var(--agent-accent))]">Edit</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="w-[28rem] max-w-[calc(100vw-2rem)] p-2">
        <AIChatPersonalizationControls settings={settings} onSettingsChange={onSettingsChange} />
      </PopoverContent>
    </Popover>
  );
}

export function AskWorkspace() {
  const {
    patchSettings,
    previewPrompt,
    runPrompt,
    setGrounding,
    setIncludeMemory,
    setPrompt,
    setSelectedAgent,
    setSelectedSessionId,
    startNewSession,
    state,
    workspace,
  } = useAIChat();
  const ctx = useWorkspaceRouteContext();
  // Board "Ask (n)": ground on the selected cards and start the prompt. After
  // the commit's effects: the provider (a parent, so its effects run after
  // ours) resets grounding when the context settles in that same commit.
  useArrivalHandoff<AskHandoff>(BOARD_HANDOFF.ask, Boolean(ctx?.urlSyncReady), (pending) =>
    queueMicrotask(() => {
      setGrounding(pending.citations);
      setPrompt(pending.prompt);
    }),
  );
  // Reuse the reader's tab-open (opens + activates the doc, navigating to the
  // Reader) with the citation's heading queued on the pending-heading channel —
  // the reader scrolls to it on arrival and reflects the doc in the URL.
  function openCitation(citation: Citation) {
    ctx?.reader.onOpenTabAtHeading(citation.path, citation.heading_slug ?? null);
  }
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
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-md border bg-background" style={accentStyle}>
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

        <AIChatContextSummary
          askModeLabel={askModeLabel}
          includeMemory={state.includeMemory}
          selectedSessionTitle={state.selectedSession?.title || null}
          settingsSummary={settingsSummary}
          workspace={workspace}
        />

        {selectedAgentInfo && !selectedAgentInfo.available && (
          <div className="mt-2 rounded-md border border-warning bg-warning px-2 py-1 text-xs text-warning-foreground">
            {selectedAgentInfo.label} is configured as `{selectedAgentInfo.command.join(" ") || "missing command"}` but is not available on PATH.
          </div>
        )}
        {state.error && <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</div>}
      </div>

      <div className="min-h-0 space-y-3 overflow-y-auto p-3">
        <AskSourcesPanel
          vaultId={workspace.vaultId}
          defaultQuery={state.prompt}
          contextFolder={workspace.contextFolder}
          readerPath={workspace.readerPath}
          groundedCount={state.grounding?.length ?? 0}
          onOpen={openCitation}
          onUseAsContext={setGrounding}
        />
        {state.grounding && state.grounding.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-[hsl(var(--agent-accent)/0.32)] bg-[hsl(var(--agent-accent)/0.08)] px-3 py-1.5 text-xs">
            <span className="text-[hsl(var(--agent-accent))]">
              The answer will cite {state.grounding.length} retrieved {state.grounding.length === 1 ? "passage" : "passages"}.
            </span>
            <button
              type="button"
              className="font-medium text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => setGrounding(null)}
            >
              Clear
            </button>
          </div>
        )}
        <ChatMessageList
          messages={state.messages}
          empty={
            <div className="rounded-md border bg-muted/20 p-4 text-sm text-muted-foreground">
              <div className="font-medium text-foreground">No messages yet</div>
            </div>
          }
        />
      </div>

      <div className="border-t bg-background p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)]">
        <div className="w-full overflow-hidden rounded-md border border-[hsl(var(--agent-accent)/0.30)] bg-background shadow-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 border-b bg-muted/20 p-2 xl:flex-nowrap">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1 lg:flex-nowrap">
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">Agent</span>
              <select
                aria-label="AI provider"
                className="h-8 w-36 min-w-0 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.28)]"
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
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">Session</span>
              <select
                aria-label="AI session"
                // min-w-0 so a long auto-generated session title can shrink instead
                // of pushing Mode/Behavior off the row; max-w caps its growth (QA #7).
                className="h-8 min-w-0 max-w-[16rem] flex-1 truncate rounded-md border bg-background px-2 text-sm"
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
              <Button
                variant="secondary"
                className="h-8 min-h-8 px-2 text-[hsl(var(--agent-accent))] hover:bg-[hsl(var(--agent-accent)/0.10)]"
                disabled={!workspace.ready || state.busy}
                onClick={startNewSession}
              >
                <MessageSquarePlus className="h-4 w-4" />
                New
              </Button>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1">
              <label className="flex h-8 items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  checked={state.includeMemory}
                  disabled={state.busy || workspace.mode !== "reader"}
                  type="checkbox"
                  onChange={(event) => setIncludeMemory(event.target.checked)}
                />
                Memory
              </label>
              <label className="flex h-8 items-center gap-1.5 text-xs text-muted-foreground">
                <span className="shrink-0 font-semibold">Mode</span>
                <select
                  className="h-8 w-32 min-w-0 rounded-md border bg-background px-2 text-sm text-foreground"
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
              <BehaviorSettingsPopover settings={state.settings} settingsSummary={settingsSummary} onSettingsChange={patchSettings} />
            </div>
          </div>

          <textarea
            className="min-h-28 w-full resize-none border-0 bg-background p-3 text-sm outline-none ring-offset-background focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.24)]"
            disabled={state.busy}
            placeholder={workspace.ready ? `Ask ${assistantName} about this context...` : "Open a file or run Compare first"}
            value={state.prompt}
            onChange={(event) => setPrompt(event.target.value)}
          />
          <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/10 p-2">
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
      </div>
    </div>
  );
}
