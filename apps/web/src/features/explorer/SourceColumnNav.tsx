import { Archive, ListChecks, Plus, Trash2, Zap } from "lucide-react";

import { cn } from "@/lib/utils";

// The sidebar's top sections. "notes" is the document tree (default); the others
// are visual scaffolding for now — they open a "coming soon" placeholder.
export type SidebarSection = "notes" | "tasks" | "archive" | "trash";

const PLACEHOLDER_SECTIONS: { id: Exclude<SidebarSection, "notes">; label: string; Icon: typeof ListChecks }[] = [
  { id: "tasks", label: "Tasks", Icon: ListChecks },
  { id: "archive", label: "Archive", Icon: Archive },
  { id: "trash", label: "Trash", Icon: Trash2 },
];

function rowClass(active: boolean): string {
  return cn(
    "flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted",
    active && "bg-accent font-medium text-accent-foreground",
  );
}

export function SourceColumnNav({ activeSection, onSelectSection, onQuickNote }: {
  activeSection: SidebarSection;
  onSelectSection: (section: SidebarSection) => void;
  onQuickNote: () => void;
}) {
  return (
    <nav aria-label="Sidebar sections" className="mb-3 space-y-0.5">
      <button className={rowClass(activeSection === "tasks")} type="button" onClick={() => onSelectSection("tasks")}>
        <ListChecks className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">Tasks</span>
      </button>
      <button className={rowClass(false)} title="New note" type="button" onClick={onQuickNote}>
        <Zap className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">Quick Notes</span>
        <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {PLACEHOLDER_SECTIONS.filter((item) => item.id !== "tasks").map(({ id, label, Icon }) => (
        <button key={id} className={rowClass(activeSection === id)} type="button" onClick={() => onSelectSection(id)}>
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{label}</span>
        </button>
      ))}
    </nav>
  );
}
