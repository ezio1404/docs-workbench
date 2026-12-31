import { Clock, Hash, Link2, Type } from "lucide-react";
import { useMemo } from "react";

import { useDocumentConnections } from "@/features/connections/useConnectionsData";

const WORDS_PER_MINUTE = 200;

function countWords(text: string) {
  const matches = text.match(/\S+/g);
  return matches ? matches.length : 0;
}

/**
 * Dense reader status bar: backlinks · words · characters · est. read-time.
 * Word/char/read-time are computed from the loaded document content; the
 * backlink count reuses the same cached query as the Connections panel.
 */
export function ReaderStatusBar({ content, path, vaultId }: { content: string; path: string; vaultId: string }) {
  const { words, chars, readMinutes } = useMemo(() => {
    const wordCount = countWords(content);
    return {
      words: wordCount,
      chars: content.length,
      readMinutes: Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE)),
    };
  }, [content]);

  const { backlinks } = useDocumentConnections(vaultId, path, false);
  const backlinkCount = backlinks.data?.backlinks.length ?? 0;

  return (
    <div className="reader-status-bar z-10 -mx-4 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t bg-background px-4 py-1.5 text-xs text-muted-foreground max-sm:hidden">
      <span className="inline-flex items-center gap-1.5" title={`${backlinkCount} backlink${backlinkCount === 1 ? "" : "s"}`}>
        <Link2 className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        {backlinkCount.toLocaleString()} backlink{backlinkCount === 1 ? "" : "s"}
      </span>
      <span className="inline-flex items-center gap-1.5" title={`${words.toLocaleString()} words`}>
        <Type className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        {words.toLocaleString()} words
      </span>
      <span className="inline-flex items-center gap-1.5" title={`${chars.toLocaleString()} characters`}>
        <Hash className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        {chars.toLocaleString()} chars
      </span>
      <span className="inline-flex items-center gap-1.5" title={`About ${readMinutes} minute read`}>
        <Clock className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        {readMinutes} min read
      </span>
    </div>
  );
}
