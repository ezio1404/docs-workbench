import { Check, Clipboard, Loader2 } from "lucide-react";
import { memo, useCallback, useMemo, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";

import { useThinkingClock } from "@/features/ai/useThinkingClock";
import { renderMarkdown } from "@/lib/markdown";
import { handleMarkdownCopyClick } from "@/lib/markdown/shared";
import { agentAccent, type AIChatMessage } from "@/lib/workbench";
import { cn } from "@/lib/utils";

// Memoized so streaming/list re-renders don't re-run renderMarkdown or hand React
// a fresh dangerouslySetInnerHTML object — React 19 re-sets innerHTML on any new
// wrapper object (ignoring __html), rebuilding the message body needlessly (see
// 2026-06-16 scroll-jank case study).
const AssistantMarkdown = memo(function AssistantMarkdown({
  text,
  onClick,
}: {
  text: string;
  onClick: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const htmlProps = useMemo(() => ({ __html: renderMarkdown(text) }), [text]);
  return <div className="markdown-body markdown-chat-body min-w-0" onClick={onClick} dangerouslySetInnerHTML={htmlProps} />;
});

function agentFromMessage(message: AIChatMessage) {
  if (message.agent) return message.agent;
  const label = message.agentLabel?.toLowerCase() || "";
  if (label.includes("claude")) return "cc";
  if (label.includes("codex")) return "codex";
  if (label.includes("gemini")) return "gemini";
  return undefined;
}

export function ChatMessageList({
  empty,
  messages,
}: {
  empty: ReactNode;
  messages: AIChatMessage[];
}) {
  const [copiedMessageId, setCopiedMessageId] = useState("");
  const hasThinkingMessage = messages.some((message) => message.status === "thinking");
  const now = useThinkingClock(hasThinkingMessage);

  const elapsedSeconds = (startedAt?: number) => Math.max(0, Math.floor((now - (startedAt || now)) / 1000));

  const handleCopyResponse = async (messageId: string, text: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(messageId);
      window.setTimeout(() => setCopiedMessageId((current) => (current === messageId ? "" : current)), 1400);
    } catch {
      setCopiedMessageId("");
    }
  };

  const handleMarkdownBodyClick = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    handleMarkdownCopyClick(event);
  }, []);

  if (messages.length === 0) {
    return <>{empty}</>;
  }

  return (
    <div className="space-y-3">
      {messages.map((message) => {
        const messageAccent = message.role === "assistant" ? agentAccent(agentFromMessage(message)) : null;
        const messageStyle = messageAccent ? ({ "--agent-accent": messageAccent.hsl } as CSSProperties) : undefined;
        return (
          <div
            key={message.id}
            style={messageStyle}
            className={cn(
              "max-w-[88%] rounded-lg px-3 py-2 text-sm leading-6",
              message.role === "user" && "ml-auto bg-primary text-primary-foreground",
              message.role === "assistant" && "mr-auto border border-[hsl(var(--agent-accent)/0.24)] bg-[hsl(var(--agent-accent)/0.08)] text-foreground",
              message.role === "system" && "mx-auto max-w-full border bg-background text-xs text-muted-foreground",
            )}
          >
            {message.status === "thinking" ? (
              <div className="min-w-0 text-muted-foreground">
                <div className="flex min-w-0 items-center gap-2">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[hsl(var(--agent-accent))]" />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">{message.agentLabel || "AI"}</div>
                    <div className="text-xs">Thinking | {elapsedSeconds(message.startedAt)}s elapsed</div>
                  </div>
                </div>
                {message.activity && message.activity.length > 0 && (
                  <div className="mt-2 grid gap-1 text-xs">
                    {message.activity.map((item) => (
                      <div key={item} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--agent-accent)/0.70)]" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : message.role === "assistant" ? (
              <>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-normal text-[hsl(var(--agent-accent))]">
                  {message.agentLabel || "Assistant"}
                </div>
                <AssistantMarkdown text={message.text} onClick={handleMarkdownBodyClick} />
                {message.text.trim() && (
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs text-muted-foreground">
                    <div className="min-w-0 truncate">{message.detail || "Assistant response"}</div>
                    <button
                      aria-label="Copy response"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground"
                      title="Copy response"
                      type="button"
                      onClick={() => void handleCopyResponse(message.id, message.text)}
                    >
                      {copiedMessageId === message.id ? <Check className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div
                  className={cn(
                    "mb-1 text-[11px] font-semibold uppercase tracking-normal",
                    message.role === "user" ? "text-primary-foreground/80" : "text-muted-foreground",
                  )}
                >
                  {message.role === "user" ? "You" : "System"}
                </div>
                <div className="min-w-0 whitespace-pre-wrap">{message.text}</div>
              </>
            )}
            {message.role !== "assistant" && message.detail && <div className="mt-1 text-xs opacity-75">{message.detail}</div>}
          </div>
        );
      })}
    </div>
  );
}
