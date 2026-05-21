import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from "react";
import { PanelRightOpen } from "lucide-react";

import { AIChatDrawer } from "@/components/AIChatDrawer";
import { Button } from "@/components/ui/button";
import { readerResourceKey, useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import {
  createAiSession,
  getAiAgents,
  getAiSession,
  listAiSessions,
  packAiContext,
  runAiAgentStream,
  type AgentInfo,
  type AIChatSettings,
  type AIMemoryReadResult,
  type AIPackRequest,
  type AIPackResult,
  type AIRunResult,
  type AISessionReadResult,
  type AISessionSummary,
} from "@/lib/api";
import {
  agentDisplayName,
  type AIChatMessage,
  type AIContextMode,
  chatMessageId,
  sessionMatchesWorkspace,
  sessionMessagesToChat,
} from "@/lib/workbench";

export type AIChatWorkspace = {
  vaultId: string;
  mode: AIContextMode;
  includedPaths: string[];
  ready: boolean;
  contextFolder: string | null;
  contextLabel: string;
  currentSection: string | null;
  selectedText: string | null;
  readerPath: string | null;
  title: string;
  promptPrefill: string | null;
  promptPrefillKey: string | null;
  onRemoveIncludedPath: (path: string) => void;
  resetKey: string;
};

type AIChatState = {
  open: boolean;
  agents: AgentInfo[];
  selectedAgent: string;
  includeMemory: boolean;
  settings: AIChatSettings;
  prompt: string;
  messages: AIChatMessage[];
  memory: AIMemoryReadResult | null;
  sessions: AISessionSummary[];
  sessionsLoaded: boolean;
  selectedSessionId: string;
  selectedSession: AISessionReadResult | null;
  pack: AIPackResult | null;
  runLog: { id: string; stream: "stdout" | "stderr"; text: string }[];
  busy: boolean;
  error: string;
};

type AIChatAction =
  | { type: "open_changed"; open: boolean }
  | { type: "agents_loaded"; agents: AgentInfo[] }
  | { type: "selected_agent_changed"; agent: string }
  | { type: "include_memory_changed"; includeMemory: boolean }
  | { type: "settings_patched"; settings: Partial<AIChatSettings> }
  | { type: "prompt_changed"; prompt: string }
  | { type: "context_reset"; close: boolean }
  | { type: "memory_loaded"; memory: AIMemoryReadResult | null }
  | { type: "sessions_loaded"; sessions: AISessionSummary[] }
  | { type: "selected_session_id_changed"; sessionId: string }
  | { type: "session_loaded"; session: AISessionReadResult }
  | { type: "session_load_failed" }
  | { type: "session_created"; session: AISessionReadResult }
  | { type: "busy_changed"; busy: boolean }
  | { type: "error_changed"; error: string }
  | { type: "pack_loaded"; pack: AIPackResult }
  | { type: "preview_loaded"; pack: AIPackResult; message: AIChatMessage }
  | { type: "run_started"; prompt: string; assistantId: string; agentLabel: string; startedAt: number }
  | { type: "run_log_appended"; stream: "stdout" | "stderr"; text: string }
  | { type: "assistant_delta"; assistantId: string; text: string }
  | { type: "run_result"; assistantId: string; pack: AIPackResult; text: string; detail: string }
  | { type: "run_failed"; assistantId?: string; message: string };

type AIChatContextValue = {
  state: AIChatState;
  workspace: AIChatWorkspace;
  openDrawer: () => void;
  closeDrawer: () => void;
  setSelectedAgent: (value: string) => void;
  setIncludeMemory: (value: boolean) => void;
  setPrompt: (value: string) => void;
  patchSettings: (value: Partial<AIChatSettings>) => void;
  setSelectedSessionId: (value: string) => void;
  startNewSession: () => void;
  previewPrompt: () => void;
  runPrompt: () => void;
};

const DEFAULT_AGENTS: AgentInfo[] = [
  { alias: "cc", label: "Claude Code", available: false, command: ["claude"] },
  { alias: "codex", label: "Codex", available: false, command: ["codex", "exec", "-"] },
  { alias: "gemini", label: "Gemini", available: false, command: ["gemini"] },
];

const INITIAL_STATE: AIChatState = {
  open: false,
  agents: DEFAULT_AGENTS,
  selectedAgent: "cc",
  includeMemory: true,
  settings: {
    detail_level: "balanced",
    enthusiasm: "encouraging",
    learning_mode: "guided",
    structure: "headers_lists",
    tone: "mentor",
    warmth: "warm",
  },
  prompt: "",
  messages: [],
  memory: null,
  sessions: [],
  sessionsLoaded: false,
  selectedSessionId: "",
  selectedSession: null,
  pack: null,
  runLog: [],
  busy: false,
  error: "",
};

const AIChatContext = createContext<AIChatContextValue | null>(null);

function formatTokenUsage(usage: AIRunResult["token_usage"]) {
  if (!usage) return "tokens not reported";
  const parts: string[] = [];
  if (usage.total_tokens != null) parts.push(`${usage.total_tokens.toLocaleString()} tokens`);
  if (usage.input_tokens != null) parts.push(`${usage.input_tokens.toLocaleString()} in`);
  if (usage.output_tokens != null) parts.push(`${usage.output_tokens.toLocaleString()} out`);
  return parts.length > 0 ? parts.join(" | ") : "tokens not reported";
}

function formatRunDetail(result: AIRunResult, agentLabel: string) {
  return [agentLabel, `exit ${result.exit_code ?? "timeout"}`, `${(result.duration_ms / 1000).toFixed(1)}s`, formatTokenUsage(result.token_usage)]
    .concat(result.memory_saved && result.memory_path ? [`saved to ${result.memory_path}`] : [])
    .join(" | ");
}

function compactRunOutput(value: string, maxLength = 600) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 3)}...` : clean;
}

function formatRunError(result: AIRunResult) {
  const status = result.timed_out ? "AI run timed out" : `AI run failed with exit ${result.exit_code}`;
  const output = compactRunOutput(result.stderr || result.stdout || "");
  return output ? `${status}: ${output}` : status;
}

function addMessageActivity(message: AIChatMessage, activity: string) {
  const items = message.activity || [];
  if (items.includes(activity)) return message;
  return { ...message, activity: [...items, activity].slice(-5) };
}

function pluralFiles(count: number) {
  return `${count} ${count === 1 ? "file" : "files"}`;
}

function aiChatReducer(state: AIChatState, action: AIChatAction): AIChatState {
  switch (action.type) {
    case "open_changed":
      return { ...state, open: action.open };
    case "agents_loaded": {
      if (action.agents.length === 0) return state;
      const selectedAgent = action.agents.some((agent) => agent.alias === state.selectedAgent)
        ? state.selectedAgent
        : action.agents[0].alias;
      return { ...state, agents: action.agents, selectedAgent };
    }
    case "selected_agent_changed":
      return { ...state, selectedAgent: action.agent };
    case "include_memory_changed":
      return { ...state, includeMemory: action.includeMemory };
    case "settings_patched":
      return { ...state, settings: { ...state.settings, ...action.settings } };
    case "prompt_changed":
      return { ...state, prompt: action.prompt };
    case "context_reset":
      return {
        ...state,
        open: action.close ? false : state.open,
        messages: [],
        memory: null,
        sessions: [],
        sessionsLoaded: false,
        selectedSession: null,
        selectedSessionId: "",
        pack: null,
        error: "",
      };
    case "memory_loaded":
      return { ...state, memory: action.memory };
    case "sessions_loaded": {
      const selectedSessionVisible = !state.selectedSessionId || action.sessions.some((session) => session.id === state.selectedSessionId);
      return {
        ...state,
        sessions: action.sessions,
        sessionsLoaded: true,
        selectedSessionId: selectedSessionVisible ? state.selectedSessionId : "",
        selectedSession: selectedSessionVisible ? state.selectedSession : null,
      };
    }
    case "selected_session_id_changed":
      if (action.sessionId === state.selectedSessionId) return state;
      return {
        ...state,
        selectedSessionId: action.sessionId,
        selectedSession: null,
        messages: action.sessionId ? [] : state.messages,
      };
    case "session_loaded":
      return {
        ...state,
        selectedSession: action.session,
        messages: sessionMessagesToChat(action.session),
      };
    case "session_load_failed":
      return { ...state, selectedSession: null, selectedSessionId: "" };
    case "session_created":
      return {
        ...state,
        selectedSession: action.session,
        selectedSessionId: action.session.id,
        messages: [],
      };
    case "busy_changed":
      return { ...state, busy: action.busy };
    case "error_changed":
      return { ...state, error: action.error };
    case "pack_loaded":
      return {
        ...state,
        pack: action.pack,
        messages: state.messages.map((message) =>
          message.status === "thinking" ? addMessageActivity(message, `Packed ${pluralFiles(action.pack.included_paths.length)}`) : message,
        ),
      };
    case "preview_loaded":
      return {
        ...state,
        pack: action.pack,
        messages: [...state.messages, action.message],
      };
    case "run_started":
      return {
        ...state,
        busy: true,
        error: "",
        prompt: "",
        runLog: [],
        messages: [
          ...state.messages,
          { id: chatMessageId(), role: "user", text: action.prompt },
          {
            id: action.assistantId,
            role: "assistant",
            text: "",
            detail: `${action.agentLabel} | thinking`,
            agentLabel: action.agentLabel,
            status: "thinking",
            startedAt: action.startedAt,
            activity: ["Preparing context"],
          },
        ],
      };
    case "run_log_appended":
      return {
        ...state,
        runLog: [
          ...state.runLog,
          {
            id: chatMessageId(),
            stream: action.stream,
            text: action.text,
          },
        ].slice(-80),
        messages: state.messages.map((message) =>
          message.status === "thinking"
            ? addMessageActivity(message, action.stream === "stderr" ? "Diagnostics received" : "Receiving response")
            : message,
        ),
      };
    case "assistant_delta":
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === action.assistantId ? { ...message, text: `${message.text}${action.text}` } : message,
        ),
      };
    case "run_result":
      return {
        ...state,
        pack: action.pack,
        messages: state.messages.map((message) =>
          message.id === action.assistantId
            ? { ...message, text: action.text, detail: action.detail, status: undefined, startedAt: undefined }
            : message,
        ),
      };
    case "run_failed": {
      const errorMessage: AIChatMessage = {
        id: action.assistantId || chatMessageId(),
        role: "system",
        text: action.message,
        status: "error",
      };
      return {
        ...state,
        error: action.message,
        messages: action.assistantId
          ? state.messages.map((message) =>
              message.id === action.assistantId ? errorMessage : message,
            )
          : [...state.messages, errorMessage],
      };
    }
  }
}

function aiSessionStorageKey(vaultId: string) {
  return `docs-workbench.ai-session.v1:${vaultId}`;
}

function isAbortLikeError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

const AI_MEMORY_REQUEST_REFERRER = "ai-memory-request";
const AI_MEMORY_DRAWER_REFERRER = "ai-memory-drawer";

export function useAIChat() {
  const value = useContext(AIChatContext);
  if (!value) {
    throw new Error("useAIChat must be used inside AIChatProvider");
  }
  return value;
}

export function AIChatProvider({ children, workspace }: { children: ReactNode; workspace: AIChatWorkspace }) {
  const [state, dispatch] = useReducer(aiChatReducer, INITIAL_STATE);
  const readerCache = useReaderResourceCache();
  const memoryRequestRef = useRef<{ id: number; path: string; vaultId: string } | null>(null);
  const memoryRequestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    getAiAgents()
      .then((agents) => {
        if (!cancelled) dispatch({ type: "agents_loaded", agents });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    dispatch({ type: "context_reset", close: !workspace.vaultId });
  }, [workspace.resetKey, workspace.vaultId]);

  useEffect(() => {
    if (!workspace.promptPrefillKey || !workspace.promptPrefill) return;
    dispatch({ type: "prompt_changed", prompt: workspace.promptPrefill });
  }, [workspace.promptPrefill, workspace.promptPrefillKey]);

  useEffect(() => {
    if (!workspace.vaultId) return;
    const storedSessionId = window.localStorage.getItem(aiSessionStorageKey(workspace.vaultId)) || "";
    if (storedSessionId) {
      dispatch({ type: "selected_session_id_changed", sessionId: storedSessionId });
    }
  }, [workspace.vaultId]);

  useEffect(() => {
    if (!workspace.vaultId) return;
    const key = aiSessionStorageKey(workspace.vaultId);
    if (state.selectedSessionId) {
      window.localStorage.setItem(key, state.selectedSessionId);
      return;
    }
    window.localStorage.removeItem(key);
  }, [state.selectedSessionId, workspace.vaultId]);

  const memoryReferrers = useMemo(
    () =>
      state.open && workspace.mode === "reader" && workspace.vaultId && workspace.readerPath
        ? [
            {
              cacheKey: readerResourceKey(workspace.vaultId, workspace.readerPath),
              referrer: AI_MEMORY_DRAWER_REFERRER,
            },
          ]
        : [],
    [state.open, workspace.mode, workspace.readerPath, workspace.vaultId],
  );

  useEffect(() => {
    readerCache.replaceReferrerScope("ai-memory-drawer", memoryReferrers);
    return () => readerCache.clearReferrerScope("ai-memory-drawer");
  }, [memoryReferrers, readerCache]);

  const refreshSessions = useCallback(
    async (preferredSessionId?: string) => {
      if (!workspace.vaultId) {
        dispatch({ type: "sessions_loaded", sessions: [] });
        return;
      }
      try {
        const result = await listAiSessions(workspace.vaultId);
        const sessions = result.sessions.filter((session) =>
          sessionMatchesWorkspace(session, workspace.mode, workspace.includedPaths, workspace.contextFolder),
        );
        dispatch({ type: "sessions_loaded", sessions });
        if (preferredSessionId && sessions.some((session) => session.id === preferredSessionId)) {
          dispatch({ type: "selected_session_id_changed", sessionId: preferredSessionId });
        }
      } catch {
        dispatch({ type: "sessions_loaded", sessions: [] });
      }
    },
    [workspace.contextFolder, workspace.includedPaths, workspace.mode, workspace.vaultId],
  );

  useEffect(() => {
    if (!state.open) return;
    void refreshSessions();
  }, [refreshSessions, state.open]);

  useEffect(() => {
    if (!state.open || workspace.mode !== "reader" || !workspace.vaultId || !workspace.readerPath) {
      if (memoryRequestRef.current) {
        readerCache.releaseInFlight(
          "memory",
          memoryRequestRef.current.vaultId,
          memoryRequestRef.current.path,
          AI_MEMORY_REQUEST_REFERRER,
        );
      }
      memoryRequestRef.current = null;
      dispatch({ type: "memory_loaded", memory: null });
      return undefined;
    }

    const cachedMemory = readerCache.getMemory(workspace.vaultId, workspace.readerPath);
    if (cachedMemory.hit) {
      dispatch({ type: "memory_loaded", memory: cachedMemory.value });
      let cancelled = false;
      readerCache
        .revalidateMemory(workspace.vaultId, workspace.readerPath)
        .then((memory) => {
          if (cancelled || memory === undefined) return;
          dispatch({ type: "memory_loaded", memory });
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }

    if (memoryRequestRef.current) {
      readerCache.releaseInFlight(
        "memory",
        memoryRequestRef.current.vaultId,
        memoryRequestRef.current.path,
        AI_MEMORY_REQUEST_REFERRER,
      );
    }
    const requestId = memoryRequestIdRef.current + 1;
    memoryRequestIdRef.current = requestId;
    memoryRequestRef.current = { id: requestId, path: workspace.readerPath, vaultId: workspace.vaultId };

    readerCache
      .loadMemory(workspace.vaultId, workspace.readerPath, { referrer: AI_MEMORY_REQUEST_REFERRER })
      .then((memory) => {
        if (memoryRequestRef.current?.id !== requestId) return;
        dispatch({ type: "memory_loaded", memory });
      })
      .catch((memoryError) => {
        if (isAbortLikeError(memoryError) || memoryRequestRef.current?.id !== requestId) return;
        readerCache.setMemory(workspace.vaultId, workspace.readerPath || "", null);
        dispatch({ type: "memory_loaded", memory: null });
      })
      .finally(() => {
        if (memoryRequestRef.current?.id === requestId) {
          readerCache.releaseInFlight("memory", workspace.vaultId, workspace.readerPath || "", AI_MEMORY_REQUEST_REFERRER);
          memoryRequestRef.current = null;
        }
      });
    return () => {
      if (memoryRequestRef.current?.id === requestId) {
        readerCache.releaseInFlight("memory", workspace.vaultId, workspace.readerPath || "", AI_MEMORY_REQUEST_REFERRER);
        memoryRequestRef.current = null;
      }
    };
  }, [readerCache, state.open, workspace.mode, workspace.readerPath, workspace.vaultId]);

  useEffect(() => {
    if (!state.selectedSessionId || !workspace.vaultId || !state.sessionsLoaded) return undefined;
    if (!state.sessions.some((session) => session.id === state.selectedSessionId)) {
      dispatch({ type: "session_load_failed" });
      return undefined;
    }

    let cancelled = false;
    getAiSession(workspace.vaultId, state.selectedSessionId)
      .then((session) => {
        if (!cancelled) dispatch({ type: "session_loaded", session });
      })
      .catch(() => {
        if (!cancelled) dispatch({ type: "session_load_failed" });
      });
    return () => {
      cancelled = true;
    };
  }, [state.selectedSessionId, state.sessions, state.sessionsLoaded, workspace.vaultId]);

  const buildRequest = useCallback(
    (prompt: string): AIPackRequest => ({
      mode: workspace.mode,
      prompt,
      settings: state.settings,
      path: workspace.mode === "reader" ? workspace.includedPaths[0] : undefined,
      paths: workspace.mode === "compare" ? workspace.includedPaths : undefined,
      include_memory: workspace.mode === "reader" ? state.includeMemory : false,
      include_session: Boolean(state.selectedSessionId),
      session_id: state.selectedSessionId || null,
      current_section: workspace.mode === "reader" ? workspace.currentSection : null,
    }),
    [state.includeMemory, state.selectedSessionId, state.settings, workspace],
  );

  const openDrawer = useCallback(() => dispatch({ type: "open_changed", open: true }), []);
  const closeDrawer = useCallback(() => dispatch({ type: "open_changed", open: false }), []);
  const setSelectedAgent = useCallback((agent: string) => dispatch({ type: "selected_agent_changed", agent }), []);
  const setIncludeMemory = useCallback(
    (includeMemory: boolean) => dispatch({ type: "include_memory_changed", includeMemory }),
    [],
  );
  const setPrompt = useCallback((prompt: string) => dispatch({ type: "prompt_changed", prompt }), []);
  const patchSettings = useCallback(
    (settings: Partial<AIChatSettings>) => dispatch({ type: "settings_patched", settings }),
    [],
  );
  const setSelectedSessionId = useCallback(
    (sessionId: string) => dispatch({ type: "selected_session_id_changed", sessionId }),
    [],
  );

  const startNewSession = useCallback(async () => {
    if (!workspace.ready || !workspace.vaultId) return;
    dispatch({ type: "busy_changed", busy: true });
    dispatch({ type: "error_changed", error: "" });
    try {
      const session = await createAiSession(workspace.vaultId, {
        title: workspace.title,
        scope: workspace.mode,
        paths: workspace.includedPaths,
      });
      dispatch({ type: "session_created", session });
      await refreshSessions(session.id);
    } catch (sessionError) {
      dispatch({
        type: "error_changed",
        error: sessionError instanceof Error ? sessionError.message : "Could not create AI session",
      });
    } finally {
      dispatch({ type: "busy_changed", busy: false });
    }
  }, [refreshSessions, workspace]);

  const previewPrompt = useCallback(async () => {
    const prompt = state.prompt.trim();
    if (!workspace.ready || !prompt || !workspace.vaultId) return;
    dispatch({ type: "busy_changed", busy: true });
    dispatch({ type: "error_changed", error: "" });
    try {
      const pack = await packAiContext(workspace.vaultId, buildRequest(prompt));
      dispatch({
        type: "preview_loaded",
        pack,
        message: {
          id: chatMessageId(),
          role: "system",
          text: `Prompt preview built for ${pack.included_paths.length} ${pack.included_paths.length === 1 ? "file" : "files"}.`,
        },
      });
    } catch (previewError) {
      dispatch({
        type: "error_changed",
        error: previewError instanceof Error ? previewError.message : "Prompt preview failed",
      });
    } finally {
      dispatch({ type: "busy_changed", busy: false });
    }
  }, [buildRequest, state.prompt, workspace.ready, workspace.vaultId]);

  const runPrompt = useCallback(async () => {
    const prompt = state.prompt.trim();
    if (!workspace.ready || !prompt || !state.selectedAgent || !workspace.vaultId) return;

    const assistantId = chatMessageId();
    const agentLabel = state.agents.find((agent) => agent.alias === state.selectedAgent)?.label || agentDisplayName(state.selectedAgent);
    dispatch({ type: "run_started", prompt, assistantId, agentLabel, startedAt: Date.now() });
    try {
      const result = await runAiAgentStream(
        workspace.vaultId,
        {
          ...buildRequest(prompt),
          agent: state.selectedAgent,
          save_memory: workspace.mode === "reader",
        },
        (event) => {
          if (event.type === "pack") {
            dispatch({ type: "pack_loaded", pack: event.pack });
            return;
          }
          if (event.type === "stdout" || event.type === "stderr") {
            dispatch({ type: "run_log_appended", stream: event.type, text: event.text });
            return;
          }
          if (event.type === "error") {
            throw new Error(event.detail);
          }
          if (event.type !== "result") return;
          const streamResult = event.result;
          if (streamResult.timed_out || (streamResult.exit_code !== null && streamResult.exit_code !== 0)) {
            dispatch({ type: "run_failed", assistantId, message: formatRunError(streamResult) });
            return;
          }
          dispatch({
            type: "run_result",
            assistantId,
            pack: {
              mode: streamResult.mode,
              prompt,
              settings: state.settings,
              included_paths: streamResult.included_paths,
              omitted: [],
              memory: [],
              session: null,
              context_markdown: streamResult.context_markdown,
            },
            text: streamResult.stdout || "(no final response returned)",
            detail: formatRunDetail(streamResult, agentLabel),
          });
        },
      );
      if (workspace.mode === "reader" && workspace.readerPath) {
        readerCache
          .refreshMemory(workspace.vaultId, workspace.readerPath)
          .then((memory) => {
            dispatch({ type: "memory_loaded", memory });
          })
          .catch(() => undefined);
      }
      if (result.session_saved && result.session_id) {
        await refreshSessions(result.session_id);
      }
    } catch (runError) {
      const message = runError instanceof Error ? runError.message : "AI run failed";
      dispatch({ type: "run_failed", assistantId, message });
    } finally {
      dispatch({ type: "busy_changed", busy: false });
    }
  }, [buildRequest, readerCache, refreshSessions, state.prompt, state.selectedAgent, state.settings, workspace]);

  const value = useMemo<AIChatContextValue>(
    () => ({
      state,
      workspace,
      openDrawer,
      closeDrawer,
      setSelectedAgent,
      setIncludeMemory,
      setPrompt,
      patchSettings,
      setSelectedSessionId,
      startNewSession,
      previewPrompt,
      runPrompt,
    }),
    [
      closeDrawer,
      openDrawer,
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
    ],
  );

  return <AIChatContext.Provider value={value}>{children}</AIChatContext.Provider>;
}

export function AIChatTrigger() {
  const { openDrawer, workspace } = useAIChat();
  return (
    <Button variant="secondary" disabled={!workspace.ready} onClick={openDrawer}>
      <PanelRightOpen className="h-4 w-4" />
      AI Chat
    </Button>
  );
}

export function AIChatDrawerHost() {
  const {
    closeDrawer,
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

  return (
    <AIChatDrawer
      agents={state.agents}
      busy={state.busy}
      error={state.error}
      includedPaths={workspace.includedPaths}
      includeMemory={state.includeMemory}
      memory={state.memory}
      messages={state.messages}
      mode={workspace.mode}
      onAgentChange={setSelectedAgent}
      onClose={closeDrawer}
      onIncludeMemoryChange={setIncludeMemory}
      onNewSession={startNewSession}
      onPreview={previewPrompt}
      onPromptChange={setPrompt}
      onRun={runPrompt}
      onSettingsChange={patchSettings}
      onSessionChange={setSelectedSessionId}
      open={state.open}
      pack={state.pack}
      prompt={state.prompt}
      ready={workspace.ready}
      selectedAgent={state.selectedAgent}
      selectedSession={state.selectedSession}
      selectedSessionId={state.selectedSessionId}
      sessions={state.sessions}
      settings={state.settings}
    />
  );
}
