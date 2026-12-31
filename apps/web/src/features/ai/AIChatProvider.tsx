import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { PanelRightOpen, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { aiChatReducer, formatRunDetail, formatRunError } from "@/features/ai/aiChatReducer";
import { INITIAL_STATE, type AIChatContextValue, type AIChatWorkspace } from "@/features/ai/aiChatTypes";
import { readerResourceKey, useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import {
  createAiSession,
  getAiAgents,
  type AIMemoryReadResult,
  getAiSession,
  listAiSessions,
  packAiContext,
  runAiAgentStream,
  type AIChatSettings,
  type Citation,
  type AISessionCreateRequest,
  type AISessionSummary,
  type AIPackRequest,
} from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import { agentDisplayName, chatMessageId, sessionMatchesWorkspace } from "@/lib/workbench";

export type { AIChatWorkspace } from "@/features/ai/aiChatTypes";

const AIChatContext = createContext<AIChatContextValue | null>(null);

function aiSessionStorageKey(vaultId: string) {
  return `docs-workbench.ai-session.v1:${vaultId}`;
}

function isAbortLikeError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

const AI_MEMORY_REQUEST_REFERRER = "ai-memory-request";
const AI_MEMORY_DRAWER_REFERRER = "ai-memory-drawer";
const AI_AGENTS_STALE_TIME_MS = 5 * 60 * 1000;
const AI_SESSIONS_STALE_TIME_MS = 30 * 1000;

const AIChatDrawer = lazy(() =>
  import("@/components/AIChatDrawer").then((module) => ({
    default: module.AIChatDrawer,
  })),
);

function getMemoryQueryData(queryClient: ReturnType<typeof useQueryClient>, vaultId: string, path: string) {
  return queryClient.getQueryData<AIMemoryReadResult | null>(qk.reader.memory(vaultId, path));
}

function writeMemoryQueryData(
  queryClient: ReturnType<typeof useQueryClient>,
  vaultId: string,
  path: string,
  memory: AIMemoryReadResult | null,
) {
  queryClient.setQueryData(qk.reader.memory(vaultId, path), memory);
}

export function useAIChat() {
  const value = useContext(AIChatContext);
  if (!value) {
    throw new Error("useAIChat must be used inside AIChatProvider");
  }
  return value;
}

export function AIChatProvider({
  children,
  hydrate = false,
  workspace,
}: {
  children: ReactNode;
  hydrate?: boolean;
  workspace: AIChatWorkspace;
}) {
  const [state, dispatch] = useReducer(aiChatReducer, INITIAL_STATE);
  const queryClient = useQueryClient();
  const readerCache = useReaderResourceCache();
  const memoryRequestRef = useRef<{ id: number; path: string; vaultId: string } | null>(null);
  const memoryRequestIdRef = useRef(0);
  const preferredSessionIdRef = useRef<string | null>(null);
  const sessionsQueryKey = qk.ai.sessions(workspace.vaultId);
  const hydrateAi = hydrate || state.open;

  const { data: agentsData } = useQuery({
    queryKey: qk.ai.agents(),
    queryFn: getAiAgents,
    enabled: hydrateAi,
    staleTime: AI_AGENTS_STALE_TIME_MS,
  });

  const sessionsQuery = useQuery({
    queryKey: sessionsQueryKey,
    queryFn: () => listAiSessions(workspace.vaultId),
    enabled: hydrateAi && Boolean(workspace.vaultId),
    staleTime: AI_SESSIONS_STALE_TIME_MS,
  });

  const { mutateAsync: createSession } = useMutation({
    mutationFn: ({ vaultId, body }: { vaultId: string; body: AISessionCreateRequest }) => createAiSession(vaultId, body),
    onSuccess: (_session, variables) =>
      queryClient.invalidateQueries({ queryKey: qk.ai.sessions(variables.vaultId), refetchType: "none" }),
  });

  const includedPathsKey = workspace.includedPaths.join("\u0000");
  const filterWorkspaceSessions = useCallback(
    (sessions: AISessionSummary[]) =>
      sessions.filter((session) =>
        sessionMatchesWorkspace(session, workspace.mode, workspace.includedPaths, workspace.contextFolder),
      ),
    [includedPathsKey, workspace.contextFolder, workspace.mode],
  );

  useEffect(() => {
    if (agentsData) dispatch({ type: "agents_loaded", agents: agentsData });
  }, [agentsData]);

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

  useEffect(() => {
    if (!workspace.vaultId) {
      preferredSessionIdRef.current = null;
      dispatch({ type: "sessions_loaded", sessions: [] });
      return;
    }
    if (sessionsQuery.isError) {
      dispatch({ type: "sessions_loaded", sessions: [] });
      return;
    }
    if (!sessionsQuery.data) return;
    const sessions = filterWorkspaceSessions(sessionsQuery.data.sessions);
    dispatch({ type: "sessions_loaded", sessions });
    const preferredSessionId = preferredSessionIdRef.current;
    if (preferredSessionId && sessions.some((session) => session.id === preferredSessionId)) {
      preferredSessionIdRef.current = null;
      dispatch({ type: "selected_session_id_changed", sessionId: preferredSessionId });
    }
  }, [filterWorkspaceSessions, sessionsQuery.data, sessionsQuery.isError, workspace.vaultId]);

  const refreshSessions = useCallback(
    async (preferredSessionId?: string) => {
      if (!workspace.vaultId) {
        preferredSessionIdRef.current = null;
        dispatch({ type: "sessions_loaded", sessions: [] });
        return;
      }
      if (preferredSessionId) {
        preferredSessionIdRef.current = preferredSessionId;
      }
      await queryClient.invalidateQueries({ queryKey: qk.ai.sessions(workspace.vaultId), refetchType: "none" });
      const result = await sessionsQuery.refetch();
      if (result.error || !result.data) {
        dispatch({ type: "sessions_loaded", sessions: [] });
        return;
      }
      const sessions = filterWorkspaceSessions(result.data.sessions);
      dispatch({ type: "sessions_loaded", sessions });
      if (preferredSessionId && sessions.some((session) => session.id === preferredSessionId)) {
        preferredSessionIdRef.current = null;
        dispatch({ type: "selected_session_id_changed", sessionId: preferredSessionId });
      }
    },
    [filterWorkspaceSessions, queryClient, sessionsQuery.refetch, workspace.vaultId],
  );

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
      writeMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath, cachedMemory.value);
      dispatch({ type: "memory_loaded", memory: cachedMemory.value });
      let cancelled = false;
      readerCache
        .revalidateMemory(workspace.vaultId, workspace.readerPath)
        .then((memory) => {
          if (cancelled || memory === undefined) return;
          writeMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath || "", memory);
          dispatch({ type: "memory_loaded", memory });
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }

    const queryMemory = getMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath);
    if (queryMemory !== undefined) {
      readerCache.setMemory(workspace.vaultId, workspace.readerPath, queryMemory);
      dispatch({ type: "memory_loaded", memory: queryMemory });
      let cancelled = false;
      readerCache
        .revalidateMemory(workspace.vaultId, workspace.readerPath)
        .then((memory) => {
          if (cancelled || memory === undefined) return;
          writeMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath || "", memory);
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
    emitReaderPerf({
      kind: "sidecar_hydration_started",
      path: workspace.readerPath,
      reason: "drawer-open",
      resource: "memory",
      vaultId: workspace.vaultId,
    });

    readerCache
      .loadMemory(workspace.vaultId, workspace.readerPath, { referrer: AI_MEMORY_REQUEST_REFERRER })
      .then((memory) => {
        if (memoryRequestRef.current?.id !== requestId) return;
        writeMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath || "", memory);
        dispatch({ type: "memory_loaded", memory });
      })
      .catch((memoryError) => {
        if (isAbortLikeError(memoryError) || memoryRequestRef.current?.id !== requestId) return;
        readerCache.setMemory(workspace.vaultId, workspace.readerPath || "", null);
        writeMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath || "", null);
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
  }, [queryClient, readerCache, state.open, workspace.mode, workspace.readerPath, workspace.vaultId]);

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
      grounding: state.grounding,
    }),
    [state.grounding, state.includeMemory, state.selectedSessionId, state.settings, workspace],
  );

  const openDrawer = useCallback(() => dispatch({ type: "open_changed", open: true }), []);
  const closeDrawer = useCallback(() => dispatch({ type: "open_changed", open: false }), []);
  const setSelectedAgent = useCallback((agent: string) => dispatch({ type: "selected_agent_changed", agent }), []);
  const setIncludeMemory = useCallback(
    (includeMemory: boolean) => dispatch({ type: "include_memory_changed", includeMemory }),
    [],
  );
  const setPrompt = useCallback((prompt: string) => dispatch({ type: "prompt_changed", prompt }), []);
  const setGrounding = useCallback(
    (grounding: Citation[] | null) => dispatch({ type: "grounding_changed", grounding: grounding?.length ? grounding : null }),
    [],
  );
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
      const session = await createSession({
        vaultId: workspace.vaultId,
        body: {
          title: workspace.title,
          scope: workspace.mode,
          paths: workspace.includedPaths,
        },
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
  }, [createSession, refreshSessions, workspace]);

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
    dispatch({ type: "run_started", prompt, assistantId, agent: state.selectedAgent, agentLabel, startedAt: Date.now() });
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
            writeMemoryQueryData(queryClient, workspace.vaultId, workspace.readerPath || "", memory);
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
      setGrounding,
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
      setGrounding,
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
      <span className="max-sm:sr-only">AI Chat</span>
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
  const shouldMount = state.open || state.busy || Boolean(state.error || state.pack || state.messages.length);
  if (!shouldMount) return null;

  return (
    <Suspense fallback={state.open ? <AIChatDrawerFallback onClose={closeDrawer} /> : null}>
      <AIChatDrawer
        agents={state.agents}
        busy={state.busy}
        error={state.error}
        includeMemory={state.includeMemory}
        memory={state.memory}
        messages={state.messages}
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
        selectedAgent={state.selectedAgent}
        selectedSession={state.selectedSession}
        selectedSessionId={state.selectedSessionId}
        sessions={state.sessions}
        settings={state.settings}
        workspace={workspace}
      />
    </Suspense>
  );
}

function AIChatDrawerFallback({ onClose }: { onClose: () => void }) {
  return (
    <aside className="fixed inset-y-0 right-0 z-50 grid w-full max-w-[460px] grid-rows-[auto_1fr] border-l bg-background shadow-2xl">
      <div className="flex items-center justify-between border-b p-3">
        <div className="text-sm font-semibold">AI Chat</div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close AI chat">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="p-3 text-sm text-muted-foreground">Loading...</div>
    </aside>
  );
}
