import type { AIRunResult } from "@/lib/api";
import { chatMessageId, type AIChatMessage, sessionMessagesToChat } from "@/lib/workbench";
import type { AIChatAction, AIChatState } from "@/features/ai/aiChatTypes";

function formatTokenUsage(usage: AIRunResult["token_usage"]) {
  if (!usage) return "tokens not reported";
  const parts: string[] = [];
  if (usage.total_tokens != null) parts.push(`${usage.total_tokens.toLocaleString()} tokens`);
  if (usage.input_tokens != null) parts.push(`${usage.input_tokens.toLocaleString()} in`);
  if (usage.output_tokens != null) parts.push(`${usage.output_tokens.toLocaleString()} out`);
  return parts.length > 0 ? parts.join(" | ") : "tokens not reported";
}

export function formatRunDetail(result: AIRunResult, agentLabel: string) {
  return [agentLabel, `exit ${result.exit_code ?? "timeout"}`, `${(result.duration_ms / 1000).toFixed(1)}s`, formatTokenUsage(result.token_usage)]
    .concat(result.memory_saved && result.memory_path ? [`saved to ${result.memory_path}`] : [])
    .join(" | ");
}

function compactRunOutput(value: string, maxLength = 600) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 3)}...` : clean;
}

export function formatRunError(result: AIRunResult) {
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

export function aiChatReducer(state: AIChatState, action: AIChatAction): AIChatState {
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
    case "grounding_changed":
      return { ...state, grounding: action.grounding };
    case "context_reset":
      return {
        ...state,
        open: action.close ? false : state.open,
        grounding: null,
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
            agent: action.agent,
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
          ? state.messages.map((message) => (message.id === action.assistantId ? errorMessage : message))
          : [...state.messages, errorMessage],
      };
    }
  }
}
