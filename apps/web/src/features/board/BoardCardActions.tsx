import { useNavigate } from "@tanstack/react-router";
import { Bot, Columns2, ExternalLink, Search } from "lucide-react";
import { memo, useMemo } from "react";
import { useValue, type Editor } from "tldraw";

import { BOARD_HANDOFF, citationToRetrieval, handOff, readCitation, type BoardCitation } from "@/features/board/citation";
import { requestPendingOpen } from "@/features/persistence/workspaceStorage";

// Board -> pages, for the selected cards. Each target gets a hand-off it
// applies on arrival (see BOARD_HANDOFF in citation.ts for why not directly).
// The selection is reduced to a string key: dragging a selected card changes
// the shape every frame but not its citation, so this re-renders only when the
// selected citations change.

const button = "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40";

export function openCitationInReader(citation: BoardCitation, navigate: ReturnType<typeof useNavigate>) {
  // /reader?d= would be clobbered by reader URL ownership; hand off the open
  // request instead (consumed by ReaderRoute on arrival).
  requestPendingOpen(citation.path, citation.heading_slug ?? null);
  void navigate({ to: "/reader" });
}

export const BoardCardActions = memo(function BoardCardActions({ editor }: { editor: Editor | null }) {
  const navigate = useNavigate();
  const key = useValue(
    "selected citations",
    () =>
      JSON.stringify(
        (editor?.getSelectedShapes() ?? []).map((shape) => readCitation(shape)).filter((citation) => citation !== null),
      ),
    [editor],
  );
  const selected = useMemo(() => JSON.parse(key) as BoardCitation[], [key]);
  const paths = [...new Set(selected.map((citation) => citation.path))];
  const one = selected.length === 1 ? selected[0] : null;

  const searchInDoc = (citation: BoardCitation) => {
    handOff(BOARD_HANDOFF.search, { path: citation.path, heading: citation.heading ?? null });
    void navigate({ to: "/search" });
  };
  const ask = () => {
    const titles = selected.map((citation) => citation.heading || citation.path.split("/").pop()).join(", ");
    handOff(BOARD_HANDOFF.ask, { citations: selected.map(citationToRetrieval), prompt: `Using these ${selected.length} board cards (${titles}): ` });
    void navigate({ to: "/ask" });
  };
  const compare = () => {
    handOff(BOARD_HANDOFF.compare, { paths });
    void navigate({ to: "/compare" });
  };

  return (
    <>
      <button type="button" disabled={!one} onClick={() => one && openCitationInReader(one, navigate)} title={one ? `Open in Reader: ${one.path}${one.heading ? ` → ${one.heading}` : ""}` : "Open in Reader (select one card)"} className={button}>
        <ExternalLink className="h-3.5 w-3.5" />
        Open
      </button>
      <button type="button" disabled={!one} onClick={() => one && searchInDoc(one)} title="Search within this card's document" className={button}>
        <Search className="h-3.5 w-3.5" />
        Search
      </button>
      <button type="button" disabled={selected.length === 0} onClick={ask} title="Ask grounded on the selected cards" className={button}>
        <Bot className="h-3.5 w-3.5" />
        Ask{selected.length ? ` (${selected.length})` : ""}
      </button>
      <button type="button" disabled={paths.length < 2} onClick={compare} title="Compare the selected cards' documents" className={button}>
        <Columns2 className="h-3.5 w-3.5" />
        Compare{paths.length >= 2 ? ` (${paths.length})` : ""}
      </button>
    </>
  );
});
