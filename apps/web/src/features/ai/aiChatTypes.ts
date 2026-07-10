import type {
  AgentInfo,
  AIChatSettings,
  AIMemoryReadResult,
  AIPackResult,
  AISessionReadResult,
  AISessionSummary,
  Citation,
} from "@/lib/api";
import type { AIChatMessage, AIContextMode, CurrentSubject } from "@/lib/workbench";

export type AIChatWorkspace = {
  vaultId: string;
  mode: AIContextMode;
  includedPaths: string[];
  ready: boolean;
  contextFolder: string | null;
  contextLabel: string;
  currentSection: string | null;
  selectedText: string | null;
  subject: CurrentSubject | null;
  readerPath: string | null;
  title: string;
  promptPrefill: string | null;
  promptPrefillKey: string | null;
  onRemoveIncludedPath: (path: string) => void;
  resetKey: string;
};

export type AIChatState = {
  open: boolean;
  agents: AgentInfo[];
  selectedAgent: string;
  includeMemory: boolean;
  settings: AIChatSettings;
  prompt: string;
  grounding: Citation[] | null;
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

export type AIChatAction =
  | { type: "open_changed"; open: boolean }
  | { type: "agents_loaded"; agents: AgentInfo[] }
  | { type: "selected_agent_changed"; agent: string }
  | { type: "include_memory_changed"; includeMemory: boolean }
  | { type: "settings_patched"; settings: Partial<AIChatSettings> }
  | { type: "prompt_changed"; prompt: string }
  | { type: "grounding_changed"; grounding: Citation[] | null }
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
  | { type: "run_started"; prompt: string; assistantId: string; agent: string; agentLabel: string; startedAt: number }
  | { type: "run_log_appended"; stream: "stdout" | "stderr"; text: string }
  | { type: "assistant_delta"; assistantId: string; text: string }
  | { type: "run_result"; assistantId: string; pack: AIPackResult; text: string; detail: string }
  | { type: "run_failed"; assistantId?: string; message: string };

export type AIChatContextValue = {
  state: AIChatState;
  workspace: AIChatWorkspace;
  openDrawer: () => void;
  closeDrawer: () => void;
  setSelectedAgent: (value: string) => void;
  setIncludeMemory: (value: boolean) => void;
  setPrompt: (value: string) => void;
  setGrounding: (value: Citation[] | null) => void;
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

export const INITIAL_STATE: AIChatState = {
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
  grounding: null,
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
